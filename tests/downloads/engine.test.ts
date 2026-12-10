import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, stat, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DownloadEngine } from '../../src/downloads/engine';
import { IndexedDbStore } from '../../src/downloads/storage/indexed-db';
import { NodeFiles } from './node-files';
import { startRangeServer } from '../fixtures/range-server';

let fixture: Awaited<ReturnType<typeof startRangeServer>>,
  store: IndexedDbStore,
  files: NodeFiles,
  engine: DownloadEngine,
  directory: string;
beforeEach(async () => {
  fixture = await startRangeServer();
  directory = await mkdtemp(join(tmpdir(), 'pageforge-engine-'));
  store = new IndexedDbStore(crypto.randomUUID());
  files = new NodeFiles(directory);
  engine = new DownloadEngine(store, files);
  await engine.initialize();
});
afterEach(async () => {
  await engine.shutdown();
  await store.close();
  await fixture.close();
  await rm(directory, { recursive: true, force: true });
});
async function add(
  mode = 'range',
  size = 512 * 1024,
  connections = 4,
  extra = '',
): Promise<string> {
  return engine.add({
    url: `${fixture.url}/file?size=${size}&mode=${mode}&key=test${extra}`,
    connections,
    checksum: true,
    expectedSha256: null,
  });
}
function expected(size: number, version = 1): string {
  const bytes = Buffer.alloc(size);
  for (let i = 0; i < size; i++) bytes[i] = (i + version) & 255;
  return createHash('sha256').update(bytes).digest('hex');
}
async function untilProgress(id: string): Promise<void> {
  for (let i = 0; i < 300; i++) {
    const job = engine.snapshot().jobs.find((job) => job.id === id);
    if ((job?.received ?? 0) > 128 * 1024) return;
    if (job?.status === 'failed') throw new Error(job.message);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('No progress');
}
describe('real HTTP transfers with persisted maps and disk files', () => {
  it.each([
    'range',
    'ignore',
    'reject',
    'unknown',
    'head-405',
    'no-validator',
    'last-modified',
    'drop',
    'late-ignore',
  ])('downloads correct bytes with %s responses', async (mode) => {
    const id = await add(mode);
    await engine.settled(id);
    const job = engine.snapshot().jobs[0];
    expect(job?.message).not.toContain('failed');
    expect(job?.status).toBe('completed');
    expect(job?.sha256).toBe(expected(512 * 1024));
    const bytes = await readFile(files.path(id));
    expect(bytes.length).toBe(512 * 1024);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(job?.sha256);
    expect((await store.list())[0]?.status).toBe('completed');
  });
  it('finishes empty 416 and reports persistent 416 without looping forever', async () => {
    const empty = await add('range', 0);
    await engine.settled(empty);
    expect(engine.snapshot().jobs.find((j) => j.id === empty)?.sha256).toBe(expected(0));
    const failed = await add('late-416');
    await engine.settled(failed);
    expect(engine.snapshot().jobs.find((j) => j.id === failed)?.status).toBe('failed');
  });
  it('pauses, creates a fresh engine, and resumes at validated nonzero offsets', async () => {
    const id = await add('slow', 4 * 1024 * 1024);
    await untilProgress(id);
    await engine.pause(id);
    const before = engine.snapshot().jobs[0]?.received ?? 0;
    expect(before).toBeGreaterThan(0);
    engine = new DownloadEngine(store, files);
    await engine.initialize();
    await engine.resume(id);
    await engine.settled(id);
    expect(engine.snapshot().jobs[0]?.sha256).toBe(expected(4 * 1024 * 1024));
    expect(
      fixture.requests.some(
        (r) =>
          r.range?.startsWith('bytes=') &&
          r.range !== 'bytes=0-0' &&
          Number(r.range.split('=')[1]?.split('-')[0]) > 0,
      ),
    ).toBe(true);
  });
  it.each(['etag', 'eviction'])('restarts cleanly on %s changes', async (change) => {
    const id = await add('slow', 2 * 1024 * 1024);
    await untilProgress(id);
    await engine.pause(id);
    if (change === 'etag') fixture.setVersion('test', 2);
    else await truncate(files.path(id), 0);
    await engine.resume(id);
    await engine.settled(id);
    expect(engine.snapshot().jobs[0]?.sha256).toBe(
      expected(2 * 1024 * 1024, change === 'etag' ? 2 : 1),
    );
  });
  it('recovers an interrupted durable record as paused without network calls', async () => {
    const id = await add('slow', 2 * 1024 * 1024);
    await untilProgress(id);
    await engine.pause(id);
    const [saved] = await store.list();
    if (!saved) throw new Error('Missing job');
    saved.status = 'downloading';
    await store.put(saved);
    const count = fixture.requests.length;
    engine = new DownloadEngine(store, files);
    await engine.initialize();
    expect(engine.snapshot().jobs[0]?.status).toBe('paused');
    expect(fixture.requests.length).toBe(count);
  });
  it('cancels active requests and removes staging bytes', async () => {
    const id = await add('slow', 4 * 1024 * 1024);
    await untilProgress(id);
    await engine.cancel(id);
    expect(engine.snapshot().jobs[0]?.status).toBe('cancelled');
    await expect(stat(files.path(id))).rejects.toThrow();
    expect(engine.snapshot().metrics.activeConnections).toBe(0);
  });
  it('applies the per-host cap across jobs, including probes', async () => {
    await engine.setLimits({ perHost: 2, bytesPerSecond: 0 });
    const [a, b] = await Promise.all([add('slow', 1024 * 1024, 8), add('slow', 1024 * 1024, 8)]);
    await Promise.all([engine.settled(a), engine.settled(b)]);
    expect(engine.snapshot().jobs.every((j) => j.status === 'completed')).toBe(true);
    expect(engine.snapshot().metrics.peakConnections).toBeLessThanOrEqual(2);
  });
  it('refuses an incorrect SHA-256 and rejects redirects', async () => {
    const id = await engine.add({
      url: `${fixture.url}/file?size=100`,
      connections: 1,
      checksum: true,
      expectedSha256: '0'.repeat(64),
    });
    await engine.settled(id);
    expect(engine.snapshot().jobs[0]?.message).toContain('SHA-256 mismatch');
    const redirect = await engine.add({
      url: `${fixture.url}/redirect`,
      connections: 1,
      checksum: false,
      expectedSha256: null,
    });
    await engine.settled(redirect);
    expect(engine.snapshot().jobs.find((j) => j.id === redirect)?.status).toBe('failed');
  });
});

it('serializes competing pause/resume/cancel commands from multiple managers', async () => {
  const id = await add('slow', 4 * 1024 * 1024);
  await untilProgress(id);
  await Promise.all([engine.pause(id), engine.resume(id), engine.cancel(id)]);
  expect(engine.snapshot().jobs[0]?.status).toBe('cancelled');
  await expect(stat(files.path(id))).rejects.toThrow();
  expect(engine.snapshot().metrics.activeConnections).toBe(0);
});

it('limits aggregate consumed bytes across two active downloads', async () => {
  await engine.setLimits({ perHost: 4, bytesPerSecond: 128 * 1024 });
  const start = performance.now();
  const [a, b] = await Promise.all([add('range', 128 * 1024, 2), add('range', 128 * 1024, 2)]);
  await Promise.all([engine.settled(a), engine.settled(b)]);
  expect(engine.snapshot().jobs.every((job) => job.status === 'completed')).toBe(true);
  expect(performance.now() - start).toBeGreaterThanOrEqual(1800);
});

it('invalidates offsets if the disk flush fails, then safely restarts', async () => {
  let fail = true;
  engine = new DownloadEngine(store, {
    remove: (id) => files.remove(id),
    open: async (id) => {
      const sink = await files.open(id);
      let wrote = false;
      return {
        ...sink,
        write: async (data, offset) => {
          await sink.write(data, offset);
          wrote = true;
        },
        flush: async () => {
          if (fail && wrote) throw new Error('Simulated flush failure');
          await sink.flush();
        },
      };
    },
  });
  await engine.initialize();
  const id = await add('range', 1024 * 1024);
  await engine.settled(id);
  const saved = (await store.list())[0];
  expect(saved?.status).toBe('failed');
  expect(saved?.source).toBeNull();
  expect(saved?.segments).toEqual([]);
  fail = false;
  await engine.resume(id);
  await engine.settled(id);
  expect(engine.snapshot().jobs[0]?.sha256).toBe(expected(1024 * 1024));
});

it.each(['commit', 'close', 'failed-commit'])(
  'never exposes completion to interception before final %s succeeds',
  async (boundary) => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let reached = (): void => undefined;
    const arrived = new Promise<void>((resolve) => {
      reached = resolve;
    });
    const put = store.put.bind(store);
    if (boundary !== 'close')
      store.put = async (job) => {
        if (job.status === 'completed') {
          reached();
          await gate;
          if (boundary === 'failed-commit') throw new Error('Simulated completion commit failure');
        }
        await put(job);
      };
    engine = new DownloadEngine(
      store,
      boundary === 'close'
        ? {
            remove: (id) => files.remove(id),
            open: async (id) => {
              const sink = await files.open(id);
              return {
                ...sink,
                close: async () => {
                  reached();
                  await gate;
                  await sink.close();
                },
              };
            },
          }
        : files,
    );
    await engine.initialize();
    const id = await add('range', 1024);
    await arrived;
    try {
      expect(engine.snapshot().jobs[0]?.status).not.toBe('completed');
      expect(engine.snapshot().jobs[0]?.message).toBe(
        'Finalizing local staging and durable state.',
      );
    } finally {
      release();
    }
    await engine.settled(id);
    expect(engine.snapshot().jobs[0]?.status).toBe(
      boundary === 'failed-commit' ? 'failed' : 'completed',
    );
  },
);
