import { ReplayEvidence } from '../integration/replay-evidence';
import { explain } from '../downloads/errors';
import { syncSchedule } from './scheduler';
import { refreshContextMenu } from './context-menu';
import { queue, initializeQueue } from './queue';
import { integrationRoute } from './integration-router';
import { Handoffs } from '../integration/handoffs';
import type { Handoff } from '../integration/handoffs';
import { INTEGRATION_KEY, readIntegration } from '../integration/settings';
import { readSettings, isRecord } from '../shared/settings';
import { authorizeUrl } from './downloads';
import { engine, withStore } from './engine-client';

const evidence = new ReplayEvidence();
let observeEnabled = false;
void readIntegration()
  .then((settings) => {
    observeEnabled = settings.interception;
  })
  .catch(() => undefined);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[INTEGRATION_KEY]) {
    observeEnabled =
      isRecord(changes[INTEGRATION_KEY].newValue) &&
      changes[INTEGRATION_KEY].newValue.interception === true;
    if (!observeEnabled) evidence.clear();
  }
});
export const handoffs = new Handoffs({
  load: () => withStore(async (store) => (await store.getRecord<Handoff[]>('handoffs')) ?? []),
  save: (records) => withStore((store) => store.setRecord('handoffs', records)),
  settings: readIntegration,
  replayable: (url) => evidence.canReplay(url),
  exclusions: async () => (await readSettings()).neverTouch,
  granted: async (url) => {
    try {
      await authorizeUrl(url);
      return chrome.permissions.contains({ permissions: ['downloads', 'webRequest'] });
    } catch {
      return false;
    }
  },
  stage: async (input) => {
    const result = await engine({ type: 'stage', input });
    if (!result.id) throw new Error('No candidate ID');
    return result.id;
  },
  start: async (id) => {
    await initializeQueue();
    await queue.action(id, 'resume');
  },
  discard: async (id) => {
    await queue.action(id, 'remove');
    await engine({ type: 'cancel', id });
    await engine({ type: 'remove', id });
  },
  jobs: async () => (await engine({ type: 'list' })).snapshot.jobs,
  browser: async (id) => (await chrome.downloads.search({ id }))[0],
  cancelOriginal: (id) => chrome.downloads.cancel(id),
});
let listening = false;
function listenDownloads(): void {
  if (listening || !chrome.downloads?.onCreated) return;
  listening = true;
  chrome.downloads.onCreated.addListener((item) => {
    void handoffs.consider(item).catch(() => undefined);
  });
  chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
    suggest();
    void handoffs.consider(item).catch(() => undefined);
  });
  chrome.downloads.onChanged.addListener(() => {
    void handoffs.reconcile().catch(() => undefined);
  });
}
let observing = false;
function listenMethods(): void {
  if (observing || !chrome.webRequest?.onBeforeRequest) return;
  observing = true;
  chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
      if (observeEnabled) evidence.observe(details.url, details.method);
    },
    { urls: ['http://*/*', 'https://*/*'] },
  );
}
listenMethods();
listenDownloads();
chrome.permissions.onRemoved.addListener(() => evidence.clear());
chrome.permissions.onAdded.addListener(() => {
  listenDownloads();
  listenMethods();
});
chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'integration-event') return false;
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('offscreen.html'))
    return false;
  void initializeQueue()
    .then(() => handoffs.reconcile())
    .then(() => queue.pump())
    .then(
      () => respond({ ok: true }),
      () => respond({ ok: false }),
    );
  return true;
});

chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'integration') return false;
  void integrationRoute(raw, sender).then(
    (result) => respond({ ok: true, result }),
    (error: unknown) => respond({ ok: false, error: explain(error) }),
  );
  return true;
});

chrome.runtime.onStartup.addListener(() => {
  void initializeQueue()
    .then(() => syncSchedule())
    .then(() => refreshContextMenu())
    .catch(() => undefined);
});
// Reconcile potentially lost alarms on service-worker wakes, without timer keepalives.
void syncSchedule().catch(() => undefined);
