import type { IntegrationSettings } from '../integration/settings';
import type { QueueState } from '../integration/queue';
import type { FoundLink } from '../integration/links';
export interface IntegrationResult {
  settings?: IntegrationSettings;
  queue?: QueueState;
  url?: string;
  links?: FoundLink[];
  ids?: string[];
}
export async function integrationCall(
  command: Record<string, unknown>,
): Promise<IntegrationResult> {
  const response = (await chrome.runtime.sendMessage({ target: 'integration', ...command })) as {
    ok: boolean;
    result?: IntegrationResult;
    error?: string;
  };
  if (!response?.ok) throw new Error(response?.error ?? 'Integration coordinator unavailable.');
  return response.result ?? {};
}
