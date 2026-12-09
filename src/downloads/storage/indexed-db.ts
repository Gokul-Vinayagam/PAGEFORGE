import { parseLimits } from '../input';
import type { DownloadJob, EngineLimits, JobStore } from '../types';
import { validateStoredJob } from './validate';

export class IndexedDbStore implements JobStore {
  private readonly database: Promise<IDBDatabase>;
  constructor(name = 'pageforge-downloads-v1') {
    this.database = new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('jobs', { keyPath: 'id' });
        request.result.createObjectStore('settings');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () =>
        reject(new Error('Close other PageForge pages to upgrade local download storage.'));
    });
  }
  private async transaction<T>(
    name: string,
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await this.database;
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(name, mode, { durability: 'strict' });
      const request = action(transaction.objectStore(name));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Download storage transaction aborted.'));
      transaction.onerror = () => reject(transaction.error ?? request.error);
    });
  }
  async list(): Promise<DownloadJob[]> {
    const records: unknown[] = await this.transaction('jobs', 'readonly', (store) =>
      store.getAll(),
    );
    return records.map(validateStoredJob);
  }
  async put(job: DownloadJob): Promise<void> {
    await this.transaction('jobs', 'readwrite', (store) =>
      store.put(
        job.sessionOnly
          ? {
              ...job,
              url: new URL(job.url).origin + '/',
              urlMissing: true,
              source: job.source
                ? { ...job.source, etag: null, lastModified: null, validator: null, ranges: false }
                : null,
            }
          : job,
      ),
    );
  }
  async delete(id: string): Promise<void> {
    await this.transaction('jobs', 'readwrite', (store) => store.delete(id));
    await this.transaction('settings', 'readwrite', (store) => store.delete('output:' + id));
  }
  async getLimits(): Promise<EngineLimits> {
    const value: unknown = await this.transaction('settings', 'readonly', (store) =>
      store.get('limits'),
    );
    return value === undefined ? { perHost: 6, bytesPerSecond: 0 } : parseLimits(value);
  }
  async setLimits(limits: EngineLimits): Promise<void> {
    await this.transaction('settings', 'readwrite', (store) => store.put(limits, 'limits'));
  }
  async getRecord<T>(key: string): Promise<T | undefined> {
    return this.transaction('settings', 'readonly', (store) => store.get(key)) as Promise<
      T | undefined
    >;
  }
  async setRecord(key: string, value: unknown): Promise<void> {
    await this.transaction('settings', 'readwrite', (store) => store.put(value, key));
  }
  async close(): Promise<void> {
    (await this.database).close();
  }
}
