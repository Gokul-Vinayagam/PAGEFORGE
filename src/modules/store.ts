import { defaultSiteModules } from './types';
import type { SiteId, SiteModuleConfig, SiteModuleHealth } from './types';

const DB_NAME = 'pageforge-modules-v1';

async function withDb<T>(action: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('modules'))
        req.result.createObjectStore('modules', { keyPath: 'id' });
      if (!req.result.objectStoreNames.contains('health'))
        req.result.createObjectStore('health', { keyPath: 'id' });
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

export async function listSiteModules(): Promise<SiteModuleConfig[]> {
  const defaults = defaultSiteModules();
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('modules', 'readonly');
        const req = tx.objectStore('modules').getAll();
        tx.oncomplete = () => {
          const saved = new Map<SiteId, SiteModuleConfig>();
          for (const raw of req.result as Partial<SiteModuleConfig>[]) {
            if (raw && typeof raw.id === 'string')
              saved.set(raw.id as SiteId, raw as SiteModuleConfig);
          }
          resolve(
            defaults.map((def) => {
              const existing = saved.get(def.id);
              return existing
                ? {
                    ...def,
                    enabled: Boolean(existing.enabled),
                    autoSkip: existing.autoSkip ?? def.autoSkip,
                    muteAds: existing.muteAds ?? def.muteAds,
                    hidePromos: existing.hidePromos ?? def.hidePromos,
                    preferredSpeed:
                      typeof existing.preferredSpeed === 'number' &&
                      existing.preferredSpeed >= 0.1 &&
                      existing.preferredSpeed <= 16
                        ? existing.preferredSpeed
                        : def.preferredSpeed,
                  }
                : def;
            }),
          );
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function saveSiteModule(config: SiteModuleConfig): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('modules', 'readwrite');
        tx.objectStore('modules').put(config);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function listModuleHealth(): Promise<SiteModuleHealth[]> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('health', 'readonly');
        const req = tx.objectStore('health').getAll();
        tx.oncomplete = () => resolve((req.result as SiteModuleHealth[]) ?? []);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function saveModuleHealth(health: SiteModuleHealth): Promise<void> {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('health', 'readwrite');
        tx.objectStore('health').put(health);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}
