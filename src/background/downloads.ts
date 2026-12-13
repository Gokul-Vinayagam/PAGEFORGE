import { queue, initializeQueue } from './queue';
import { isRecord, readSettings } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { hostPattern } from '../downloads/input';
import { parseCommand } from '../downloads/transport/protocol';
import type { EngineCommand, EngineReply } from '../downloads/transport/protocol';
import type { AddDownload } from '../downloads/types';
import { IndexedDbStore } from '../downloads/storage/indexed-db';

let creating: Promise<void> | undefined;
async function ensureOffscreen(): Promise<void> {
  creating ??= (async () => {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
      documentUrls: [chrome.runtime.getURL('offscreen.html')],
    });
    if (!contexts.length)
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: [chrome.offscreen.Reason.WORKERS],
        justification:
          'Host the dedicated download worker that streams positional writes to OPFS while the manager is closed. Sync OPFS access is worker-only; checkpoints survive host termination.',
      });
  })().finally(() => {
    creating = undefined;
  });
  await creating;
}
export async function authorizeUrl(url: string): Promise<void> {
  const settings = await readSettings();
  const reason = pageRestriction(url, settings.neverTouch);
  if (reason) throw new Error(reason);
  if (!(await chrome.permissions.contains({ origins: [hostPattern(url)] })))
    throw new Error(
      'Host access is missing. Click Resume or Add download in the manager and approve this host.',
    );
}
export async function enqueueToolDownload(
  input: AddDownload,
  sender: chrome.runtime.MessageSender,
): Promise<string | undefined> {
  const allowed = [
    chrome.runtime.getURL('downloads.html'),
    chrome.runtime.getURL('media.html'),
    chrome.runtime.getURL('tools.html'),
  ];
  if (sender.id !== chrome.runtime.id || !sender.url || !allowed.includes(sender.url))
    throw new Error('Tool download actions are available only from PageForge extension pages.');
  await authorizeUrl(input.url);
  await initializeQueue();
  const ids = await queue.enqueue([input]);
  return ids[0];
}
export async function routeDownload(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<EngineReply> {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('downloads.html'))
    throw new Error('Download actions are available only from the visible manager.');
  if (!isRecord(raw)) throw new Error('Invalid message.');
  const command = parseCommand(raw.command);
  if (command.type === 'add' || command.type === 'stage') await authorizeUrl(command.input.url);
  if (command.type === 'resume') {
    const store = new IndexedDbStore();
    try {
      const job = (await store.list()).find((job) => job.id === command.id);
      if (!job) throw new Error('Download not found.');
      await authorizeUrl(job.url);
    } finally {
      await store.close();
    }
  }
  await initializeQueue();
  if (command.type === 'add') {
    const ids = await queue.enqueue([command.input]);
    const reply = await sendEngine({ type: 'list' });
    if (reply.ok && ids[0]) reply.result.id = ids[0];
    return reply;
  }
  if (command.type === 'pause-all') {
    await queue.pauseAll();
    return sendEngine({ type: 'list' });
  }
  if (command.type === 'pause' || command.type === 'resume') {
    await queue.action(command.id, command.type);
    return sendEngine({ type: 'list' });
  }
  if (command.type === 'remove' || command.type === 'cancel')
    await queue.action(command.id, 'remove');
  return sendEngine(command);
}
export async function sendEngine(command: EngineCommand): Promise<EngineReply> {
  await ensureOffscreen();
  return chrome.runtime.sendMessage({
    target: 'offscreen-downloads',
    command,
  }) as Promise<EngineReply>;
}
export async function pauseEngineIfPresent(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [chrome.runtime.getURL('offscreen.html')],
  });
  if (contexts.length) {
    const command: EngineCommand = { type: 'pause-all' };
    await chrome.runtime.sendMessage({ target: 'offscreen-downloads', command });
  }
}
