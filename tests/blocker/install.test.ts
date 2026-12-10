import { describe, it, expect, vi } from 'vitest';
import { installRules } from '../../src/blocker/install';
import type { RuleApi } from '../../src/blocker/install';
import { defaults } from '../../src/blocker/config';
import { fetchList } from '../../src/blocker/fetch-list';
import { storeConfig } from '../../src/blocker/store';
import 'fake-indexeddb/auto';
function api(): RuleApi {
  return {
    getDynamicRules: vi.fn(async () => []),
    getSessionRules: vi.fn(async () => []),
    getEnabledRulesets: vi.fn(async () => []),
    getAvailableStaticRuleCount: vi.fn(async () => 30000),
    updateDynamicRules: vi.fn(async () => undefined),
    updateSessionRules: vi.fn(async () => undefined),
    updateEnabledRulesets: vi.fn(async () => undefined),
  };
}
describe('rule updates and local storage', () => {
  it('installs exceptions before static blocks and preserves separate session class', async () => {
    const a = api(),
      c = defaults();
    c.enabled = true;
    await installRules(a, c, ['bank.example'], 'id', [
      { domain: 'news.example', until: Date.now() + 1000 },
    ]);
    expect(a.updateEnabledRulesets).toHaveBeenNthCalledWith(1, {
      disableRulesetIds: ['ads', 'trackers'],
    });
    expect(a.updateDynamicRules).toHaveBeenCalledWith(
      expect.objectContaining({
        addRules: expect.arrayContaining([expect.objectContaining({ id: 4, priority: 200000 })]),
      }),
    );
    expect(a.updateSessionRules).toHaveBeenCalledWith(
      expect.objectContaining({
        addRules: expect.arrayContaining([expect.objectContaining({ priority: 150000 })]),
      }),
    );
  });
  it('does not mutate when shared static quota is exhausted', async () => {
    const a = api(),
      c = defaults();
    c.enabled = true;
    vi.mocked(a.getAvailableStaticRuleCount).mockResolvedValue(0);
    await expect(installRules(a, c, [], 'id', [])).rejects.toThrow(/capacity/u);
    expect(a.updateDynamicRules).not.toHaveBeenCalled();
  });
  it('rolls back dynamic/session/static state after partial failure', async () => {
    const a = api(),
      c = defaults();
    c.enabled = true;
    vi.mocked(a.updateSessionRules).mockRejectedValueOnce(new Error('quota'));
    await expect(installRules(a, c, [], 'id', [])).rejects.toThrow('quota');
    expect(a.updateDynamicRules).toHaveBeenLastCalledWith(
      expect.objectContaining({ addRules: [] }),
    );
    expect(a.updateEnabledRulesets).toHaveBeenLastCalledWith({ enableRulesetIds: [] });
  });
  it('resets only separate blocker records', async () => {
    const c = defaults();
    c.custom = '||ads.example^';
    await storeConfig(c);
    expect((await storeConfig()).custom).toBe(c.custom);
    await storeConfig(defaults());
    expect((await storeConfig()).enabled).toBe(false);
  });
});
describe('explicit list network boundary', () => {
  it('omits credentials/referrer, refuses redirects, and validates HTML', async () => {
    const mock = vi.fn(async () => new Response('||ads.example^'));
    expect(await fetchList('https://lists.example/list.txt', mock)).toBe('||ads.example^');
    expect(mock).toHaveBeenCalledWith(
      'https://lists.example/list.txt',
      expect.objectContaining({
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
      }),
    );
    await expect(fetchList('https://lists.example/list?token=secret', mock)).rejects.toThrow(
      /tokens/u,
    );
    await expect(
      fetchList(
        'https://lists.example/list',
        vi.fn(async () => new Response('<html>Login</html>')),
      ),
    ).rejects.toThrow(/web page/u);
  });
  it('aborts oversized downloads rather than accepting partial data', async () => {
    await expect(
      fetchList(
        'https://lists.example/list',
        vi.fn(async () => new Response('x'.repeat(2097153))),
      ),
    ).rejects.toThrow(/2 MiB/u);
  });
});
