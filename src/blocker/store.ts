import { defaults, parseConfig } from './config';
import type { BlockerConfig } from './types';
/** Separate database: blocker reset and upgrades cannot delete download state or staging. */
export async function storeConfig(config?: BlockerConfig): Promise<BlockerConfig> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('pageforge-blocker-v1', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('config');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('config', config ? 'readwrite' : 'readonly');
      const r = config
        ? tx.objectStore('config').put(config, 'current')
        : tx.objectStore('config').get('current');
      tx.oncomplete = () => {
        try {
          resolve(config ?? (r.result === undefined ? defaults() : parseConfig(r.result)));
        } catch (e) {
          reject(e);
        }
      };
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
