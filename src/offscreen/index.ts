import { EngineWorkerClient } from '../downloads/transport/worker-client';
import { DOWNLOAD_CHANNEL, parseCommand } from '../downloads/transport/protocol';
import type { EngineReply } from '../downloads/transport/protocol';
import { isRecord } from '../shared/settings';
import { explain } from '../downloads/errors';

const channel = new BroadcastChannel(DOWNLOAD_CHANNEL);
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
        if (!client || client.closed)
          client = new EngineWorkerClient((snapshot) => channel.postMessage(snapshot));
        return client.call(command);
      })
      .then(
        (result) => respond({ ok: true, result }),
        (error: unknown) => respond({ ok: false, error: explain(error) }),
      );
    return true;
  },
);
