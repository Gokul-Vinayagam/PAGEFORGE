import type { OneClickConfig } from '../oneclick/types';
import type { CssSnippetRecord, UserScriptRecord } from './types';

const DB_NAME = 'pageforge-scripts-v1';

async function withDb<T>(action: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('scripts'))
        req.result.createObjectStore('scripts', { keyPath: 'id' });
      if (!req.result.objectStoreNames.contains('styles'))
        req.result.createObjectStore('styles', { keyPath: 'id' });
      if (!req.result.objectStoreNames.contains('oneclick'))
        req.result.createObjectStore('oneclick');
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

export async function listUserScripts(): Promise<UserScriptRecord[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('scripts', 'readonly');
        const req = tx.objectStore('scripts').getAll();
        tx.oncomplete = () =>
          resolve((req.result as UserScriptRecord[]).sort((a, b) => b.updatedAt - a.updatedAt));
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function saveUserScript(record: UserScriptRecord): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('scripts', 'readwrite');
        tx.objectStore('scripts').put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function deleteUserScript(id: string): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('scripts', 'readwrite');
        tx.objectStore('scripts').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function listCssSnippets(): Promise<CssSnippetRecord[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('styles', 'readonly');
        const req = tx.objectStore('styles').getAll();
        tx.oncomplete = () =>
          resolve((req.result as CssSnippetRecord[]).sort((a, b) => b.updatedAt - a.updatedAt));
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function saveCssSnippet(record: CssSnippetRecord): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('styles', 'readwrite');
        tx.objectStore('styles').put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function deleteCssSnippet(id: string): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('styles', 'readwrite');
        tx.objectStore('styles').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function getOneClickPreset(host: string): Promise<OneClickConfig | undefined> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('oneclick', 'readonly');
        const req = tx.objectStore('oneclick').get(host);
        tx.oncomplete = () => resolve(req.result as OneClickConfig | undefined);
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function saveOneClickPreset(
  host: string,
  config: OneClickConfig | null,
): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('oneclick', 'readwrite');
        if (config === null) tx.objectStore('oneclick').delete(host);
        else tx.objectStore('oneclick').put(config, host);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export async function listOneClickHosts(): Promise<string[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('oneclick', 'readonly');
        const req = tx.objectStore('oneclick').getAllKeys();
        tx.oncomplete = () => resolve((req.result as IDBValidKey[]).map(String));
        tx.onerror = () => reject(tx.error);
      }),
  );
}
