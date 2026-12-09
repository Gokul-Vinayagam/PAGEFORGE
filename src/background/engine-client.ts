import { IndexedDbStore } from '../downloads/storage/indexed-db';
import { sendEngine } from './downloads';
import type { EngineCommand, EngineResult } from '../downloads/transport/protocol';
export async function engine(command: EngineCommand): Promise<EngineResult> {
  const reply = await sendEngine(command);
  if (!reply.ok) throw new Error(reply.error);
  return reply.result;
}
export async function withStore<T>(action: (store: IndexedDbStore) => Promise<T>): Promise<T> {
  const store = new IndexedDbStore();
  try {
    return await action(store);
  } finally {
    await store.close();
  }
}
