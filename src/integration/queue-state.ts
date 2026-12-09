import { isRecord } from '../shared/settings';
import type { QueueState, QueueEntry } from './queue';
export function parseQueueState(value: unknown): QueueState | undefined {
  if (value === undefined) return undefined;
  if (
    !isRecord(value) ||
    typeof value.running !== 'boolean' ||
    !Array.isArray(value.entries) ||
    value.entries.length > 200
  )
    throw new Error('Invalid durable queue record. No jobs were started.');
  const seen = new Set<string>();
  const entries = value.entries.map((entry: unknown): QueueEntry => {
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      entry.id.length > 64 ||
      seen.has(entry.id) ||
      !['waiting', 'active', 'paused', 'retry', 'done'].includes(String(entry.state)) ||
      typeof entry.attempts !== 'number' ||
      !Number.isInteger(entry.attempts) ||
      entry.attempts < 0 ||
      entry.attempts > 3 ||
      typeof entry.nextAt !== 'number' ||
      !Number.isSafeInteger(entry.nextAt) ||
      entry.nextAt < 0
    )
      throw new Error('Invalid durable queue entry. No jobs were started.');
    seen.add(entry.id);
    return {
      id: entry.id,
      state: entry.state as QueueEntry['state'],
      attempts: entry.attempts,
      nextAt: entry.nextAt,
    };
  });
  return { running: value.running, entries };
}
