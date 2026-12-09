import { isRecord } from '../../shared/settings';
import { jobId, parseAdd, parseLimits } from '../input';
import type { AddDownload, EngineLimits, EngineSnapshot } from '../types';

export type EngineCommand =
  | { type: 'list' }
  | { type: 'add' | 'stage'; input: AddDownload }
  | { type: 'resume' | 'pause' | 'cancel' | 'remove'; id: string }
  | { type: 'limits'; limits: EngineLimits }
  | { type: 'pause-all' };
export interface EngineResult {
  snapshot: EngineSnapshot;
  id?: string;
}
export type EngineReply = { ok: true; result: EngineResult } | { ok: false; error: string };
export type WorkerMessage =
  | { kind: 'ready' }
  | { kind: 'fatal'; error: string }
  | { kind: 'snapshot'; snapshot: EngineSnapshot }
  | { kind: 'reply'; requestId: string; reply: EngineReply };
export const DOWNLOAD_CHANNEL = 'pageforge-download-events-v1';
export function parseCommand(value: unknown): EngineCommand {
  if (!isRecord(value)) throw new Error('Invalid engine command.');
  switch (value.type) {
    case 'list':
    case 'pause-all':
      return { type: value.type };
    case 'add':
    case 'stage':
      return { type: value.type, input: parseAdd(value.input) };
    case 'limits':
      return { type: 'limits', limits: parseLimits(value.limits) };
    case 'pause':
    case 'resume':
    case 'cancel':
    case 'remove':
      return { type: value.type, id: jobId(value.id) };
    default:
      throw new Error('Unknown engine command.');
  }
}
