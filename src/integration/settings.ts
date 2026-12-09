import { isRecord, parseDomains } from '../shared/settings';
export const INTEGRATION_KEY = 'pageforge.integration.v1';
export interface IntegrationSettings {
  interception: boolean;
  contextMenu: boolean;
  extensions: string[];
  domains: string[];
  minBytes: number;
  maxBytes: number;
  concurrency: number;
  autoResume: boolean;
  retryFailed: boolean;
  startAt: number | null;
  stopAt: number | null;
}
export const integrationDefaults = (): IntegrationSettings => ({
  interception: false,
  contextMenu: false,
  extensions: ['zip', 'pdf', 'mp4', 'mp3'],
  domains: [],
  minBytes: 1048576,
  maxBytes: 10 * 1024 ** 3,
  concurrency: 3,
  autoResume: false,
  retryFailed: false,
  startAt: null,
  stopAt: null,
});
export function parseIntegration(value: unknown): IntegrationSettings {
  if (!isRecord(value)) throw new Error('Invalid download integration settings.');
  const defaults = integrationDefaults();
  for (const key of ['interception', 'contextMenu', 'autoResume', 'retryFailed'] as const)
    if (typeof value[key] !== 'boolean') throw new Error('Invalid integration toggle.');
  for (const key of ['minBytes', 'maxBytes', 'concurrency'] as const)
    if (typeof value[key] !== 'number' || !Number.isSafeInteger(value[key]) || value[key] < 0)
      throw new Error('Invalid numeric download setting.');
  if (
    Number(value.concurrency) < 1 ||
    Number(value.concurrency) > 8 ||
    Number(value.maxBytes) < Number(value.minBytes)
  )
    throw new Error('Use 1–8 concurrent jobs and a valid size range.');
  if (
    !Array.isArray(value.extensions) ||
    !value.extensions.every(
      (e): e is string => typeof e === 'string' && /^[a-z0-9]{1,12}$/u.test(e),
    ) ||
    value.extensions.length > 100
  )
    throw new Error('Use at most 100 filename extensions without dots.');
  if (
    !Array.isArray(value.domains) ||
    !value.domains.every((e): e is string => typeof e === 'string')
  )
    throw new Error('Invalid domains.');
  for (const key of ['startAt', 'stopAt'] as const)
    if (
      value[key] !== null &&
      (typeof value[key] !== 'number' || !Number.isSafeInteger(value[key]) || value[key] < 0)
    )
      throw new Error('Invalid schedule time.');
  return {
    ...defaults,
    ...value,
    domains: parseDomains(value.domains.join('\n')),
    extensions: [...new Set(value.extensions)],
  } as IntegrationSettings;
}
export async function readIntegration(): Promise<IntegrationSettings> {
  const value: unknown = (await chrome.storage.local.get(INTEGRATION_KEY))[INTEGRATION_KEY];
  return value === undefined ? integrationDefaults() : parseIntegration(value);
}
