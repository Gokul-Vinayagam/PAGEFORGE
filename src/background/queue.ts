import { parseQueueState } from '../integration/queue-state';
import { DownloadQueue } from '../integration/queue';
import type { QueueState } from '../integration/queue';
import { engine, withStore } from './engine-client';
import { readIntegration } from '../integration/settings';
import { authorizeUrl } from './downloads';
export const RETRY_ALARM = 'pageforge-retry';
export const queue = new DownloadQueue({
  load: () => withStore(async (store) => parseQueueState(await store.getRecord<unknown>('queue'))),
  save: async (state) => {
    await withStore((store) => store.setRecord('queue', state));
    const channel = new BroadcastChannel('pageforge-queue-events-v1');
    channel.postMessage(state);
    channel.close();
  },
  jobs: async () => (await engine({ type: 'list' })).snapshot.jobs,
  stage: async (input) => {
    await authorizeUrl(input.url);
    const result = await engine({ type: 'stage', input });
    if (!result.id) throw new Error('No job ID');
    return result.id;
  },
  resume: async (id) => {
    await engine({ type: 'resume', id });
  },
  pause: async (id) => {
    await engine({ type: 'pause', id });
  },
  authorized: async (job) => {
    try {
      await authorizeUrl(job.url);
      return true;
    } catch {
      return false;
    }
  },
  policy: readIntegration,
  wake: async (at) => {
    if (!chrome.alarms || !(await chrome.permissions.contains({ permissions: ['alarms'] }))) return;
    if (at === null) await chrome.alarms.clear(RETRY_ALARM);
    else await chrome.alarms.create(RETRY_ALARM, { when: Math.max(Date.now() + 30000, at) });
  },
  now: Date.now,
});
let booting: Promise<void> | undefined;
export function initializeQueue(): Promise<void> {
  booting ??= (async () => {
    // Session storage survives service-worker sleep, but not browser restart or extension reload.
    const value = await chrome.storage.session.get('pageforge.queue-session');
    if (value['pageforge.queue-session']) return;
    const saved = await withStore((store) => store.getRecord<QueueState>('queue'));
    if (saved) {
      const policy = await readIntegration();
      // Check the scheduled window before restart() can pump auto-resumed jobs.
      // Later alarm reconciliation must not pause only after network requests began.
      const now = Date.now();
      if (
        policy.autoResume &&
        ((policy.stopAt !== null && policy.stopAt <= now) ||
          (policy.startAt !== null && policy.startAt > now))
      )
        await queue.pauseAll();
      else await queue.restart();
    }
    await chrome.storage.session.set({ 'pageforge.queue-session': true });
  })().catch((error: unknown) => {
    booting = undefined;
    throw error;
  });
  return booting;
}
