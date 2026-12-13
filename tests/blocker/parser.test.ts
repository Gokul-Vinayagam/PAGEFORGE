import { describe, it, expect } from 'vitest';
import { parseList } from '../../src/blocker/parser';
import { validateSelector } from '../../src/blocker/selectors';
import { defaults, importConfig, parseConfig } from '../../src/blocker/config';
import { compile, sessionRules, staticRules } from '../../src/blocker/compile';
import { matchingCosmetics, exempt, siteEnabled } from '../../src/blocker/policy';
describe('safe ABP / EasyList / EasyPrivacy subset', () => {
  it('maps domain anchors, paths, exceptions, resource types and parties', () => {
    const r = parseList(
      '! comment\n[Adblock Plus 2.0]\n||ads.example^$script,~image,third-party,domain=news.example|~safe.news.example\n@@||ads.example/allowed*$xmlhttprequest,~third-party,match-case',
    );
    expect(r.issues).toEqual([]);
    expect(r.ignored).toBe(2);
    expect(r.network[0]?.condition).toMatchObject({
      urlFilter: '||ads.example^',
      resourceTypes: ['script'],
      domainType: 'thirdParty',
      initiatorDomains: ['news.example'],
      excludedInitiatorDomains: ['safe.news.example'],
    });
    expect(r.network[1]?.action.type).toBe('allow');
    expect(r.network[1]?.condition.isUrlFilterCaseSensitive).toBe(true);
    expect(r.network[1]?.condition.requestDomains).toEqual(['ads.example']);
    expect(r.network[1]?.condition.urlFilter).toBe('||ads.example*/allowed*');
  });
  it('reports each unsupported syntax rather than stripping unsafe modifiers', () => {
    const r = parseList(
      '/tracking.*/\n||ads.example^$redirect=noop.js\n||ads.example^$removeparam=id\n||ads.example^$important\n##+js(abort-on-property-read, foo)\nnews.example#?#div:has(.ad)\n*$image\n||com^',
    );
    expect(r.network).toHaveLength(0);
    expect(r.cosmetic).toHaveLength(0);
    expect(r.issues).toHaveLength(8);
  });
  it('parses domain-scoped cosmetic exceptions and deduplicates', () => {
    const r = parseList(
      'news.example,~safe.news.example##.advertisement\nnews.example#@#.advertisement\n##[data-ad-slot]\n##[data-ad-slot]',
    );
    expect(r.cosmetic).toHaveLength(3);
    expect(matchingCosmetics(r.cosmetic, 'news.example').map((r) => r.selector)).toEqual([
      '[data-ad-slot]',
    ]);
  });
  it('rejects broad CSS, code, escapes, form selectors and costly pseudos', () => {
    for (const s of [
      'body',
      '*',
      '#x{display:none}',
      ':has(*)',
      'input.password',
      'form.login',
      'main.content',
      '[role]',
      '[value="secret"]',
      '.a\\31',
      '.ad, body',
      '.ad:has(div)',
    ])
      expect(() => validateSelector(s)).toThrow();
    expect(validateSelector('div.ad > .banner')).toBe('div.ad > .banner');
  });
  it('bounds input before parsing', () =>
    expect(() => parseList('x'.repeat(2097153))).toThrow(/limit/u));
});
describe('configuration, precedence and quota', () => {
  it('starts off and imports remain off; rejects malformed objects', () => {
    const c = defaults();
    c.enabled = true;
    expect(importConfig(JSON.stringify(c)).enabled).toBe(false);
    expect(() => parseConfig({ ...c, allowlist: ['com'] })).toThrow();
    expect(() => parseConfig({ ...c, custom: 42 })).toThrow();
  });
  it('preserves extension downloads and gives never-touch precedence', () => {
    const c = defaults();
    c.enabled = true;
    c.blocklist = ['bank.example'];
    const r = compile(c, ['bank.example'], 'extensionid');
    expect(r.dynamic.find((r) => r.id === 4)).toMatchObject({
      priority: 200000,
      condition: { initiatorDomains: ['extensionid'] },
      action: { type: 'allow' },
    });
    expect(r.dynamic.find((r) => r.id === 3)?.action.type).toBe('allowAllRequests');
    expect(r.dynamic.find((r) => r.action.type === 'block')?.condition.resourceTypes).toContain(
      'main_frame',
    );
    expect(r.conflicts).toHaveLength(1);
    expect(r.staticIds).toEqual(['ads', 'trackers']);
  });
  it('enforces quota before applying and separately bounds session rules', () => {
    const c = defaults();
    c.enabled = true;
    c.custom = Array.from({ length: 5001 }, (_, i) => `||a${i}.example^`).join('\n');
    expect(() => compile(c, [], 'id')).toThrow(/quota/u);
    expect(sessionRules([{ domain: 'news.example', until: 10 }], 11)).toEqual([]);
    expect(sessionRules([{ domain: 'news.example', until: 20 }], 11)).toHaveLength(3);
  });
  it('honors global, tracker, site and allowlist switches without disabling downloads', () => {
    const c = defaults();
    c.enabled = true;
    c.trackers = false;
    c.allowlist = ['safe.example'];
    c.sites = [{ domain: 'news.example', network: false, cosmetic: true, popup: false }];
    expect(exempt('a.safe.example', c, [])).toBe(true);
    expect(siteEnabled('news.example', c, 'network')).toBe(false);
    expect(compile(c, [], 'id').staticIds).toEqual(['ads']);
    c.enabled = false;
    expect(compile(c, [], 'id').dynamic).toEqual([]);
  });
  it('compiles real bundled syntax without rejected lines or main-frame blocks', () => {
    for (const rules of Object.values(staticRules())) {
      expect(rules.length).toBeGreaterThan(5);
      expect(
        rules.every(
          (r) =>
            !r.condition.resourceTypes?.includes(
              'main_frame' as chrome.declarativeNetRequest.ResourceType,
            ),
        ),
      ).toBe(true);
    }
  });
});
