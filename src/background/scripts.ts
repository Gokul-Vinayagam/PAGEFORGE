import { STORE_DOMAINS, sitePatterns } from '../blocker/policy';
import { isRecord, readSettings, SETTINGS_KEY } from '../shared/settings';
import { pageRestriction } from '../shared/site-policy';
import { parseOneClick, urlMatchesPattern } from '../oneclick/types';
import { buildUserScriptRecord, parseCssSnippet, parseScriptsExport } from '../userscripts/meta';
import {
  deleteCssSnippet,
  deleteUserScript,
  getOneClickPreset,
  listCssSnippets,
  listOneClickHosts,
  listUserScripts,
  saveCssSnippet,
  saveOneClickPreset,
  saveUserScript,
} from '../userscripts/store';

const TOOLS_SCRIPT_ID = 'pageforge-tools';

export interface UserScriptsState {
  status: 'ready' | 'permission-missing' | 'toggle-required';
  message: string;
}

export async function checkUserScriptsState(): Promise<UserScriptsState> {
  if (!(await chrome.permissions.contains({ permissions: ['userScripts'] }))) {
    return {
      status: 'permission-missing',
      message: 'Grant optional userScripts permission before enabling local scripts.',
    };
  }
  try {
    if (!chrome.userScripts?.getScripts) {
      return {
        status: 'toggle-required',
        message: `Enable "Allow User Scripts" (Chrome) or Developer Mode on extensions page for ID ${chrome.runtime.id}.`,
      };
    }
    await chrome.userScripts.getScripts();
    return { status: 'ready', message: 'USER_SCRIPT isolated execution world ready.' };
  } catch {
    return {
      status: 'toggle-required',
      message: `Open your browser Extensions details for PageForge (${chrome.runtime.id}) and enable "Allow User Scripts" / Developer Mode.`,
    };
  }
}

async function syncUserScripts(): Promise<void> {
  const shared = await readSettings();
  const state = await checkUserScriptsState();
  if (state.status !== 'ready') return;
  const existing = await chrome.userScripts.getScripts();
  const ownedIds = existing.map((s) => s.id).filter((id) => id.startsWith('pf-us-'));
  if (ownedIds.length) await chrome.userScripts.unregister({ ids: ownedIds });
  if (!shared.enabled) return;

  await chrome.userScripts.configureWorld({ messaging: false }).catch(() => undefined);
  const excludeMatches = [...shared.neverTouch, ...STORE_DOMAINS].flatMap(sitePatterns);
  const scripts = (await listUserScripts()).filter((s) => s.enabled && s.trusted);
  if (!scripts.length) return;

  const toRegister: chrome.userScripts.RegisteredUserScript[] = [];
  for (const s of scripts) {
    const matches = s.matches.length ? s.matches : ['http://*/*', 'https://*/*'];
    const granted: string[] = [];
    for (const pattern of matches) {
      if (await chrome.permissions.contains({ origins: [pattern] })) granted.push(pattern);
    }
    if (!granted.length) continue;
    toRegister.push({
      id: `pf-us-${s.id}`,
      matches: granted,
      ...(s.includes.length ? { includeGlobs: s.includes } : {}),
      ...(s.excludes.length ? { excludeGlobs: s.excludes } : {}),
      excludeMatches,
      runAt: s.runAt,
      allFrames: false,
      world: chrome.userScripts.ExecutionWorld.USER_SCRIPT,
      js: [{ code: s.code }],
    });
  }
  if (toRegister.length) await chrome.userScripts.register(toRegister);
}

async function syncToolsContentScripts(): Promise<void> {
  await chrome.scripting
    .unregisterContentScripts({ ids: [TOOLS_SCRIPT_ID] })
    .catch(() => undefined);
  const shared = await readSettings();
  if (!shared.enabled) return;

  const styles = (await listCssSnippets()).filter((s) => s.enabled);
  const hosts = await listOneClickHosts();
  const candidatePatterns = new Set<string>([
    ...styles.map((s) => s.matchPattern),
    ...hosts.flatMap(sitePatterns),
  ]);
  const granted: string[] = [];
  for (const pat of candidatePatterns) {
    if (await chrome.permissions.contains({ origins: [pat] })) granted.push(pat);
  }
  if (!granted.length) return;
  await chrome.scripting.registerContentScripts([
    {
      id: TOOLS_SCRIPT_ID,
      matches: granted,
      excludeMatches: [...shared.neverTouch, ...STORE_DOMAINS].flatMap(sitePatterns),
      js: ['tools-content.js'],
      runAt: 'document_start',
      allFrames: false,
      persistAcrossSessions: true,
      world: 'ISOLATED',
    },
  ]);
}

async function notifyToolsPages(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(
    tabs.flatMap((t) =>
      t.id === undefined
        ? []
        : [chrome.tabs.sendMessage(t.id, { target: 'tools-page', type: 'refresh' })],
    ),
  );
}

