import { DownloadQueue } from '../../src/integration/queue';
import type { QueueState } from '../../src/integration/queue';
import { IndexedDbStore } from '../../src/downloads/storage/indexed-db';
import type { AddDownload } from '../../src/downloads/types';
import { EngineWorkerClient } from '../../src/downloads/transport/worker-client';
import type { EngineCommand, EngineResult } from '../../src/downloads/transport/protocol';
import type { EngineSnapshot } from '../../src/downloads/types';
import { stagedFile } from '../../src/downloads/storage/opfs';

declare global {
  interface Window {
    pageforgeFixture: {
      queue: (
        action: 'add' | 'pump' | 'pause' | 'resume' | 'restart' | 'list',
        inputs?: AddDownload[],
      ) => Promise<QueueState>;
      call: (command: EngineCommand) => Promise<EngineResult>;
      latest: () => EngineSnapshot | undefined;
      crash: () => Promise<void>;
      prefix: (id: string) => Promise<number[]>;
    };
  }
}
let latest: EngineSnapshot | undefined;
const create = () =>
  new EngineWorkerClient((snapshot) => {
    latest = snapshot;
  });
let client = create();
const queueStore = new IndexedDbStore();
const queue = new DownloadQueue({
  load: () => queueStore.getRecord<QueueState>('fixture-queue'),
  save: (state) => queueStore.setRecord('fixture-queue', state),
  jobs: async () => (await client.call({ type: 'list' })).snapshot.jobs,
  stage: async (input) => {
    const result = await client.call({ type: 'stage', input });
    if (!result.id) throw new Error('Missing job');
    return result.id;
  },
  resume: async (id) => {
    await client.call({ type: 'resume', id });
  },
  pause: async (id) => {
    await client.call({ type: 'pause', id });
  },
  authorized: async () => true,
  policy: async () => ({ concurrency: 2, retryFailed: false, autoResume: false }),
  wake: async () => undefined,
  now: Date.now,
});
window.pageforgeFixture = {
  queue: async (action, inputs = []) => {
    if (action === 'add') await queue.enqueue(inputs);
    else if (action === 'pump') await queue.pump();
    else if (action === 'pause') await queue.pauseAll();
    else if (action === 'resume') await queue.resumeAll();
    else if (action === 'restart') await queue.restart();
    return queue.snapshot();
  },
  call: (command) => client.call(command),
  latest: () => latest,
  crash: async () => {
    client.close();
    // Give Chromium time to release the terminated worker's OPFS/Web Locks before restart.
    await new Promise((resolve) => setTimeout(resolve, 100));
    client = create();
    await client.call({ type: 'list' });
  },
  prefix: async (id) =>
    Array.from(new Uint8Array(await (await stagedFile(id)).slice(0, 256).arrayBuffer())),
};
