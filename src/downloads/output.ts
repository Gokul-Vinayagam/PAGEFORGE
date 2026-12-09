import { IndexedDbStore } from './storage/indexed-db';
export async function rememberOutput(id: string, downloadId: number): Promise<void> {
  const store = new IndexedDbStore();
  try {
    await store.setRecord('output:' + id, downloadId);
  } finally {
    await store.close();
  }
}
export async function browserOutput(id: string): Promise<number | null> {
  const store = new IndexedDbStore();
  try {
    const value = await store.getRecord<unknown>('output:' + id);
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
  } finally {
    await store.close();
  }
}
