import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ensurePermissions } from '../shared/permissions';
import {
  buildUserScriptRecord,
  parseCssSnippet,
  parseScriptsExport,
  parseUserScriptMeta,
} from '../userscripts/meta';
import { lintSyntax } from '../userscripts/lint';
import type { CssSnippetRecord, UserScriptRecord } from '../userscripts/types';
import { CodeEditor } from './code-editor';
import { Notice, PageLayout } from './components';
import { isExtension } from './use-settings';

async function scriptsCall<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
  const reply = (await chrome.runtime.sendMessage({ target: 'scripts', type, ...extra })) as {
    ok: boolean;
    result: T;
    error?: string;
  };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Scripts coordinator unavailable.');
  return reply.result;
}

const DEFAULT_USERSCRIPT = `// ==UserScript==
// @name         Highlight Article Links
// @namespace    pageforge-local
// @version      1.0.0
// @description  Example local script running inside Chrome's USER_SCRIPT isolated world.
// @match        https://example.org/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  document.documentElement.dataset.pageforgeUserscript = 'active';
})();`;

const DEFAULT_CSS = `/* Applied safely on matched granted origins */
article p {
  line-height: 1.75;
}`;

interface ScriptsStatus {
  scripts: UserScriptRecord[];
  styles: CssSnippetRecord[];
  userScriptsState: { status: 'ready' | 'permission-missing' | 'toggle-required'; message: string };
  extensionId: string;
}

