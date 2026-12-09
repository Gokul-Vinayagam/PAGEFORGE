import 'fake-indexeddb/auto';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DownloadEngine } from '../src/downloads/engine';
import { IndexedDbStore } from '../src/downloads/storage/indexed-db';
import { NodeFiles } from '../tests/downloads/node-files';
import { startRangeServer } from '../tests/fixtures/range-server';

const size = 500 * 1024 * 1024;
const directory = await mkdtemp(join(tmpdir(), 'pageforge-memory-'));
const fixture = await startRangeServer();
const store = new IndexedDbStore(crypto.randomUUID()),
  files = new NodeFiles(directory);
const engine = new DownloadEngine(store, files);
await engine.initialize();
await engine.setLimits({ perHost: 8, bytesPerSecond: 0 });
const pattern = Buffer.alloc(65536);
for (let i = 0; i < pattern.length; i++) pattern[i] = (i + 1) & 255;
const hash = createHash('sha256');
for (let offset = 0; offset < size; offset += pattern.length) hash.update(pattern);
const expected = hash.digest('hex');
global.gc?.();
const baseline = process.memoryUsage().rss;
let peak = baseline,
  peakExternal = process.memoryUsage().external;
const timer = setInterval(() => {
  const memory = process.memoryUsage();
  peak = Math.max(peak, memory.rss);
  peakExternal = Math.max(peakExternal, memory.external);
}, 10);
try {
  const start = performance.now();
  const id = await engine.add({
    url: `${fixture.url}/file?size=${size}&mode=range&key=memory`,
    connections: 8,
    checksum: true,
    expectedSha256: expected,
  });
  await engine.settled(id);
  const job = engine.snapshot().jobs[0];
  const result = {
    sizeBytes: size,
    seconds: Number(((performance.now() - start) / 1000).toFixed(3)),
    baselineRss: baseline,
    peakRss: peak,
    rssGrowth: peak - baseline,
    peakExternal,
    maxNetworkChunk: engine.snapshot().metrics.maxChunkBytes,
    status: job?.status,
    sha256: job?.sha256,
    limitRssGrowth: 192 * 1024 * 1024,
    note: 'Fresh Node process; includes local fixture server, disk adapter, and incremental SHA-256. RSS sampled every 10ms. Browser engine memory is measured separately.',
  };
  await mkdir('artifacts', { recursive: true });
  await writeFile('artifacts/memory-node.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (
    job?.status !== 'completed' ||
    job.sha256 !== expected ||
    peak - baseline >= result.limitRssGrowth ||
    result.maxNetworkChunk > 1024 * 1024
  )
    throw new Error(`Memory/integrity assertion failed: ${job?.message}`);
} finally {
  clearInterval(timer);
  await engine.shutdown();
  await store.close();
  await fixture.close();
  await rm(directory, { recursive: true, force: true });
}
