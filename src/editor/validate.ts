import { isRecord } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import type { EditType, EditorExportBundle, PageEdit, StylePayload } from './types';

const EDIT_TYPES: readonly EditType[] = ['hide', 'remove', 'block-similar', 'style'];
const PROTECTED_DESTRUCTIVE =
  /(?:^|[ >])(?:html|body|main|form|input|textarea|select|button)(?:$|[.#[: >])/iu;
const STYLE_DISPLAY = ['block', 'inline-block', 'flex', 'grid', 'inline', 'none'] as const;

export function normalizeOrigin(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Enter a valid site origin.');
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error('Enter a valid HTTP(S) origin.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
    throw new Error('Only HTTP(S) origins without credentials are allowed.');
  return parsed.origin;
}

export function normalizePathPattern(raw: unknown): string {
  const s = typeof raw === 'string' && raw.trim() ? raw.trim() : '/*';
  if (!s.startsWith('/') || s.length > 256 || /[\r\n<>"{}\\]/u.test(s))
    throw new Error('Path pattern must start with / and avoid line breaks or special braces.');
  return s;
}

/** Glob matcher using linear literal segment search; immune to regex backtracking. */
export function matchesPath(pattern: string, pathname: string): boolean {
  if (pattern === '/*' || pattern === '*') return true;
  if (!pattern.includes('*')) return pathname === pattern;
  const parts = pattern.split('*');
  let cursor = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] ?? '';
    if (!part) continue;
    if (i === 0) {
      if (!pathname.startsWith(part)) return false;
      cursor = part.length;
    } else if (i === parts.length - 1) {
      return pathname.indexOf(part, cursor) !== -1 && pathname.endsWith(part);
    } else {
      const idx = pathname.indexOf(part, cursor);
      if (idx === -1) return false;
      cursor = idx + part.length;
    }
  }
  return true;
}

export function validateEditorSelector(raw: unknown, type: EditType): string {
  if (typeof raw !== 'string') throw new Error('Selector must be a string.');
  const s = raw.trim().replace(/\s+/gu, ' ');
  if (!s || s.length > 320 || /[{};\\,<@]/u.test(s) || /url\s*\(/iu.test(s))
    throw new Error('Invalid or unsupported selector syntax.');
  const part =
    '(?:[a-z][a-z0-9-]*(?:[.#][a-zA-Z_][a-zA-Z0-9_-]*|\\[(?:id|class|role|aria-label|data-[a-z0-9-]+)(?:="[a-zA-Z0-9 _.-]{1,80}")?\\]|:nth-of-type\\(\\d{1,4}\\))*|(?:[.#][a-zA-Z_][a-zA-Z0-9_-]*|\\[(?:id|class|role|aria-label|data-[a-z0-9-]+)(?:="[a-zA-Z0-9 _.-]{1,80}")?\\]|:nth-of-type\\(\\d{1,4}\\))+)';
  if (!new RegExp(`^${part}(?:\\s*(?:>|\\s)\\s*${part}){0,5}$`, 'u').test(s))
    throw new Error(
      'Use specific IDs, classes, roles, data attributes, or up to 6 structural parts.',
    );
  if (/^(?:[a-z][a-z0-9-]*)$/iu.test(s) || /(?:^|[ >])(?:html|body)(?:$|[.#[: >])/iu.test(s))
    throw new Error('Root document tags and bare single tags cannot be targeted directly.');
  if (type !== 'style' && PROTECTED_DESTRUCTIVE.test(s))
    throw new Error('Protected form or main containers cannot be hidden or removed.');
  return s;
}

function safeCssValue(raw: unknown, label: string): string | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') throw new Error(`Invalid ${label} value.`);
  const v = raw.trim();
  if (!v) return undefined;
  if (v.length > 120 || /[;{}<>\\]|url\s*\(|expression\s*\(|@import|javascript:/iu.test(v))
    throw new Error(`Unsafe or unsupported ${label} CSS value.`);
  return v;
}

export function validateCustomDeclarations(raw: unknown): string | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') throw new Error('Custom CSS declarations must be text.');
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.length > 2000 ||
    /[{}<>\\]|url\s*\(|expression\s*\(|@import|-moz-binding|behavior\s*:|javascript:/iu.test(
      trimmed,
    )
  )
    throw new Error('Custom declarations cannot use braces, external url(), or @import rules.');
  const lines = trimmed
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  for (const decl of lines) {
    if (!/^[a-z-]{1,40}\s*:\s*[^:;]{1,120}$/iu.test(decl))
      throw new Error(`Invalid CSS declaration: ${decl.slice(0, 40)}`);
  }
  return lines.join('; ');
}

export function parseStylePayload(raw: unknown): StylePayload | null {
  if (raw === null || raw === undefined) return null;
  if (!isRecord(raw)) throw new Error('Invalid style payload.');
  const out: StylePayload = {};
  const color = safeCssValue(raw.color, 'color');
  if (color) out.color = color;
  const backgroundColor = safeCssValue(raw.backgroundColor, 'background color');
  if (backgroundColor) out.backgroundColor = backgroundColor;
  const fontSize = safeCssValue(raw.fontSize, 'font size');
  if (fontSize) out.fontSize = fontSize;
  const fontFamily = safeCssValue(raw.fontFamily, 'font family');
  if (fontFamily) out.fontFamily = fontFamily;
  const padding = safeCssValue(raw.padding, 'padding');
  if (padding) out.padding = padding;
  const margin = safeCssValue(raw.margin, 'margin');
  if (margin) out.margin = margin;
  const maxWidth = safeCssValue(raw.maxWidth, 'max width');
  if (maxWidth) out.maxWidth = maxWidth;
  if (raw.display !== undefined && raw.display !== '') {
    if (
      typeof raw.display !== 'string' ||
      !(STYLE_DISPLAY as readonly string[]).includes(raw.display)
    )
      throw new Error('Invalid display value.');
    out.display = raw.display;
  }
  const customCss = validateCustomDeclarations(raw.customCss);
  if (customCss) out.customCss = customCss;
  return Object.keys(out).length ? out : null;
}

export function parsePageEdit(raw: unknown, neverTouch: string[] = []): PageEdit {
  if (!isRecord(raw)) throw new Error('Invalid page edit entry.');
  const type = raw.type;
  if (typeof type !== 'string' || !(EDIT_TYPES as readonly string[]).includes(type))
    throw new Error('Invalid edit action type.');
  const origin = normalizeOrigin(raw.origin);
  const restriction = pageRestriction(`${origin}/`, neverTouch);
  if (restriction) throw new Error(restriction);
  const selector = validateEditorSelector(raw.selector, type as EditType);
  const payload = type === 'style' ? parseStylePayload(raw.payload) : null;
  if (type === 'style' && !payload) throw new Error('Enter at least one visual style property.');
  const now = Date.now();
  return {
    id:
      typeof raw.id === 'string' && /^[0-9a-f-]{8,64}$/iu.test(raw.id)
        ? raw.id
        : crypto.randomUUID(),
    origin,
    pathPattern: normalizePathPattern(raw.pathPattern),
    type: type as EditType,
    selector,
    payload,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isSafeInteger(raw.createdAt)
        ? raw.createdAt
        : now,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isSafeInteger(raw.updatedAt)
        ? raw.updatedAt
        : now,
  };
}

export function parseEditorExport(raw: unknown, neverTouch: string[] = []): PageEdit[] {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.edits))
    throw new Error('Invalid PageForge editor export JSON.');
  if (raw.edits.length > 500) throw new Error('Import supports at most 500 edits.');
  return raw.edits.map((item) => ({
    ...parsePageEdit(item, neverTouch),
    // Imported edits require deliberate enabling by the user.
    enabled: false,
  }));
}

export function buildCssForEdit(edit: PageEdit): string {
  if (edit.type === 'hide' || edit.type === 'block-similar')
    return `${edit.selector} { display: none !important; }`;
  if (edit.type !== 'style' || !edit.payload) return '';
  const decls: string[] = [];
  const p = edit.payload;
  if (p.color) decls.push(`color: ${p.color} !important`);
  if (p.backgroundColor) decls.push(`background-color: ${p.backgroundColor} !important`);
  if (p.fontSize) decls.push(`font-size: ${p.fontSize} !important`);
  if (p.fontFamily) decls.push(`font-family: ${p.fontFamily} !important`);
  if (p.padding) decls.push(`padding: ${p.padding} !important`);
  if (p.margin) decls.push(`margin: ${p.margin} !important`);
  if (p.maxWidth) decls.push(`max-width: ${p.maxWidth} !important`);
  if (p.display) decls.push(`display: ${p.display} !important`);
  if (p.customCss) decls.push(p.customCss);
  return decls.length ? `${edit.selector} { ${decls.join('; ')}; }` : '';
}

export function serializeEditorExport(edits: PageEdit[]): EditorExportBundle {
  return { version: 1, edits };
}
