import { matchesDomain } from '../shared/site-policy';
import type { BlockerConfig, CosmeticRule, Pause } from './types';
export const STORE_DOMAINS = [
  'chromewebstore.google.com',
  'chrome.google.com',
  'microsoftedge.microsoft.com',
];
export function exempt(
  host: string,
  config: BlockerConfig,
  never: string[],
  pauses: Pause[] = [],
  now = Date.now(),
): boolean {
  return (
    !config.enabled ||
    [
      ...never,
      ...STORE_DOMAINS,
      ...config.allowlist,
      ...pauses.filter((p) => p.until > now).map((p) => p.domain),
    ].some((d) => matchesDomain(host, d))
  );
}
export function siteEnabled(
  host: string,
  config: BlockerConfig,
  kind: 'network' | 'cosmetic' | 'popup',
): boolean {
  return config[kind] && !config.sites.some((s) => matchesDomain(host, s.domain) && !s[kind]);
}
export function matchingCosmetics(rules: CosmeticRule[], host: string): CosmeticRule[] {
  const matches = rules.filter(
    (r) =>
      (!r.domains.length || r.domains.some((d) => matchesDomain(host, d))) &&
      !r.excluded.some((d) => matchesDomain(host, d)),
  );
  const exceptions = new Set(matches.filter((r) => r.exception).map((r) => r.selector));
  return matches.filter((r) => !r.exception && !exceptions.has(r.selector));
}

/** Host grants include subdomains for DNS names; IP literals and localhost stay exact. */
export function sitePatterns(domain: string): string[] {
  const host =
    /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(domain) || domain === 'localhost' ? domain : '*.' + domain;
  return ['http', 'https'].map((scheme) => `${scheme}://${host}/*`);
}
