import { isRecord, readSettings, SETTINGS_KEY } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { storeConfig } from '../blocker/store';
import { defaults, domainList, listUrl } from '../blocker/config';
import { compile } from '../blocker/compile';
import { exempt, matchingCosmetics, siteEnabled } from '../blocker/policy';
import { validateSelector } from '../blocker/selectors';
import {
  serialBlocker,
  applyBlocker,
  blockerStatus,
  readPauses,
  setPauses,
  restoreBlocker,
  listenBlockerAlarms,
} from './blocker-state';
import type { MatchSnapshot, PageConfig } from '../blocker/types';
async function currentTab(): Promise<chrome.tabs.Tab & { id: number; url: string }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const reason = pageRestriction(tab?.url, (await readSettings()).neverTouch);
  if (reason || tab?.id === undefined || !tab.url) throw new Error(reason ?? 'No active tab.');
  return { ...tab, id: tab.id, url: tab.url };
}
async function pageConfig(url: string | undefined): Promise<PageConfig> {
  const config = await storeConfig(),
    shared = await readSettings();
  if (pageRestriction(url, shared.neverTouch) || !shared.enabled)
    return { enabled: false, rules: [], restoreScroll: false };
  const parsedUrl = new URL(url ?? '');
  const host = parsedUrl.hostname;
  if (!(await chrome.permissions.contains({ origins: [`${parsedUrl.protocol}//${host}/*`] })))
    return { enabled: false, rules: [], restoreScroll: false };
  const allowed =
    !exempt(host, config, shared.neverTouch, await readPauses()) &&
    siteEnabled(host, config, 'cosmetic');
  const scoped =
    config.allCosmeticSites ||
    config.cosmeticSites.some((d) => host === d || host.endsWith('.' + d));
  return {
    enabled: allowed && scoped,
    rules:
      allowed && scoped
        ? matchingCosmetics(compile(config, shared.neverTouch, chrome.runtime.id).cosmetics, host)
        : [],
    restoreScroll: config.consent || config.annoyances,
  };
}
export async function blockerRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id || !isRecord(raw))
    throw new Error('Untrusted blocker message.');
  const popup = sender.url === chrome.runtime.getURL('popup.html');
  const dashboard = sender.url === chrome.runtime.getURL('blocker.html');
  const page = sender.tab?.id !== undefined && sender.frameId === 0 && !popup && !dashboard;
  if (page) {
    if (raw.type === 'page-config') return pageConfig(sender.url);
    const reason = pageRestriction(sender.url, (await readSettings()).neverTouch);
    if (reason) throw new Error(reason);
    if (raw.type === 'save-selector' || raw.type === 'remove-selector') {
      if (typeof raw.selector !== 'string') throw new Error('Invalid selector.');
      const selector = validateSelector(raw.selector),
        domain = new URL(sender.url ?? '').hostname;
      const config = await storeConfig();
      if (!config.enabled || !(await pageConfig(sender.url)).enabled)
        throw new Error('Enable cosmetic protection for this site first.');
      const line = `${domain}##${selector}`;
      const lines = config.custom.split('\n').filter((l) => l !== line);
      if (raw.type === 'save-selector') lines.push(line);
      config.custom = lines.filter(Boolean).join('\n');
      await applyBlocker(config, true, raw.type === 'remove-selector' ? sender.tab?.id : undefined);
      return { selector };
    }
    throw new Error('Page cannot configure global blocker settings.');
  }
  if (!popup && !dashboard) throw new Error('Open the blocker dashboard or toolbar first.');
  if (raw.type === 'status') return blockerStatus();
  if (dashboard && raw.type === 'apply') return applyBlocker(raw.config);
  if (dashboard && raw.type === 'reset') {
    await setPauses([]);
    await chrome.storage.session.remove('pageforge.blocker-recent');
    return applyBlocker(defaults());
  }
  if (dashboard && raw.type === 'check-list-url') {
    const url = listUrl(raw.url),
      reason = pageRestriction(url, (await readSettings()).neverTouch);
    if (reason) throw new Error(reason);
    return { url };
  }
  if (dashboard && raw.type === 'pause') {
    const domains = domainList([raw.domain]);
    if (domains.length !== 1) throw new Error('One hostname required.');
    if (!(await chrome.permissions.contains({ permissions: ['alarms'] })))
      throw new Error('Alarms permission is required for automatic restoration.');
    const domain = domains[0] ?? '';
    await setPauses([
      ...(await readPauses()).filter((p) => p.domain !== domain),
      { domain, until: Date.now() + 5 * 60000 },
    ]);
    return applyBlocker(await storeConfig(), false);
  }
  if (dashboard && raw.type === 'resume') {
    await setPauses((await readPauses()).filter((p) => p.domain !== raw.domain));
    return applyBlocker(await storeConfig(), false);
  }
  if (popup && raw.type === 'site-toggle') {
    const tab = await currentTab(),
      host = new URL(tab.url).hostname,
      config = await storeConfig();
    config.allowlist = config.allowlist.includes(host)
      ? config.allowlist.filter((d) => d !== host)
      : [...config.allowlist, host];
    return applyBlocker(config);
  }
  if (popup && raw.type === 'matches') {
    const tab = await currentTab();
    // activeTab only; no debug permission, URLs, headers, or passive history collection.
    const data = await chrome.declarativeNetRequest.getMatchedRules({
      tabId: tab.id,
      minTimeStamp: Date.now() - 5 * 60000,
    });
    const config = await storeConfig(),
      shared = await readSettings();
    const dynamic = compile(config, shared.neverTouch, chrome.runtime.id).dynamic;
    const blocks = data.rulesMatchedInfo.filter((m) =>
      m.rule.rulesetId === '_dynamic'
        ? dynamic.some((r) => r.id === m.rule.ruleId && r.action.type === 'block')
        : ['ads', 'trackers'].includes(m.rule.rulesetId),
    );
    const snapshot: MatchSnapshot = {
      at: Date.now(),
      count: blocks.length,
      matches: blocks
        .slice(-100)
        .reverse()
        .map((m) => ({
          ruleId: m.rule.ruleId,
          rulesetId: m.rule.rulesetId,
          timeStamp: m.timeStamp,
        })),
    };
    await chrome.storage.session.set({ 'pageforge.blocker-recent': snapshot });
    return snapshot;
  }
  if (popup && ['zap', 'undo-page', 'page-diagnostics'].includes(String(raw.type))) {
    const tab = await currentTab();
    if (raw.type === 'zap') {
      const config = await pageConfig(tab.url);
      if (!config.enabled)
        throw new Error('Enable protection and grant this site cosmetic access in Blocker first.');
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['blocker-content.js'],
        world: 'ISOLATED',
      });
    }
    return chrome.tabs.sendMessage(tab.id, { target: 'blocker-page', type: raw.type });
  }
  throw new Error('Unsupported blocker action.');
}
chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'blocker') return false;
  void serialBlocker(() => blockerRoute(raw, sender)).then(
    (result) => respond({ ok: true, result }),
    (e) => respond({ ok: false, error: e instanceof Error ? e.message : 'Blocker action failed.' }),
  );
  return true;
});
listenBlockerAlarms();
chrome.runtime.onStartup.addListener(() => {
  void serialBlocker(restoreBlocker).catch(() => undefined);
});
chrome.runtime.onInstalled.addListener(() => {
  void serialBlocker(restoreBlocker).catch(() => undefined);
});
chrome.permissions.onAdded.addListener(() => {
  listenBlockerAlarms();
  void serialBlocker(restoreBlocker).catch(() => undefined);
});
chrome.permissions.onRemoved.addListener(() => {
  void serialBlocker(restoreBlocker).catch(() => undefined);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY])
    void serialBlocker(restoreBlocker).catch(() => undefined);
});
// Reconcile expired pauses and interrupted updates whenever MV3 wakes; no timer keepalive.
void serialBlocker(restoreBlocker).catch(() => undefined);