export async function scriptsRoute(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id || !isRecord(raw))
    throw new Error('Untrusted scripts message.');
  const shared = await readSettings();
  const dashboard = sender.url === chrome.runtime.getURL('scripts.html');
  const popup = sender.url === chrome.runtime.getURL('popup.html');
  const page = sender.tab?.id !== undefined && sender.frameId === 0 && !dashboard && !popup;

  if (page) {
    if (!shared.enabled || pageRestriction(sender.url, shared.neverTouch))
      return { oneClick: parseOneClick(null), styles: [] };
    if (raw.type === 'page-tools-config') {
      const host = new URL(sender.url ?? '').hostname;
      const preset = await getOneClickPreset(host);
      const styles = (await listCssSnippets()).filter(
        (s) => s.enabled && urlMatchesPattern(s.matchPattern, sender.url ?? ''),
      );
      return { oneClick: parseOneClick(preset), styles };
    }
    throw new Error('Unsupported page tools operation.');
  }

  if (!dashboard && !popup) throw new Error('Open PageForge Scripts or popup first.');

  if (popup) {
    if (!shared.enabled) throw new Error('Page tools are paused.');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const restriction = pageRestriction(tab?.url, shared.neverTouch);
    if (restriction || tab?.id === undefined || !tab.url)
      throw new Error(restriction ?? 'No active tab.');
    if (raw.type === 'oneclick-get') {
      try {
        return await chrome.tabs.sendMessage(tab.id, {
          target: 'tools-page',
          type: 'get-oneclick',
        });
      } catch {
        const host = new URL(tab.url).hostname;
        return { config: parseOneClick(await getOneClickPreset(host)) };
      }
    }
    if (raw.type === 'oneclick-apply') {
      const cfg = parseOneClick(raw.config);
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['tools-content.js'],
        world: 'ISOLATED',
      });
      if (raw.persistForSite === true) {
        const host = new URL(tab.url).hostname;
        if (!(await chrome.permissions.contains({ origins: sitePatterns(host) })))
          throw new Error('Host permission required to save one-click presets per site.');
        await saveOneClickPreset(host, cfg);
        await syncToolsContentScripts();
      }
      return chrome.tabs.sendMessage(tab.id, {
        target: 'tools-page',
        type: 'apply-oneclick',
        config: cfg,
      });
    }
    throw new Error('Unsupported popup scripts action.');
  }

  switch (raw.type) {
    case 'status':
      return {
        scripts: await listUserScripts(),
        styles: await listCssSnippets(),
        userScriptsState: await checkUserScriptsState(),
        extensionId: chrome.runtime.id,
      };
    case 'save-script': {
      const record = buildUserScriptRecord({
        ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
        code: String(raw.code ?? ''),
        enabled: Boolean(raw.enabled),
        trusted: Boolean(raw.trusted),
      });
      if (record.enabled) {
        const state = await checkUserScriptsState();
        if (state.status !== 'ready') throw new Error(state.message);
      }
      await saveUserScript(record);
      await syncUserScripts();
      return record;
    }
    case 'delete-script': {
      await deleteUserScript(String(raw.id ?? ''));
      await syncUserScripts();
      return { deleted: true };
    }
    case 'save-style': {
      const record = parseCssSnippet(raw.style);
      await saveCssSnippet(record);
      await syncToolsContentScripts();
      await notifyToolsPages();
      return record;
    }
    case 'delete-style': {
      await deleteCssSnippet(String(raw.id ?? ''));
      await syncToolsContentScripts();
      await notifyToolsPages();
      return { deleted: true };
    }
    case 'export':
      return {
        version: 1,
        scripts: await listUserScripts(),
        styles: await listCssSnippets(),
      };
    case 'import': {
      const bundle = parseScriptsExport(raw.bundle);
      for (const s of bundle.scripts) await saveUserScript(s);
      for (const c of bundle.styles) await saveCssSnippet(c);
      await syncUserScripts();
      await syncToolsContentScripts();
      return { scripts: bundle.scripts.length, styles: bundle.styles.length };
    }
    default:
      throw new Error('Unsupported scripts coordinator action.');
  }
}

chrome.runtime.onMessage?.addListener((raw: unknown, sender, respond) => {
  if (!isRecord(raw) || raw.target !== 'scripts') return false;
  void scriptsRoute(raw, sender).then(
    (result) => respond({ ok: true, result }),
    (e) => respond({ ok: false, error: e instanceof Error ? e.message : 'Scripts action failed.' }),
  );
  return true;
});

for (const ev of [chrome.runtime.onStartup, chrome.runtime.onInstalled]) {
  ev?.addListener(() => {
    void syncUserScripts().catch(() => undefined);
    void syncToolsContentScripts().catch(() => undefined);
  });
}
chrome.permissions?.onAdded?.addListener(() => {
  void syncUserScripts().catch(() => undefined);
  void syncToolsContentScripts().catch(() => undefined);
});
chrome.permissions?.onRemoved?.addListener(() => {
  void syncUserScripts().catch(() => undefined);
  void syncToolsContentScripts().catch(() => undefined);
});
chrome.storage?.onChanged?.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) {
    void syncUserScripts().catch(() => undefined);
    void syncToolsContentScripts().catch(() => undefined);
  }
});
