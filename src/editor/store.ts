import type { PageEdit } from './types';
import { parsePageEdit } from './validate';

const DB_NAME = 'pageforge-editor-v1';

async function withDb<T>(action: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('edits'))
        req.result.createObjectStore('edits', { keyPath: 'id' });
      if (!req.result.objectStoreNames.contains('meta')) req.result.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await action(db);
  } finally {
    db.close();
  }
}

export async function listEdits(): Promise<PageEdit[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('edits', 'readonly');
        const req = tx.objectStore('edits').getAll();
        tx.oncomplete = () => {
          const valid: PageEdit[] = [];
          for (const item of req.result as unknown[]) {
            try {
              valid.push(parsePageEdit(item));
            } catch {
              /* Skip malformed legacy record without crashing manager. */
            }
          }
          resolve(valid.sort((a, b) => b.updatedAt - a.updatedAt));
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function saveEdit(edit: PageEdit): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('edits', 'readwrite');
        tx.objectStore('edits').put(edit);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function deleteEdit(id: string): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('edits', 'readwrite');
        tx.objectStore('edits').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function clearAllEdits(): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(['edits', 'meta'], 'readwrite');
        tx.objectStore('edits').clear();
        tx.objectStore('meta').clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}
