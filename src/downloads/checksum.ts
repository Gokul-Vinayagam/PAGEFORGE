import { sha256 } from '@noble/hashes/sha2.js';
import { delay } from './flow-control';
import { CHUNK_BYTES } from './types';
import type { FileSink } from './types';

/** A second, ordered pass over disk handles out-of-order segments without retaining the file. */
export async function hashFile(sink: FileSink, size: number, signal: AbortSignal): Promise<string> {
  const digest = sha256.create();
  const buffer = new Uint8Array(CHUNK_BYTES);
  try {
    let offset = 0;
    while (offset < size) {
      signal.throwIfAborted();
      const count = await sink.read(
        buffer.subarray(0, Math.min(buffer.byteLength, size - offset)),
        offset,
      );
      if (count <= 0) throw new Error('The staged file is truncated; checksum cannot be verified.');
      digest.update(buffer.subarray(0, count));
      offset += count;
      if (offset % (4 * 1024 * 1024) === 0) await delay(0, signal);
    }
    return Array.from(digest.digest(), (byte) => byte.toString(16).padStart(2, '0')).join('');
  } finally {
    digest.destroy();
  }
}
