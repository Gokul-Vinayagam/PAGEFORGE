import { queue, initializeQueue } from './queue';
import { authorizeUrl } from './downloads';
import { contextUrl } from '../integration/context';
import { readIntegration } from '../integration/settings';
import { readSettings } from '../shared/settings';
export const MENU_ID = 'pageforge-download';
export async function refreshContextMenu(): Promise<void> {
  if (
    !chrome.contextMenus ||
    !(await chrome.permissions.contains({ permissions: ['contextMenus'] }))
  )
    return;
  await chrome.contextMenus.removeAll();
  if ((await readIntegration()).contextMenu)
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Download with PageForge',
      contexts: ['link', 'image', 'video', 'audio'],
      documentUrlPatterns: ['http://*/*', 'https://*/*'],
    });
}
let listening = false;
export function listenContextMenu(): void {
  if (listening || !chrome.contextMenus?.onClicked) return;
  listening = true;
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== MENU_ID) return;
    void (async () => {
      if (!(await readIntegration()).contextMenu) return;
      const url = contextUrl(info, tab?.url, (await readSettings()).neverTouch);
      // Session storage is memory-only. Never put this URL in a tab URL/history or durable storage.
      try {
        await authorizeUrl(url);
        await initializeQueue();
        await queue.enqueue([
          { url, connections: 4, checksum: false, expectedSha256: null, sessionOnly: true },
        ]);
      } catch {
        await chrome.storage.session.set({ 'pageforge.pending': { url } });
      }
      await chrome.tabs.create({ url: chrome.runtime.getURL('downloads.html') });
    })().catch(() => undefined);
  });
}
listenContextMenu();
chrome.permissions.onAdded.addListener(() => {
  listenContextMenu();
  void refreshContextMenu().catch(() => undefined);
});
