import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleRequest, initializeStorage } from '../../src/background/handler';
import { defaultSettings, SETTINGS_KEY } from '../../src/shared/settings';
import { parseRequest } from '../../src/shared/protocol';

let storage: Record<string, unknown> = {};
const inject = vi.fn().mockResolvedValue([]);
const accessLevel = vi.fn().mockResolvedValue(undefined);
const query = vi.fn().mockResolvedValue([{ id: 7, url: 'https://example.test/' }]);
const uiSender = { id: 'test-id', url: 'chrome-extension://test-id/popup.html' };
const pageSender = {
  id: 'test-id',
  url: 'https://example.test/',
  tab: { id: 7 } as chrome.tabs.Tab,
  frameId: 0,
};

beforeEach(() => {
  storage = {};
  vi.clearAllMocks();
  query.mockResolvedValue([{ id: 7, url: 'https://example.test/' }]);
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-id', getURL: (path: string) => `chrome-extension://test-id/${path}` },
    storage: {
      local: {
        get: vi.fn(async () => ({ ...storage })),
        set: vi.fn(async (values: Record<string, unknown>) => {
          Object.assign(storage, values);
        }),
        setAccessLevel: accessLevel,
      },
    },
    tabs: { query, sendMessage: vi.fn().mockRejectedValue(new Error('No receiver')) },
    scripting: { executeScript: inject },
  });
});

describe('worker trust boundary', () => {
  it('initializes once without overwriting existing preferences', async () => {
    await initializeStorage();
    expect(accessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
    storage[SETTINGS_KEY] = { ...defaultSettings(), theme: 'dark' };
    await initializeStorage();
    expect(storage[SETTINGS_KEY]).toMatchObject({ theme: 'dark' });
  });
  it('accepts only validated protocol messages', () => {
    expect(() => parseRequest({ type: 'execute', source: 'code' })).toThrow('Unknown request');
    expect(() => parseRequest({ type: 'settings:save', settings: {} })).toThrow();
  });
  it('rejects foreign senders and content-script privileged requests', async () => {
    await expect(handleRequest({ type: 'status' }, { ...uiSender, id: 'other' })).rejects.toThrow(
      'Untrusted',
    );
    await expect(
      handleRequest({ type: 'settings:save', settings: defaultSettings() }, pageSender),
    ).rejects.toThrow('only in PageForge');
    expect(storage[SETTINGS_KEY]).toBeUndefined();
  });
  it('gives a page an authorization result without settings', async () => {
    expect(await handleRequest({ type: 'page:authorize' }, pageSender)).toBe(
      'Page access authorized.',
    );
    await expect(
      handleRequest({ type: 'page:authorize' }, { ...pageSender, frameId: 1 }),
    ).rejects.toThrow('top-level');
  });
  it('blocks restricted sites before injection', async () => {
    query.mockResolvedValue([{ id: 7, url: 'https://paypal.com/' }]);
    await expect(handleRequest({ type: 'panel:open' }, uiSender)).rejects.toThrow('never-touch');
    expect(inject).not.toHaveBeenCalled();
  });
  it('fails closed for corrupt storage and paused state', async () => {
    storage[SETTINGS_KEY] = { version: 99 };
    await expect(handleRequest({ type: 'panel:open' }, uiSender)).rejects.toThrow('invalid');
    storage[SETTINGS_KEY] = { ...defaultSettings(), enabled: false };
    await expect(handleRequest({ type: 'page:authorize' }, pageSender)).rejects.toThrow('paused');
    expect(inject).not.toHaveBeenCalled();
  });
  it('saves settings even when tabs have no panel receiver', async () => {
    await handleRequest(
      { type: 'settings:save', settings: { ...defaultSettings(), enabled: false } },
      uiSender,
    );
    expect(storage[SETTINGS_KEY]).toMatchObject({ enabled: false });
  });
  it('injects only the bundled isolated script on an authorized tab', async () => {
    await handleRequest({ type: 'panel:open' }, uiSender);
    expect(inject).toHaveBeenCalledWith({
      target: { tabId: 7 },
      files: ['content.js'],
      world: 'ISOLATED',
    });
  });
});
