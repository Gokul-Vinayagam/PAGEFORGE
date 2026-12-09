import type { DownloadJob, FileSink, JobStore } from './types';

/** Snapshot first, flush bytes second, commit metadata last. Never advertise unwritten bytes. */
export class Checkpoint {
  private tail: Promise<void> = Promise.resolve();
  private dirty = 0;
  private savedAt = performance.now();
  constructor(
    private job: DownloadJob,
    private sink: FileSink,
    private store: JobStore,
  ) {}
  wrote(bytes: number): void {
    this.dirty += bytes;
  }
  save(force = false): Promise<void> {
    if (!force && this.dirty < 1024 * 1024 && performance.now() - this.savedAt < 1000)
      return Promise.resolve();
    this.dirty = 0;
    this.savedAt = performance.now();
    this.tail = this.tail
      .catch(() => undefined)
      .then(async () => {
        this.job.updatedAt = Date.now();
        const snapshot = structuredClone(this.job);
        await this.sink.flush();
        await this.store.put(snapshot);
      });
    return this.tail;
  }
}
