import type { AddDownload, JobView } from '../downloads/types';
export type QueueStatus = 'waiting' | 'active' | 'paused' | 'retry' | 'done';
export interface QueueEntry {
  id: string;
  state: QueueStatus;
  attempts: number;
  nextAt: number;
}
export interface QueueState {
  running: boolean;
  entries: QueueEntry[];
}
export interface QueuePolicy {
  concurrency: number;
  retryFailed: boolean;
  autoResume: boolean;
}
export interface QueuePorts {
  load(): Promise<QueueState | undefined>;
  save(state: QueueState): Promise<void>;
  jobs(): Promise<JobView[]>;
  stage(input: AddDownload): Promise<string>;
  resume(id: string): Promise<void>;
  pause(id: string): Promise<void>;
  authorized(job: JobView): Promise<boolean>;
  policy(): Promise<QueuePolicy>;
  wake(at: number | null): Promise<void>;
  now(): number;
}
export function retryAt(attempt: number, now: number, random = Math.random()): number {
  return now + Math.round(Math.min(15 * 60000, 30000 * 2 ** attempt) * (0.75 + random * 0.25));
}
/** The durable queue owns scheduling; the worker owns transfer bytes and checkpoints. */
export class DownloadQueue {
  private tail = Promise.resolve();
  constructor(private ports: QueuePorts) {}
  private async serial<T>(action: () => Promise<T>): Promise<T> {
    const next = this.tail.catch(() => undefined).then(action);
    this.tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
  private async load(): Promise<QueueState> {
    return (await this.ports.load()) ?? { running: true, entries: [] };
  }
  async snapshot(): Promise<QueueState> {
    return this.load();
  }
  async enqueue(inputs: AddDownload[]): Promise<string[]> {
    return this.serial(async () => {
      const state = await this.load(),
        ids: string[] = [];
      if (
        inputs.length < 1 ||
        inputs.length > 200 ||
        state.entries.filter((e) => e.state !== 'done').length + inputs.length > 200
      )
        throw new Error('Queue limit is 200 jobs.');
      if ((await this.ports.jobs()).length + inputs.length > 200)
        throw new Error('Remove old download records before exceeding 200 stored jobs.');
      // Save each successfully staged record; partial failure never loses an accepted job.
      for (const input of inputs) {
        const id = await this.ports.stage(input);
        ids.push(id);
        state.entries.push({ id, state: 'waiting', attempts: 0, nextAt: 0 });
        await this.ports.save(state);
      }
      await this.pumpState(state);
      return ids;
    });
  }
  async restart(): Promise<void> {
    return this.serial(async () => {
      const state = await this.load(),
        policy = await this.ports.policy();
      const jobs = await this.ports.jobs();
      for (const entry of state.entries) {
        if (entry.state === 'done' || entry.state === 'paused') continue;
        const job = jobs.find((job) => job.id === entry.id);
        entry.state = policy.autoResume && !job?.sessionOnly ? 'waiting' : 'paused';
      }
      state.running = policy.autoResume;
      await this.ports.save(state);
      await this.pumpState(state);
    });
  }
  async pauseAll(): Promise<void> {
    return this.serial(async () => {
      const state = await this.load();
      state.running = false;
      for (const entry of state.entries) if (entry.state !== 'done') entry.state = 'paused';
      await this.ports.save(state);
      for (const job of await this.ports.jobs())
        if (['probing', 'downloading', 'verifying'].includes(job.status))
          await this.ports.pause(job.id);
      await this.ports.wake(null);
    });
  }
  async resumeAll(failedOnly = false): Promise<void> {
    return this.serial(async () => {
      const state = await this.load(),
        jobs = await this.ports.jobs();
      state.running = true;
      for (const job of jobs) {
        if (
          !['paused', 'failed'].includes(job.status) ||
          job.urlMissing ||
          (failedOnly && job.status !== 'failed')
        )
          continue;
        let entry = state.entries.find((entry) => entry.id === job.id);
        if (!entry) {
          entry = { id: job.id, state: 'waiting', attempts: 0, nextAt: 0 };
          state.entries.push(entry);
        } else {
          entry.state = 'waiting';
          entry.attempts = 0;
          entry.nextAt = 0;
        }
      }
      await this.ports.save(state);
      await this.pumpState(state);
    });
  }
  async action(id: string, action: 'pause' | 'resume' | 'remove'): Promise<void> {
    return this.serial(async () => {
      const state = await this.load();
      let entry = state.entries.find((entry) => entry.id === id);
      if (action === 'remove') state.entries = state.entries.filter((entry) => entry.id !== id);
      else {
        if (!entry) {
          entry = { id, state: 'paused', attempts: 0, nextAt: 0 };
          state.entries.push(entry);
        }
        entry.state = action === 'pause' ? 'paused' : 'waiting';
        entry.attempts = 0;
        entry.nextAt = 0;
        if (action === 'resume') state.running = true;
      }
      await this.ports.save(state);
      if (action === 'pause') await this.ports.pause(id);
      await this.pumpState(state);
    });
  }
  async pump(): Promise<void> {
    return this.serial(async () => this.pumpState(await this.load()));
  }
  private async pumpState(state: QueueState): Promise<void> {
    const jobs = await this.ports.jobs(),
      policy = await this.ports.policy();
    state.entries = state.entries.filter((entry) => jobs.some((job) => job.id === entry.id));
    for (const entry of state.entries) {
      const job = jobs.find((job) => job.id === entry.id);
      if (!job) continue;
      if (['completed', 'cancelled'].includes(job.status)) {
        entry.state = 'done';
        continue;
      }
      if (entry.state === 'active' && job.status === 'failed') {
        if (policy.retryFailed && job.retryable && entry.attempts < 3) {
          entry.nextAt = retryAt(entry.attempts++, this.ports.now());
          entry.state = 'retry';
        } else entry.state = 'paused';
      } else if (entry.state === 'active' && job.status === 'paused') entry.state = 'paused';
    }
    let active = jobs.filter((job) =>
      ['probing', 'downloading', 'verifying'].includes(job.status),
    ).length;
    if (state.running)
      for (const entry of state.entries) {
        if (active >= policy.concurrency) break;
        if (
          entry.state !== 'waiting' &&
          !(entry.state === 'retry' && entry.nextAt <= this.ports.now())
        )
          continue;
        const job = jobs.find((job) => job.id === entry.id);
        if (!job || job.urlMissing || !(await this.ports.authorized(job))) {
          entry.state = 'paused';
          continue;
        }
        entry.state = 'active';
        await this.ports.save(state);
        try {
          await this.ports.resume(entry.id);
          active++;
        } catch {
          entry.state = 'paused';
        }
      }
    await this.ports.save(state);
    const times = state.running
      ? state.entries.filter((entry) => entry.state === 'retry').map((entry) => entry.nextAt)
      : [];
    await this.ports.wake(times.length ? Math.min(...times) : null);
  }
}
