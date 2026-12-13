import { beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  removed: undefined as ((permissions: chrome.permissions.Permissions) => void) | undefined,
  initializeQueue: vi.fn(),
  pauseAll: vi.fn(),
  pauseEngine: vi.fn(),
}));
vi.mock('../../src/background/integration', () => ({}));
vi.mock('../../src/background/blocker', () => ({}));
vi.mock('../../src/background/editor', () => ({}));
vi.mock('../../src/background/scripts', () => ({}));
vi.mock('../../src/background/media', () => ({}));
vi.mock('../../src/background/modules', () => ({}));
vi.mock('../../src/background/powertools', () => ({}));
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
    storage: { onChanged: event },
    permissions: {
      onRemoved: {
        addListener: (listener: typeof fixture.removed) => {
          fixture.removed = listener;
        },
      },
    },
  });
  await import('../../src/background/index');
});

it.each(['contentSettings', 'declarativeNetRequest', 'downloads.open', 'contextMenus'] as const)(
  'removing %s does not stop host-authorized engine transfers or change queue state',
  async (permission) => {
    fixture.removed?.({ permissions: [permission] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fixture.initializeQueue).not.toHaveBeenCalled();
    expect(fixture.pauseAll).not.toHaveBeenCalled();
    expect(fixture.pauseEngine).not.toHaveBeenCalled();
  },
);

it('still pauses queue and active transfers on host revocation, including combined removal', async () => {
  fixture.removed?.({ origins: ['https://files.example/*'], permissions: ['contentSettings'] });
  await vi.waitFor(() => expect(fixture.pauseEngine).toHaveBeenCalledOnce());
  expect(fixture.initializeQueue).toHaveBeenCalledOnce();
  expect(fixture.pauseAll).toHaveBeenCalledOnce();
  const initialized = fixture.initializeQueue.mock.invocationCallOrder[0];
  const pausedQueue = fixture.pauseAll.mock.invocationCallOrder[0];
  const pausedEngine = fixture.pauseEngine.mock.invocationCallOrder[0];
  if (initialized === undefined || pausedQueue === undefined || pausedEngine === undefined)
    throw new Error('Expected initialization and both pause calls.');
  expect(initialized).toBeLessThan(pausedQueue);
  expect(pausedQueue).toBeLessThan(pausedEngine);
});

it.each(['downloads', 'webRequest', 'alarms'] as const)(
  'retains conservative queue stopping when %s is removed',
  async (permission) => {
    fixture.removed?.({ permissions: [permission] });
    await vi.waitFor(() => expect(fixture.pauseEngine).toHaveBeenCalledOnce());
    expect(fixture.pauseAll).toHaveBeenCalledOnce();
  },
);
