import { DownloadError } from './errors';
import { CHUNK_BYTES, MAX_NETWORK_CHUNK } from './types';

async function timedRead<T>(read: () => Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  const interrupted = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new DownloadError('No download data for 30 seconds.', true)),
      30_000,
    );
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    return await Promise.race([read(), interrupted]);
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
  }
}

export async function* responseChunks(
  response: Response,
  signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
  if (!response.body) throw new DownloadError('The response has no readable body.');
  // BYOB keeps each application-owned network buffer at 64 KiB on supported fetch streams.
  let byob: ReadableStreamBYOBReader | undefined;
  let regular: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    byob = response.body.getReader({ mode: 'byob' });
  } catch {
    regular = response.body.getReader();
  }
  let reusable = new Uint8Array(CHUNK_BYTES);
  try {
    while (true) {
      const byteReader = byob,
        defaultReader = regular;
      if (!byteReader && !defaultReader) throw new DownloadError('Unable to open response reader.');
      const result = byteReader
        ? await timedRead(() => byteReader.read(reusable), signal)
        : await timedRead(() => {
            if (!defaultReader) throw new Error('Missing reader');
            return defaultReader.read();
          }, signal);
      if (result.value?.byteLength) {
        if (result.value.byteLength > MAX_NETWORK_CHUNK)
          throw new DownloadError(
            'This browser returned an oversized network buffer. Transfer stopped to enforce the memory bound.',
          );
        yield result.value;
        // A BYOB read transfers the buffer back to the caller. Recycle that returned
        // buffer only after the consumer has finished its awaited disk write.
        if (byteReader) reusable = new Uint8Array(result.value.buffer as ArrayBuffer);
      }
      if (result.done) return;
    }
  } finally {
    const reader = byob ?? regular;
    try {
      await reader?.cancel();
    } catch {
      /* An aborted transport is already closed. */
    }
    reader?.releaseLock();
  }
}
