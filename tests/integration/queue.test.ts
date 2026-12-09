import { expect, it } from 'vitest';
import { DownloadQueue, retryAt } from '../../src/integration/queue';
import type { QueueState } from '../../src/integration/queue';
import type { JobView } from '../../src/downloads/types';
function fixture() {
  let state: QueueState | undefined;
  let time = 1000;
  const jobs: JobView[] = [];
  const started: string[] = [];
  let alarm: number | null = null;
  const policy = { concurrency: 2, retryFailed: true, autoResume: false };
  const ports = {
    load: async () => (state ? structuredClone(state) : undefined),
    save: async (value: QueueState) => {
      state = structuredClone(value);
    },
    jobs: async () => jobs,
    stage: async () => {
      const id = String(jobs.length);
      jobs.push({
        id,
        status: 'paused',
        url: 'https://files.test/a',
        sessionOnly: false,
      } as JobView);
      return id;
    },
    resume: async (id: string) => {
      started.push(id);
      const job = jobs.find((j) => j.id === id);
      if (job) job.status = 'downloading';
    },
    pause: async (id: string) => {
      const job = jobs.find((j) => j.id === id);
      if (job) job.status = 'paused';
    },
    authorized: async () => true,
    policy: async () => policy,
    wake: async (at: number | null) => {
      alarm = at;
    },
    now: () => time,
  };
  return {
    queue: new DownloadQueue(ports),
    ports,
    jobs,
    started,
    policy,
    get state() {
      return state;
    },
    get alarm() {
      return alarm;
    },
    set time(value: number) {
      time = value;
    },
  };
}
const input = {
  url: 'https://files.test/a',
  connections: 1,
  checksum: false,
  expectedSha256: null,
};
it('persists waiting jobs, fills only free slots and advances on completion', async () => {
  const f = fixture();
  await f.queue.enqueue([input, input, input]);
  expect(f.started).toHaveLength(2);
  expect(f.state?.entries[2]?.state).toBe('waiting');
  first(f.jobs).status = 'completed';
  await f.queue.pump();
  expect(f.started).toHaveLength(3);
  await f.queue.pauseAll();
  expect(f.jobs[1]?.status).toBe('paused');
  expect(f.state?.running).toBe(false);
  await f.queue.resumeAll();
  expect(f.started).toHaveLength(5);
});
it('recovers paused by default; auto-resume excludes session-only and manually paused jobs', async () => {
  const f = fixture();
  await f.queue.enqueue([input, input, input]);
  await new DownloadQueue(f.ports).restart();
  expect(f.state?.entries.every((e) => e.state === 'paused')).toBe(true);
  const g = fixture();
  await g.queue.enqueue([input, input, input]);
  g.policy.autoResume = true;
  g.jobs.forEach((j) => {
    j.status = 'paused';
  });
  first(g.jobs).sessionOnly = true;
  await new DownloadQueue(g.ports).restart();
  expect(g.state?.entries[0]?.state).toBe('paused');
  expect(g.jobs[1]?.status).toBe('downloading');
});
it('retries transient failures with durable backoff and stops after three attempts', async () => {
  const f = fixture();
  await f.queue.enqueue([input]);
  for (let attempt = 0; attempt < 3; attempt++) {
    first(f.jobs).status = 'failed';
    first(f.jobs).retryable = true;
    await f.queue.pump();
    expect(f.alarm).toBeGreaterThan(1000);
    f.time = f.alarm ?? 0;
    await f.queue.pump();
    expect(f.jobs[0]?.status).toBe('downloading');
  }
  first(f.jobs).status = 'failed';
  await f.queue.pump();
  expect(f.state?.entries[0]?.state).toBe('paused');
  expect(retryAt(0, 0, 0)).toBe(22500);
  expect(retryAt(2, 0, 1)).toBe(120000);
});

function first(jobs: JobView[]): JobView {
  const job = jobs[0];
  if (!job) throw new Error('Missing test job');
  return job;
}

it('leaves unauthorized or forgotten private URLs paused instead of probing them', async () => {
  const f = fixture();
  f.policy.concurrency = 1;
  await f.queue.enqueue([input, input]);
  const privateJob = f.jobs[1];
  if (!privateJob) throw new Error('Missing job');
  privateJob.urlMissing = true;
  first(f.jobs).status = 'completed';
  await f.queue.pump();
  expect(f.started).toHaveLength(1);
  expect(f.state?.entries[1]?.state).toBe('paused');
});
