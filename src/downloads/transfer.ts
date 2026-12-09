import { canRetry, DownloadError, SourceChanged } from './errors';
import { byteCount, contentRange, encoded, fetchHeaders, httpError, sourceHeaders } from './http';
import type { Fetcher } from './http';
import { ConnectionPool, delay, RateLimiter, retryDelay } from './flow-control';
import { responseChunks } from './stream';
import { CHUNK_BYTES } from './types';
import type { DownloadJob, FileSink, Segment } from './types';

export interface TransferContext {
  job: DownloadJob;
  sink: FileSink;
  pool: ConnectionPool;
  limiter: RateLimiter;
  fetcher: Fetcher;
  signal: AbortSignal;
  progress: (bytes: number) => void;
  checkpoint: (force?: boolean) => Promise<void>;
  observeChunk: (bytes: number) => void;
}
function validateRange(response: Response, job: DownloadJob, start: number, end: number): void {
  if (response.status === 200)
    throw new SourceChanged('Server stopped honoring Range. Restarting with one stream.', true);
  if (response.status === 416)
    throw new SourceChanged('Server rejected a stored range (HTTP 416). Rechecking the file.');
  if (response.status !== 206) throw httpError(response.status);
  const range = contentRange(response.headers.get('content-range'));
  if (!range || range.start !== start || range.end !== end || range.size !== job.source?.size)
    throw new SourceChanged('Server returned a different or invalid byte range.');
  if (encoded(response))
    throw new SourceChanged(
      'Encoded ranges cannot be combined safely. Restarting with one stream.',
      true,
    );
  const expected = job.source;
  const current = sourceHeaders(response, range.size, true);
  if (
    (expected?.etag && current.etag !== expected.etag) ||
    (!expected?.etag && expected?.lastModified && current.lastModified !== expected.lastModified)
  )
    throw new SourceChanged('The server changed or omitted the file validator.');
  const length = byteCount(response.headers.get('content-length'));
  if (length !== null && length !== end - start + 1)
    throw new DownloadError('Content-Length disagrees with Content-Range.');
}
async function transferOnce(context: TransferContext, segment: Segment): Promise<void> {
  const { job, sink, signal } = context;
  const ranged = job.source?.ranges === true;
  if (!ranged) {
    await sink.truncate(0);
    segment.received = 0;
  }
  const start = segment.start + segment.received;
  if (ranged && segment.end !== null && start > segment.end) return;
  const headers: Record<string, string> = {};
  if (ranged && segment.end !== null && job.source?.validator) {
    headers.Range = `bytes=${start}-${segment.end}`;
    headers['If-Range'] = job.source.validator;
  }
  const release = await context.pool.acquire(new URL(job.url).hostname, signal);
  let response: Response | undefined;
  try {
    response = await fetchHeaders(context.fetcher, job.url, { headers }, signal);
    if (ranged && segment.end !== null) validateRange(response, job, start, segment.end);
    else {
      if (response.status !== 200) throw httpError(response.status);
      job.source = sourceHeaders(
        response,
        encoded(response) ? null : byteCount(response.headers.get('content-length')),
        false,
      );
      segment.end = job.source.size === null ? null : job.source.size - 1;
      await context.checkpoint(true);
    }
    for await (const chunk of responseChunks(response, signal)) {
      context.observeChunk(chunk.byteLength);
      for (let offset = 0; offset < chunk.byteLength; offset += CHUNK_BYTES) {
        signal.throwIfAborted();
        const part = chunk.subarray(offset, Math.min(offset + CHUNK_BYTES, chunk.byteLength));
        if (
          segment.end !== null &&
          segment.start + segment.received + part.byteLength > segment.end + 1
        )
          throw new DownloadError('Server sent more bytes than the declared length.');
        await context.limiter.consume(part.byteLength, signal);
        await sink.write(part, segment.start + segment.received);
        segment.received += part.byteLength;
        context.progress(part.byteLength);
        await context.checkpoint();
      }
    }
    if (segment.end !== null && segment.received !== segment.end - segment.start + 1)
      throw new DownloadError('Connection ended before the requested bytes arrived.', true);
    if (segment.end === null) {
      segment.end = segment.received - 1;
      if (job.source) job.source.size = segment.received;
    }
    await context.checkpoint(true);
  } finally {
    if (response?.body && !response.body.locked) {
      try {
        await response.body.cancel();
      } catch {
        /* Network already closed. */
      }
    }
    release();
  }
}
export async function transferSegment(context: TransferContext, segment: Segment): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    context.signal.throwIfAborted();
    try {
      await transferOnce(context, segment);
      return;
    } catch (error) {
      if (context.signal.aborted || !canRetry(error) || attempt >= 3) throw error;
      segment.retries++;
      await context.checkpoint(true);
      await delay(retryDelay(attempt), context.signal);
    }
  }
}
