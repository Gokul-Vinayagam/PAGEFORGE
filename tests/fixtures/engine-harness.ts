import { EngineWorkerClient } from '../../src/downloads/transport/worker-client';
import type { EngineCommand, EngineResult } from '../../src/downloads/transport/protocol';
import type { EngineSnapshot } from '../../src/downloads/types';
import { stagedFile } from '../../src/downloads/storage/opfs';

declare global {
  interface Window {
    pageforgeFixture: {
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
window.pageforgeFixture = {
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
