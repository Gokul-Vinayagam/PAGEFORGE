import { EngineWorkerClient } from '../downloads/transport/worker-client';
import { DOWNLOAD_CHANNEL, parseCommand } from '../downloads/transport/protocol';
import type { EngineReply } from '../downloads/transport/protocol';
import { isRecord } from '../shared/settings';
import { explain } from '../downloads/errors';

const channel = new BroadcastChannel(DOWNLOAD_CHANNEL);
const statuses = new Map<string, string>();
function progress(snapshot: import('../downloads/types').EngineSnapshot): void {
  channel.postMessage(snapshot);
  for (const id of statuses.keys())
    if (!snapshot.jobs.some((job) => job.id === id)) statuses.delete(id);
  let terminal = false;
  for (const job of snapshot.jobs) {
    if (
      statuses.get(job.id) !== job.status &&
      ['completed', 'failed', 'cancelled', 'paused'].includes(job.status)
    )
      terminal = true;
    statuses.set(job.id, job.status);
  }
  if (terminal)
    void chrome.runtime.sendMessage({ target: 'integration-event' }).catch(() => undefined);
}
let client: EngineWorkerClient | undefined;
chrome.runtime.onMessage.addListener(
  (message: unknown, sender, respond: (reply: EngineReply) => void) => {
    if (!isRecord(message) || message.target !== 'offscreen-downloads') return false;
    // Browser-generated sender identity: only the service-worker broker may dispatch commands.
    if (
      sender.id !== chrome.runtime.id ||
      sender.tab ||
      (sender.url && sender.url !== chrome.runtime.getURL('background.js'))
    ) {
      respond({ ok: false, error: 'Only the PageForge coordinator may address the engine.' });
      return false;
    }
    void Promise.resolve()
      .then(async () => {
        const command = parseCommand(message.command);
        if (!client || client.closed) client = new EngineWorkerClient(progress);
        return client.call(command);
      })
      .then(
        (result) => respond({ ok: true, result }),
        (error: unknown) => respond({ ok: false, error: explain(error) }),
      );
    return true;
  },
);
