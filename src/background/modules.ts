import { isRecord, readSettings, SETTINGS_KEY } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { SITE_ADAPTERS } from '../modules/adapters';
import {
  listModuleHealth,
  listSiteModules,
  saveModuleHealth,
  saveSiteModule,
} from '../modules/store';
import type { SiteId, SiteModuleConfig, SiteModuleHealth } from '../modules/types';

const MODULES_SCRIPT_ID = 'pageforge-site-modules';

async function syncSiteModuleScripts(): Promise<void> {
  await chrome.scripting
    ?.unregisterContentScripts({ ids: [MODULES_SCRIPT_ID] })
    .catch(() => undefined);
  const shared = await readSettings();
  if (!shared.enabled) return;
  const configs = await listSiteModules();
  const matches: string[] = [];
  for (const cfg of configs) {
    if (!cfg.enabled) continue;
    const spec = SITE_ADAPTERS[cfg.id];
    const unrestricted = cfg.domains.every(
      (d) => !pageRestriction(`https://${d}/`, shared.neverTouch),
    );
    if (!unrestricted) continue;
    for (const pattern of spec.hostPatterns) {
      if (await chrome.permissions?.contains({ origins: [pattern] }).catch(() => false)) {
        matches.push(pattern);
      }
    }
  }
  if (!matches.length) return;
  await chrome.scripting.registerContentScripts([
    {
      id: MODULES_SCRIPT_ID,
      matches: [...new Set(matches)],
      js: ['modules-content.js'],
      runAt: 'document_idle',
      allFrames: false,
      persistAcrossSessions: true,
      world: 'ISOLATED',
    },
  ]);
}

async function notifySiteModuleTabs(): Promise<void> {
  const tabs = await chrome.tabs?.query({}).catch(() => []);
  await Promise.allSettled(
    tabs.flatMap((t) =>
      t.id === undefined
        ? []
        : [chrome.tabs.sendMessage(t.id, { target: 'modules-page', type: 'refresh' })],
    ),
  );
}

export async function modulesRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id || !isRecord(raw))
    throw new Error('Untrusted site module request.');
  const shared = await readSettings();
  const isUi =
    sender.url === chrome.runtime.getURL('tools.html') ||
    sender.url === chrome.runtime.getURL('media.html') ||
    sender.url === chrome.runtime.getURL('popup.html');
  const isPage = sender.tab?.id !== undefined && sender.frameId === 0 && !isUi;

  if (isPage) {
    if (raw.type === 'page-config') {
      const id = String(raw.siteId ?? '') as SiteId;
      if (
        !shared.enabled ||
        (sender.tab?.url && pageRestriction(sender.tab.url, shared.neverTouch))
      )
        return { config: null };
      const all = await listSiteModules();
      return { config: all.find((c) => c.id === id) ?? null };
    }
    if (raw.type === 'report-health' && isRecord(raw.health)) {
      const h = raw.health as unknown as SiteModuleHealth;
      if (h.id in SITE_ADAPTERS) await saveModuleHealth(h);
      return { ok: true };
    }
    throw new Error('Unsupported site module page message.');
  }

  if (!isUi) throw new Error('Site module configuration requires a PageForge UI page.');

  switch (raw.type) {
    case 'list': {
      const configs = await listSiteModules();
      const health = await listModuleHealth();
      const grants: Record<string, boolean> = {};
      for (const cfg of configs) {
        const spec = SITE_ADAPTERS[cfg.id];
        grants[cfg.id] = (
          await Promise.all(
            spec.hostPatterns.map((p) =>
              chrome.permissions?.contains({ origins: [p] }).catch(() => false),
            ),
          )
        ).some(Boolean);
      }
      return { configs, health, grants };
    }
    case 'save': {
      if (!isRecord(raw.config) || !(String(raw.config.id) in SITE_ADAPTERS))
        throw new Error('Invalid site module configuration.');
      const cfg = raw.config as unknown as SiteModuleConfig;
      await saveSiteModule(cfg);
      await syncSiteModuleScripts();
      await notifySiteModuleTabs();
      return { configs: await listSiteModules(), health: await listModuleHealth() };
    }
    default:
      throw new Error('Unsupported site module action.');
  }
}

chrome.runtime?.onMessage?.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'modules') return false;
  void modulesRoute(raw, sender).then(
    (result) => respond({ ok: true, result }),
    (error: unknown) =>
      respond({
        ok: false,
        error: error instanceof Error ? error.message : 'Site module operation failed.',
      }),
  );
  return true;
});

chrome.storage?.onChanged?.addListener((changes, area) => {
  if (area === 'local' && SETTINGS_KEY in changes) {
    void syncSiteModuleScripts()
      .then(notifySiteModuleTabs)
      .catch(() => undefined);
  }
});

chrome.permissions?.onRemoved?.addListener(() => {
  void syncSiteModuleScripts().catch(() => undefined);
});
