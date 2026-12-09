import { parseAdd } from '../downloads/input';
import { authorizeUrl } from './downloads';
import { scanActivePage } from './scan';
import { syncSchedule } from './scheduler';
import { validateSchedule } from '../integration/schedule';
import { queue, initializeQueue } from './queue';
import { INTEGRATION_KEY, parseIntegration, readIntegration } from '../integration/settings';
import { isRecord } from '../shared/settings';
import { refreshContextMenu } from './context-menu';
export async function integrationRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (
    isRecord(raw) &&
    raw.type === 'scan' &&
    sender.id === chrome.runtime.id &&
    sender.url === chrome.runtime.getURL('popup.html')
  ) {
    await scanActivePage();
    return {};
  }
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('downloads.html'))
    throw new Error('Only the download manager may configure integration.');
  if (!isRecord(raw)) throw new Error('Invalid integration message.');
  switch (raw.type) {
    case 'get':
      await initializeQueue();
      return { settings: await readIntegration(), queue: await queue.snapshot() };
    case 'pause-all':
      await initializeQueue();
      await queue.pauseAll();
      await chrome.storage.local.set({
        [INTEGRATION_KEY]: { ...(await readIntegration()), startAt: null, stopAt: null },
      });
      await syncSchedule();
      return {};
    case 'resume-all':
      await initializeQueue();
      await queue.resumeAll();
      return {};
    case 'retry-failed':
      await initializeQueue();
      await queue.resumeAll(true);
      return {};
    case 'batch': {
      if (!Array.isArray(raw.inputs) || !raw.inputs.length || raw.inputs.length > 200)
        throw new Error('Use 1–200 selected URLs.');
      const inputs = raw.inputs.map(parseAdd);
      for (const input of inputs) await authorizeUrl(input.url);
      await initializeQueue();
      return { ids: await queue.enqueue(inputs) };
    }
    case 'pending': {
      const data = await chrome.storage.session.get([
        'pageforge.pending',
        'pageforge.pendingLinks',
      ]);
      await chrome.storage.session.remove(['pageforge.pending', 'pageforge.pendingLinks']);
      return {
        ...(isRecord(data['pageforge.pending']) ? data['pageforge.pending'] : {}),
        links: data['pageforge.pendingLinks'] ?? [],
      };
    }
    case 'settings': {
      const settings = parseIntegration(raw.settings);
      validateSchedule(settings, Date.now());
      const required: chrome.permissions.Permissions['permissions'] = [];
      if (settings.interception) required.push('downloads', 'webRequest');
      if (settings.contextMenu) required.push('contextMenus');
      if (settings.startAt !== null || settings.stopAt !== null || settings.retryFailed)
        required.push('alarms');
      if (required.length && !(await chrome.permissions.contains({ permissions: required })))
        throw new Error('Required optional permission was not granted.');
      await chrome.storage.local.set({ [INTEGRATION_KEY]: settings });
      await refreshContextMenu();
      await syncSchedule(true);
      await initializeQueue();
      await queue.pump();
      return { settings };
    }
    default:
      throw new Error('Unknown integration action.');
  }
}
