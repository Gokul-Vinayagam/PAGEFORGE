import { isRecord, readSettings } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { TRACKING_QUERY_PARAMS } from '../powertools/clean-url';
import {
  deleteTabSession,
  deleteUaRule,
  listTabSessions,
  listUaRules,
  readDnrPrefs,
  readVideoSpeedMap,
  saveTabSession,
  saveUaRule,
  saveVideoSpeedForHost,
  writeDnrPrefs,
} from '../powertools/store';
import type { UaOverrideRule } from '../powertools/types';

const DNR_HTTPS_ID = 200_001;
const DNR_TRACKING_ID = 200_002;
const DNR_UA_BASE_ID = 210_000;
const POWERTOOLS_SCRIPT_FILE = 'powertools-content.js';

const ALLOWED_EXTENSION_PAGES = new Set([
  'popup.html',
  'downloads.html',
  'blocker.html',
  'editor.html',
  'scripts.html',
  'media.html',
  'tools.html',
  'options.html',
]);

async function activeWebTab(): Promise<chrome.tabs.Tab & { id: number; url: string }> {
  const shared = await readSettings();
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active?.id !== undefined && active.url) {
    const proto = new URL(active.url).protocol;
    if (proto === 'http:' || proto === 'https:') {
      const blocked = pageRestriction(active.url, shared.neverTouch);
      if (blocked) throw new Error(blocked);
      return active as chrome.tabs.Tab & { id: number; url: string };
    }
  }
  const all = await chrome.tabs.query({ currentWindow: true });
  const recent = all
    .filter(
      (t): t is chrome.tabs.Tab & { id: number; url: string } =>
        t.id !== undefined &&
        typeof t.url === 'string' &&
        (t.url.startsWith('http://') || t.url.startsWith('https://')) &&
        !pageRestriction(t.url, shared.neverTouch),
    )
    .sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
  if (!recent) throw new Error('Open an http:// or https:// tab to run page tools.');
  return recent;
}

async function withVisibleTargetTab<T>(
  tab: chrome.tabs.Tab & { id: number; url: string },
  sender: chrome.runtime.MessageSender,
  action: () => Promise<T>,
): Promise<T> {
  const callerTabId = sender.tab?.id;
  const shouldRestore = callerTabId !== undefined && callerTabId !== tab.id;
  if (shouldRestore) {
    await chrome.tabs.update(tab.id, { active: true });
    await new Promise((r) => setTimeout(r, 90));
  }
  try {
    return await action();
  } finally {
    if (shouldRestore) {
      await chrome.tabs.update(callerTabId, { active: true }).catch(() => undefined);
    }
  }
}

async function ensureInjectedTab(
  tabId: number,
  allFrames = false,
): Promise<chrome.tabs.Tab & { id: number; url: string }> {
  const tab = await activeWebTab();
  if (tab.id !== tabId) throw new Error('Active tab changed.');
  await chrome.scripting.executeScript({
    target: { tabId, allFrames },
    files: [POWERTOOLS_SCRIPT_FILE],
  });
  return tab;
}

export async function syncPowerToolsDnr(): Promise<void> {
  if (!chrome.declarativeNetRequest) return;
  const shared = await readSettings();
  const prefs = await readDnrPrefs();
  const uaRules = await listUaRules();
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.filter((r) => r.id >= 200_000).map((r) => r.id);

  const addRules: chrome.declarativeNetRequest.Rule[] = [];
  if (shared.enabled) {
    if (prefs.upgradeHttps) {
      addRules.push({
        id: DNR_HTTPS_ID,
        priority: 1,
        action: { type: 'upgradeScheme' },
        condition: {
          urlFilter: 'http://*/*',
          excludedRequestDomains: ['localhost', '127.0.0.1', ...shared.neverTouch],
          resourceTypes: ['main_frame', 'sub_frame'],
        },
      });
    }
    if (prefs.stripTrackingParams) {
      addRules.push({
        id: DNR_TRACKING_ID,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            transform: {
              queryTransform: {
                removeParams: [...TRACKING_QUERY_PARAMS],
              },
            },
          },
        },
        condition: {
          urlFilter: '*',
          excludedRequestDomains: ['localhost', '127.0.0.1', ...shared.neverTouch],
          resourceTypes: ['main_frame'],
        },
      });
    }
    uaRules
      .filter((r) => r.enabled && r.domain.trim() && r.userAgent.trim())
      .forEach((rule, idx) => {
        if (pageRestriction(`https://${rule.domain}/`, shared.neverTouch)) return;
        addRules.push({
          id: DNR_UA_BASE_ID + idx,
          priority: 2,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [{ header: 'User-Agent', operation: 'set', value: rule.userAgent }],
          },
          condition: {
            requestDomains: [rule.domain.toLowerCase()],
            resourceTypes: ['main_frame', 'sub_frame', 'xmlhttprequest', 'media', 'other'],
          },
        });
      });
  }

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
}

