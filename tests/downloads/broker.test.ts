vi.mock('../../src/background/queue', () => ({
  initializeQueue: vi.fn().mockResolvedValue(undefined),
  queue: { enqueue: vi.fn().mockResolvedValue(['test-job']) },
}));
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routeDownload } from '../../src/background/downloads';
import { defaultSettings, SETTINGS_KEY } from '../../src/shared/settings';

const contains = vi.fn(),
  createDocument = vi.fn(),
  sendMessage = vi.fn();
const sender = { id: 'test', url: 'chrome-extension://test/downloads.html' };
const command = {
  type: 'add',
  input: {
    url: 'https://example.test/file',
    connections: 4,
    checksum: false,
    expectedSha256: null,
  },
};
beforeEach(() => {
  vi.clearAllMocks();
  contains.mockResolvedValue(true);
  createDocument.mockResolvedValue(undefined);
  sendMessage.mockResolvedValue({ ok: true, result: { snapshot: {} } });
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'test',
      getURL: (path: string) => `chrome-extension://test/${path}`,
      ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
      getContexts: vi.fn().mockResolvedValue([]),
      sendMessage,
    },
    offscreen: { createDocument, Reason: { WORKERS: 'WORKERS' } },
    permissions: { contains },
    storage: { local: { get: vi.fn().mockResolvedValue({ [SETTINGS_KEY]: defaultSettings() }) } },
  });
});
describe('download coordinator authorization', () => {
  it('rejects page scripts and non-manager extension pages', async () => {
    for (const url of ['https://example.test/', 'chrome-extension://test/popup.html'])
      await expect(routeDownload({ command }, { ...sender, url })).rejects.toThrow(
        'visible manager',
      );
    expect(createDocument).not.toHaveBeenCalled();
  });
  it('requires a specific host grant before creating the engine', async () => {
    contains.mockResolvedValue(false);
    await expect(routeDownload({ command }, sender)).rejects.toThrow('Host access');
    expect(contains).toHaveBeenCalledWith({ origins: ['https://example.test/*'] });
    expect(createDocument).not.toHaveBeenCalled();
  });
  it('enforces never-touch domains even for an otherwise valid download', async () => {
    await expect(
      routeDownload(
        { command: { ...command, input: { ...command.input, url: 'https://paypal.com/file' } } },
        sender,
      ),
    ).rejects.toThrow('never-touch');
    expect(sendMessage).not.toHaveBeenCalled();
  });
  it('uses a concrete WORKERS justification and forwards only parsed commands', async () => {
    await routeDownload({ command: { ...command, type: 'stage' } }, sender);
    expect(createDocument).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'offscreen.html', reasons: ['WORKERS'] }),
    );
    expect(sendMessage).toHaveBeenCalledWith({
      target: 'offscreen-downloads',
      command: { ...command, type: 'stage' },
    });
  });
});