export function ScriptsPage(): ReactNode {
  const [status, setStatus] = useState<ScriptsStatus | null>(null);
  const [editingScriptId, setEditingScriptId] = useState<string | null>(null);
  const [scriptCode, setScriptCode] = useState(DEFAULT_USERSCRIPT);
  const [scriptTrusted, setScriptTrusted] = useState(false);
  const [scriptEnabled, setScriptEnabled] = useState(false);

  const [editingStyleId, setEditingStyleId] = useState<string | null>(null);
  const [styleName, setStyleName] = useState('Readable typography');
  const [styleMatch, setStyleMatch] = useState('https://example.org/*');
  const [styleCss, setStyleCss] = useState(DEFAULT_CSS);
  const [styleEnabled, setStyleEnabled] = useState(true);

  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const jsIssues = lintSyntax('javascript', scriptCode);
  const cssIssues = lintSyntax('css', styleCss);

  async function refresh(): Promise<void> {
    if (!isExtension) return;
    setStatus(await scriptsCall<ScriptsStatus>('status'));
  }

  useEffect(() => {
    void refresh().catch(() => undefined);
  }, []);

  async function run(action: () => Promise<string>): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage('');
    try {
      setMessage(await action());
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Scripts action failed.');
    } finally {
      setBusy(false);
    }
  }

  let parsedMetaSummary: string;
  try {
    const meta = parseUserScriptMeta(scriptCode);
    parsedMetaSummary = `${meta.name} v${meta.version} · @run-at ${meta.runAt} · ${meta.matches.concat(meta.includes).join(', ')}`;
  } catch (e) {
    parsedMetaSummary = e instanceof Error ? e.message : 'Invalid metadata header';
  }

  return (
    <PageLayout title="Your scripts. Your styles." eyebrow="WORKSPACE / USERSCRIPTS &amp; CSS">
      <p className="lede">
        Bundled CodeMirror 6 editors with local syntax checks. User JS runs strictly in Chrome’s
        isolated <code>USER_SCRIPT</code> world — never via <code>eval</code> or main-world
        fallback.
      </p>
      <Notice message={message} error={error} />

      <section className="card blocker-form">
        <h2>Userscript editor (.user.js)</h2>
        {status && (
          <p role="status" className="notice">
            <strong>USER_SCRIPT runtime:</strong> {status.userScriptsState.message}
          </p>
        )}
        <div className="download-actions">
          <button
            className="secondary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                if (!(await ensurePermissions({ permissions: ['userScripts'] })))
                  throw new Error('userScripts permission declined.');
                await refresh();
                return 'Checked browser userScripts capability.';
              });
            }}
          >
            Enable userScripts permission
          </button>
          <button
            className="secondary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                await refresh();
                return 'Refreshed userScripts status.';
              });
            }}
          >
            Re-check Allow User Scripts toggle
          </button>
        </div>

        <p className="help">{parsedMetaSummary}</p>
        <CodeEditor
          value={scriptCode}
          language="javascript"
          ariaLabel="Userscript JavaScript editor"
          onChange={setScriptCode}
        />
        {jsIssues.length > 0 && (
          <ul className="diagnostic-list" role="alert">
            {jsIssues.map((d, idx) => (
              <li key={idx}>
                Line {d.line}:{d.column} — {d.message}
              </li>
            ))}
          </ul>
        )}
        <label className="check-label">
          <input
            type="checkbox"
            checked={scriptTrusted}
            onChange={(e) => setScriptTrusted(e.target.checked)}
          />
          Install warning: I inspected this userscript and trust it to run locally inside Chrome’s
          USER_SCRIPT world on its @match sites.
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={scriptEnabled}
            onChange={(e) => setScriptEnabled(e.target.checked)}
          />
          Enable script after saving (requests @match host access and userScripts API)
        </label>
        <div className="download-actions">
          <button
            className="primary"
            disabled={!isExtension || busy || jsIssues.length > 0}
            onClick={() => {
              void run(async () => {
                const record = buildUserScriptRecord({
                  ...(editingScriptId ? { id: editingScriptId } : {}),
                  code: scriptCode,
                  enabled: scriptEnabled,
                  trusted: scriptTrusted,
                });
                if (record.enabled) {
                  if (!(await ensurePermissions({ permissions: ['userScripts'] })))
                    throw new Error('userScripts permission declined.');
                  const origins = record.matches.length
                    ? record.matches
                    : ['http://*/*', 'https://*/*'];
                  if (!(await ensurePermissions({ origins })))
                    throw new Error('Matching host permission declined.');
                }
                await scriptsCall('save-script', {
                  id: record.id,
                  code: record.code,
                  enabled: record.enabled,
                  trusted: record.trusted,
                });
                setEditingScriptId(null);
                await refresh();
                return record.enabled
                  ? `Userscript "${record.name}" registered in USER_SCRIPT world.`
                  : `Userscript "${record.name}" saved (disabled).`;
              });
            }}
          >
            Save userscript
          </button>
        </div>

        {(status?.scripts.length ?? 0) > 0 && (
          <div>
            <h3>Saved userscripts</h3>
            {status?.scripts.map((s) => (
              <div className="filter-entry" key={s.id}>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={s.enabled}
                    disabled={busy}
                    onChange={(e) => {
                      void run(async () => {
                        if (e.target.checked) {
                          if (!(await ensurePermissions({ permissions: ['userScripts'] })))
                            throw new Error('userScripts permission declined.');
                          const origins = s.matches.length
                            ? s.matches
                            : ['http://*/*', 'https://*/*'];
                          if (!(await ensurePermissions({ origins })))
                            throw new Error('Host permission declined.');
                        }
                        await scriptsCall('save-script', {
                          id: s.id,
                          code: s.code,
                          enabled: e.target.checked,
                          trusted: true,
                        });
                        await refresh();
                        return e.target.checked ? `Enabled ${s.name}.` : `Disabled ${s.name}.`;
                      });
                    }}
                  />
                  <strong>{s.name}</strong> v{s.version} · {s.matches.join(', ')}
                </label>
                <div className="download-actions">
                  <button
                    className="text-button"
                    onClick={() => {
                      setEditingScriptId(s.id);
                      setScriptCode(s.code);
                      setScriptTrusted(s.trusted);
                      setScriptEnabled(s.enabled);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button"
                    onClick={() => {
                      void run(async () => {
                        await scriptsCall('delete-script', { id: s.id });
                        await refresh();
                        return `Removed userscript ${s.name}.`;
                      });
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card blocker-form">
        <h2>Custom CSS editor</h2>
        <div className="blocker-grid">
          <label>
            Snippet name
            <input value={styleName} onChange={(e) => setStyleName(e.target.value)} />
          </label>
          <label>
            Match pattern
            <input value={styleMatch} onChange={(e) => setStyleMatch(e.target.value)} />
          </label>
        </div>
        <CodeEditor
          value={styleCss}
          language="css"
          ariaLabel="Custom CSS editor"
          onChange={setStyleCss}
        />
        {cssIssues.length > 0 && (
          <ul className="diagnostic-list" role="alert">
            {cssIssues.map((d, idx) => (
              <li key={idx}>
                Line {d.line}:{d.column} — {d.message}
              </li>
            ))}
          </ul>
        )}
        <label className="check-label">
          <input
            type="checkbox"
            checked={styleEnabled}
            onChange={(e) => setStyleEnabled(e.target.checked)}
          />
          Enable CSS snippet immediately (requests matching site host access)
        </label>
        <div className="download-actions">
          <button
            className="primary"
            disabled={!isExtension || busy || cssIssues.length > 0}
            onClick={() => {
              void run(async () => {
                const parsed = parseCssSnippet({
                  ...(editingStyleId ? { id: editingStyleId } : {}),
                  name: styleName,
                  matchPattern: styleMatch,
                  css: styleCss,
                  enabled: styleEnabled,
                });
                if (
                  parsed.enabled &&
                  !(await ensurePermissions({ origins: [parsed.matchPattern] }))
                )
                  throw new Error('Site origin access declined.');
                await scriptsCall('save-style', { style: parsed });
                setEditingStyleId(null);
                await refresh();
                return `Saved CSS snippet "${parsed.name}".`;
              });
            }}
          >
            Save CSS snippet
          </button>
        </div>
        {(status?.styles.length ?? 0) > 0 && (
          <div>
            <h3>Saved CSS snippets</h3>
            {status?.styles.map((st) => (
              <div className="filter-entry" key={st.id}>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={st.enabled}
                    disabled={busy}
                    onChange={(e) => {
                      void run(async () => {
                        if (
                          e.target.checked &&
                          !(await ensurePermissions({ origins: [st.matchPattern] }))
                        )
                          throw new Error('Site origin access declined.');
                        await scriptsCall('save-style', {
                          style: { ...st, enabled: e.target.checked },
                        });
                        await refresh();
                        return e.target.checked ? `Enabled ${st.name}.` : `Disabled ${st.name}.`;
                      });
                    }}
                  />
                  <strong>{st.name}</strong> · <code>{st.matchPattern}</code>
                </label>
                <div className="download-actions">
                  <button
                    className="text-button"
                    onClick={() => {
                      setEditingStyleId(st.id);
                      setStyleName(st.name);
                      setStyleMatch(st.matchPattern);
                      setStyleCss(st.css);
                      setStyleEnabled(st.enabled);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button"
                    onClick={() => {
                      void run(async () => {
                        await scriptsCall('delete-style', { id: st.id });
                        await refresh();
                        return `Deleted CSS snippet ${st.name}.`;
                      });
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <details className="card blocker-form">
        <summary>Import &amp; export scripts + CSS JSON</summary>
        <div className="download-actions">
          <button
            className="secondary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                const bundle = await scriptsCall('export');
                const blob = new Blob([JSON.stringify(bundle, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'pageforge-scripts.json';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                return 'Scripts & CSS configuration exported.';
              });
            }}
          >
            Export JSON
          </button>
          <label>
            Import JSON
            <input
              type="file"
              accept="application/json,.json"
              disabled={!isExtension || busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void run(async () => {
                  const parsed = JSON.parse(await file.text()) as unknown;
                  parseScriptsExport(parsed);
                  const res = await scriptsCall<{ scripts: number; styles: number }>('import', {
                    bundle: parsed,
                  });
                  await refresh();
                  return `Imported ${res.scripts} scripts and ${res.styles} CSS snippets (disabled until reviewed).`;
                });
              }}
            />
          </label>
        </div>
      </details>
    </PageLayout>
  );
}
