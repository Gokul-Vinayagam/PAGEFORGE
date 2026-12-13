import type { PowerToolsDnrPrefs, TabSession, UaOverrideRule } from './types';

const DB_NAME = 'pageforge-powertools-v1';

async function withDb<T>(action: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('sessions'))
        req.result.createObjectStore('sessions', { keyPath: 'id' });
      if (!req.result.objectStoreNames.contains('ua'))
        req.result.createObjectStore('ua', { keyPath: 'id' });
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

export async function listTabSessions(): Promise<TabSession[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('sessions', 'readonly');
        const req = tx.objectStore('sessions').getAll();
        tx.oncomplete = () =>
          resolve(((req.result as TabSession[]) ?? []).sort((a, b) => b.createdAt - a.createdAt));
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function saveTabSession(session: TabSession): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').put(session);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function deleteTabSession(id: string): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function listUaRules(): Promise<UaOverrideRule[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('ua', 'readonly');
        const req = tx.objectStore('ua').getAll();
        tx.oncomplete = () => resolve((req.result as UaOverrideRule[]) ?? []);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function saveUaRule(rule: UaOverrideRule): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('ua', 'readwrite');
        tx.objectStore('ua').put(rule);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function deleteUaRule(id: string): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('ua', 'readwrite');
        tx.objectStore('ua').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function readDnrPrefs(): Promise<PowerToolsDnrPrefs> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readonly');
        const req = tx.objectStore('meta').get('dnrPrefs');
        tx.oncomplete = () => {
          const val = req.result as Partial<PowerToolsDnrPrefs> | undefined;
          resolve({
            stripTrackingParams: Boolean(val?.stripTrackingParams),
            upgradeHttps: Boolean(val?.upgradeHttps),
          });
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function writeDnrPrefs(prefs: PowerToolsDnrPrefs): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readwrite');
        tx.objectStore('meta').put(prefs, 'dnrPrefs');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function readVideoSpeedMap(): Promise<Record<string, number>> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readonly');
        const req = tx.objectStore('meta').get('videoSpeeds');
        tx.oncomplete = () => {
          const val = req.result as Record<string, number> | undefined;
          resolve(val && typeof val === 'object' ? val : {});
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function saveVideoSpeedForHost(host: string, speed: number): Promise<void> {
  const existing = await readVideoSpeedMap();
  existing[host] = Math.min(16, Math.max(0.1, speed));
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('meta', 'readwrite');
        tx.objectStore('meta').put(existing, 'videoSpeeds');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}
