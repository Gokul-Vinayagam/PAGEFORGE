import { DownloadError } from './errors';
import { byteCount, contentRange, encoded, fetchHeaders, httpError, sourceHeaders } from './http';
import type { Fetcher } from './http';
import type { Segment, SourceInfo } from './types';

/** Accept-Ranges is only a hint. A real one-byte request proves range behavior. */
export async function probe(
  url: string,
  signal: AbortSignal,
  fetcher: Fetcher,
): Promise<SourceInfo> {
  const head = await fetchHeaders(fetcher, url, { method: 'HEAD' }, signal);
  await head.body?.cancel();
  if (![200, 204, 405, 501].includes(head.status)) throw httpError(head.status);
  const response = await fetchHeaders(fetcher, url, { headers: { Range: 'bytes=0-0' } }, signal);
  try {
    if (response.status === 206) {
      const range = contentRange(response.headers.get('content-range'));
      if (!range || range.start !== 0 || range.end !== 0)
        throw new DownloadError('Invalid Content-Range in the probe response.');
      if (encoded(response)) return sourceHeaders(response, null, false);
      return sourceHeaders(response, range.size, range.size !== null);
    }
    if (response.status === 200)
      return sourceHeaders(
        response,
        encoded(response) ? null : byteCount(response.headers.get('content-length')),
        false,
      );
    if (response.status === 416) {
      const size = byteCount(
        /^bytes \*\/(\d+)$/u.exec(response.headers.get('content-range') ?? '')?.[1] ?? null,
      );
      if (size === null)
        throw new DownloadError('Server rejected the range without a valid total size (HTTP 416).');
      return sourceHeaders(response, size, false);
    }
    throw httpError(response.status);
  } finally {
    await response.body?.cancel();
  }
}
export function planSegments(
  size: number | null,
  connections: number,
  canRange: boolean,
): Segment[] {
  if (!Number.isInteger(connections) || connections < 1 || connections > 16)
    throw new Error('Connections must be 1–16.');
  if (size !== null && (!Number.isSafeInteger(size) || size < 0))
    throw new Error('Invalid file size.');
  if (size === 0) return [];
  if (size === null || !canRange)
    return [{ index: 0, start: 0, end: size === null ? null : size - 1, received: 0, retries: 0 }];
  const count = Math.min(size, connections);
  return Array.from({ length: count }, (_, index) => ({
    index,
    start: Math.floor(index * (size / count)),
    end: index === count - 1 ? size - 1 : Math.floor((index + 1) * (size / count)) - 1,
    received: 0,
    retries: 0,
  }));
}
export function canResume(old: SourceInfo, fresh: SourceInfo): boolean {
  if (
    !old.ranges ||
    !fresh.ranges ||
    old.size === null ||
    old.size !== fresh.size ||
    !old.validator ||
    old.validator !== fresh.validator
  )
    return false;
  // A strong ETag becoming absent or weak must never fall back to a less precise date.
  return old.etag === fresh.etag && old.lastModified === fresh.lastModified;
}
