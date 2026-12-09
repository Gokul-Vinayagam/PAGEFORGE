import { DownloadError } from './errors';
import type { SourceInfo } from './types';

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
export const networkFetch: Fetcher = (url, init) => fetch(url, init);
export function byteCount(value: string | null): number | null {
  if (value === null || !/^\d+$/u.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}
export function contentRange(
  value: string | null,
): { start: number; end: number; size: number | null } | null {
  const match = /^bytes (\d+)-(\d+)\/(\d+|\*)$/u.exec(value ?? '');
  if (!match) return null;
  const start = byteCount(match[1] ?? null),
    end = byteCount(match[2] ?? null),
    size = byteCount(match[3] ?? null);
  if (start === null || end === null || start > end || (size !== null && end >= size)) return null;
  return { start, end, size };
}
export function encoded(response: Response): boolean {
  const encoding = response.headers.get('content-encoding');
  return encoding !== null && encoding !== 'identity';
}
export function sourceHeaders(
  response: Response,
  size: number | null,
  ranges: boolean,
): SourceInfo {
  const etag = response.headers.get('etag');
  const date = response.headers.get('last-modified');
  const lastModified = date && Number.isFinite(Date.parse(date)) ? date : null;
  const strongTag = etag && /^"[^\r\n]*"$/u.test(etag) ? etag : null;
  return { size, ranges, etag, lastModified, validator: strongTag ?? lastModified };
}
export async function fetchHeaders(
  fetcher: Fetcher,
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<Response> {
  const timeout = new AbortController();
  const timer = setTimeout(
    () =>
      timeout.abort(
        new DownloadError('Server did not send response headers within 15 seconds.', true),
      ),
    15_000,
  );
  try {
    return await fetcher(url, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.any([signal, timeout.signal]),
    });
  } catch (error) {
    if (timeout.signal.aborted && !signal.aborted) throw timeout.signal.reason;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
export function httpError(status: number): DownloadError {
  return new DownloadError(
    `Server returned HTTP ${status}. ${status === 401 || status === 403 ? 'This phase does not replay login credentials.' : 'Check the direct URL and try again.'}`,
    status === 408 || status === 429 || status >= 500,
  );
}
