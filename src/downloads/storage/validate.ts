import { isRecord } from '../../shared/settings';
import { jobId, parseAdd } from '../input';
import type { DownloadJob, SourceInfo, Segment } from '../types';

function safeSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
function nullableText(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.length <= 8192);
}
export function validateStoredJob(value: unknown): DownloadJob {
  const invalid = (): never => {
    throw new Error('A stored download record is corrupt or unsupported. No transfer was started.');
  };
  if (!isRecord(value)) return invalid();
  const input = parseAdd(value);
  const id = jobId(value.id);
  if (
    typeof value.filename !== 'string' ||
    typeof value.message !== 'string' ||
    !nullableText(value.sha256) ||
    !safeSize(value.createdAt) ||
    !safeSize(value.updatedAt) ||
    !['probing', 'downloading', 'verifying', 'paused', 'completed', 'failed', 'cancelled'].includes(
      String(value.status),
    )
  )
    return invalid();
  if (!Array.isArray(value.segments) || value.segments.length > 16) return invalid();
  const segments: Segment[] = value.segments.map((entry: unknown, index) => {
    if (
      !isRecord(entry) ||
      entry.index !== index ||
      !safeSize(entry.start) ||
      !(
        entry.end === null ||
        (typeof entry.end === 'number' &&
          Number.isSafeInteger(entry.end) &&
          entry.end >= entry.start - 1)
      ) ||
      !safeSize(entry.received) ||
      !safeSize(entry.retries)
    )
      return invalid();
    if (entry.end !== null && entry.received > entry.end - entry.start + 1) return invalid();
    return {
      index,
      start: entry.start,
      end: entry.end,
      received: entry.received,
      retries: entry.retries,
    };
  });
  let source: SourceInfo | null = null;
  if (value.source !== null) {
    const item = value.source;
    if (
      !isRecord(item) ||
      !(item.size === null || safeSize(item.size)) ||
      typeof item.ranges !== 'boolean' ||
      !nullableText(item.etag) ||
      !nullableText(item.lastModified) ||
      !nullableText(item.validator)
    )
      return invalid();
    source = {
      size: item.size,
      ranges: item.ranges,
      etag: item.etag,
      lastModified: item.lastModified,
      validator: item.validator,
    };
    if (source.ranges && (source.size === null || !source.validator)) return invalid();
    if (source.size !== null && source.size > 0 && segments.at(-1)?.end !== source.size - 1)
      return invalid();
  } else if (segments.length) return invalid();
  for (const [index, segment] of segments.entries())
    if (segment.start !== (index === 0 ? 0 : (segments[index - 1]?.end ?? -2) + 1))
      return invalid();
  return {
    ...input,
    retryable: value.retryable === true,
    id,
    filename: value.filename,
    message: value.message,
    sha256: value.sha256,
    source,
    segments,
    status: value.status as DownloadJob['status'],
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
