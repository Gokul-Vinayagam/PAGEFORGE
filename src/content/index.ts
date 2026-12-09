import { request } from '../shared/protocol';
import { mountPanel } from './panel';

interface PanelState {
  dispose: () => void;
}
const scope = globalThis as typeof globalThis & {
  __pageForgePanel?: PanelState;
  __pageForgeAttempt?: object;
};

async function openPanel(): Promise<void> {
  // Remove our own previous instance, never a page element with a matching ID.
  scope.__pageForgePanel?.dispose();
  const attempt = {};
  scope.__pageForgeAttempt = attempt;
  const initialUrl = location.href;
  await request({ type: 'page:authorize' });
  if (location.href !== initialUrl || scope.__pageForgeAttempt !== attempt) return;
  const dispose = (): void => {
    host.remove();
    chrome.runtime.onMessage.removeListener(onMessage);
    window.removeEventListener('pagehide', dispose);
    window.removeEventListener('keydown', onKey);
    delete scope.__pageForgePanel;
  };
  const onMessage = (message: unknown, sender: chrome.runtime.MessageSender): void => {
    if (
      sender.id === chrome.runtime.id &&
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      message.type === 'panel:dismiss'
    )
      dispose();
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') dispose();
  };
  const host = mountPanel(dispose);
  scope.__pageForgePanel = { dispose };
  chrome.runtime.onMessage.addListener(onMessage);
  window.addEventListener('pagehide', dispose, { once: true });
  window.addEventListener('keydown', onKey);
}

// A denied/racing page stays untouched; the popup reports initial authorization errors.
void openPanel().catch(() => undefined);
