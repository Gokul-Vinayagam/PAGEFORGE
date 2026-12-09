import type { EngineCommand, EngineResult, WorkerMessage } from './protocol';
import type { EngineSnapshot } from '../types';

interface Pending {
  resolve: (value: EngineResult) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}
export class EngineWorkerClient {
  private worker = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });
  private pending = new Map<string, Pending>();
  private ready: Promise<void>;
  private stopped = false;
  constructor(onSnapshot: (snapshot: EngineSnapshot) => void) {
    this.ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(
            'Download worker did not initialize. Reload the manager or restart the browser.',
          ),
        );
        this.close();
      }, 15000);
      this.worker.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
        const message = event.data;
        if (message.kind === 'ready') {
          clearTimeout(timer);
          resolve();
        } else if (message.kind === 'fatal') {
          clearTimeout(timer);
          reject(new Error(message.error));
          this.close();
        } else if (message.kind === 'snapshot') onSnapshot(message.snapshot);
        else if (message.kind === 'reply') {
          const pending = this.pending.get(message.requestId);
          if (!pending) return;
          this.pending.delete(message.requestId);
          clearTimeout(pending.timer);
          if (message.reply.ok) pending.resolve(message.reply.result);
          else pending.reject(new Error(message.reply.error));
        }
      });
      this.worker.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('Download worker stopped. Reload the manager to recover persisted jobs.'));
        this.close();
      });
    });
    void this.ready.catch(() => undefined);
  }
  async call(command: EngineCommand): Promise<EngineResult> {
    await this.ready;
    if (this.stopped)
      throw new Error('Download worker is unavailable. Reload the engine to recover.');
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(
          new Error(
            'The engine did not respond within 30 seconds. Refresh its status before retrying the action.',
          ),
        );
      }, 30000);
      this.pending.set(requestId, { resolve, reject, timer });
      this.worker.postMessage({ requestId, command });
    });
  }
  close(): void {
    this.stopped = true;
    this.worker.terminate();
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Worker stopped; persisted downloads can be recovered.'));
    }
    this.pending.clear();
  }
  get closed(): boolean {
    return this.stopped;
  }
}
