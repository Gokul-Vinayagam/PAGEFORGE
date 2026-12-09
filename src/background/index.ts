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
    void ready()
      .then(() => handleRequest(raw, sender))
      .then(
        (message) => sendResponse({ ok: true, message }),
        (error: unknown) => sendResponse({ ok: false, error: errorMessage(error) }),
      );
    return true; // Keep the message channel open, without relying on a permanent worker.
  },
);
