import { isRecord } from '../shared/settings';
import type { CssSnippetRecord, RunAt, ScriptsExportBundle, UserScriptRecord } from './types';

export interface ParsedMeta {
  name: string;
  namespace: string;
  version: string;
  description: string;
  matches: string[];
  includes: string[];
  excludes: string[];
  runAt: RunAt;
  grants: string[];
}

export function validateMatchPattern(raw: string): string {
  const s = raw.trim();
  const match = /^(https?|\*):\/\/(\*|\*\.[a-z0-9.-]+|[a-z0-9.-]+(?::\d+)?)\/[^\s]*$/iu.exec(s);
  if (!match)
    throw new Error(
      `Invalid match pattern "${s}". Use scheme://host/path (for example https://example.com/*).`,
    );
  return s;
}

function mapRunAt(raw: string | undefined): RunAt {
  const val = raw?.trim().toLowerCase();
  if (!val || val === 'document-idle' || val === 'document_idle') return 'document_idle';
  if (val === 'document-start' || val === 'document_start') return 'document_start';
  if (val === 'document-end' || val === 'document_end') return 'document_end';
  throw new Error(
    `Unsupported @run-at "${raw}". Use document-start, document-end, or document-idle.`,
  );
}

export function parseUserScriptMeta(code: string): ParsedMeta {
  if (typeof code !== 'string' || !code.trim()) throw new Error('Enter userscript source code.');
  if (code.length > 512 * 1024) throw new Error('Userscript exceeds 512 KiB size limit.');
  const blockMatch = /\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/u.exec(code);
  if (!blockMatch)
    throw new Error('Missing // ==UserScript== ... // ==/UserScript== metadata header.');

  const lines = (blockMatch[1] ?? '').split(/\r?\n/u);
  let name = '',
    namespace = 'pageforge-local',
    version = '1.0.0',
    description = '',
    runAtRaw: string | undefined;
  const matches: string[] = [],
    includes: string[] = [],
    excludes: string[] = [],
    grants: string[] = [];

  for (const rawLine of lines) {
    const lineMatch = /^\s*\/\/\s*@([a-z-]+)\s+(.+?)\s*$/iu.exec(rawLine);
    if (!lineMatch) continue;
    const key = (lineMatch[1] ?? '').toLowerCase();
    const val = (lineMatch[2] ?? '').trim();
    switch (key) {
      case 'name':
        name = val.slice(0, 120);
        break;
      case 'namespace':
        namespace = val.slice(0, 120);
        break;
      case 'version':
        version = val.slice(0, 40);
        break;
      case 'description':
        description = val.slice(0, 400);
        break;
      case 'match':
        matches.push(validateMatchPattern(val));
        break;
      case 'include':
        if (val.length > 512 || /[\r\n]/u.test(val)) throw new Error('Invalid @include pattern.');
        includes.push(val);
        break;
      case 'exclude':
        if (val.length > 512 || /[\r\n]/u.test(val)) throw new Error('Invalid @exclude pattern.');
        excludes.push(val);
        break;
      case 'run-at':
        runAtRaw = val;
        break;
      case 'grant':
        grants.push(val);
        break;
      default:
        break;
    }
  }
  if (!name) throw new Error('Userscript metadata must define @name.');
  if (!matches.length && !includes.length)
    throw new Error('Userscript metadata must include at least one @match or @include pattern.');
  return {
    name,
    namespace,
    version,
    description,
    matches: [...new Set(matches)],
    includes: [...new Set(includes)],
    excludes: [...new Set(excludes)],
    runAt: mapRunAt(runAtRaw),
    grants: grants.length ? [...new Set(grants)] : ['none'],
  };
}

export function buildUserScriptRecord(input: {
  id?: string;
  code: string;
  enabled?: boolean;
  trusted?: boolean;
}): UserScriptRecord {
  const meta = parseUserScriptMeta(input.code);
  if (input.enabled && !input.trusted)
    throw new Error('Confirm the local userscript security warning before enabling it.');
  return {
    id:
      typeof input.id === 'string' && /^[a-z0-9-]{8,64}$/iu.test(input.id)
        ? input.id
        : crypto.randomUUID(),
    ...meta,
    code: input.code,
    enabled: Boolean(input.enabled),
    trusted: Boolean(input.trusted),
    updatedAt: Date.now(),
  };
}

export function parseCssSnippet(raw: unknown): CssSnippetRecord {
  if (!isRecord(raw)) throw new Error('Invalid CSS snippet.');
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 100) : '';
  if (!name) throw new Error('Enter a CSS snippet name.');
  const matchPattern = validateMatchPattern(String(raw.matchPattern ?? ''));
  const css = typeof raw.css === 'string' ? raw.css : '';
  if (!css.trim() || css.length > 256 * 1024) throw new Error('Enter CSS up to 256 KiB.');
  if (/<\s*\/?\s*(?:style|script)\b/iu.test(css))
    throw new Error('HTML tags are not allowed inside CSS snippets.');
  return {
    id:
      typeof raw.id === 'string' && /^[a-z0-9-]{8,64}$/iu.test(raw.id)
        ? raw.id
        : crypto.randomUUID(),
    name,
    matchPattern,
    css,
    enabled: Boolean(raw.enabled),
    updatedAt: Date.now(),
  };
}

export function parseScriptsExport(raw: unknown): ScriptsExportBundle {
  if (
    !isRecord(raw) ||
    raw.version !== 1 ||
    !Array.isArray(raw.scripts) ||
    !Array.isArray(raw.styles)
  )
    throw new Error('Invalid PageForge scripts/CSS export JSON.');
  if (raw.scripts.length > 100 || raw.styles.length > 200)
    throw new Error('Import supports at most 100 userscripts and 200 CSS snippets.');
  return {
    version: 1,
    scripts: raw.scripts.map((item) => {
      if (!isRecord(item) || typeof item.code !== 'string')
        throw new Error('Invalid imported userscript entry.');
      return buildUserScriptRecord({
        ...(typeof item.id === 'string' ? { id: item.id } : {}),
        code: item.code,
        enabled: false,
        trusted: false,
      });
    }),
    styles: raw.styles.map((item) => ({
      ...parseCssSnippet(item),
      enabled: false,
    })),
  };
}
