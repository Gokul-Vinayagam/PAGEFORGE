import { useState } from 'react';
import type { ReactNode } from 'react';
import { parseInWorker } from '../blocker/parse-client';
import { fetchList, digestText } from '../blocker/fetch-list';
import { listUrl } from '../blocker/config';
import { hostPattern } from '../downloads/input';
import type { BlockerConfig, Group, ParsedList } from '../blocker/types';
import { isExtension } from './use-settings';
import { ensurePermissions } from '../shared/permissions';
import { blockerCall } from './blocker-client';
export function BlockerLists({
  config,
  update,
}: {
  config: BlockerConfig;
  update: (next: BlockerConfig) => void;
}): ReactNode {
  const [name, setName] = useState('My filter list'),
    [source, setSource] = useState(''),
    [group, setGroup] = useState<Group>('custom'),
    [text, setText] = useState(''),
    [search, setSearch] = useState(''),
    [parsed, setParsed] = useState<ParsedList | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<string | null>(null);
  const attempt = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'List action failed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="card blocker-form">
      <summary>Filter list manager</summary>
      <p className="help">
        No scheduled downloads. Paste text or fetch a URL you choose, review supported/rejected
        rules, then stage and save. Security lists block only their specified domains; no threat
        scoring is performed.
      </p>
      <label>
        Search filter lists
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {config.lists
        .filter((l) => l.name.toLowerCase().includes(search.toLowerCase()))
        .map((l) => (
          <div className="filter-entry" key={l.id}>
            <label className="check-label">
              <input
                type="checkbox"
                checked={l.enabled}
                onChange={(e) =>
                  update({
                    ...config,
                    lists: config.lists.map((item) =>
                      item.id === l.id ? { ...item, enabled: e.target.checked } : item,
                    ),
                  })
                }
              />
              {l.name} · {l.group} · v{l.revision}
            </label>
            <small>
              Updated {new Date(l.updatedAt).toLocaleString()} · SHA-256 {l.digest.slice(0, 12)}…
            </small>
            <button
              className="text-button"
              onClick={() => {
                setEditing(l.id);
                setName(l.name);
                setText(l.text);
                setSource(l.source ?? '');
                setGroup(l.group);
                setParsed(null);
              }}
            >
              Review / update
            </button>
            <button
              className="text-button"
              onClick={() =>
                update({ ...config, lists: config.lists.filter((item) => item.id !== l.id) })
              }
            >
              Remove {l.name}
            </button>
          </div>
        ))}
      <div className="blocker-grid">
        <label>
          List name
          <input maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          List category
          <select value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            {['ads', 'trackers', 'security', 'custom'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Public filter-list URL (optional)
        <input
          type="url"
          value={source}
          placeholder="https://example.com/filters.txt"
          onChange={(e) => {
            setSource(e.target.value);
            setParsed(null);
          }}
        />
      </label>
      <button
        className="secondary"
        disabled={!isExtension || busy || !source}
        onClick={() => {
          void attempt(async () => {
            const url = listUrl(source);
            // Request occurs immediately in the click; the coordinator still checks never-touch before fetch.
            if (!(await ensurePermissions({ origins: [hostPattern(url)] })))
              throw new Error('List host permission declined.');
            await blockerCall('check-list-url', { url });
            const downloaded = await fetchList(url);
            setText(downloaded);
            setParsed(await parseInWorker(downloaded));
          });
        }}
      >
        Fetch selected list for review
      </button>
      <label>
        Filter list text
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setParsed(null);
          }}
          rows={7}
        />
      </label>
      <div className="download-actions">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            void attempt(async () => setParsed(await parseInWorker(text)));
          }}
        >
          Validate list
        </button>
        <button
          className="secondary"
          disabled={busy || !parsed || !name.trim()}
          onClick={() => {
            void attempt(async () => {
              const old = config.lists.find((l) => l.id === editing);
              const list = {
                id: old?.id ?? crypto.randomUUID(),
                name,
                group,
                text,
                source: source ? listUrl(source) : null,
                enabled: true,
                revision: (old?.revision ?? 0) + 1,
                updatedAt: Date.now(),
                digest: await digestText(text),
              };
              update({ ...config, lists: [...config.lists.filter((l) => l.id !== list.id), list] });
              setEditing(null);
              setParsed(null);
              setText('');
            });
          }}
        >
          Stage supported rules{parsed?.issues.length ? ' (skip rejected lines)' : ''}
        </button>
      </div>
      {parsed && (
        <div role="status">
          <p>
            {parsed.network.length} network · {parsed.cosmetic.length} cosmetic ·{' '}
            {parsed.issues.length} rejected · {parsed.ignored} comments/duplicates
          </p>
          <ul className="diagnostic-list">
            {parsed.issues.slice(0, 100).map((i) => (
              <li key={i.line}>
                Line {i.line}: {i.reason}
              </li>
            ))}
          </ul>
          {parsed.issues.length > 100 && <p>Showing first 100 rejected lines.</p>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
