import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import type { EngineCommand } from '../../src/downloads/transport/protocol';
import { processTreeRss } from './rss';
import { WorkerHeapProbe } from './worker-heap';

const call = (page: Page, command: EngineCommand) =>
  page.evaluate((value) => window.pageforgeFixture.call(value), command);
async function add(
  page: Page,
  mode: string,
  size: number,
  key = crypto.randomUUID(),
  connections = 4,
): Promise<string> {
  const result = await call(page, {
    type: 'add',
    input: {
      url: `http://127.0.0.1:4180/file?size=${size}&mode=${mode}&key=${key}`,
      connections,
      checksum: true,
      expectedSha256: null,
    },
  });
  if (!result.id) throw new Error('No download ID');
  return result.id;
}
async function complete(page: Page, id: string): Promise<void> {
  await expect
    .poll(
      async () =>
        (await call(page, { type: 'list' })).snapshot.jobs.find((job) => job.id === id)?.status,
      { timeout: 110000 },
    )
    .toBe('completed');
}
function digest(size: number, version = 1): string {
  const block = Buffer.alloc(65536);
  for (let i = 0; i < block.length; i++) block[i] = (i + version) & 255;
  const hash = createHash('sha256');
  for (let offset = 0; offset < size; offset += block.length)
    hash.update(block.subarray(0, Math.min(block.length, size - offset)));
  return hash.digest('hex');
}
test.beforeEach(async ({ page }) => {
  await page.goto('/tests/fixtures/engine.html');
  await page.waitForFunction(() => Boolean(window.pageforgeFixture));
  await call(page, { type: 'list' });
});

test('real worker, IndexedDB and OPFS handle range/fallback/retry modes', async ({ page }) => {
  for (const mode of [
    'range',
    'ignore',
    'unknown',
    'reject',
    'drop',
    'last-modified',
    'late-ignore',
  ]) {
    const id = await add(page, mode, 1024 * 1024);
    await complete(page, id);
    const job = (await call(page, { type: 'list' })).snapshot.jobs.find((job) => job.id === id);
    expect(job?.sha256).toBe(digest(1024 * 1024));
    expect(await page.evaluate((value) => window.pageforgeFixture.prefix(value), id)).toEqual(
      Array.from({ length: 256 }, (_, i) => (i + 1) & 255),
    );
    await call(page, { type: 'remove', id });
  }
});

test('abrupt worker termination recovers durable progress and validates changed ETags', async ({
  page,
  request,
}) => {
  const key = crypto.randomUUID(),
    size = 16 * 1024 * 1024;
  const id = await add(page, 'slow', size, key);
  await expect
    .poll(async () => (await call(page, { type: 'list' })).snapshot.jobs[0]?.received ?? 0)
    .toBeGreaterThan(2 * 1024 * 1024);
  await page.evaluate(() => window.pageforgeFixture.crash());
  const recovered = (await call(page, { type: 'list' })).snapshot.jobs[0];
  expect(recovered?.status).toBe('paused');
  expect(recovered?.received).toBeGreaterThan(0);
  await call(page, { type: 'resume', id });
  await complete(page, id);
  expect((await call(page, { type: 'list' })).snapshot.jobs[0]?.sha256).toBe(digest(size));
  await call(page, { type: 'remove', id });
  const changed = await add(page, 'slow', size, key);
  await expect
    .poll(async () => (await call(page, { type: 'list' })).snapshot.jobs[0]?.received ?? 0)
    .toBeGreaterThan(1024 * 1024);
  await call(page, { type: 'pause', id: changed });
  await request.get(`http://127.0.0.1:4180/control?key=${key}&version=2`);
  await call(page, { type: 'resume', id: changed });
  await complete(page, changed);
  expect((await call(page, { type: 'list' })).snapshot.jobs[0]?.sha256).toBe(digest(size, 2));
});

