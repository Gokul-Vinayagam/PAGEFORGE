import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { Checkpoint } from '../../src/downloads/checkpoint';
import { IndexedDbStore } from '../../src/downloads/storage/indexed-db';
import type { DownloadJob, FileSink } from '../../src/downloads/types';
import { parseAdd, parseLimits, hostPattern, safeFilename } from '../../src/downloads/input';
const job: DownloadJob = {
  id: crypto.randomUUID(),
  url: 'https://example.test/a',
  connections: 1,
  checksum: false,
  expectedSha256: null,
  filename: 'a',
  sha256: null,
  status: 'downloading',
  createdAt: 1,
  updatedAt: 1,
  source: { size: 100, ranges: true, etag: '"a"', lastModified: null, validator: '"a"' },
  segments: [{ index: 0, start: 0, end: 99, received: 10, retries: 0 }],
  message: '',
};
describe('durability and input boundaries', () => {
  it('snapshots progress before flushing and waits for flush before committing', async () => {
    const store = new IndexedDbStore(crypto.randomUUID());
    const copy = structuredClone(job);
    let resolveFlush: () => void = () => undefined;
    let started: () => void = () => undefined;
    const flushing = new Promise<void>((resolve) => {
      started = resolve;
    });
    const sink = {
      flush: async () => {
        started();
        await new Promise<void>((resolve) => {
          resolveFlush = resolve;
        });
      },
    } as FileSink;
    const checkpoint = new Checkpoint(copy, sink, store);
    const saving = checkpoint.save(true);
    await flushing;
    expect(await store.list()).toEqual([]);
    if (copy.segments[0]) copy.segments[0].received = 20;
    resolveFlush();
    await saving;
    expect((await store.list())[0]?.segments[0]?.received).toBe(10);
    await store.close();
  });
  it('restores limits and records using a new IDB connection', async () => {
    const name = crypto.randomUUID(),
      first = new IndexedDbStore(name);
    await first.put(job);
    await first.setLimits({ perHost: 2, bytesPerSecond: 65536 });
    await first.close();
    const second = new IndexedDbStore(name);
    expect(await second.getLimits()).toEqual({ perHost: 2, bytesPerSecond: 65536 });
    expect((await second.list())[0]?.id).toBe(job.id);
    await second.delete(job.id);
    expect(await second.list()).toEqual([]);
    await second.close();
  });
  it('rejects credential URLs and invalid options, and sanitizes filenames', () => {
    for (const url of ['javascript:alert(1)', 'file:///tmp/a', 'https://user:pass@example.test/a'])
      expect(() =>
        parseAdd({ url, connections: 4, checksum: false, expectedSha256: null }),
      ).toThrow();
    expect(hostPattern('https://example.test:8443/path')).toBe('https://example.test/*');
    expect(safeFilename('https://example.test/CON.txt')).toBe('download-CON.txt');
    expect(safeFilename('https://example.test/a%2Fb%00.txt')).toBe('a_b_.txt');
    expect(() => parseLimits({ perHost: 17, bytesPerSecond: 0 })).toThrow();
  });
});
