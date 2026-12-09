import { describe, expect, it } from 'vitest';
import { pageRestriction } from '../../src/shared/site-policy';

describe('page access policy', () => {
  it.each([
    'chrome://extensions',
    'edge://settings',
    'file:///tmp/page.html',
    'about:blank',
    'data:text/html,hello',
    'javascript:alert(1)',
    'chrome-extension://id/options.html',
    'not a URL',
    undefined,
  ])('rejects restricted URL %s', (url) => {
    expect(pageRestriction(url, [])).not.toBeNull();
  });
  it.each([
    'https://chromewebstore.google.com/detail/x',
    'https://chrome.google.com/webstore',
    'https://microsoftedge.microsoft.com/addons',
    'https://addons.microsoftedge.microsoft.com/',
  ])('rejects stores %s', (url) => {
    expect(pageRestriction(url, [])).toContain('stores');
  });
  it.each(['https://bank.test', 'https://login.bank.test:8443/a', 'https://BANK.test./'])(
    'blocks excluded domain and subdomains %s',
    (url) => {
      expect(pageRestriction(url, ['bank.test'])).toContain('never-touch');
    },
  );
  it.each(['https://notbank.test', 'https://bank.test.attacker.test', 'http://127.0.0.1:4179/'])(
    'allows ordinary sites without substring confusion %s',
    (url) => {
      expect(pageRestriction(url, ['bank.test'])).toBeNull();
    },
  );
});
