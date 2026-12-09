import { isRecord, parseSettings } from './settings';
import type { Settings } from './settings';

export type Request =
  | { type: 'status' }
  | { type: 'panel:open' }
  | { type: 'page:authorize' }
  | { type: 'settings:save'; settings: Settings };

export type Reply = { ok: true; message: string } | { ok: false; error: string };

export function parseRequest(value: unknown): Request {
  if (!isRecord(value)) throw new Error('Invalid request.');
  switch (value.type) {
    case 'status':
    case 'panel:open':
    case 'page:authorize':
      return { type: value.type };
    case 'settings:save':
      return { type: value.type, settings: parseSettings(value.settings) };
    default:
      throw new Error('Unknown request.');
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

export async function request(message: Request): Promise<string> {
  const reply: unknown = await chrome.runtime.sendMessage(message);
  if (!isRecord(reply) || typeof reply.ok !== 'boolean')
    throw new Error('PageForge did not respond. Reload the extension and try again.');
  if (reply.ok && typeof reply.message === 'string') return reply.message;
  throw new Error(
    typeof reply.error === 'string' ? reply.error : 'Invalid response from PageForge.',
  );
}