test('500 MiB transfer and SHA-256 remain bounded in memory', async ({ page }) => {
  test.setTimeout(180000);
  const size = 500 * 1024 * 1024;
  const baseline = process.platform === 'linux' ? await processTreeRss() : null;
  let peak = baseline ?? 0,
    sampling = true;
  const heap = await WorkerHeapProbe.open(page);
  const heapBaseline = await heap.sample();
  let heapPeak = heapBaseline;
  let sampleError: unknown;
  const sampler = (async () => {
    while (sampling) {
      if (baseline !== null) peak = Math.max(peak, (await processTreeRss()) ?? 0);
      try {
        heapPeak = Math.max(heapPeak, await heap.sample());
      } catch (error) {
        sampleError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  })();
  const start = performance.now();
  try {
    const id = await add(page, 'range', size, crypto.randomUUID(), 8);
    await complete(page, id);
    const snapshot = (await call(page, { type: 'list' })).snapshot,
      job = snapshot.jobs[0];
    expect(job?.received).toBe(size);
    expect(job?.sha256).toBe(digest(size));
    expect(snapshot.metrics.maxChunkBytes).toBeLessThanOrEqual(1024 * 1024);
    const result = {
      sizeBytes: size,
      seconds: Number(((performance.now() - start) / 1000).toFixed(3)),
      baselineRss: baseline,
      peakRss: baseline === null ? null : peak,
      rssGrowth: baseline === null ? null : peak - baseline,
      limitRssGrowth: 256 * 1024 * 1024,
      workerHeapBaseline: heapBaseline,
      workerHeapPeak: heapPeak,
      workerHeapGrowth: heapPeak - heapBaseline,
      limitWorkerHeapGrowth: 64 * 1024 * 1024,
      maxNetworkChunk: snapshot.metrics.maxChunkBytes,
      sha256: job?.sha256,
      note: 'Real worker + OPFS + IDB. CDP samples dedicated-worker used JS heap plus ArrayBuffer backing storage every 100ms. RSS is null when process-tree counters are unavailable; it is not treated as a measured zero. Not a claim about total browser memory.',
    };
    await mkdir('artifacts', { recursive: true });
    await writeFile('artifacts/memory-browser.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    expect(sampleError).toBeUndefined();
    expect(heapPeak).toBeGreaterThan(0);
    expect(heapPeak - heapBaseline).toBeLessThan(result.limitWorkerHeapGrowth);
    if (baseline !== null) expect(peak - baseline).toBeLessThan(result.limitRssGrowth);
    await call(page, { type: 'remove', id });
  } finally {
    sampling = false;
    await sampler;
    await heap.close();
  }
});

test('cookie mode is session-only and a login-page response fails intercepted MIME checks', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: 'pageforge_fixture', value: 'allowed', url: 'http://127.0.0.1:4180' },
  ]);
  const result = await call(page, {
    type: 'add',
    input: {
      url: 'http://127.0.0.1:4180/downloads/protected.zip',
      connections: 2,
      checksum: false,
      expectedSha256: null,
      sessionOnly: true,
      useCookies: true,
    },
  });
  if (!result.id) throw new Error('Missing ID');
  await complete(page, result.id);
  await call(page, { type: 'remove', id: result.id });
  const failure = await call(page, {
    type: 'add',
    input: {
      url: 'http://127.0.0.1:4180/downloads/login.zip',
      connections: 2,
      checksum: false,
      expectedSha256: null,
      sessionOnly: true,
      expectedMime: 'application/zip',
    },
  });
  await expect
    .poll(
      async () =>
        (await call(page, { type: 'list' })).snapshot.jobs.find((job) => job.id === failure.id)
          ?.status,
    )
    .toBe('failed');
  await page.evaluate(() => window.pageforgeFixture.crash());
  const restored = (await call(page, { type: 'list' })).snapshot.jobs.find(
    (job) => job.id === failure.id,
  );
  expect(restored?.urlMissing).toBe(true);
  expect(restored?.url).toBe('http://127.0.0.1:4180/');
});

test('durable queue limits real worker jobs and recovers paused after worker loss', async ({
  page,
}) => {
  const inputs = Array.from({ length: 4 }, (_, i) => ({
    url: `http://127.0.0.1:4180/file?size=8388608&mode=slow&delay=30&key=queue-${i}`,
    connections: 2,
    checksum: false,
    expectedSha256: null,
  }));
  const state = await page.evaluate(
    (values) => window.pageforgeFixture.queue('add', values),
    inputs,
  );
  expect(state.entries.filter((entry) => entry.state === 'active')).toHaveLength(2);
  expect(state.entries.filter((entry) => entry.state === 'waiting')).toHaveLength(2);
  await page.evaluate(() => window.pageforgeFixture.crash());
  const restored = await page.evaluate(() => window.pageforgeFixture.queue('restart'));
  expect(restored.running).toBe(false);
  expect(restored.entries.every((entry) => entry.state === 'paused')).toBe(true);
  await page.evaluate(() => window.pageforgeFixture.queue('resume'));
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.pageforgeFixture.queue('pump'));
        return (await call(page, { type: 'list' })).snapshot.jobs.filter(
          (job) => job.status === 'completed',
        ).length;
      },
      { timeout: 20000 },
    )
    .toBe(4);
});
