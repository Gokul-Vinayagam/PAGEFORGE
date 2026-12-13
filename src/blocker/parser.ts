import { parseDomains } from '../shared/settings';
import { validateSelector } from './selectors';
import type { ParsedList, CosmeticRule } from './types';
export const MAX_TEXT = 2 * 1024 * 1024;
const typeNames: Record<string, chrome.declarativeNetRequest.ResourceType> = {
  script: 'script',
  image: 'image',
  stylesheet: 'stylesheet',
  xmlhttprequest: 'xmlhttprequest',
  subdocument: 'sub_frame',
  font: 'font',
  media: 'media',
  ping: 'ping',
  websocket: 'websocket',
  other: 'other',
  document: 'main_frame',
} as Record<string, chrome.declarativeNetRequest.ResourceType>;
const defaultTypes = Object.values(typeNames).filter((t) => t !== 'main_frame');
function domains(parts: string[]): { included: string[]; excluded: string[] } {
  const included: string[] = [],
    excluded: string[] = [];
  for (const p of parts) {
    const negative = p.startsWith('~'),
      name = negative ? p.slice(1) : p;
    if (!name.includes('.') || parseDomains(name).length !== 1)
      throw new Error('Use a specific hostname, not a top-level wildcard.');
    (negative ? excluded : included).push(name.toLowerCase());
  }
  return { included, excluded };
}
function cosmetic(line: string): CosmeticRule | null {
  const marker = line.includes('#@#') ? '#@#' : '##';
  if (!line.includes(marker)) return null;
  const [scope = '', selector = '', extra] = line.split(marker);
  if (extra !== undefined) throw new Error('Invalid cosmetic delimiter.');
  const d = domains(scope ? scope.split(',') : []);
  return {
    domains: d.included,
    excluded: d.excluded,
    selector: validateSelector(selector),
    exception: marker === '#@#',
  };
}
function network(line: string, id: number): chrome.declarativeNetRequest.Rule {
  const allow = line.startsWith('@@');
  const value = allow ? line.slice(2) : line;
  const [pattern = '', options = '', extra] = value.split('$');
  if (extra !== undefined || pattern.length > 512) throw new Error('Invalid network pattern.');
  // Require a concrete anchored host. Unanchored substring/regex filters are reported, never broadened.
  const match = /^\|\|([a-z0-9.-]+)(\^|\/[^\s<>"{}\\]*)(\|)?$/iu.exec(pattern);
  if (!match || !match[1]?.includes('.') || parseDomains(match[1]).length !== 1)
    throw new Error('Supported network filters require ||specific.host^ or ||specific.host/path.');
  const host = match[1].toLowerCase();
  const path = match[2] ?? '^';
  const condition: chrome.declarativeNetRequest.RuleCondition = path.startsWith('/')
    ? {
        // Anchor host via requestDomains so ||host/path rules also match explicit ports like :4180.
        urlFilter: `||${host}*${path}${match[3] ?? ''}`,
        requestDomains: [host],
        isUrlFilterCaseSensitive: false,
      }
    : {
        urlFilter: pattern,
        isUrlFilterCaseSensitive: false,
      };
  const included: chrome.declarativeNetRequest.ResourceType[] = [],
    excluded: chrome.declarativeNetRequest.ResourceType[] = [];
  let party: boolean | undefined;
  let hasDomain = false;
  for (const option of options ? options.split(',') : []) {
    const negative = option.startsWith('~'),
      key = negative ? option.slice(1) : option;
    if (typeNames[key]) (negative ? excluded : included).push(typeNames[key]);
    else if (key === 'third-party') {
      if (party !== undefined) throw new Error('Duplicate party constraint.');
      party = !negative;
      condition.domainType = (
        negative ? 'firstParty' : 'thirdParty'
      ) as chrome.declarativeNetRequest.DomainType;
    } else if (option.startsWith('domain=')) {
      if (hasDomain) throw new Error('Duplicate domain constraint.');
      hasDomain = true;
      const d = domains(option.slice(7).split('|'));
      if (d.included.length) condition.initiatorDomains = d.included;
      if (d.excluded.length) condition.excludedInitiatorDomains = d.excluded;
    } else if (option === 'match-case') condition.isUrlFilterCaseSensitive = true;
    else throw new Error(`Unsupported option: ${option.slice(0, 60)}.`);
  }
  const types = (included.length ? included : defaultTypes).filter((t) => !excluded.includes(t));
  if (!types.length) throw new Error('Resource-type constraints match nothing.');
  condition.resourceTypes = [...new Set(types)];
  return {
    id,
    priority: allow ? 20 : 10,
    action: { type: (allow ? 'allow' : 'block') as chrome.declarativeNetRequest.RuleActionType },
    condition,
  };
}
export function parseList(text: string): ParsedList {
  if (typeof text !== 'string' || text.length > MAX_TEXT)
    throw new Error('List exceeds the 2 MiB text limit.');
  const lines = text.split(/\r?\n/u);
  if (lines.length > 100000) throw new Error('List exceeds 100,000 lines.');
  const result: ParsedList = { network: [], cosmetic: [], issues: [], ignored: 0 };
  const seen = new Set<string>();
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('!') || /^\[Adblock(?: Plus)? [\d.]+\]$/u.test(line)) {
      result.ignored++;
      continue;
    }
    if (seen.has(line)) {
      result.ignored++;
      continue;
    }
    seen.add(line);
    try {
      if (line.length > 1024) throw new Error('Line exceeds 1024 characters.');
      const rule = cosmetic(line);
      if (rule) result.cosmetic.push(rule);
      else result.network.push(network(line, result.network.length + 1));
    } catch (error) {
      result.issues.push({
        line: index + 1,
        reason: error instanceof Error ? error.message : 'Unsupported rule.',
      });
    }
  }
  return result;
}
