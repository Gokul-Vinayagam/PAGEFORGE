export type Group = 'ads' | 'trackers' | 'security' | 'custom';
export interface CosmeticRule {
  domains: string[];
  excluded: string[];
  selector: string;
  exception: boolean;
}
export interface ParseIssue {
  line: number;
  reason: string;
}
export interface ParsedList {
  network: chrome.declarativeNetRequest.Rule[];
  cosmetic: CosmeticRule[];
  issues: ParseIssue[];
  ignored: number;
}
export interface FilterList {
  id: string;
  name: string;
  group: Group;
  enabled: boolean;
  text: string;
  source: string | null;
  updatedAt: number;
  revision: number;
  digest: string;
}
export interface SitePolicy {
  domain: string;
  network: boolean;
  cosmetic: boolean;
  popup: boolean;
}
export interface BlockerConfig {
  version: 1;
  enabled: boolean;
  network: boolean;
  cosmetic: boolean;
  trackers: boolean;
  popup: boolean;
  consent: boolean;
  annoyances: boolean;
  allCosmeticSites: boolean;
  cosmeticSites: string[];
  popupSites: string[];
  allowlist: string[];
  blocklist: string[];
  sites: SitePolicy[];
  bundledAds: boolean;
  bundledTrackers: boolean;
  custom: string;
  lists: FilterList[];
}
export interface PageConfig {
  rules: CosmeticRule[];
  restoreScroll: boolean;
  enabled: boolean;
}
export interface Pause {
  domain: string;
  until: number;
}
export interface MatchSnapshot {
  at: number;
  count: number;
  matches: { ruleId: number; rulesetId: string; timeStamp: number }[];
}
export interface BlockerStatus {
  config: BlockerConfig;
  dynamicCount: number;
  staticSets: string[];
  issues: ParseIssue[];
  conflicts: string[];
  pauses: Pause[];
  error: string;
  recent: MatchSnapshot | null;
}
