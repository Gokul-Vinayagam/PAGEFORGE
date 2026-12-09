import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  initialize: vi.fn(),
}));
vi.mock('../../src/integration/settings', () => ({
  INTEGRATION_KEY: 'integration',
  readIntegration: mocks.read,
}));
vi.mock('../../src/background/queue', () => ({
  RETRY_ALARM: 'retry',
  initializeQueue: mocks.initialize,
  queue: { pauseAll: mocks.pause, resumeAll: mocks.resume, pump: vi.fn() },
}));
// Keep fixture defaults independent of the mocked settings module.
const settings = {
  interception: false,
  contextMenu: false,
  extensions: ['zip'],
  domains: [],
  minBytes: 0,
  maxBytes: 100,
  concurrency: 2,
  autoResume: false,
  retryFailed: false,
  startAt: 1000,
  stopAt: 2000,
};
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.spyOn(Date, 'now').mockReturnValue(500);
  mocks.read.mockResolvedValue(settings);
  mocks.initialize.mockResolvedValue(undefined);
  mocks.pause.mockResolvedValue(undefined);
  vi.stubGlobal('chrome', {
    alarms: {
      clear: vi.fn().mockResolvedValue(true),
      create: vi.fn().mockResolvedValue(undefined),
      onAlarm: { addListener: vi.fn() },
    },
    permissions: { contains: vi.fn().mockResolvedValue(true), onAdded: { addListener: vi.fn() } },
    storage: {
      session: { get: vi.fn().mockResolvedValue({}), set: vi.fn().mockResolvedValue(undefined) },
      local: { set: vi.fn().mockResolvedValue(undefined) },
    },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('does not re-arm schedules after restart without auto-resume or a new gesture', async () => {
  const { syncSchedule } = await import('../../src/background/scheduler');
  await syncSchedule();
  expect(chrome.alarms.create).not.toHaveBeenCalled();
  await syncSchedule(true);
  expect(chrome.alarms.create).toHaveBeenCalledWith('pageforge-start', { when: 1500 });
  expect(chrome.alarms.create).toHaveBeenCalledWith('pageforge-stop', { when: 2000 });
});
it('a missed stop pauses instead of executing an old start', async () => {
  vi.mocked(Date.now).mockReturnValue(3000);
  const { syncSchedule } = await import('../../src/background/scheduler');
  await syncSchedule(true);
  expect(mocks.pause).toHaveBeenCalledOnce();
  expect(mocks.resume).not.toHaveBeenCalled();
  expect(chrome.alarms.create).not.toHaveBeenCalled();
});
