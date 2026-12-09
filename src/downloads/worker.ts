import { DownloadEngine } from './engine';
import { explain } from './errors';
import { IndexedDbStore } from './storage/indexed-db';
import { OpfsStore } from './storage/opfs';
import { dispatch } from './transport/dispatch';
import type { WorkerMessage } from './transport/protocol';

const send = (message: WorkerMessage): void => {
  postMessage(message);
};
let resolveReady: (engine: DownloadEngine) => void;
let rejectReady: (error: unknown) => void;
const ready = new Promise<DownloadEngine>((resolve, reject) => {
  resolveReady = resolve;
  rejectReady = reject;
});
// Consume startup failures even if no command has arrived yet.
void ready.catch(() => undefined);
void navigator.locks
  .request('pageforge-download-engine-v1', { ifAvailable: true }, async (lock) => {
    if (!lock)
      throw new Error(
        'Another download engine owns local staging. Close duplicate engine contexts and retry.',
      );
    const engine = new DownloadEngine(new IndexedDbStore(), new OpfsStore(), (snapshot) =>
      send({ kind: 'snapshot', snapshot }),
    );
    await engine.initialize();
    resolveReady(engine);
    send({ kind: 'ready' });
    // The worker owns the Web Lock until its document/worker terminates; no service-worker keepalive.
    await new Promise<void>(() => undefined);
  })
  .catch((error: unknown) => {
    rejectReady(error);
    send({ kind: 'fatal', error: explain(error) });
  });
self.addEventListener('message', (event: MessageEvent<{ requestId: string; command: unknown }>) => {
  const { requestId, command } = event.data;
  void ready
    .then((engine) => dispatch(engine, command))
    .then(
      (result) => send({ kind: 'reply', requestId, reply: { ok: true, result } }),
      (error: unknown) =>
        send({ kind: 'reply', requestId, reply: { ok: false, error: explain(error) } }),
    );
});
