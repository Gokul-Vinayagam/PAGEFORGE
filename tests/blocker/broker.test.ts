import { beforeEach, describe, it, expect, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { defaults } from '../../src/blocker/config';
import { storeConfig } from '../../src/blocker/store';
const event = () => ({ addListener: vi.fn(), removeListener: vi.fn() });
const local: Record<string, unknown> = {},
  session: Record<string, unknown> = {};
const area = (data: Record<string, unknown>) => ({
  get: vi.fn(async (key: string) => ({ [key]: data[key] })),
  set: vi.fn(async (value: Record<string, unknown>) => {
    Object.assign(data, value);
  }),
  remove: vi.fn(async (key: string) => {
    Reflect.deleteProperty(data, key);
  }),
});
let grant = true;
const fake = {
  runtime: {
    id: 'testextension',
    getURL: (p: string) => 'chrome-extension://testextension/' + p,
    onMessage: event(),
    onStartup: event(),
    onInstalled: event(),
  },
  storage: { local: area(local), session: area(session), onChanged: event() },
  permissions: { contains: vi.fn(async () => grant), onAdded: event(), onRemoved: event() },
  scripting: {
    unregisterContentScripts: vi.fn(async () => undefined),
    registerContentScripts: vi.fn(async () => undefined),
  },
  tabs: {
    query: vi.fn(async () => [{ id: 1, url: 'https://news.example/path?private=secret' }]),
    sendMessage: vi.fn(async () => ({})),
  },
  alarms: {
    clear: vi.fn(async () => true),
    create: vi.fn(async () => undefined),
    onAlarm: event(),
  },
  contentSettings: {
    popups: { clear: vi.fn(async () => undefined), set: vi.fn(async () => undefined) },
  },
  declarativeNetRequest: {
    getDynamicRules: vi.fn(async () => []),
    getSessionRules: vi.fn(async () => []),
    getEnabledRulesets: vi.fn(async () => []),
    getAvailableStaticRuleCount: vi.fn(async () => 30000),
    updateDynamicRules: vi.fn(async () => undefined),
    updateSessionRules: vi.fn(async () => undefined),
    updateEnabledRulesets: vi.fn(async () => undefined),
    setExtensionActionOptions: vi.fn(async () => undefined),
    getMatchedRules: vi.fn(async () => ({
      rulesMatchedInfo: [
        { rule: { ruleId: 1, rulesetId: 'ads' }, timeStamp: Date.now() },
        { rule: { ruleId: 4, rulesetId: '_dynamic' }, timeStamp: Date.now() },
      ],
    })),
  },
};
vi.stubGlobal('chrome', fake);
const { blockerRoute } = await import('../../src/background/blocker');
const { serialBlocker, readPauses, restoreBlocker } =
  await import('../../src/background/blocker-state');
const dashboard = { id: 'testextension', url: 'chrome-extension://testextension/blocker.html' },
  popup = { id: 'testextension', url: 'chrome-extension://testextension/popup.html' };
beforeEach(async () => {
  await serialBlocker(async () => undefined);
  grant = true;
  for (const key of Object.keys(session)) Reflect.deleteProperty(session, key);
  await storeConfig(defaults());
  vi.clearAllMocks();
});
describe('blocker broker boundaries and recovery', () => {
  it('rejects unsupported custom rules at the broker, not just in the UI', async () => {
    const c = defaults();
    c.custom = '||ads.example^$redirect=script.js';
    await expect(blockerRoute({ type: 'apply', config: c }, dashboard)).rejects.toThrow(
      'Unsupported',
    );
    expect(fake.declarativeNetRequest.updateDynamicRules).not.toHaveBeenCalled();
  });
  it('rejects untrusted/global mutations from ordinary content pages', async () => {
    await expect(
      blockerRoute({ type: 'apply', config: defaults() }, { id: 'other', url: dashboard.url }),
    ).rejects.toThrow('Untrusted');
    await expect(
      blockerRoute(
        { type: 'apply', config: defaults() },
        {
          id: 'testextension',
          url: 'https://news.example',
          tab: { id: 1 } as chrome.tabs.Tab,
          frameId: 0,
        },
      ),
    ).rejects.toThrow('Page cannot');
  });
  it('checks never-touch and removed host grants before cosmetic config', async () => {
    const c = defaults();
    c.enabled = true;
    c.allCosmeticSites = true;
    await storeConfig(c);
    const sender = {
      id: 'testextension',
      url: 'https://paypal.com',
      tab: { id: 1 } as chrome.tabs.Tab,
      frameId: 0,
    };
    expect(await blockerRoute({ type: 'page-config' }, sender)).toMatchObject({ enabled: false });
    grant = false;
    expect(
      await blockerRoute({ type: 'page-config' }, { ...sender, url: 'https://news.example' }),
    ).toMatchObject({ enabled: false });
  });
  it('takes only an explicit URL-free current-tab snapshot and excludes allow rules', async () => {
    expect(fake.declarativeNetRequest.getMatchedRules).not.toHaveBeenCalled();
    const result = await blockerRoute({ type: 'matches' }, popup);
    expect(result).toMatchObject({ count: 1, matches: [{ ruleId: 1, rulesetId: 'ads' }] });
    expect(JSON.stringify(session)).not.toContain('private');
    expect(JSON.stringify(session)).not.toContain('news.example');
  });
  it('stores temporary pauses in session only, restores expired entries on wake', async () => {
    await blockerRoute({ type: 'pause', domain: 'news.example' }, dashboard);
    expect(await readPauses()).toHaveLength(1);
    expect(fake.alarms.create).toHaveBeenCalled();
    session['pageforge.blocker-pauses'] = [{ domain: 'news.example', until: Date.now() - 1000 }];
    await restoreBlocker();
    expect(await readPauses()).toEqual([]);
    expect(fake.declarativeNetRequest.updateSessionRules).toHaveBeenLastCalledWith(
      expect.objectContaining({ addRules: [] }),
    );
  });
  it('keeps native popup override opt-in and clears only its own settings on reset', async () => {
    const c = defaults();
    c.enabled = true;
    c.popup = true;
    c.popupSites = ['news.example', 'paypal.com'];
    await blockerRoute({ type: 'apply', config: c }, dashboard);
    expect(fake.contentSettings.popups.set).toHaveBeenCalledWith({
      primaryPattern: 'https://news.example/*',
      setting: 'block',
      scope: 'regular',
    });
    expect(fake.contentSettings.popups.set).not.toHaveBeenCalledWith(
      expect.objectContaining({ primaryPattern: 'https://paypal.com/*' }),
    );
    await blockerRoute({ type: 'reset' }, dashboard);
    expect((await storeConfig()).enabled).toBe(false);
    expect(fake.contentSettings.popups.clear).toHaveBeenCalledWith({ scope: 'regular' });
  });
});

it('restores remaining protection after the optional popup permission is revoked', async () => {
  const config = defaults();
  config.enabled = true;
  config.popup = true;
  config.popupSites = ['news.example'];
  await storeConfig(config);
  fake.permissions.contains.mockImplementation(
    async (request?: chrome.permissions.Permissions) =>
      !request?.permissions?.includes('contentSettings'),
  );
  try {
    await restoreBlocker();
    expect((await storeConfig()).popup).toBe(false);
    expect((await storeConfig()).enabled).toBe(true);
    expect(fake.declarativeNetRequest.updateDynamicRules).toHaveBeenCalled();
    expect(fake.tabs.sendMessage).toHaveBeenCalled();
  } finally {
    fake.permissions.contains.mockImplementation(async () => grant);
  }
});

it('does not require network permission for cosmetic-only protection', async () => {
  const config = defaults();
  config.enabled = true;
  config.network = false;
  fake.permissions.contains.mockImplementation(
    async (request?: chrome.permissions.Permissions) =>
      !request?.permissions?.includes('declarativeNetRequest'),
  );
  try {
    await blockerRoute({ type: 'apply', config }, dashboard);
    expect((await storeConfig()).enabled).toBe(true);
    expect(fake.declarativeNetRequest.updateDynamicRules).not.toHaveBeenCalled();
    config.network = true;
    await storeConfig(config);
    await restoreBlocker();
    expect((await storeConfig()).enabled).toBe(true);
    expect((await storeConfig()).network).toBe(false);
  } finally {
    fake.permissions.contains.mockImplementation(async () => grant);
  }
});

it('reconciles persisted static and dynamic protection on worker wake', async () => {
  const config = defaults();
  config.enabled = true;
  config.custom = '||ads.example^';
  await storeConfig(config);
  await restoreBlocker();
  expect(fake.declarativeNetRequest.updateDynamicRules).toHaveBeenCalledWith(
    expect.objectContaining({
      addRules: expect.arrayContaining([
        expect.objectContaining({
          condition: expect.objectContaining({ urlFilter: '||ads.example^' }),
        }),
      ]),
    }),
  );
  expect(fake.declarativeNetRequest.updateEnabledRulesets).toHaveBeenLastCalledWith({
    enableRulesetIds: ['ads', 'trackers'],
  });
});

it('keeps starter rulesets disabled by default and after restart when protection is off', async () => {
  await storeConfig(defaults());
  await restoreBlocker();
  expect(fake.declarativeNetRequest.updateEnabledRulesets).toHaveBeenCalledWith({
    disableRulesetIds: ['ads', 'trackers'],
  });
  expect(fake.declarativeNetRequest.updateEnabledRulesets).toHaveBeenLastCalledWith({
    enableRulesetIds: [],
  });
  expect(fake.declarativeNetRequest.updateDynamicRules).toHaveBeenLastCalledWith(
    expect.objectContaining({ addRules: [] }),
  );
});

it('skips refreshing originating tab when zapper removes a saved selector on Undo', async () => {
  const config = defaults();
  config.enabled = true;
  config.cosmetic = true;
  config.cosmeticSites = ['news.example'];
  config.custom = 'news.example##.sponsored-card';
  await storeConfig(config);
  fake.tabs.query.mockResolvedValueOnce([
    { id: 1, url: 'https://news.example/article' },
    { id: 2, url: 'https://news.example/other' },
  ]);
  await blockerRoute(
    { type: 'remove-selector', selector: '.sponsored-card' },
    {
      id: 'testextension',
      url: 'https://news.example/article',
      tab: { id: 1 } as chrome.tabs.Tab,
      frameId: 0,
    },
  );
  expect((await storeConfig()).custom).toBe('');
  expect(fake.tabs.sendMessage).not.toHaveBeenCalledWith(1, {
    target: 'blocker-page',
    type: 'refresh',
  });
  expect(fake.tabs.sendMessage).toHaveBeenCalledWith(2, {
    target: 'blocker-page',
    type: 'refresh',
  });
});
