import { isRecord, readSettings, SETTINGS_KEY } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { listEdits, saveEdit, deleteEdit, clearAllEdits } from '../editor/store';
import { parseEditorExport, parsePageEdit, serializeEditorExport } from '../editor/validate';
import type { PageEdit } from '../editor/types';

const EDITOR_SCRIPT_ID = 'pageforge-editor';
const brokenByOrigin = new Map<string, string[]>();

async function syncEditorContentScripts(): Promise<void> {
  await chrome.scripting
    .unregisterContentScripts({ ids: [EDITOR_SCRIPT_ID] })
    .catch(() => undefined);
  const shared = await readSettings();
  if (!shared.enabled) return;
  const edits = (await listEdits()).filter(
    (e) => e.enabled && !pageRestriction(`${e.origin}/`, shared.neverTouch),
  );
  const origins = [...new Set(edits.map((e) => `${e.origin}/*`))];
  const granted: string[] = [];
  for (const origin of origins) {
    if (await chrome.permissions.contains({ origins: [origin] })) granted.push(origin);
  }
  if (!granted.length) return;
  await chrome.scripting.registerContentScripts([
    {
      id: EDITOR_SCRIPT_ID,
      matches: granted,
      js: ['editor-content.js'],
      runAt: 'document_idle',
      allFrames: false,
      persistAcrossSessions: true,
      world: 'ISOLATED',
    },
  ]);
}

async function notifyEditorPages(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(
    tabs.flatMap((t) =>
      t.id === undefined
        ? []
        : [chrome.tabs.sendMessage(t.id, { target: 'editor-page', type: 'refresh' })],
    ),
  );
}

export async function editorRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id || !isRecord(raw))
    throw new Error('Untrusted editor request.');
  const shared = await readSettings();
  const dashboard = sender.url === chrome.runtime.getURL('editor.html');
  const popup = sender.url === chrome.runtime.getURL('popup.html');
  const page = sender.tab?.id !== undefined && sender.frameId === 0 && !dashboard && !popup;

  if (page) {
    const restriction = pageRestriction(sender.url, shared.neverTouch);
    if (restriction || !shared.enabled) return [];
    const parsedUrl = new URL(sender.url ?? '');
    if (raw.type === 'page-edits') {
      return (await listEdits()).filter((e) => e.origin === parsedUrl.origin);
    }
    if (raw.type === 'report-broken') {
      const ids = Array.isArray(raw.brokenIds)
        ? raw.brokenIds.filter((v): v is string => typeof v === 'string').slice(0, 200)
        : [];
      brokenByOrigin.set(parsedUrl.origin, ids);
      return { ok: true };
    }
    if (raw.type === 'save') {
      const incoming = isRecord(raw.edit) ? raw.edit : {};
      const edit = parsePageEdit({ ...incoming, origin: parsedUrl.origin }, shared.neverTouch);
      await saveEdit(edit);
      await syncEditorContentScripts();
      return edit;
    }
    if (raw.type === 'delete') {
      if (typeof raw.id !== 'string') throw new Error('Invalid edit ID.');
      const existing = (await listEdits()).find((e) => e.id === raw.id);
      if (!existing || existing.origin !== parsedUrl.origin)
        throw new Error('Cannot delete an edit from another site.');
      await deleteEdit(raw.id);
      await syncEditorContentScripts();
      return { deleted: true };
    }
    throw new Error('Unsupported page editor operation.');
  }

  if (!dashboard && !popup) throw new Error('Open PageForge Page Editor or popup first.');

  if (popup && (raw.type === 'open-picker' || raw.type === 'undo-all')) {
    if (!shared.enabled) throw new Error('Page tools are paused in Settings.');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const restriction = pageRestriction(tab?.url, shared.neverTouch);
    if (restriction || tab?.id === undefined) throw new Error(restriction ?? 'No active tab.');
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['editor-content.js'],
      world: 'ISOLATED',
    });
    return chrome.tabs.sendMessage(tab.id, { target: 'editor-page', type: raw.type });
  }

  if (!dashboard) throw new Error('Dashboard required.');
  switch (raw.type) {
    case 'list': {
      const edits = await listEdits();
      const broken = [...new Set([...brokenByOrigin.values()].flat())];
      const granted = (await chrome.permissions.getAll()).origins ?? [];
      return { edits, broken, granted };
    }
    case 'save': {
      const edit = parsePageEdit(raw.edit, shared.neverTouch);
      if (!(await chrome.permissions.contains({ origins: [`${edit.origin}/*`] })))
        throw new Error('Origin permission is required to enable persistent edits on this site.');
      await saveEdit(edit);
      await syncEditorContentScripts();
      await notifyEditorPages();
      return edit;
    }
    case 'toggle': {
      const edits = await listEdits();
      const target = edits.find((e) => e.id === raw.id);
      if (!target) throw new Error('Edit not found.');
      const updated: PageEdit = { ...target, enabled: Boolean(raw.enabled), updatedAt: Date.now() };
      if (
        updated.enabled &&
        !(await chrome.permissions.contains({ origins: [`${updated.origin}/*`] }))
      )
        throw new Error('Grant origin access first before enabling persistent site edits.');
      await saveEdit(updated);
      await syncEditorContentScripts();
      await notifyEditorPages();
      return updated;
    }
    case 'delete': {
      if (typeof raw.id !== 'string') throw new Error('Invalid edit ID.');
      await deleteEdit(raw.id);
      await syncEditorContentScripts();
      await notifyEditorPages();
      return { deleted: true };
    }
    case 'import': {
      const edits = parseEditorExport(raw.bundle, shared.neverTouch);
      for (const item of edits) await saveEdit(item);
      await syncEditorContentScripts();
      return { count: edits.length };
    }
    case 'export':
      return serializeEditorExport(await listEdits());
    case 'reset':
      await clearAllEdits();
      brokenByOrigin.clear();
      await syncEditorContentScripts();
      await notifyEditorPages();
      return { reset: true };
    default:
      throw new Error('Unsupported editor action.');
  }
}

chrome.runtime.onMessage?.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'editor') return false;
  void editorRoute(raw, sender).then(
    (result) => respond({ ok: true, result }),
    (e) => respond({ ok: false, error: e instanceof Error ? e.message : 'Editor action failed.' }),
  );
  return true;
});

for (const ev of [chrome.runtime.onStartup, chrome.runtime.onInstalled]) {
  ev?.addListener(() => {
    void syncEditorContentScripts().catch(() => undefined);
  });
}
chrome.permissions?.onAdded?.addListener(() => {
  void syncEditorContentScripts().catch(() => undefined);
});
chrome.permissions?.onRemoved?.addListener(() => {
  void syncEditorContentScripts().catch(() => undefined);
});
chrome.storage?.onChanged?.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) {
    void syncEditorContentScripts().catch(() => undefined);
  }
});
