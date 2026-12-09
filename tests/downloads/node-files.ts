import { mkdir, open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { FileStore, FileSink } from '../../src/downloads/types';

export class NodeFiles implements FileStore {
  constructor(readonly directory: string) {}
  path(id: string): string {
    return join(this.directory, `${id}.part`);
  }
  async open(id: string): Promise<FileSink> {
    await mkdir(this.directory, { recursive: true });
    // r+ preserves existing checkpoints; a+ would ignore positional writes on Linux.
    const file = await open(this.path(id), 'r+').catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      return open(this.path(id), 'w+');
    });
    return {
      size: async () => (await file.stat()).size,
      write: async (data, position) => {
        let offset = 0;
        while (offset < data.length) {
          const { bytesWritten } = await file.write(
            data,
            offset,
            data.length - offset,
            position + offset,
          );
          if (!bytesWritten) throw new Error('Short disk write');
          offset += bytesWritten;
        }
      },
      read: async (data, position) => (await file.read(data, 0, data.length, position)).bytesRead,
      flush: () => file.sync(),
      close: () => file.close(),
      truncate: (size) => file.truncate(size),
    };
  }
  async remove(id: string): Promise<void> {
    await rm(this.path(id), { force: true });
  }
}
