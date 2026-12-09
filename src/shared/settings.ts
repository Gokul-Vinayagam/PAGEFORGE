export const SETTINGS_KEY = 'pageforge.settings.v1';
export const DEFAULT_NEVER_TOUCH = [
  'paypal.com',
  'stripe.com',
  'razorpay.com',
  'paytm.com',
  'hdfcbank.com',
  'hdfc.bank.in',
  'icicibank.com',
  'icici.bank.in',
  'onlinesbi.sbi',
  'sbi.bank.in',
  'chase.com',
  'bankofamerica.com',
];

export interface Settings {
  version: 1;
  enabled: boolean;
  theme: 'system' | 'light' | 'dark';
  neverTouch: string[];
}

export function defaultSettings(): Settings {
  return { version: 1, enabled: true, theme: 'system', neverTouch: [...DEFAULT_NEVER_TOUCH] };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Bare DNS names only. Reject URL paths/wildcards instead of silently broadening a rule. */
export function parseDomains(input: string): string[] {
  const domains = input
    .split(/[\s,]+/u)
    .filter(Boolean)
    .map((domain) => domain.toLowerCase().replace(/\.$/u, ''));
  if (domains.length > 500) throw new Error('Use at most 500 domains.');
  for (const domain of domains) {
    if (
      domain.length > 253 ||
      !domain.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))
    ) {
      throw new Error(
        `Invalid domain: ${domain}. Enter hostnames only, without https:// or paths.`,
      );
    }
  }
  return [...new Set(domains)].sort();
}

export function parseSettings(value: unknown): Settings {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.enabled !== 'boolean' ||
    typeof value.theme !== 'string' ||
    !['system', 'light', 'dark'].includes(value.theme) ||
    !Array.isArray(value.neverTouch) ||
    !value.neverTouch.every((item): item is string => typeof item === 'string')
  ) {
    throw new Error('Settings are invalid or use an unsupported version.');
  }
  return {
    version: 1,
    enabled: value.enabled,
    theme: value.theme as Settings['theme'],
    neverTouch: parseDomains(value.neverTouch.join('\n')),
  };
}

export async function readSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const value: unknown = stored[SETTINGS_KEY];
  return value === undefined ? defaultSettings() : parseSettings(value);
}
