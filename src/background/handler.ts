import { defaultSettings, SETTINGS_KEY, readSettings } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { parseRequest } from '../shared/protocol';

export async function initializeStorage(): Promise<void> {
  // Content scripts receive only an authorization result, never the settings object.
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  if (stored[SETTINGS_KEY] === undefined)
    await chrome.storage.local.set({ [SETTINGS_KEY]: defaultSettings() });
}

function isExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  return (
    sender.id === chrome.runtime.id &&
    ['popup.html', 'options.html', 'downloads.html'].some(
      (page) => sender.url === chrome.runtime.getURL(page),
    )
  );
}

export async function dismissPanels(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  // Tabs without our content script have no receiver; that is an expected outcome.
  await Promise.allSettled(
    tabs.flatMap((tab) =>
      tab.id === undefined ? [] : [chrome.tabs.sendMessage(tab.id, { type: 'panel:dismiss' })],
    ),
  );
}

export async function handleRequest(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<string> {
  const message = parseRequest(raw);
  if (sender.id !== chrome.runtime.id) throw new Error('Untrusted message sender.');
  if (message.type === 'page:authorize') {
    if (sender.tab?.id === undefined || sender.frameId !== 0)
      throw new Error('Only a top-level page can request authorization.');
    const settings = await readSettings();
    if (!settings.enabled) throw new Error('PageForge is paused.');
    const reason = pageRestriction(sender.url, settings.neverTouch);
    if (reason) throw new Error(reason);
    return 'Page access authorized.';
  }
  if (!isExtensionPage(sender))
    throw new Error('This action is available only in PageForge pages.');
  switch (message.type) {
    case 'status':
      return 'Service worker connected';
    case 'settings:save':
      await chrome.storage.local.set({ [SETTINGS_KEY]: message.settings });
      await dismissPanels();
      return 'Settings saved on this device.';
    case 'panel:open': {
      const settings = await readSettings();
      if (!settings.enabled) throw new Error('PageForge is paused. Enable it in Settings first.');
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id === undefined) throw new Error('No active tab is available.');
      const reason = pageRestriction(tab.url, settings.neverTouch);
      if (reason) throw new Error(reason);
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
        world: 'ISOLATED',
      });
      return 'Page panel requested. Close this popup to view it.';
    }
  }
}
