import { isRecord, readSettings } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { parseAdd } from '../downloads/input';
import { enqueueToolDownload } from './downloads';
import { classifyMediaResponse } from '../media/detect';
import type { DetectedMedia, MediaKind } from '../media/types';

const MEDIA_MONITOR_KEY = 'pageforge_media_monitor';
const SESSION_MEDIA_KEY = 'pageforge_detected_media';
const MAX_DETECTED_ITEMS = 150;

let listenerAttached = false;

export { classifyMediaResponse };

function headerValue(headers: chrome.webRequest.HttpHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const h of headers) {
    if (h.name.toLowerCase() === target) return h.value ?? '';
  }
  return '';
}

function inferFilename(url: string, kind: MediaKind): string {
  try {
    const tail = new URL(url).pathname.split('/').pop();
    if (tail && tail.includes('.')) return tail.slice(0, 80);
  } catch {
    // ignore malformed URL
  }
  return kind === 'hls' ? 'playlist.m3u8' : kind === 'dash' ? 'manifest.mpd' : `media.${kind}`;
}

async function readSessionItems(): Promise<DetectedMedia[]> {
  if (!chrome.storage.session) return [];
  const raw = (await chrome.storage.session.get(SESSION_MEDIA_KEY))[SESSION_MEDIA_KEY];
  return Array.isArray(raw) ? (raw as DetectedMedia[]) : [];
}

async function writeSessionItems(items: DetectedMedia[]): Promise<void> {
  if (!chrome.storage.session) return;
  await chrome.storage.session.set({ [SESSION_MEDIA_KEY]: items.slice(0, MAX_DETECTED_ITEMS) });
}

async function isMonitorEnabled(): Promise<boolean> {
  const hasPerm = await chrome.permissions
    ?.contains?.({ permissions: ['webRequest'] })
    .catch(() => false);
  if (!hasPerm || !chrome.storage?.local) return false;
  const stored = (await chrome.storage.local.get(MEDIA_MONITOR_KEY))[MEDIA_MONITOR_KEY];
  return stored === true;
}

function attachWebRequestObserver(): void {
  if (listenerAttached || !chrome.webRequest?.onHeadersReceived) return;
  listenerAttached = true;
  // Observational only: inspect Content-Type and Content-Length metadata; never store cookies or auth headers.
  chrome.webRequest.onHeadersReceived.addListener(
    (details) => {
      if (details.tabId < 0 || details.statusCode >= 400) return;
      const mime = headerValue(details.responseHeaders, 'content-type');
      const kind = classifyMediaResponse(details.url, mime);
      if (!kind) return;
      const lenRaw = headerValue(details.responseHeaders, 'content-length');
      const size = lenRaw && /^\d+$/u.test(lenRaw) ? Number(lenRaw) : null;
      if ((kind === 'video' || kind === 'audio') && size !== null && size > 0 && size < 4096)
        return;

      void recordObservation({
        id: `${details.tabId}:${details.url}`,
        tabId: details.tabId,
        url: details.url,
        mime: mime.split(';')[0]?.trim() || kind,
        kind,
        size,
        filename: inferFilename(details.url, kind),
        pageOrigin: details.initiator ?? '',
        detectedAt: Date.now(),
      });
    },
    { urls: ['http://*/*', 'https://*/*'] },
    ['responseHeaders'],
  );
}

async function recordObservation(item: DetectedMedia): Promise<void> {
  if (!(await isMonitorEnabled())) return;
  const settings = await readSettings();
  if (!settings.enabled || pageRestriction(item.url, settings.neverTouch)) return;
  const items = await readSessionItems();
  const deduped = [item, ...items.filter((existing) => existing.id !== item.id)];
  await writeSessionItems(deduped);
  const count = deduped.filter((entry) => entry.tabId === item.tabId).length;
  await chrome.action
    ?.setBadgeText({ tabId: item.tabId, text: count > 0 ? String(Math.min(count, 99)) : '' })
    .catch(() => undefined);
}

export async function mediaRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id || !isRecord(raw))
    throw new Error('Untrusted media request.');
  if (
    sender.url !== chrome.runtime.getURL('media.html') &&
    sender.url !== chrome.runtime.getURL('tools.html') &&
    sender.url !== chrome.runtime.getURL('popup.html')
  )
    throw new Error('Media controls are only available from extension pages.');

  const hasPerm = await chrome.permissions
    .contains({ permissions: ['webRequest'] })
    .catch(() => false);
  if (hasPerm && (await isMonitorEnabled())) attachWebRequestObserver();

  switch (raw.type) {
    case 'status':
      return {
        enabled: await isMonitorEnabled(),
        hasWebRequestPermission: hasPerm,
        items: await readSessionItems(),
      };
    case 'set-enabled': {
      const enable = Boolean(raw.enabled);
      if (enable && !hasPerm)
        throw new Error('Grant the webRequest permission before enabling the Media Monitor.');
      await chrome.storage.local.set({ [MEDIA_MONITOR_KEY]: enable });
      if (enable) attachWebRequestObserver();
      return {
        enabled: await isMonitorEnabled(),
        hasWebRequestPermission: hasPerm,
        items: await readSessionItems(),
      };
    }
    case 'clear': {
      await writeSessionItems([]);
      return {
        enabled: await isMonitorEnabled(),
        hasWebRequestPermission: hasPerm,
        items: [],
      };
    }
    case 'queue-direct': {
      const input = parseAdd(raw.input);
      const id = await enqueueToolDownload(input, sender);
      return { id };
    }
    default:
      throw new Error('Unsupported media action.');
  }
}

if (typeof chrome !== 'undefined') {
  chrome.runtime?.onMessage?.addListener((raw: unknown, sender, respond) => {
    if (!isRecord(raw) || raw.target !== 'media') return false;
    void mediaRoute(raw, sender).then(
      (result) => respond({ ok: true, result }),
      (error: unknown) =>
        respond({
          ok: false,
          error: error instanceof Error ? error.message : 'Media action failed.',
        }),
    );
    return true;
  });

  void isMonitorEnabled()
    .then((enabled) => {
      if (enabled) attachWebRequestObserver();
    })
    .catch(() => undefined);
}
