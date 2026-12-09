import type { IntegrationSettings } from './settings';
import type { AddDownload } from '../downloads/types';
import { pageRestriction, matchesDomain } from '../shared/site-policy';
import { sanitizeFilename } from '../downloads/input';

/** Conservative metadata eligibility; it is not proof that arbitrary authentication is replayable. */
export function candidateInput(
  item: chrome.downloads.DownloadItem,
  settings: IntegrationSettings,
  neverTouch: string[],
): AddDownload | null {
  if (
    !settings.interception ||
    item.byExtensionId ||
    item.incognito ||
    item.state !== 'in_progress' ||
    item.paused ||
    item.danger !== 'safe'
  )
    return null;
  if (
    pageRestriction(item.url, neverTouch) ||
    pageRestriction(item.finalUrl, neverTouch) ||
    (item.referrer && pageRestriction(item.referrer, neverTouch))
  )
    return null;
  const url = new URL(item.finalUrl);
  // Query-bearing/signed URLs and credentials remain browser-owned. No URL secrets are persisted.
  if (
    url.search ||
    url.username ||
    url.password ||
    item.totalBytes < settings.minBytes ||
    item.totalBytes > settings.maxBytes ||
    item.totalBytes < 0
  )
    return null;
  if (
    settings.domains.length &&
    !settings.domains.some((domain) => matchesDomain(url.hostname, domain))
  )
    return null;
  const filename = sanitizeFilename(item.filename);
  const extension = filename.split('.').pop()?.toLowerCase();
  if (
    !extension ||
    !settings.extensions.includes(extension) ||
    !item.mime ||
    /(?:html|json|xml|javascript)/iu.test(item.mime)
  )
    return null;
  return {
    url: url.href,
    filename,
    connections: 4,
    checksum: true,
    expectedSha256: null,
    sessionOnly: true,
    expectedSize: item.totalBytes,
    expectedMime: item.mime,
  };
}
export type HandoffDecision = 'wait' | 'keep-browser' | 'cancel-browser';
export function handoffDecision(
  browser: chrome.downloads.DownloadItem | undefined,
  candidate: { status: string; received: number; sha256: string | null },
  enabled: boolean,
): HandoffDecision {
  if (
    !enabled ||
    !browser ||
    browser.state !== 'in_progress' ||
    browser.paused ||
    browser.danger !== 'safe'
  )
    return 'keep-browser';
  if (['failed', 'cancelled', 'paused'].includes(candidate.status)) return 'keep-browser';
  if (candidate.status !== 'completed') return 'wait';
  return candidate.received === browser.totalBytes && candidate.sha256 !== null
    ? 'cancel-browser'
    : 'keep-browser';
}
