const RESTRICTED_DOMAINS = [
  'chromewebstore.google.com',
  'chrome.google.com',
  'microsoftedge.microsoft.com',
];

export function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Both the coordinator and content script authorize, reducing navigation race exposure. */
export function pageRestriction(
  rawUrl: string | undefined,
  neverTouch: readonly string[],
): string | null {
  if (!rawUrl)
    return 'This tab does not grant page access. Open a regular website and invoke PageForge there.';
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return 'This page has an invalid URL.';
  }
  if (!['http:', 'https:'].includes(url.protocol))
    return 'PageForge is unavailable on browser, extension, and local-file pages.';
  const host = url.hostname.toLowerCase().replace(/\.$/u, '');
  if (RESTRICTED_DOMAINS.some((domain) => matchesDomain(host, domain)))
    return 'PageForge is disabled on browser extension stores.';
  if (neverTouch.some((domain) => matchesDomain(host, domain)))
    return 'This site is on your never-touch list.';
  return null;
}
