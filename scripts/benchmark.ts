import 'fake-indexeddb/auto';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DownloadEngine } from '../src/downloads/engine';
import { IndexedDbStore } from '../src/downloads/storage/indexed-db';
import { NodeFiles } from '../tests/downloads/node-files';
import { startRangeServer } from '../tests/fixtures/range-server';

const size = Number(process.env.BENCHMARK_MIB ?? 32) * 1024 * 1024;
const trials = Number(process.env.BENCHMARK_TRIALS ?? 3);
const fixture = await startRangeServer();
const directory = await mkdtemp(join(tmpdir(), 'pageforge-bench-'));
const rows: {
  scenario: string;
  segments: number;
  trial: number;
  seconds: number;
  mibPerSecond: number;
}[] = [];
try {
  for (const scenario of ['fast', 'slow', 'shared'])
    for (const segments of [1, 4, 8])
      for (let trial = 1; trial <= trials; trial++) {
        const store = new IndexedDbStore(crypto.randomUUID()),
          files = new NodeFiles(directory);
        const engine = new DownloadEngine(store, files);
        await engine.initialize();
        await engine.setLimits({ perHost: 16, bytesPerSecond: 0 });
        const start = performance.now();
        const id = await engine.add({
          url: `${fixture.url}/file?size=${size}&mode=${scenario}&key=${scenario}-${segments}-${trial}`,
          connections: segments,
          checksum: false,
          expectedSha256: null,
        });
        await engine.settled(id);
        const seconds = (performance.now() - start) / 1000,
          job = engine.snapshot().jobs[0];
        if (job?.status !== 'completed' || job.received !== size)
          throw new Error(job?.message ?? 'Benchmark failed');
        const row = {
          scenario,
          segments,
          trial,
          seconds: Number(seconds.toFixed(3)),
          mibPerSecond: Number((size / 1024 ** 2 / seconds).toFixed(2)),
        };
        rows.push(row);
        console.log(JSON.stringify(row));
        await engine.remove(id);
        await store.close();
      }
  await mkdir('artifacts', { recursive: true });
  await writeFile(
    'artifacts/benchmark.json',
    JSON.stringify(
      {
        node: process.version,
        platform: process.platform,
        date: new Date().toISOString(),
        sizeBytes: size,
        trials,
        note: 'Local engine + Node disk adapter + fake-indexeddb. Not a browser/OPFS or Internet speed claim. Fast loopback, 5ms delay per 64KiB per connection, and 8MiB/s shared server cap.',
        rows,
      },
      null,
      2,
    ),
  );
} finally {
  await fixture.close();
  await rm(directory, { recursive: true, force: true });
}
