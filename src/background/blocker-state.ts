import { sitePatterns } from '../blocker/policy';
import { storeConfig } from '../blocker/store';
import { compile } from '../blocker/compile';
import { installRules } from '../blocker/install';
import { BLOCKER_KEY, parseConfig, customIssues } from '../blocker/config';
import { readSettings } from '../shared/settings';
import { STORE_DOMAINS } from '../blocker/policy';
import type { BlockerConfig, Pause, BlockerStatus } from '../blocker/types';
const PAUSES = 'pageforge.blocker-pauses',
  ALARM = 'pageforge-blocker-resume';
export let lastBlockerError = '';
let tail = Promise.resolve();
export function serialBlocker<T>(action: () => Promise<T>): Promise<T> {
  const next = tail.catch(() => undefined).then(action);
  tail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
export async function readPauses(): Promise<Pause[]> {
  const data = (await chrome.storage.session.get(PAUSES))[PAUSES] as Pause[] | undefined;
  return (data ?? [])
    .filter(
      (p) => typeof p.domain === 'string' && Number.isSafeInteger(p.until) && p.until > Date.now(),
    )
    .slice(0, 100);
}
export async function setPauses(pauses: Pause[]): Promise<void> {
  await chrome.storage.session.set({ [PAUSES]: pauses });
  if (await chrome.permissions.contains({ permissions: ['alarms'] })) {
    await chrome.alarms.clear(ALARM);
    if (pauses.length)
      await chrome.alarms.create(ALARM, { when: Math.min(...pauses.map((p) => p.until)) });
  }
}
async function popupSettings(
  config: BlockerConfig,
  never: string[],
  pauses: Pause[],
): Promise<void> {
  if (!(await chrome.permissions.contains({ permissions: ['contentSettings'] }))) return;
  await chrome.contentSettings.popups.clear({ scope: 'regular' });
  if (!config.enabled || !config.popup) return;
  const excluded = [
    ...never,
    ...STORE_DOMAINS,
    ...config.allowlist,
    ...pauses.map((p) => p.domain),
    ...config.sites.filter((s) => !s.popup).map((s) => s.domain),
  ];
  // Exact explicitly selected hosts only. Skipping exceptions reveals the user's native setting,
  // rather than forcing popups allowed on a bank/login site to escape a broad override.
  for (const domain of config.popupSites) {
    if (excluded.some((d) => domain === d || domain.endsWith('.' + d))) continue;
    for (const scheme of ['http', 'https'])
      await chrome.contentSettings.popups.set({
        primaryPattern: `${scheme}://${domain}/*`,
        setting: 'block',
        scope: 'regular',
      });
  }
}
async function contentRegistration(config: BlockerConfig, never: string[]): Promise<void> {
  await chrome.scripting
    .unregisterContentScripts({ ids: ['pageforge-blocker'] })
    .catch(() => undefined);
  if (!config.enabled || !config.cosmetic) return;
  const patterns = config.allCosmeticSites
    ? ['http://*/*', 'https://*/*']
    : config.cosmeticSites.flatMap(sitePatterns);
  const granted: string[] = [];
  for (const origin of patterns)
    if (await chrome.permissions.contains({ origins: [origin] })) granted.push(origin);
  if (granted.length)
    await chrome.scripting.registerContentScripts([
      {
        id: 'pageforge-blocker',
        matches: granted,
        excludeMatches: [...never, ...STORE_DOMAINS, ...config.allowlist].flatMap(sitePatterns),
        js: ['blocker-content.js'],
        runAt: 'document_start',
        allFrames: false,
        persistAcrossSessions: true,
        world: 'ISOLATED',
      },
    ]);
}
export async function notifyPages(skipTabId?: number): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(
    tabs.flatMap((t) =>
      t.id === undefined || t.id === skipTabId
        ? []
        : [chrome.tabs.sendMessage(t.id, { target: 'blocker-page', type: 'refresh' })],
    ),
  );
}
export async function applyBlocker(
  raw: unknown,
  persist = true,
  skipRefreshTabId?: number,
): Promise<BlockerStatus> {
  const config = parseConfig(raw),
    old = await storeConfig(),
    shared = await readSettings(),
    pauses = await readPauses();
  const dnr = await chrome.permissions.contains({ permissions: ['declarativeNetRequest'] });
  if (config.enabled && config.network && !dnr)
    throw new Error('Enable network protection permission first.');
  if (
    config.enabled &&
    config.popup &&
    !(await chrome.permissions.contains({ permissions: ['contentSettings'] }))
  )
    throw new Error('Popup control permission is missing.');
  const invalidCustom = customIssues(config);
  if (invalidCustom.length) throw new Error(invalidCustom[0]);
  compile(config, shared.neverTouch, chrome.runtime.id);
  try {
    if (dnr)
      await installRules(
        chrome.declarativeNetRequest,
        config,
        shared.neverTouch,
        chrome.runtime.id,
        pauses,
      );
    await popupSettings(config, shared.neverTouch, pauses);
    await contentRegistration(config, shared.neverTouch);
    if (persist) await storeConfig(config);
    await chrome.storage.local.set({
      [BLOCKER_KEY]: { enabled: config.enabled, updatedAt: Date.now() },
    });
    if (dnr)
      await chrome.declarativeNetRequest.setExtensionActionOptions({
        displayActionCountAsBadgeText: config.enabled && config.network,
      });
    await notifyPages(skipRefreshTabId);
    lastBlockerError = '';
  } catch (e) {
    lastBlockerError = e instanceof Error ? e.message : 'Blocker update failed.';
    try {
      if (persist) await storeConfig(old);
      if (dnr)
        await installRules(
          chrome.declarativeNetRequest,
          old,
          shared.neverTouch,
          chrome.runtime.id,
          pauses,
        );
      await popupSettings(old, shared.neverTouch, pauses);
      await contentRegistration(old, shared.neverTouch);
    } catch {
      lastBlockerError += ' Restoration failed; disable the extension and reload.';
    }
    throw new Error(lastBlockerError, { cause: e });
  }
  return blockerStatus();
}
export async function blockerStatus(): Promise<BlockerStatus> {
  const config = await storeConfig(),
    shared = await readSettings(),
    plan = compile(config, shared.neverTouch, chrome.runtime.id);
  const granted = await chrome.permissions.contains({ permissions: ['declarativeNetRequest'] });
  const recent = (await chrome.storage.session.get('pageforge.blocker-recent'))[
    'pageforge.blocker-recent'
  ] as BlockerStatus['recent'] | undefined;
  if (recent && Date.now() - recent.at >= 5 * 60000)
    await chrome.storage.session.remove('pageforge.blocker-recent');
  return {
    config,
    dynamicCount: granted ? (await chrome.declarativeNetRequest.getDynamicRules()).length : 0,
    staticSets: granted ? await chrome.declarativeNetRequest.getEnabledRulesets() : [],
    issues: plan.issues,
    conflicts: plan.conflicts,
    pauses: await readPauses(),
    error: lastBlockerError,
    recent: recent && Date.now() - recent.at < 5 * 60000 ? recent : null,
  };
}
export async function restoreBlocker(): Promise<void> {
  await setPauses(await readPauses());
  const config = await storeConfig();
  if (
    config.enabled &&
    config.network &&
    !(await chrome.permissions.contains({ permissions: ['declarativeNetRequest'] }))
  )
    config.network = false;
  if (config.popup && !(await chrome.permissions.contains({ permissions: ['contentSettings'] })))
    config.popup = false;
  await applyBlocker(config);
}
let listening = false;
export function listenBlockerAlarms(): void {
  if (listening || !chrome.alarms?.onAlarm) return;
  listening = true;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void serialBlocker(restoreBlocker).catch(() => undefined);
  });
}
