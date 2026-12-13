import { parseList } from './parser';
import { STORE_DOMAINS } from './policy';
import { bundled, cosmeticStarter, annoyanceStarter, consentStarter } from './bundled';
import type { BlockerConfig, CosmeticRule, ParseIssue, Pause } from './types';
type Rule = chrome.declarativeNetRequest.Rule;
export const DYNAMIC_CAP = 5000,
  SESSION_CAP = 1000;
const allow = 'allow' as chrome.declarativeNetRequest.RuleActionType;
const block = 'block' as chrome.declarativeNetRequest.RuleActionType;
const main = 'main_frame' as chrome.declarativeNetRequest.ResourceType;
const allResourceTypes = [
  'main_frame',
  'sub_frame',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xmlhttprequest',
  'ping',
  'csp_report',
  'media',
  'websocket',
  'webtransport',
  'webbundle',
  'other',
] as chrome.declarativeNetRequest.ResourceType[];
export function domainExceptions(domains: string[], base: number, priority: number): Rule[] {
  if (!domains.length) return [];
  return [
    { id: base, priority, action: { type: allow }, condition: { initiatorDomains: domains } },
    { id: base + 1, priority, action: { type: allow }, condition: { requestDomains: domains } },
    {
      id: base + 2,
      priority,
      action: { type: 'allowAllRequests' as chrome.declarativeNetRequest.RuleActionType },
      condition: { requestDomains: domains, resourceTypes: [main] },
    },
  ];
}
export function compile(
  config: BlockerConfig,
  never: string[],
  extensionId: string,
): {
  dynamic: Rule[];
  staticIds: string[];
  cosmetics: CosmeticRule[];
  issues: ParseIssue[];
  conflicts: string[];
} {
  const dynamic: Rule[] = [],
    cosmetics: CosmeticRule[] = [],
    issues: ParseIssue[] = [],
    conflicts: string[] = [];
  const texts = [
    { text: config.custom, enabled: true },
    ...config.lists.filter((l) => l.enabled && (l.group !== 'trackers' || config.trackers)),
  ];
  const network: Rule[] = [];
  for (const item of texts) {
    const parsed = parseList(item.text);
    network.push(...parsed.network);
    cosmetics.push(...parsed.cosmetic);
    issues.push(...parsed.issues);
  }
  if (config.bundledAds) cosmetics.unshift(...parseList(cosmeticStarter).cosmetic);
  if (config.annoyances) cosmetics.push(...parseList(annoyanceStarter).cosmetic);
  if (config.consent) cosmetics.push(...parseList(consentStarter).cosmetic);
  if (cosmetics.length > 200)
    throw new Error('Cosmetic rule quota: at most 200 accepted rules across enabled lists.');
  for (const domain of config.blocklist)
    network.push({
      id: 1,
      priority: 30,
      action: { type: block },
      condition: { requestDomains: [domain], resourceTypes: allResourceTypes },
    });
  for (const domain of config.blocklist)
    if ([...config.allowlist, ...never].some((d) => domain === d || domain.endsWith('.' + d)))
      conflicts.push(`${domain}: allowlist/never-touch overrides blocklist.`);
  const patterns = new Map<string, string>();
  for (const r of network) {
    const k = JSON.stringify(r.condition),
      prior = patterns.get(k);
    if (prior && prior !== r.action.type)
      conflicts.push(
        `Opposing rules for ${r.condition.urlFilter ?? r.condition.requestDomains?.[0] ?? 'same condition'}; allow wins at equal priority.`,
      );
    patterns.set(k, r.action.type);
  }
  if (config.enabled && config.network) {
    dynamic.push(...network.map((r, i) => ({ ...r, id: 1000 + i })));
    const exceptions = [
      ...new Set([
        ...never,
        ...STORE_DOMAINS,
        ...config.allowlist,
        ...config.sites.filter((s) => !s.network).map((s) => s.domain),
      ]),
    ];
    dynamic.push(...domainExceptions(exceptions, 1, 100000));
    dynamic.push({
      id: 4,
      priority: 200000,
      action: { type: allow },
      condition: { initiatorDomains: [extensionId] },
    });
  }
  if (dynamic.length > DYNAMIC_CAP)
    throw new Error(
      `Dynamic quota exceeded: ${dynamic.length}/${DYNAMIC_CAP}. Disable or reduce lists; nothing was applied.`,
    );
  return {
    dynamic,
    staticIds:
      config.enabled && config.network
        ? [
            ...(config.bundledAds ? ['ads'] : []),
            ...(config.trackers && config.bundledTrackers ? ['trackers'] : []),
          ]
        : [],
    cosmetics,
    issues,
    conflicts,
  };
}
export function sessionRules(pauses: Pause[], now = Date.now()): Rule[] {
  const active = pauses.filter((p) => p.until > now);
  if (active.length > 100) throw new Error('At most 100 temporary pauses.');
  const rules = domainExceptions(
    active.map((p) => p.domain),
    1,
    150000,
  );
  if (rules.length > SESSION_CAP) throw new Error('Session rule quota exceeded.');
  return rules;
}
export function staticRules(): Record<string, Rule[]> {
  return Object.fromEntries(
    Object.entries(bundled).map(([id, text]) => [id, parseList(text).network]),
  );
}
