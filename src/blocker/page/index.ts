import { BlockerPage } from './controller';
import { isRecord } from '../../shared/settings';
import type { PageConfig } from '../types';
const scope = globalThis as typeof globalThis & {
  __pageForgeBlocker?: { page: BlockerPage; dispose: () => void };
};
if (!scope.__pageForgeBlocker) {
  const call = async (type: string, selector?: string): Promise<unknown> => {
    const reply = (await chrome.runtime.sendMessage({ target: 'blocker', type, selector })) as {
      ok: boolean;
      result: unknown;
      error?: string;
    };
    if (!reply.ok) throw new Error(reply.error ?? 'Blocker unavailable.');
    return reply.result;
  };
  const page = new BlockerPage({
    config: async () => (await call('page-config')) as PageConfig,
    save: async (selector) => {
      await call('save-selector', selector);
    },
    remove: async (selector) => {
      await call('remove-selector', selector);
    },
  });
  const listener = (
    raw: unknown,
    sender: chrome.runtime.MessageSender,
    respond: (v: unknown) => void,
  ): boolean => {
    if (sender.id !== chrome.runtime.id || !isRecord(raw) || raw.target !== 'blocker-page')
      return false;
    if (raw.type === 'refresh') {
      void page.refresh();
      respond({ message: 'Refresh requested.' });
    } else if (raw.type === 'zap') {
      page.zap();
      respond({ message: 'Element Zapper opened. Close the popup to select an element.' });
    } else if (raw.type === 'undo-page') {
      page.undo();
      respond({ message: 'Cosmetic changes restored until reload/settings refresh.' });
    } else if (raw.type === 'page-diagnostics') respond(page.engine.diagnose());
    return false;
  };
  const dispose = (): void => {
    page.dispose();
    chrome.runtime.onMessage.removeListener(listener);
    window.removeEventListener('pagehide', onHide);
    delete scope.__pageForgeBlocker;
  };
  const onHide = (event: PageTransitionEvent): void => {
    if (!event.persisted) dispose();
  };
  scope.__pageForgeBlocker = { page, dispose };
  chrome.runtime.onMessage.addListener(listener);
  window.addEventListener('pagehide', onHide);
  void page.start().catch(dispose);
}
