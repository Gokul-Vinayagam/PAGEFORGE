import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ensurePermissions } from '../shared/permissions';
import { pageRestriction } from '../shared/site-policy';
import type { Settings } from '../shared/settings';
import {
  normalizeOrigin,
  parseEditorExport,
  parsePageEdit,
  serializeEditorExport,
} from '../editor/validate';
import type { EditType, PageEdit } from '../editor/types';
import { Notice, PageLayout } from './components';
import { isExtension } from './use-settings';

async function editorCall<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
  const reply = (await chrome.runtime.sendMessage({ target: 'editor', type, ...extra })) as {
    ok: boolean;
    result: T;
    error?: string;
  };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Page editor coordinator unavailable.');
  return reply.result;
}

interface EditorStatePayload {
  edits: PageEdit[];
  broken: string[];
  granted: string[];
}

export function PageEditor({ settings }: { settings: Settings }): ReactNode {
  const [edits, setEdits] = useState<PageEdit[]>([]);
  const [broken, setBroken] = useState<string[]>([]);
  const [granted, setGranted] = useState<string[]>([]);
  const [origin, setOrigin] = useState('');
  const [pathPattern, setPathPattern] = useState('/*');
  const [type, setType] = useState<EditType>('style');
  const [selector, setSelector] = useState('');
  const [color, setColor] = useState('');
  const [bg, setBg] = useState('');
  const [fontSize, setFontSize] = useState('');
  const [maxWidth, setMaxWidth] = useState('');
  const [customCss, setCustomCss] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function refresh(): Promise<void> {
    if (!isExtension) return;
    const data = await editorCall<EditorStatePayload>('list');
    setEdits(data.edits);
    setBroken(data.broken);
    setGranted(data.granted);
  }

  useEffect(() => {
    void refresh().catch((e) => {
      setError(true);
      setMessage(String(e));
    });
  }, []);

  async function run(action: () => Promise<string>): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage('');
    try {
      setMessage(await action());
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Editor action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageLayout title="Shape any page." eyebrow="WORKSPACE / PAGE EDITOR">
      <p className="lede">
        Save reversible hide, removal, or visual style rules per site origin. Launch the live picker
        from the toolbar popup on any page, or edit rules directly here.
      </p>
      <Notice message={message} error={error} />

      <section className="card blocker-form">
        <h2>Add or edit a page rule</h2>
        <div className="blocker-grid">
          <label>
            Site origin
            <input
              placeholder="https://news.example"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
            />
          </label>
          <label>
            Path pattern
            <input
              placeholder="/*"
              value={pathPattern}
              onChange={(e) => setPathPattern(e.target.value)}
            />
          </label>
          <label>
            Action type
            <select value={type} onChange={(e) => setType(e.target.value as EditType)}>
              <option value="style">Visual style</option>
              <option value="hide">Hide element</option>
              <option value="remove">Remove element (undoable)</option>
              <option value="block-similar">Block similar elements</option>
            </select>
          </label>
          <label>
            CSS selector
            <input
              placeholder="#promo-banner or .sidebar-card"
              value={selector}
              onChange={(e) => setSelector(e.target.value)}
            />
          </label>
        </div>

        {type === 'style' && (
          <div className="blocker-grid">
            <label>
              Text color
              <input
                placeholder="#203b32"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </label>
            <label>
              Background color
              <input placeholder="#ffffff" value={bg} onChange={(e) => setBg(e.target.value)} />
            </label>
            <label>
              Font size
              <input
                placeholder="18px"
                value={fontSize}
                onChange={(e) => setFontSize(e.target.value)}
              />
            </label>
            <label>
              Max width
              <input
                placeholder="760px"
                value={maxWidth}
                onChange={(e) => setMaxWidth(e.target.value)}
              />
            </label>
          </div>
        )}
        {type === 'style' && (
          <label>
            Custom CSS declarations
            <textarea
              rows={3}
              placeholder="padding: 16px; border-radius: 10px"
              value={customCss}
              onChange={(e) => setCustomCss(e.target.value)}
            />
          </label>
        )}

        <div className="download-actions">
          <button
            className="primary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                const siteOrigin = normalizeOrigin(origin);
                const restriction = pageRestriction(`${siteOrigin}/`, settings.neverTouch);
                if (restriction) throw new Error(restriction);
                const draft = parsePageEdit(
                  {
                    origin: siteOrigin,
                    pathPattern,
                    type,
                    selector,
                    payload:
                      type === 'style'
                        ? { color, backgroundColor: bg, fontSize, maxWidth, customCss }
                        : null,
                    enabled: true,
                  },
                  settings.neverTouch,
                );
                if (!(await ensurePermissions({ origins: [`${siteOrigin}/*`] })))
                  throw new Error('Site origin permission declined.');
                await editorCall('save', { edit: draft });
                await refresh();
                setSelector('');
                return `Saved ${draft.type} edit for ${draft.origin}. Reload or visit the page to apply.`;
              });
            }}
          >
            Save page edit
          </button>
          <button
            className="secondary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                await refresh();
                return 'Page editor list refreshed.';
              });
            }}
          >
            Refresh
          </button>
        </div>
      </section>

      <section className="card blocker-form">
        <h2>Saved page edits ({edits.length})</h2>
        {!edits.length && <p className="help">No page edits saved yet.</p>}
        {edits.map((edit) => {
          const isBroken = broken.includes(edit.id);
          const hasGrant = granted.includes(`${edit.origin}/*`);
          return (
            <div className="filter-entry" key={edit.id}>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={edit.enabled}
                  disabled={!isExtension || busy}
                  onChange={(e) => {
                    void run(async () => {
                      if (
                        e.target.checked &&
                        !(await ensurePermissions({ origins: [`${edit.origin}/*`] }))
                      )
                        throw new Error('Site origin access declined.');
                      await editorCall('toggle', { id: edit.id, enabled: e.target.checked });
                      await refresh();
                      return e.target.checked ? 'Edit enabled.' : 'Edit disabled.';
                    });
                  }}
                />
                <strong>{edit.origin}</strong> · <code>{edit.pathPattern}</code> · {edit.type}
              </label>
              <p>
                <code>{edit.selector}</code>
              </p>
              {isBroken && edit.enabled && (
                <p role="status" className="notice">
                  Possibly broken: selector matched 0 elements on the latest matching route visit.
                </p>
              )}
              {!hasGrant && edit.enabled && (
                <p className="help">
                  Persistent origin grant missing; grant access to reapply on reload.
                </p>
              )}
              <div className="download-actions">
                {!hasGrant && (
                  <button
                    className="secondary"
                    disabled={!isExtension || busy}
                    onClick={() => {
                      void run(async () => {
                        if (!(await ensurePermissions({ origins: [`${edit.origin}/*`] })))
                          throw new Error('Origin grant declined.');
                        await editorCall('toggle', { id: edit.id, enabled: true });
                        await refresh();
                        return `Persistent host grant active for ${edit.origin}.`;
                      });
                    }}
                  >
                    Grant site access
                  </button>
                )}
                <button
                  className="text-button"
                  disabled={!isExtension || busy}
                  onClick={() => {
                    void run(async () => {
                      await editorCall('delete', { id: edit.id });
                      await refresh();
                      return 'Edit removed.';
                    });
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </section>

      <details className="card blocker-form">
        <summary>Import, export &amp; reset edits</summary>
        <div className="download-actions">
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              void run(async () => {
                const bundle = isExtension
                  ? await editorCall('export')
                  : serializeEditorExport(edits);
                const blob = new Blob([JSON.stringify(bundle, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'pageforge-editor.json';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                return 'Editor edits exported.';
              });
            }}
          >
            Export edits JSON
          </button>
          <label>
            Import edits JSON
            <input
              type="file"
              accept="application/json,.json"
              disabled={!isExtension || busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void run(async () => {
                  const parsed = JSON.parse(await file.text()) as unknown;
                  parseEditorExport(parsed, settings.neverTouch);
                  const res = await editorCall<{ count: number }>('import', { bundle: parsed });
                  await refresh();
                  return `Imported ${res.count} disabled edits for review.`;
                });
              }}
            />
          </label>
          <button
            className="secondary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                await editorCall('reset');
                await refresh();
                return 'All saved page edits cleared.';
              });
            }}
          >
            Reset all edits
          </button>
        </div>
      </details>
    </PageLayout>
  );
}
