import { isRecord } from '../shared/settings';
import type { CssSnippetRecord } from '../userscripts/types';
import { OneClickController } from './engine';
import { defaultOneClick, parseOneClick } from './types';

const scope = globalThis as typeof globalThis & {
  __pageForgeTools?: { controller: OneClickController; dispose: () => void };
};

if (!scope.__pageForgeTools) {
  const controller = new OneClickController();
  let lastSnippets: CssSnippetRecord[] = [];
  let lastConfig = defaultOneClick();

  const call = async (type: string, extra: Record<string, unknown> = {}): Promise<unknown> => {
    const reply = (await chrome.runtime.sendMessage({ target: 'scripts', type, ...extra })) as {
      ok: boolean;
      result: unknown;
      error?: string;
    };
    if (!reply?.ok) throw new Error(reply?.error ?? 'Page tools unavailable.');
    return reply.result;
  };

  async function refresh(): Promise<void> {
    const data = (await call('page-tools-config')) as {
      oneClick?: unknown;
      styles?: CssSnippetRecord[];
    };
    lastConfig = parseOneClick(data.oneClick);
    lastSnippets = data.styles ?? [];
    controller.apply(lastConfig, lastSnippets);
  }

  const listener = (
    raw: unknown,
    sender: chrome.runtime.MessageSender,
    respond: (res: unknown) => void,
  ): boolean => {
    if (sender.id !== chrome.runtime.id || !isRecord(raw) || raw.target !== 'tools-page')
      return false;
    if (raw.type === 'apply-oneclick') {
      lastConfig = parseOneClick(raw.config);
      controller.apply(lastConfig, lastSnippets);
      respond({ config: controller.current() });
    } else if (raw.type === 'get-oneclick') {
      respond({ config: controller.current() });
    } else if (raw.type === 'refresh') {
      void refresh();
      respond({ ok: true });
    }
    return false;
  };

  const dispose = (): void => {
    controller.dispose();
    chrome.runtime.onMessage.removeListener(listener);
    window.removeEventListener('pagehide', onHide);
    delete scope.__pageForgeTools;
  };

  const onHide = (e: PageTransitionEvent): void => {
    if (!e.persisted) dispose();
  };

  scope.__pageForgeTools = { controller, dispose };
  chrome.runtime.onMessage.addListener(listener);
  window.addEventListener('pagehide', onHide);
  void refresh().catch(() => undefined);
}
