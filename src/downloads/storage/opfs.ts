import { jobId } from '../input';
import type { FileSink, FileStore } from '../types';

// This API is worker-only; keeping the structural type local avoids adding worker globals
// to React's DOM compilation environment.
interface SyncHandle {
  getSize(): number;
  read(buffer: Uint8Array, options: { at: number }): number;
  write(buffer: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  flush(): void;
  close(): void;
}
export async function stagingDirectory(): Promise<FileSystemDirectoryHandle> {
  return (await navigator.storage.getDirectory()).getDirectoryHandle('pageforge-downloads', {
    create: true,
  });
}
export async function stagedFile(id: string): Promise<File> {
  return (await (await stagingDirectory()).getFileHandle(`${jobId(id)}.part`)).getFile();
}
export class OpfsStore implements FileStore {
  async open(id: string): Promise<FileSink> {
    const file = await (
      await stagingDirectory()
    ).getFileHandle(`${jobId(id)}.part`, { create: true });
    const workerFile = file as FileSystemFileHandle & {
      createSyncAccessHandle?: () => Promise<SyncHandle>;
    };
    if (!workerFile.createSyncAccessHandle)
      throw new Error(
        'This browser does not provide worker OPFS access. Use a supported Chrome or Edge version.',
      );
    const handle = await workerFile.createSyncAccessHandle();
    return {
      size: async () => handle.getSize(),
      read: async (data, offset) => handle.read(data, { at: offset }),
      write: async (data, offset) => {
        let written = 0;
        while (written < data.byteLength) {
          const count = handle.write(data.subarray(written), { at: offset + written });
          if (count <= 0) throw new Error('OPFS could not write the next bytes.');
          written += count;
        }
      },
      truncate: async (size) => {
        handle.truncate(size);
      },
      flush: async () => {
        handle.flush();
      },
      close: async () => {
        handle.close();
      },
    };
  }
  async remove(id: string): Promise<void> {
    try {
      await (await stagingDirectory()).removeEntry(`${jobId(id)}.part`);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
    }
  }
}
