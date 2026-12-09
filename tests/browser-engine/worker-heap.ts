import type { CDPSession, Page } from '@playwright/test';

interface HeapUsage {
  usedSize: number;
  totalSize: number;
  backingStorageSize?: number;
  embedderHeapUsedSize?: number;
}
/** Measure the actual dedicated worker, including ArrayBuffer backing storage when CDP exposes it. */
export class WorkerHeapProbe {
  private sessions = new Set<string>();
  private pending = new Map<
    number,
    {
      resolve: (usage: HeapUsage) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private nextId = 0;
  private constructor(private cdp: CDPSession) {
    cdp.on(
      'Target.attachedToTarget',
      (event: { sessionId: string; targetInfo: { type: string } }) => {
        if (event.targetInfo.type === 'worker') this.sessions.add(event.sessionId);
      },
    );
    cdp.on('Target.detachedFromTarget', (event: { sessionId: string }) =>
      this.sessions.delete(event.sessionId),
    );
    cdp.on('Target.receivedMessageFromTarget', (event: { message: string }) => {
      const message = JSON.parse(event.message) as {
        id?: number;
        result?: HeapUsage;
        error?: { message: string };
      };
      if (message.id === undefined) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      if (message.error || !message.result)
        pending.reject(new Error(message.error?.message ?? 'No heap measurement'));
      else pending.resolve(message.result);
    });
  }
  static async open(page: Page): Promise<WorkerHeapProbe> {
    const probe = new WorkerHeapProbe(await page.context().newCDPSession(page));
    await probe.cdp.send('Target.setAutoAttach', {
      autoAttach: true,
      waitForDebuggerOnStart: false,
      flatten: false,
    });
    return probe;
  }
  async sample(): Promise<number> {
    if (!this.sessions.size)
      throw new Error('No worker CDP target available for memory measurement.');
    const values = await Promise.all(
      [...this.sessions].map(
        (sessionId) =>
          new Promise<HeapUsage>((resolve, reject) => {
            const id = ++this.nextId;
            const timer = setTimeout(() => {
              this.pending.delete(id);
              reject(new Error('Worker heap measurement timed out.'));
            }, 5000);
            this.pending.set(id, { resolve, reject, timer });
            void this.cdp
              .send('Target.sendMessageToTarget', {
                sessionId,
                message: JSON.stringify({ id, method: 'Runtime.getHeapUsage' }),
              })
              .catch((error: unknown) => {
                clearTimeout(timer);
                this.pending.delete(id);
                reject(error instanceof Error ? error : new Error('CDP failed'));
              });
          }),
      ),
    );
    return values.reduce(
      (total, usage) => total + usage.usedSize + (usage.backingStorageSize ?? 0),
      0,
    );
  }
  async close(): Promise<void> {
    await this.cdp.detach();
  }
}
