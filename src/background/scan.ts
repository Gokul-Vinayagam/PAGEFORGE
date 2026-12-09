import { pageRestriction } from '../shared/site-policy';
import { readSettings } from '../shared/settings';
import type { FoundLink } from '../integration/links';
export async function scanActivePage(): Promise<void> {
  const settings = await readSettings();
  if (!settings.enabled) throw new Error('Page tools are paused.');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error('No active page.');
  const reason = pageRestriction(tab.url, settings.neverTouch);
  if (reason) throw new Error(reason);
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'ISOLATED',
    args: [settings.neverTouch],
    func: (excluded: string[]): FoundLink[] => {
      // Recheck after navigation. Read resource URLs only, never form values or page text.
      const host = location.hostname;
      if (
        !['http:', 'https:'].includes(location.protocol) ||
        [
          ...excluded,
          'chromewebstore.google.com',
          'chrome.google.com',
          'microsoftedge.microsoft.com',
        ].some((domain) => host === domain || host.endsWith('.' + domain))
      )
        return [];
      const urls = new Map<string, FoundLink>();
      const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT);
      let node: Node | null = walker.currentNode,
        visited = 0;
      while (node && visited++ < 20000 && urls.size < 1000) {
        const element = node as Element;
        let raw: string | null = null;
        if (element.tagName === 'A') raw = element.getAttribute('href');
        else if (['IMG', 'VIDEO', 'AUDIO', 'SOURCE'].includes(element.tagName))
          raw = element.getAttribute('src');
        if (raw && raw.length <= 8192)
          try {
            const url = new URL(raw, location.href);
            url.hash = '';
            if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
              const timing = performance.getEntriesByName(url.href).at(-1) as
                PerformanceResourceTiming | undefined;
              urls.set(url.href, { url: url.href, size: timing?.encodedBodySize || null });
            }
          } catch {
            /* Not a usable URL. */
          }
        node = walker.nextNode();
      }
      return [...urls.values()];
    },
  });
  const links = results[0]?.result ?? [];
  await chrome.storage.session.set({ 'pageforge.pendingLinks': links });
  await chrome.tabs.create({ url: chrome.runtime.getURL('downloads.html') });
}
