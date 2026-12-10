import { beforeEach, expect, it, vi } from 'vitest';
import type { JobView } from '../../src/downloads/types';
import type { QueueState } from '../../src/integration/queue';
import { integrationDefaults } from '../../src/integration/settings';
const fixture = vi.hoisted(() => ({
  engine: vi.fn(),
  state: undefined as QueueState | undefined,
  settings: vi.fn(),
}));
vi.mock('../../src/background/engine-client', () => ({
  engine: fixture.engine,
  withStore: async (action: (store: unknown) => Promise<unknown>) =>
    action({
      getRecord: async () => structuredClone(fixture.state),
      setRecord: async (_key: string, state: QueueState) => {
        fixture.state = structuredClone(state);
      },
    }),
}));
vi.mock('../../src/background/downloads', () => ({ authorizeUrl: async () => undefined }));
vi.mock('../../src/integration/settings', async (original) => ({
  ...(await original<object>()),
  readIntegration: fixture.settings,
}));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  const id = '12345678-1234-1234-1234-123456789012';
  fixture.state = { running: true, entries: [{ id, state: 'active', attempts: 0, nextAt: 0 }] };
  fixture.engine.mockResolvedValue({
    snapshot: {
      jobs: [
        { id, status: 'paused', url: 'https://files.example/a', sessionOnly: false } as JobView,
      ],
    },
  });
  vi.stubGlobal('chrome', {
    storage: { session: { get: async () => ({}), set: async () => undefined } },
    permissions: { contains: async () => false },
  });
});
it('does not auto-resume even briefly when browser restart missed the stop deadline', async () => {
  fixture.settings.mockResolvedValue({
    ...integrationDefaults(),
    autoResume: true,
    startAt: Date.now() - 2000,
    stopAt: Date.now() - 1000,
  });
  const { initializeQueue } = await import('../../src/background/queue');
  await initializeQueue();
  expect(fixture.engine).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'resume' }));
  expect(fixture.state?.running).toBe(false);
  expect(fixture.state?.entries[0]?.state).toBe('paused');
});
it('keeps explicitly enabled auto-resume for a window that has not ended', async () => {
  fixture.settings.mockResolvedValue({
    ...integrationDefaults(),
    autoResume: true,
    stopAt: Date.now() + 60000,
  });
  const { initializeQueue } = await import('../../src/background/queue');
  await initializeQueue();
  expect(fixture.engine).toHaveBeenCalledWith(expect.objectContaining({ type: 'resume' }));
});

it('waits for a future scheduled start instead of auto-resuming on browser restart', async () => {
  fixture.settings.mockResolvedValue({
    ...integrationDefaults(),
    autoResume: true,
    startAt: Date.now() + 120000,
    stopAt: Date.now() + 240000,
  });
  const { initializeQueue } = await import('../../src/background/queue');
  await initializeQueue();
  expect(fixture.engine).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'resume' }));
  expect(fixture.state?.running).toBe(false);
});
