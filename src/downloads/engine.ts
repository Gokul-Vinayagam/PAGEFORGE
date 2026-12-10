import { JobControls } from './control';
import { canRetry, explain } from './errors';
import { ConnectionPool, RateLimiter } from './flow-control';
import { networkFetch } from './http';
import type { Fetcher } from './http';
import { jobId, parseAdd, parseLimits, safeFilename } from './input';
import { runJob } from './run-job';
import { MAX_JOBS, receivedBytes } from './types';
import type {
  DownloadJob,
  EngineLimits,
  EngineSnapshot,
  FileSink,
  FileStore,
  JobStore,
} from './types';

interface ActiveRun {
  controller: AbortController;
  done: Promise<void>;
  stopAs: 'paused' | 'cancelled';
}
interface Meter {
  bytes: number;
  since: number;
  rate: number;
}
export class DownloadEngine {
  private controls = new JobControls();
  private pendingAdds = 0;
  private jobs = new Map<string, DownloadJob>();
  private active = new Map<string, ActiveRun>();
  private meters = new Map<string, Meter>();
  private limits: EngineLimits = { perHost: 6, bytesPerSecond: 0 };
  private pool = new ConnectionPool(6);
  private limiter = new RateLimiter(0);
  private maxChunkBytes = 0;
  private lastEvent = 0;
  constructor(
    private store: JobStore,
    private files: FileStore,
    private emit: (snapshot: EngineSnapshot) => void = () => undefined,
    private fetcher: Fetcher = networkFetch,
  ) {}
  async initialize(): Promise<void> {
    this.limits = await this.store.getLimits();
    this.pool.setLimit(this.limits.perHost);
    this.limiter.setRate(this.limits.bytesPerSecond);
    for (const job of await this.store.list()) {
      if (['probing', 'downloading', 'verifying'].includes(job.status)) {
        job.status = 'paused';
        job.message =
          'Interrupted by a worker or browser restart. Resume to validate the file before continuing.';
        await this.store.put(job);
      }
      this.jobs.set(job.id, job);
    }
    this.publish();
  }
  snapshot(): EngineSnapshot {
    return {
      limits: { ...this.limits },
      metrics: {
        activeConnections: this.pool.active,
        peakConnections: this.pool.peak,
        maxChunkBytes: this.maxChunkBytes,
      },
      jobs: [...this.jobs.values()]
        .map((job) => {
          const received = receivedBytes(job),
            meter = this.meters.get(job.id);
          const speed =
            job.status === 'downloading' && meter && performance.now() - meter.since < 2000
              ? meter.rate
              : 0;
          return {
            ...structuredClone(job),
            // A live run may have computed the hash but still be flushing/committing.
            // Handoffs must not cancel an original until execute() has fully finalized.
            status:
              this.active.has(job.id) && job.status === 'completed' ? 'verifying' : job.status,
            message:
              this.active.has(job.id) && job.status === 'completed'
                ? 'Finalizing local staging and durable state.'
                : job.message,
            received,
            speed,
            eta:
              job.source?.size !== null && job.source?.size !== undefined && speed > 0
                ? Math.max(0, job.source.size - received) / speed
                : null,
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt),
    };
  }
  private publish(): void {
    this.lastEvent = performance.now();
    this.emit(this.snapshot());
  }
  async add(raw: unknown, deferred = false): Promise<string> {
    if (this.jobs.size + this.pendingAdds >= MAX_JOBS)
      throw new Error('Remove old local records before adding more than 200 downloads.');
    const input = parseAdd(raw),
      now = Date.now();
    const job: DownloadJob = {
      ...input,
      id: crypto.randomUUID(),
      filename: input.filename ?? safeFilename(input.url),
      sha256: null,
      source: null,
      segments: [],
      status: 'paused',
      message: 'Ready to start.',
      createdAt: now,
      updatedAt: now,
    };
    this.pendingAdds++;
    try {
      await this.store.put(job);
    } finally {
      this.pendingAdds--;
    }
    this.jobs.set(job.id, job);
    if (!deferred) this.start(job);
    else this.publish();
    return job.id;
  }
  private find(id: string): DownloadJob {
    const job = this.jobs.get(jobId(id));
    if (!job) throw new Error('Download not found.');
    return job;
  }
  private start(job: DownloadJob): void {
    if (this.active.has(job.id)) throw new Error('This download is already running.');
    const run: ActiveRun = {
      controller: new AbortController(),
      done: Promise.resolve(),
      stopAs: 'paused',
    };
    job.retryable = false;
    job.status = 'probing';
    this.active.set(job.id, run);
    this.meters.set(job.id, { bytes: 0, since: performance.now(), rate: 0 });
    run.done = this.execute(job, run).finally(() => {
      this.active.delete(job.id);
      this.meters.delete(job.id);
      this.publish();
    });
    // execute catches and publishes failures; no abandoned rejection is allowed.
    void run.done.catch(() => undefined);
  }
  private async execute(job: DownloadJob, run: ActiveRun): Promise<void> {
    let sink: FileSink | undefined;
    try {
      if (job.urlMissing)
        throw new Error('The private URL session ended. Remove this record and add the URL again.');
      sink = await this.files.open(job.id);
      await runJob({
        job,
        sink,
        store: this.store,
        pool: this.pool,
        limiter: this.limiter,
        fetcher: async (url, init) => {
          const response = await this.fetcher(url, {
            ...init,
            credentials: job.useCookies ? 'include' : 'omit',
          });
          if (
            job.expectedMime &&
            response.ok &&
            response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !==
              job.expectedMime.toLowerCase()
          ) {
            await response.body?.cancel();
            throw new Error(
              'Response type differs from the original download. Browser fallback retained.',
            );
          }
          return response;
        },
        signal: run.controller.signal,
        changed: () => this.publish(),
        observeChunk: (size) => {
          this.maxChunkBytes = Math.max(this.maxChunkBytes, size);
        },
        progress: (bytes) => {
          const meter = this.meters.get(job.id);
          if (meter) {
            meter.bytes += bytes;
            const elapsed = performance.now() - meter.since;
            if (elapsed >= 250) {
              meter.rate = (meter.bytes / elapsed) * 1000;
              meter.bytes = 0;
              meter.since = performance.now();
            }
          }
          if (performance.now() - this.lastEvent >= 250) this.publish();
        },
      });
    } catch (error) {
      job.retryable = canRetry(error);
      job.status = run.controller.signal.aborted ? run.stopAs : 'failed';
      job.message = run.controller.signal.aborted
        ? run.stopAs === 'cancelled'
          ? 'Transfer stopped. Removing local staging bytes.'
          : 'Paused. Progress saved; resume will validate the source.'
        : explain(error);
    } finally {
      try {
        try {
          await sink?.flush();
        } finally {
          await sink?.close();
        }
      } catch (error) {
        // Never commit offsets whose final flush failed. A resume must restart cleanly.
        job.source = null;
        job.segments = [];
        job.sha256 = null;
        job.status = 'failed';
        job.message = `Could not finalize local staging; stored ranges invalidated: ${explain(error)}`;
      }
      job.updatedAt = Date.now();
      try {
        await this.store.put(job);
      } catch (error) {
        job.status = 'failed';
        job.message = `Could not persist download state: ${explain(error)}`;
      }
    }
  }
  async resume(id: string): Promise<void> {
    await this.controls.run(id, async () => {
      const job = this.find(id);
      if (!['paused', 'failed'].includes(job.status))
        throw new Error('Only paused or failed downloads can be resumed.');
      this.start(job);
    });
  }
  async pause(id: string): Promise<void> {
    await this.controls.run(id, async () => {
      this.find(id);
      const run = this.active.get(id);
      if (!run) return;
      run.stopAs = 'paused';
      run.controller.abort(new DOMException('Paused', 'AbortError'));
      await run.done;
    });
  }
  async cancel(id: string): Promise<void> {
    await this.controls.run(id, async () => {
      const job = this.find(id),
        run = this.active.get(id);
      if (run) {
        run.stopAs = 'cancelled';
        run.controller.abort(new DOMException('Cancelled', 'AbortError'));
        await run.done;
      }
      await this.files.remove(id);
      job.status = 'cancelled';
      job.message = 'Cancelled. Local staging bytes removed.';
      await this.store.put(job);
      this.publish();
    });
  }
  async remove(id: string): Promise<void> {
    await this.controls.run(id, async () => {
      this.find(id);
      if (this.active.has(id))
        throw new Error('Pause or cancel the download before removing its local record.');
      await this.files.remove(id);
      await this.store.delete(id);
      this.jobs.delete(id);
      this.publish();
    });
  }
  async setLimits(raw: unknown): Promise<void> {
    const limits = parseLimits(raw);
    await this.store.setLimits(limits);
    this.limits = limits;
    this.pool.setLimit(limits.perHost);
    this.limiter.setRate(limits.bytesPerSecond);
    this.publish();
  }
  async shutdown(): Promise<void> {
    await Promise.all([...this.active.keys()].map((id) => this.pause(id)));
  }
  async settled(id: string): Promise<void> {
    await this.active.get(id)?.done;
  }
}
