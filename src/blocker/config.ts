import { isRecord, parseDomains } from '../shared/settings';
import { MAX_TEXT, parseList } from './parser';
import type { BlockerConfig, FilterList, Group, SitePolicy } from './types';
export const BLOCKER_KEY = 'pageforge.blocker.v1';
export function defaults(): BlockerConfig {
  return {
    version: 1,
    enabled: false,
    network: true,
    cosmetic: true,
    trackers: true,
    popup: false,
    consent: false,
    annoyances: false,
    allCosmeticSites: false,
    cosmeticSites: [],
    popupSites: [],
    allowlist: [],
    blocklist: [],
    sites: [],
    bundledAds: true,
    bundledTrackers: true,
    custom: '',
    lists: [],
  };
}
export function domainList(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((v): v is string => typeof v === 'string'))
    throw new Error('Expected hostname list.');
  const result = parseDomains(value.join('\n'));
  if (result.some((d) => !d.includes('.') && d !== 'localhost'))
    throw new Error('Top-level domains are too broad.');
  return result;
}
export function listUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Invalid list URL.');
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(
      'Use a public HTTP(S) list URL without credentials, query tokens or fragments.',
    );
  return url.href;
}
function filterList(v: unknown): FilterList {
  if (
    !isRecord(v) ||
    typeof v.id !== 'string' ||
    !/^[a-z0-9-]{1,64}$/u.test(v.id) ||
    typeof v.name !== 'string' ||
    !v.name.trim() ||
    v.name.length > 100 ||
    typeof v.enabled !== 'boolean' ||
    !['ads', 'trackers', 'security', 'custom'].includes(String(v.group)) ||
    typeof v.text !== 'string' ||
    v.text.length > MAX_TEXT ||
    typeof v.revision !== 'number' ||
    !Number.isSafeInteger(v.revision) ||
    v.revision < 1 ||
    typeof v.updatedAt !== 'number' ||
    !Number.isSafeInteger(v.updatedAt) ||
    v.updatedAt < 0 ||
    typeof v.digest !== 'string' ||
    !/^[a-f0-9]{64}$/u.test(v.digest)
  )
    throw new Error('Invalid filter list record.');
  return {
    id: v.id,
    name: v.name,
    enabled: v.enabled,
    group: v.group as Group,
    text: v.text,
    source: v.source === null ? null : listUrl(v.source),
    revision: v.revision,
    updatedAt: v.updatedAt,
    digest: v.digest,
  };
}
export function parseConfig(raw: unknown): BlockerConfig {
  if (!isRecord(raw) || raw.version !== 1) throw new Error('Unsupported blocker configuration.');
  const next = defaults();
  for (const key of [
    'enabled',
    'network',
    'cosmetic',
    'trackers',
    'popup',
    'consent',
    'annoyances',
    'allCosmeticSites',
    'bundledAds',
    'bundledTrackers',
  ] as const) {
    if (typeof raw[key] !== 'boolean') throw new Error('Invalid protection switch.');
    next[key] = raw[key];
  }
  for (const key of ['cosmeticSites', 'popupSites', 'allowlist', 'blocklist'] as const)
    next[key] = domainList(raw[key]);
  if (typeof raw.custom !== 'string' || raw.custom.length > 100000)
    throw new Error('Custom rules are limited to 100,000 characters.');
  next.custom = raw.custom;
  if (!Array.isArray(raw.lists) || raw.lists.length > 12) throw new Error('Use at most 12 lists.');
  next.lists = raw.lists.map(filterList);
  if (
    new Set(next.lists.map((l) => l.id)).size !== next.lists.length ||
    next.lists.reduce((n, l) => n + l.text.length, 0) > 4 * MAX_TEXT
  )
    throw new Error('Duplicate list ID or 8 MiB aggregate list limit.');
  if (!Array.isArray(raw.sites) || raw.sites.length > 200)
    throw new Error('Use at most 200 site exceptions.');
  next.sites = raw.sites.map((v: unknown): SitePolicy => {
    if (
      !isRecord(v) ||
      typeof v.domain !== 'string' ||
      typeof v.network !== 'boolean' ||
      typeof v.cosmetic !== 'boolean' ||
      typeof v.popup !== 'boolean'
    )
      throw new Error('Invalid site exception.');
    const names = domainList([v.domain]);
    if (names.length !== 1) throw new Error('One hostname required.');
    return { domain: names[0] ?? '', network: v.network, cosmetic: v.cosmetic, popup: v.popup };
  });
  if (new Set(next.sites.map((s) => s.domain)).size !== next.sites.length)
    throw new Error('Duplicate site exception.');
  return next;
}
export function importConfig(text: string): BlockerConfig {
  if (text.length > 10 * MAX_TEXT) throw new Error('Configuration file is too large.');
  const result = parseConfig(JSON.parse(text) as unknown);
  // Imports are reviewed before protection is activated, never grant permissions or fetch URLs.
  result.enabled = false;
  return result;
}
export function customIssues(config: BlockerConfig): string[] {
  return parseList(config.custom).issues.map((i) => `Line ${i.line}: ${i.reason}`);
}