function normalizeUrlForDuplicate(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = '';
    return u.href;
  } catch {
    return raw;
  }
}

export async function powertoolsRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id || !isRecord(raw))
    throw new Error('Untrusted power tools request.');

  if (raw.type === 'open-page') {
    const page = String(raw.page ?? '');
    if (!ALLOWED_EXTENSION_PAGES.has(page)) throw new Error('Invalid destination page.');
    await chrome.tabs.create({ url: chrome.runtime.getURL(page) });
    return { opened: page };
  }

  const toolsUi =
    sender.url === chrome.runtime.getURL('tools.html') ||
    sender.url === chrome.runtime.getURL('popup.html') ||
    sender.url === chrome.runtime.getURL('downloads.html');
  if (!toolsUi) throw new Error('Power tools actions require a PageForge UI page.');

  switch (raw.type) {
    case 'state': {
      const [sessions, uaRules, dnrPrefs, videoSpeeds] = await Promise.all([
        listTabSessions(),
        listUaRules(),
        readDnrPrefs(),
        readVideoSpeedMap(),
      ]);
      const hasTabs = await chrome.permissions
        .contains({ permissions: ['tabs'] })
        .catch(() => false);
      const hasNative = await chrome.permissions
        .contains({ permissions: ['nativeMessaging'] })
        .catch(() => false);
      const latestCapture = chrome.storage?.session
        ? (((await chrome.storage.session.get('pageforge_latest_capture'))
            .pageforge_latest_capture as string | undefined) ?? null)
        : null;
      return { sessions, uaRules, dnrPrefs, videoSpeeds, hasTabs, hasNative, latestCapture };
    }
    case 'save-capture': {
      const dataUrl = String(raw.dataUrl ?? '');
      if (!dataUrl.startsWith('data:image/')) throw new Error('Invalid capture data URL.');
      if (chrome.storage?.session) {
        await chrome.storage.session.set({ pageforge_latest_capture: dataUrl });
      }
      return { saved: true };
    }
    case 'extract-tab': {
      const tab = await activeWebTab();
      await ensureInjectedTab(tab.id, false);
      const reply = (await chrome.tabs.sendMessage(tab.id, {
        target: 'powertools-page',
        type: 'extract',
      })) as { ok: boolean; result: unknown; error?: string };
      if (!reply?.ok) throw new Error(reply?.error ?? 'Failed to inspect active tab.');
      return reply.result;
    }
    case 'video-status': {
      const tab = await activeWebTab();
      await ensureInjectedTab(tab.id, Boolean(raw.allFrames));
      const reply = (await chrome.tabs.sendMessage(tab.id, {
        target: 'powertools-page',
        type: 'video-status',
      })) as { ok: boolean; result: unknown; error?: string };
      if (!reply?.ok) throw new Error(reply?.error ?? 'Unable to inspect video status.');
      return reply.result;
    }
    case 'video-control': {
      const tab = await activeWebTab();
      await ensureInjectedTab(tab.id, Boolean(raw.allFrames));
      const action = String(raw.action ?? '');
      const value = typeof raw.value === 'number' ? raw.value : undefined;
      const reply = (await chrome.tabs.sendMessage(tab.id, {
        target: 'powertools-page',
        type: 'video-control',
        action,
        ...(value !== undefined ? { value } : {}),
      })) as { ok: boolean; result: unknown; error?: string };
      if (!reply?.ok) throw new Error(reply?.error ?? 'Video control failed.');
      if (action === 'speed' && value !== undefined && raw.rememberSite) {
        const host = new URL(tab.url).hostname;
        await saveVideoSpeedForHost(host, value);
      }
      return reply.result;
    }
    case 'capture-visible': {
      const tab = await activeWebTab();
      return withVisibleTargetTab(tab, sender, async () => {
        try {
          const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
          if (chrome.storage?.session) {
            await chrome.storage.session.set({ pageforge_latest_capture: dataUrl });
          }
          return { dataUrl, url: tab.url, title: tab.title ?? 'screenshot' };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('activeTab') || msg.includes('<all_urls>')) {
            throw new Error(
              'Click the PageForge toolbar popup on your target tab and choose Capture tab PNG, or use "Share & capture tab" below.',
              { cause: err },
            );
          }
          throw err;
        }
      });
    }
    case 'pick-rect': {
      const tab = await activeWebTab();
      await ensureInjectedTab(tab.id, false);
      return withVisibleTargetTab(tab, sender, async () => {
        const reply = (await chrome.tabs.sendMessage(tab.id, {
          target: 'powertools-page',
          type: 'pick-screenshot-rect',
        })) as { ok: boolean; result?: { rect: unknown } };
        return reply?.result ?? { rect: null };
      });
    }
    case 'scroll-metrics': {
      const tab = await activeWebTab();
      await ensureInjectedTab(tab.id, false);
      const reply = (await chrome.tabs.sendMessage(tab.id, {
        target: 'powertools-page',
        type: 'scroll-metrics',
      })) as { ok: boolean; result: unknown };
      return reply.result;
    }
    case 'scroll-capture-step': {
      const tab = await activeWebTab();
      await chrome.tabs.sendMessage(tab.id, {
        target: 'powertools-page',
        type: 'scroll-to',
        y: Number(raw.y ?? 0),
        hideFixed: Boolean(raw.hideFixed),
      });
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      return { dataUrl };
    }
    case 'scroll-restore': {
      const tab = await activeWebTab();
      await chrome.tabs.sendMessage(tab.id, {
        target: 'powertools-page',
        type: 'scroll-restore',
        y: Number(raw.y ?? 0),
      });
      return { ok: true };
    }
    case 'suspend-inactive': {
      if (!(await chrome.permissions.contains({ permissions: ['tabs'] })))
        throw new Error('Grant the optional tabs permission first.');
      const shared = await readSettings();
      const tabs = await chrome.tabs.query({});
      let discardedCount = 0;
      for (const tab of tabs) {
        if (
          tab.id === undefined ||
          tab.active ||
          tab.pinned ||
          tab.audible ||
          tab.discarded ||
          !tab.url ||
          (!tab.url.startsWith('http://') && !tab.url.startsWith('https://')) ||
          pageRestriction(tab.url, shared.neverTouch)
        )
          continue;
        await chrome.tabs.discard(tab.id).catch(() => undefined);
        discardedCount++;
      }
      return { discardedCount };
    }
    case 'close-duplicates': {
      if (!(await chrome.permissions.contains({ permissions: ['tabs'] })))
        throw new Error('Grant the optional tabs permission first.');
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const seen = new Set<string>();
      const toClose: number[] = [];
      for (const tab of tabs) {
        const url = tab.url ?? '';
        if (!url) continue;
        const norm = normalizeUrlForDuplicate(url);
        if (seen.has(norm) && !tab.active && !tab.pinned && tab.id !== undefined) {
          toClose.push(tab.id);
        } else {
          seen.add(norm);
        }
      }
      if (toClose.length) await chrome.tabs.remove(toClose);
      return { closedCount: toClose.length };
    }
    case 'save-session': {
      if (!(await chrome.permissions.contains({ permissions: ['tabs'] })))
        throw new Error('Grant the optional tabs permission first.');
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const cleanTabs = tabs
        .filter((t) => t.url && (t.url.startsWith('http://') || t.url.startsWith('https://')))
        .map((t) => ({
          url: t.url ?? '',
          title: t.title ?? t.url ?? '',
          pinned: Boolean(t.pinned),
        }));
      if (!cleanTabs.length) throw new Error('No HTTP/HTTPS tabs found to save in this window.');
      const name = String(raw.name ?? '').trim() || `Session (${cleanTabs.length} tabs)`;
      const session = {
        id: crypto.randomUUID(),
        name: name.slice(0, 80),
        createdAt: Date.now(),
        tabs: cleanTabs,
      };
      await saveTabSession(session);
      return { session, sessions: await listTabSessions() };
    }
    case 'restore-session': {
      const sessions = await listTabSessions();
      const target = sessions.find((s) => s.id === String(raw.id ?? ''));
      if (!target) throw new Error('Saved tab session not found.');
      for (const entry of target.tabs.slice(0, 30)) {
        if (entry.url.startsWith('http://') || entry.url.startsWith('https://')) {
          await chrome.tabs.create({ url: entry.url, active: false, pinned: entry.pinned });
        }
      }
      return { restored: target.tabs.length };
    }
    case 'delete-session': {
      await deleteTabSession(String(raw.id ?? ''));
      return { sessions: await listTabSessions() };
    }
    case 'open-links': {
      const urls = Array.isArray(raw.urls) ? (raw.urls as unknown[]) : [];
      let opened = 0;
      for (const item of urls.slice(0, 20)) {
        if (
          typeof item === 'string' &&
          (item.startsWith('http://') || item.startsWith('https://'))
        ) {
          await chrome.tabs.create({ url: item, active: false });
          opened++;
        }
      }
      return { opened };
    }
    case 'save-dnr-prefs': {
      const prefs = {
        stripTrackingParams: Boolean(raw.stripTrackingParams),
        upgradeHttps: Boolean(raw.upgradeHttps),
      };
      await writeDnrPrefs(prefs);
      await syncPowerToolsDnr();
      return { dnrPrefs: prefs };
    }
    case 'save-ua': {
      const domain = String(raw.domain ?? '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//u, '')
        .replace(/\/.*$/u, '');
      const userAgent = String(raw.userAgent ?? '').trim();
      if (!domain || !/^[a-z0-9.-]+$/u.test(domain))
        throw new Error('Enter a valid hostname such as example.com.');
      if (!userAgent) throw new Error('User-Agent string cannot be empty.');
      const rule: UaOverrideRule = {
        id: String(raw.id || domain),
        domain,
        userAgent: userAgent.slice(0, 300),
        enabled: raw.enabled !== false,
      };
      await saveUaRule(rule);
      await syncPowerToolsDnr();
      return { uaRules: await listUaRules() };
    }
    case 'delete-ua': {
      await deleteUaRule(String(raw.id ?? ''));
      await syncPowerToolsDnr();
      return { uaRules: await listUaRules() };
    }
    case 'native-ping': {
      if (!(await chrome.permissions.contains({ permissions: ['nativeMessaging'] })))
        throw new Error('Grant the optional nativeMessaging permission first.');
      try {
        const res: unknown = await chrome.runtime.sendNativeMessage('com.pageforge.helper', {
          action: 'ping',
        });
        return { connected: true, reply: res };
      } catch (err: unknown) {
        return {
          connected: false,
          error:
            err instanceof Error
              ? err.message
              : 'Native helper not installed. Run native-host/install-windows.ps1 if desired.',
        };
      }
    }
    default:
      throw new Error('Unsupported power tools command.');
  }
}

