import { isRecord } from '../shared/settings';
import type { AddDownload, EngineLimits } from './types';

export function downloadUrl(value: unknown): URL {
  if (typeof value !== 'string' || value.length > 8192)
    throw new Error('Enter a direct HTTP(S) URL (at most 8192 characters).');
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter a valid absolute download URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Only HTTP(S) URLs without embedded usernames or passwords are allowed.');
  url.hash = '';
  return url;
}
export function hostPattern(rawUrl: string): string {
  const url = downloadUrl(rawUrl);
  // Chrome host permissions are scheme + hostname; ports and paths cannot narrow a grant.
  return `${url.protocol}//${url.hostname}/*`;
}
export function safeFilename(rawUrl: string): string {
  return sanitizeFilename(downloadUrl(rawUrl).pathname.split('/').pop() || 'download.bin');
}
export function sanitizeFilename(value: string): string {
  let name = value.split(/[\\/]/u).pop() || 'download.bin';
  try {
    name = decodeURIComponent(name);
  } catch {
    name = 'download.bin';
  }
  name = name
    .replace(/[\p{Cc}<>:"/\\|?*]/gu, '_')
    .replace(/[. ]+$/u, '')
    .slice(0, 160)
    .replace(/[. ]+$/u, '');
  if (!name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(name))
    name = `download-${name || 'file'}`;
  return name;
}
export function parseAdd(value: unknown): AddDownload {
  if (!isRecord(value)) throw new Error('Invalid download request.');
  const connections = value.connections;
  if (
    typeof connections !== 'number' ||
    !Number.isInteger(connections) ||
    connections < 1 ||
    connections > 16
  )
    throw new Error('Connections must be an integer from 1 to 16.');
  if (typeof value.checksum !== 'boolean') throw new Error('Invalid checksum option.');
  const expected = value.expectedSha256;
  if (expected !== null && (typeof expected !== 'string' || !/^[0-9a-f]{64}$/iu.test(expected)))
    throw new Error('Expected SHA-256 must contain exactly 64 hexadecimal characters.');
  if (value.filename !== undefined && typeof value.filename !== 'string')
    throw new Error('Invalid filename.');
  for (const key of ['sessionOnly', 'useCookies', 'urlMissing'])
    if (value[key] !== undefined && typeof value[key] !== 'boolean')
      throw new Error('Invalid request option.');
  if (value.useCookies && !value.sessionOnly)
    throw new Error('Cookie-assisted requests must be session-only.');
  if (
    value.expectedSize !== undefined &&
    (typeof value.expectedSize !== 'number' ||
      !Number.isSafeInteger(value.expectedSize) ||
      value.expectedSize < 0)
  )
    throw new Error('Invalid expected size.');
  if (
    value.expectedMime !== undefined &&
    (typeof value.expectedMime !== 'string' || value.expectedMime.length > 200)
  )
    throw new Error('Invalid expected MIME.');
  return {
    ...(typeof value.filename === 'string' ? { filename: sanitizeFilename(value.filename) } : {}),
    ...(value.sessionOnly === true ? { sessionOnly: true } : {}),
    ...(value.useCookies === true ? { useCookies: true } : {}),
    ...(value.urlMissing === true ? { urlMissing: true } : {}),
    ...(typeof value.expectedSize === 'number' ? { expectedSize: value.expectedSize } : {}),
    ...(typeof value.expectedMime === 'string' ? { expectedMime: value.expectedMime } : {}),
    url: downloadUrl(value.url).href,
    connections,
    checksum: value.checksum || expected !== null,
    expectedSha256: typeof expected === 'string' ? expected.toLowerCase() : null,
  };
}
export function parseLimits(value: unknown): EngineLimits {
  if (
    !isRecord(value) ||
    typeof value.perHost !== 'number' ||
    !Number.isInteger(value.perHost) ||
    value.perHost < 1 ||
    value.perHost > 16 ||
    typeof value.bytesPerSecond !== 'number' ||
    !Number.isSafeInteger(value.bytesPerSecond) ||
    value.bytesPerSecond < 0 ||
    value.bytesPerSecond > 1024 ** 3
  )
    throw new Error(
      'Use 1–16 connections per host and a speed limit from 0 to 1 GiB/s (0 means unlimited).',
    );
  return { perHost: value.perHost, bytesPerSecond: value.bytesPerSecond };
}
export function jobId(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/u.test(value))
    throw new Error('Invalid download ID.');
  return value;
}
