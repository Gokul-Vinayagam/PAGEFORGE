import './integration';
import './blocker';
import './editor';
import './scripts';
import './media';
import './modules';
import './powertools';
import { queue, initializeQueue } from './queue';
import { routeDownload, pauseEngineIfPresent } from './downloads';
import { defaultSettings, isRecord, SETTINGS_KEY } from '../shared/settings';
import { handleRequest, initializeStorage } from './handler';
import { errorMessage } from '../shared/protocol';
import type { Reply } from '../shared/protocol';

// Registered synchronously on every wake. This promise coordinates setup, not durable state.
let initialization: Promise<void> | undefined;
function ready(): Promise<void> {
  initialization ??= initializeStorage().catch((error: unknown) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

chrome.runtime.onInstalled.addListener(() => {
  void ready().catch(() => console.error('PageForge initialization failed.'));
});
chrome.runtime.onStartup.addListener(() => {
  void ready().catch(() => console.error('PageForge startup failed.'));
});
chrome.runtime.onMessage.addListener(
  (raw: unknown, sender, sendResponse: (reply: Reply) => void) => {
    if (
      isRecord(raw) &&
      [
        'downloads',
        'offscreen-downloads',
        'integration-event',
        'integration',
        'blocker',
        'editor',
        'scripts',
        'media',
        'modules',
        'powertools',
      ].includes(String(raw.target))
    )
      return false;
    void ready()
      .then(() => handleRequest(raw, sender))
      .then(
        (message) => sendResponse({ ok: true, message }),
        (error: unknown) => sendResponse({ ok: false, error: errorMessage(error) }),
      );
    return true; // Keep the message channel open, without relying on a permanent worker.
  },
);

chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'downloads') return false;
  void ready()
    .then(() => routeDownload(raw, sender))
    .then(respond, (error: unknown) => respond({ ok: false, error: errorMessage(error) }));
  return true;
});
chrome.permissions.onRemoved.addListener((removed) => {
  // Unrelated blocker/menu/open grants do not authorize transfer bytes. Preserve
  // conservative stopping when hosts, interception or scheduler grants disappear.
  if (
    !removed.origins?.length &&
    !removed.permissions?.some((permission) =>
      ['downloads', 'webRequest', 'alarms'].includes(permission),
    )
  )
    return;
  void initializeQueue()
    .then(() => queue.pauseAll())
    .then(() => pauseEngineIfPresent())
    .catch(() => undefined);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[SETTINGS_KEY]) return;
  const change = changes[SETTINGS_KEY];
  // Initial storage seeding (oldValue undefined -> defaultSettings) must not pause a fresh queue.
  const oldNeverTouch = isRecord(change.oldValue)
    ? change.oldValue.neverTouch
    : defaultSettings().neverTouch;
  const newNeverTouch = isRecord(change.newValue) ? change.newValue.neverTouch : null;
  if (JSON.stringify(oldNeverTouch) !== JSON.stringify(newNeverTouch))
    void initializeQueue()
      .then(() => queue.pauseAll())
      .then(() => pauseEngineIfPresent())
      .catch(() => undefined);
});