async function handlePaletteCommand(): Promise<void> {
  try {
    const tab = await activeWebTab();
    await ensureInjectedTab(tab.id, false);
    await chrome.tabs.sendMessage(tab.id, { target: 'powertools-page', type: 'palette-toggle' });
  } catch {
    await chrome.runtime
      .sendMessage({ target: 'pageforge-palette', type: 'toggle' })
      .catch(() => undefined);
  }
}

if (typeof chrome !== 'undefined') {
  chrome.runtime?.onMessage?.addListener((raw: unknown, sender, respond) => {
    if (!isRecord(raw) || raw.target !== 'powertools') return false;
    void powertoolsRoute(raw, sender).then(
      (result) => respond({ ok: true, result }),
      (error: unknown) =>
        respond({
          ok: false,
          error: error instanceof Error ? error.message : 'Power tools action failed.',
        }),
    );
    return true;
  });

  chrome.commands?.onCommand?.addListener((command) => {
    if (command === 'command-palette') void handlePaletteCommand();
  });

  chrome.tabs?.onUpdated?.addListener((tabId, info, tab) => {
    const tabUrl = tab.url;
    if (info.status !== 'complete' || !tabUrl) return;
    if (!tabUrl.startsWith('http://') && !tabUrl.startsWith('https://')) return;
    void (async () => {
      const shared = await readSettings();
      if (!shared.enabled || pageRestriction(tabUrl, shared.neverTouch)) return;
      const parsed = new URL(tabUrl);
      const speeds = await readVideoSpeedMap();
      const speed = speeds[parsed.hostname];
      if (!speed || speed === 1) return;
      if (!(await chrome.permissions.contains({ origins: [`${parsed.origin}/*`] }))) return;
      await chrome.scripting
        .executeScript({ target: { tabId, allFrames: false }, files: [POWERTOOLS_SCRIPT_FILE] })
        .catch(() => undefined);
      await chrome.tabs
        .sendMessage(tabId, { target: 'powertools-page', type: 'apply-speed', speed })
        .catch(() => undefined);
    })().catch(() => undefined);
  });
}
