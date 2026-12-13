import { isRecord } from '../shared/settings';

export interface OneClickConfig {
  darkMode: boolean;
  darkBrightness: number;
  darkContrast: number;
  darkSepia: number;
  biggerText: number;
  reader: boolean;
  hideSidebar: boolean;
  hideSticky: boolean;
  enableCopy: boolean;
  pageWidth: number;
  expandAll: boolean;
  hideOverlays: boolean;
}

export function defaultOneClick(): OneClickConfig {
  return {
    darkMode: false,
    darkBrightness: 95,
    darkContrast: 100,
    darkSepia: 0,
    biggerText: 100,
    reader: false,
    hideSidebar: false,
    hideSticky: false,
    enableCopy: false,
    pageWidth: 0,
    expandAll: false,
    hideOverlays: false,
  };
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;
}

export function parseOneClick(raw: unknown): OneClickConfig {
  const def = defaultOneClick();
  if (!isRecord(raw)) return def;
  return {
    darkMode: Boolean(raw.darkMode),
    darkBrightness: clamp(raw.darkBrightness, 50, 150, def.darkBrightness),
    darkContrast: clamp(raw.darkContrast, 50, 150, def.darkContrast),
    darkSepia: clamp(raw.darkSepia, 0, 100, def.darkSepia),
    biggerText: clamp(raw.biggerText, 80, 220, def.biggerText),
    reader: Boolean(raw.reader),
    hideSidebar: Boolean(raw.hideSidebar),
    hideSticky: Boolean(raw.hideSticky),
    enableCopy: Boolean(raw.enableCopy),
    pageWidth: clamp(raw.pageWidth, 0, 1800, def.pageWidth),
    expandAll: Boolean(raw.expandAll),
    hideOverlays: Boolean(raw.hideOverlays),
  };
}

/** Matches extension match pattern syntax safely against a URL without ReDoS. */
export function urlMatchesPattern(pattern: string, rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  const m = /^(https?|\*):\/\/(\*|\*\.[a-z0-9.-]+|[a-z0-9.-]+(?::\d+)?)(\/.*)$/iu.exec(
    pattern.trim(),
  );
  if (!m) return false;
  const [, scheme = '', hostPat = '', pathPat = '/*'] = m;
  if (scheme !== '*' && scheme.toLowerCase() !== url.protocol.replace(':', '').toLowerCase())
    return false;
  if (scheme === '*' && !['http:', 'https:'].includes(url.protocol)) return false;
  const hostNoPort = hostPat.replace(/:\d+$/u, '').toLowerCase();
  const actualHost = url.hostname.toLowerCase();
  if (hostNoPort !== '*') {
    if (hostNoPort.startsWith('*.')) {
      const base = hostNoPort.slice(2);
      if (actualHost !== base && !actualHost.endsWith('.' + base)) return false;
    } else if (actualHost !== hostNoPort) {
      return false;
    }
  }
  if (pathPat === '/*') return true;
  const fullPath = url.pathname + url.search;
  const parts = pathPat.split('*');
  let cursor = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] ?? '';
    if (!part) continue;
    if (i === 0) {
      if (!fullPath.startsWith(part)) return false;
      cursor = part.length;
    } else if (i === parts.length - 1) {
      return fullPath.indexOf(part, cursor) !== -1 && fullPath.endsWith(part);
    } else {
      const idx = fullPath.indexOf(part, cursor);
      if (idx === -1) return false;
      cursor = idx + part.length;
    }
  }
  return true;
}
