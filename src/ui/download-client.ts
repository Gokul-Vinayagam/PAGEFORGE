import { isRecord } from '../shared/settings';
import type { EngineCommand, EngineReply, EngineResult } from '../downloads/transport/protocol';

export async function callDownloads(command: EngineCommand): Promise<EngineResult> {
  const reply: unknown = await chrome.runtime.sendMessage({ target: 'downloads', command });
  if (!isRecord(reply) || typeof reply.ok !== 'boolean')
    throw new Error('The download coordinator did not respond. Reload the extension.');
  const typed = reply as unknown as EngineReply;
  if (!typed.ok) throw new Error(typed.error);
  return typed.result;
}
