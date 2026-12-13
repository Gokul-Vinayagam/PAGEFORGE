import { DownloadOutput } from './download-output';
import { category } from '../integration/category';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { hostPattern } from '../downloads/input';
import { saveToFolder, saveWithBrowser } from '../downloads/export';
import { SMALL_FILE_LIMIT } from '../downloads/types';
import type { JobView } from '../downloads/types';
import { callDownloads } from './download-client';
import { ensurePermissions } from '../shared/permissions';
import { bytes, eta } from './download-format';

export function DownloadRow({
  job,
  run,
  queued,
}: {
  job: JobView;
  queued: boolean;
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [busy, setBusy] = useState(false);
  const active = ['probing', 'downloading', 'verifying'].includes(job.status);
  const size = job.source?.size ?? null;
  async function act(action: () => Promise<string>): Promise<void> {
    setBusy(true);
    try {
      await run(action);
    } finally {
      setBusy(false);
    }
  }
  async function command(type: 'pause' | 'resume' | 'cancel' | 'remove'): Promise<string> {
    if (type === 'resume' && !(await ensurePermissions({ origins: [hostPattern(job.url)] })))
      throw new Error('Host access was declined.');
    await callDownloads({ type, id: job.id });
    return type === 'remove'
      ? 'Local record and staged copy removed. Exported files were not changed.'
      : `Download ${type === 'pause' ? 'paused' : type === 'resume' ? 'resumed' : 'cancelled'}.`;
  }
  return (
    <article
      className="card download-row"
      aria-label={`Download ${job.filename}`}
      data-status={job.status}
    >
      <div className="download-title">
        <div>
          <h2>{job.filename}</h2>
          <small>
            {new URL(job.url).host} · {category(job.filename)}
            {job.sessionOnly ? ' · session-only URL' : ''}
          </small>
        </div>
        <span className={`pill ${job.status === 'failed' ? 'failed' : ''}`}>
          {queued && !active ? 'queued' : job.status}
        </span>
      </div>
      <div className="download-stats">
        <span>
          {bytes(job.received)} / {size === null ? 'unknown size' : bytes(size)}
        </span>
        <span>{bytes(Math.round(job.speed))}/s</span>
        <span>ETA {eta(job.eta)}</span>
      </div>
      <progress
        aria-label="Overall progress"
        value={size === null ? undefined : job.received}
        max={size ?? undefined}
      />
      <p className="help">{job.message}</p>
      <div className="segments">
        {job.segments.map((segment) => {
          const length = segment.end === null ? null : segment.end - segment.start + 1;
          return (
            <div key={segment.index}>
              <span>
                Segment {segment.index + 1} · {bytes(segment.received)}
                {segment.retries ? ` · ${segment.retries} retries` : ''}
              </span>
              <progress
                aria-label={`Segment ${segment.index + 1} progress`}
                value={length === null ? undefined : segment.received}
                max={length || undefined}
              />
            </div>
          );
        })}
      </div>
      {job.sha256 && (
        <p className="checksum">
          SHA-256 <code>{job.sha256}</code>
        </p>
      )}
      {job.urlMissing && (
        <p className="help">Private URL was not saved. Remove and add this URL again to resume.</p>
      )}
      {job.status === 'completed' && <DownloadOutput id={job.id} refresh={busy} run={run} />}
      <div className="download-actions">
        {(active || queued) && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              void act(() => command('pause'));
            }}
          >
            Pause
          </button>
        )}
        {!queued && ['paused', 'failed'].includes(job.status) && (
          <button
            className="secondary"
            disabled={busy || job.urlMissing}
            onClick={() => {
              void act(() => command('resume'));
            }}
          >
            Resume
          </button>
        )}
        {job.status === 'completed' && (
          <>
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                void act(() => saveToFolder(job.id));
              }}
            >
              Save to folder
            </button>
            <button
              className="secondary"
              disabled={busy || job.received > SMALL_FILE_LIMIT}
              onClick={() => {
                void act(() => saveWithBrowser(job.id));
              }}
            >
              Browser save (≤32 MiB)
            </button>
          </>
        )}
        {!['cancelled', 'completed'].includes(job.status) && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              void act(() => command('cancel'));
            }}
          >
            Cancel
          </button>
        )}
        {!active && (
          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              void act(() => command('remove'));
            }}
          >
            Remove local copy
          </button>
        )}
        {job.status === 'failed' && !job.urlMissing && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              void act(async () => {
                if (!(await ensurePermissions({ permissions: ['downloads'] })))
                  throw new Error('Browser-download permission declined.');
                await chrome.downloads.download({
                  url: job.url,
                  filename: job.filename,
                  saveAs: true,
                  conflictAction: 'uniquify',
                });
                return 'Browser download requested with browser-managed credentials. POST bodies and custom auth headers cannot be reconstructed.';
              });
            }}
          >
            Try browser download
          </button>
        )}
        {busy && <span role="status">Working… Keep this tab open during a save.</span>}
      </div>
    </article>
  );
}
