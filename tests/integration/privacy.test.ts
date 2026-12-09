import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { IndexedDbStore } from '../../src/downloads/storage/indexed-db';
import type { DownloadJob } from '../../src/downloads/types';
import { parseAdd } from '../../src/downloads/input';
import { category } from '../../src/integration/category';
it('redacts full session-only URL before IndexedDB writes and disables replay after reload', async () => {
  const store = new IndexedDbStore(crypto.randomUUID());
  const job: DownloadJob = {
    id: crypto.randomUUID(),
    url: 'https://files.test/private-token/path?token=secret',
    filename: 'file.zip',
    sessionOnly: true,
    useCookies: true,
    connections: 1,
    checksum: false,
    expectedSha256: null,
    sha256: null,
    source: { size: 0, ranges: true, etag: '"secret"', lastModified: null, validator: '"secret"' },
    segments: [],
    status: 'paused',
    message: 'paused',
    createdAt: 1,
    updatedAt: 1,
  };
  await store.put(job);
  const stored = (await store.list())[0];
  expect(JSON.stringify(stored)).not.toContain('secret');
  expect(JSON.stringify(stored)).not.toContain('private-token');
  expect(stored).toMatchObject({ url: 'https://files.test/', urlMissing: true });
  expect(job.url).toContain('secret');
  await store.close();
});
it('requires cookie-assisted requests to be session-only', () => {
  expect(() =>
    parseAdd({
      url: 'https://files.test/a',
      connections: 1,
      checksum: false,
      expectedSha256: null,
      useCookies: true,
      sessionOnly: false,
    }),
  ).toThrow('session-only');
});
it('categorizes filenames without requests or URL inspection', () => {
  expect(category('film.MP4')).toBe('video');
  expect(category('song.flac')).toBe('audio');
  expect(category('notes.pdf')).toBe('docs');
  expect(category('setup.exe')).toBe('programs');
  expect(category('data.zip')).toBe('archives');
});

it('validates queue records before using their restart policy', async () => {
  const { parseQueueState } = await import('../../src/integration/queue-state');
  expect(() => parseQueueState({ running: 'yes', entries: [] })).toThrow();
  expect(() =>
    parseQueueState({
      running: true,
      entries: [{ id: 'x', state: 'active', attempts: 99, nextAt: 0 }],
    }),
  ).toThrow();
});
