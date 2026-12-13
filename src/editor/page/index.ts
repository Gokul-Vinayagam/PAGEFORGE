import { isRecord } from '../../shared/settings';
import type { PageEdit } from '../types';
import { PageEditorEngine } from './engine';
import { mountEditorPicker } from './picker';

const scope = globalThis as typeof globalThis & {
  __pageForgeEditor?: {
    engine: PageEditorEngine;
    closePicker: (() => void) | null;
    dispose: () => void;
  };
};

if (!scope.__pageForgeEditor) {
  const send = async (type: string, extra: Record<string, unknown> = {}): Promise<unknown> => {
    const reply = (await chrome.runtime.sendMessage({ target: 'editor', type, ...extra })) as {
      ok: boolean;
      result: unknown;
      error?: string;
    };
    if (!reply?.ok) throw new Error(reply?.error ?? 'Page editor unavailable.');
    return reply.result;
  };

  const engine = new PageEditorEngine((brokenIds) => {
    void send('report-broken', { origin: location.origin, brokenIds }).catch(() => undefined);
  });

  let closePicker: (() => void) | null = null;

  async function refresh(): Promise<void> {
    const edits = (await send('page-edits')) as PageEdit[];
    engine.configure(edits);
  }

  const listener = (
    raw: unknown,
    sender: chrome.runtime.MessageSender,
    respond: (res: unknown) => void,
  ): boolean => {
    if (sender.id !== chrome.runtime.id || !isRecord(raw) || raw.target !== 'editor-page')
      return false;
    if (raw.type === 'open-picker') {
      closePicker?.();
      closePicker = mountEditorPicker(
        engine,
        {
          save: async (edit) => {
            const saved = (await send('save', { edit })) as PageEdit;
            await refresh();
            return saved;
          },
          remove: async (id) => {
            await send('delete', { id });
            await refresh();
          },
        },
        () => {
          closePicker = null;
        },
      );
      respond({ message: 'Page Editor opened. Click an element on the page to edit it.' });
    } else if (raw.type === 'refresh') {
      void refresh();
      respond({ ok: true });
    } else if (raw.type === 'undo-all') {
      engine.undoAll();
      respond({ message: 'All page edits temporarily reverted until reload.' });
    }
    return false;
  };

  const dispose = (): void => {
    closePicker?.();
    closePicker = null;
    engine.dispose();
    chrome.runtime.onMessage.removeListener(listener);
    window.removeEventListener('pagehide', onHide);
    delete scope.__pageForgeEditor;
  };

  const onHide = (e: PageTransitionEvent): void => {
    if (!e.persisted) dispose();
  };

  scope.__pageForgeEditor = { engine, closePicker, dispose };
  chrome.runtime.onMessage.addListener(listener);
  window.addEventListener('pagehide', onHide);
  void refresh().catch(() => undefined);
}
