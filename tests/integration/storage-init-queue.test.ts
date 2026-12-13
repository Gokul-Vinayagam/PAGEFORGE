import { beforeEach, expect, it, vi } from 'vitest';
import { defaultSettings, SETTINGS_KEY } from '../../src/shared/settings';

const fixture = vi.hoisted(() => ({
  changed: undefined as
    ((changes: Record<string, chrome.storage.StorageChange>, area: string) => void) | undefined,
  initializeQueue: vi.fn(),
  pauseAll: vi.fn(),
  pauseEngine: vi.fn(),
}));
vi.mock('../../src/background/integration', () => ({}));
vi.mock('../../src/background/blocker', () => ({}));
vi.mock('../../src/background/queue', () => ({
  initializeQueue: fixture.initializeQueue,
  queue: { pauseAll: fixture.pauseAll },
}));
vi.mock('../../src/background/downloads', () => ({
  routeDownload: vi.fn(),
  pauseEngineIfPresent: fixture.pauseEngine,
}));
vi.mock('../../src/background/handler', () => ({
  handleRequest: vi.fn(),
  initializeStorage: vi.fn(),
}));

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  fixture.initializeQueue.mockResolvedValue(undefined);
  fixture.pauseAll.mockResolvedValue(undefined);
  fixture.pauseEngine.mockResolvedValue(undefined);
  const event = { addListener: vi.fn() };
  vi.stubGlobal('chrome', {
    runtime: { onInstalled: event, onStartup: event, onMessage: event },
    permissions: { onRemoved: event },
    storage: {
      onChanged: {
        addListener: (listener: typeof fixture.changed) => {
          fixture.changed = listener;
        },
      },
    },
  });
  await import('../../src/background/index');
});

it('does not pause the queue when default settings are initially seeded', async () => {
  fixture.changed?.({ [SETTINGS_KEY]: { newValue: defaultSettings() } }, 'local');
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(fixture.initializeQueue).not.toHaveBeenCalled();
  expect(fixture.pauseAll).not.toHaveBeenCalled();
  expect(fixture.pauseEngine).not.toHaveBeenCalled();
});

it('does not pause the queue when only non-exclusion settings change', async () => {
  const before = defaultSettings();
  const after = { ...before, theme: 'dark' as const, enabled: false };
  fixture.changed?.({ [SETTINGS_KEY]: { oldValue: before, newValue: after } }, 'local');
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(fixture.initializeQueue).not.toHaveBeenCalled();
  expect(fixture.pauseAll).not.toHaveBeenCalled();
  expect(fixture.pauseEngine).not.toHaveBeenCalled();
});

it('pauses queue and engine when neverTouch changes', async () => {
  const before = defaultSettings();
  const after = { ...before, neverTouch: [...before.neverTouch, '127.0.0.1'] };
  fixture.changed?.({ [SETTINGS_KEY]: { oldValue: before, newValue: after } }, 'local');
  await vi.waitFor(() => expect(fixture.pauseEngine).toHaveBeenCalledOnce());
  expect(fixture.initializeQueue).toHaveBeenCalledOnce();
  expect(fixture.pauseAll).toHaveBeenCalledOnce();
});

it('still pauses conservatively if oldValue is missing and new neverTouch differs from defaults', async () => {
  const after = { ...defaultSettings(), neverTouch: ['127.0.0.1'] };
  fixture.changed?.({ [SETTINGS_KEY]: { newValue: after } }, 'local');
  await vi.waitFor(() => expect(fixture.pauseEngine).toHaveBeenCalledOnce());
  expect(fixture.initializeQueue).toHaveBeenCalledOnce();
  expect(fixture.pauseAll).toHaveBeenCalledOnce();
});
