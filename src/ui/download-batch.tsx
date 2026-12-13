import { useState } from 'react';
import type { ReactNode } from 'react';
import { expandBatch } from '../integration/batch';
import { runLinkFilter } from '../integration/filter-client';
import type { FoundLink } from '../integration/links';
import { hostPattern } from '../downloads/input';
import { integrationCall } from './integration-client';
import { isExtension } from './use-settings';
import { ensurePermissions } from '../shared/permissions';
import { bytes } from './download-format';
export function DownloadBatch({
  found,
  run,
}: {
  found: FoundLink[];
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [text, setText] = useState(''),
    [preview, setPreview] = useState<FoundLink[]>([]),
    [selected, setSelected] = useState<Set<string>>(new Set()),
    [extensions, setExtensions] = useState(''),
    [pattern, setPattern] = useState(''),
    [remember, setRemember] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  function show(links: FoundLink[]): void {
    setPreview(links);
    setSelected(new Set(links.slice(0, 200).map((link) => link.url)));
    setError('');
  }
  return (
    <details className="card batch-panel" open={found.length > 0 ? true : undefined}>
      <summary>
        Batch URLs &amp; grabbed links {found.length ? `(${found.length} found)` : ''}
      </summary>
      <label>
        URLs or numeric patterns (one per line)
        <textarea
          placeholder="https://example.com/file[001-050].jpg"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPreview([]);
            setSelected(new Set());
          }}
        />
      </label>
      <button
        className="secondary"
        onClick={() => {
          try {
            show(expandBatch(text).map((url) => ({ url, size: null })));
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Invalid batch.');
          }
        }}
      >
        Preview batch
      </button>
      {found.length > 0 && (
        <>
          <div className="download-fields">
            <label>
              Link extensions
              <input
                value={extensions}
                onChange={(e) => setExtensions(e.target.value)}
                placeholder="zip, pdf, jpg"
              />
            </label>
            <label>
              Link URL regex (optional)
              <input value={pattern} onChange={(e) => setPattern(e.target.value)} />
            </label>
          </div>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void runLinkFilter(found, extensions, pattern)
                .then(show)
                .catch(() => setError('Invalid or overly expensive link regex.'))
                .finally(() => setBusy(false));
            }}
          >
            Filter grabbed links
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {preview.length > 0 && (
        <>
          <p>
            {preview.length} URLs in preview · {selected.size} selected (maximum 200)
          </p>
          <div className="batch-preview">
            {preview.map((link) => (
              <label key={link.url}>
                <input
                  type="checkbox"
                  checked={selected.has(link.url)}
                  onChange={(e) =>
                    setSelected((old) => {
                      const next = new Set(old);
                      if (e.target.checked && next.size < 200) next.add(link.url);
                      else next.delete(link.url);
                      return next;
                    })
                  }
                />
                <span>{link.url}</span>
                <small>
                  {link.size === null ? 'Size unknown' : bytes(link.size) + ' observed'}
                </small>
              </label>
            ))}
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Remember these URLs for restart — I confirm they are public and contain no tokens or
            secrets
          </label>
          <button
            className="primary"
            disabled={!isExtension || !selected.size || busy}
            onClick={() => {
              setBusy(true);
              void run(async () => {
                const urls = [...selected];
                const origins = [...new Set(urls.map(hostPattern))];
                if (!(await ensurePermissions({ origins })))
                  throw new Error('Host access declined. No batch was added.');
                const result = await integrationCall({
                  type: 'batch',
                  inputs: urls.map((url) => ({
                    url,
                    connections: 4,
                    checksum: false,
                    expectedSha256: null,
                    sessionOnly: !remember,
                  })),
                });
                setPreview([]);
                setSelected(new Set());
                return `${result.ids?.length ?? 0} downloads added to the queue.`;
              }).finally(() => setBusy(false));
            }}
          >
            Add selected to queue
          </button>
        </>
      )}
    </details>
  );
}
