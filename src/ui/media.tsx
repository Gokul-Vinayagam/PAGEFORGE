import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ensurePermissions } from '../shared/permissions';
import { hostPattern } from '../downloads/input';
import { pageRestriction } from '../shared/site-policy';
import type { Settings } from '../shared/settings';
import type { DetectedMedia, ParsedManifest } from '../media/types';
import { inspectRemoteManifest, remuxStream } from '../media/remux';
import type { RemuxOutput, RemuxProgress } from '../media/remux';
import { Notice, PageLayout } from './components';
import { isExtension } from './use-settings';

interface MediaStatus {
  enabled: boolean;
  hasWebRequestPermission: boolean;
  items: DetectedMedia[];
}

async function mediaCall<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
  const reply = (await chrome.runtime.sendMessage({ target: 'media', type, ...extra })) as {
    ok: boolean;
    result: T;
    error?: string;
  };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Media coordinator unavailable.');
  return reply.result;
}

function formatSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return 'Unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function MediaPage({ settings }: { settings: Settings }): ReactNode {
  const [status, setStatus] = useState<MediaStatus>({
    enabled: false,
    hasWebRequestPermission: false,
    items: [],
  });
  const [manifestUrl, setManifestUrl] = useState('');
  const [manifest, setManifest] = useState<ParsedManifest | null>(null);
  const [variantId, setVariantId] = useState('');
  const [progress, setProgress] = useState<RemuxProgress | null>(null);
  const [output, setOutput] = useState<{
    url: string;
    filename: string;
    mime: string;
    bytes: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasLocalFfmpeg, setHasLocalFfmpeg] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  async function refresh(): Promise<void> {
    if (!isExtension) return;
    setStatus(await mediaCall<MediaStatus>('status'));
  }

  useEffect(() => {
    void refresh().catch((e) => {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Unable to load media status.');
    });
    if (isExtension) {
      void fetch(chrome.runtime.getURL('ffmpeg-status.json'))
        .then(async (res) => (res.ok ? ((await res.json()) as { bundled?: boolean }) : null))
        .then((info) => {
          if (info && info.bundled === false) setHasLocalFfmpeg(false);
        })
        .catch(() => setHasLocalFfmpeg(false));
    }
  }, []);

  useEffect(() => {
    return () => {
      if (output?.url) URL.revokeObjectURL(output.url);
      abortRef.current?.abort();
    };
  }, [output]);

  async function toggleMonitor(): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage('');
    try {
      const next = !status.enabled;
      if (next) {
        const ok = await ensurePermissions({ permissions: ['webRequest'] });
        if (!ok) {
          setError(true);
          setMessage('Grant the optional webRequest permission to observe media streams.');
          return;
        }
      }
      const nextState = await mediaCall<MediaStatus>('set-enabled', { enabled: next });
      setStatus(nextState);
      setMessage(
        nextState.enabled
          ? 'Observational Media Monitor enabled. Only response Content-Type and Content-Length are inspected.'
          : 'Media Monitor disabled.',
      );
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Failed to toggle Media Monitor.');
    } finally {
      setBusy(false);
    }
  }

  async function inspectManifest(targetUrl?: string): Promise<void> {
    const raw = (targetUrl ?? manifestUrl).trim();
    if (!raw) {
      setError(true);
      setMessage('Enter an HLS (.m3u8) or DASH (.mpd) manifest URL.');
      return;
    }
    setBusy(true);
    setError(false);
    setMessage('');
    setManifest(null);
    try {
      const restricted = pageRestriction(raw, settings.neverTouch);
      if (restricted) throw new Error(restricted);
      if (isExtension) {
        const granted = await ensurePermissions({ origins: [hostPattern(raw)] });
        if (!granted) throw new Error('Host permission denied for this manifest.');
      }
      const parsed = await inspectRemoteManifest(raw);
      setManifestUrl(raw);
      setManifest(parsed);
      setVariantId(parsed.variants[0]?.id ?? '');
      setMessage(
        `Parsed ${parsed.kind.toUpperCase()} manifest (${parsed.variants.length} video variants, ${parsed.audioTracks.length} audio tracks).`,
      );
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Failed to inspect stream manifest.');
    } finally {
      setBusy(false);
    }
  }

  async function startRemux(): Promise<void> {
    if (!manifest) return;
    if (!hasLocalFfmpeg) {
      setError(false);
      setMessage(
        'Local FFmpeg WASM is omitted in this GPL-free store package. Stream inspection, DRM refusal, and direct downloads remain active.',
      );
      return;
    }
    setBusy(true);
    setError(false);
    setProgress(null);
    if (output?.url) {
      URL.revokeObjectURL(output.url);
      setOutput(null);
    }
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      if (isExtension) {
        const hosts = [hostPattern(manifest.masterUrl)];
        const selected = manifest.variants.find((v) => v.id === variantId) ?? manifest.variants[0];
        if (selected?.url) hosts.push(hostPattern(selected.url));
        const granted = await ensurePermissions({ origins: [...new Set(hosts)] });
        if (!granted) throw new Error('Host permission denied for stream segments.');
      }
      const res: RemuxOutput = await remuxStream(manifest, variantId, {
        signal: controller.signal,
        ...(isExtension
          ? {
              coreUrl: chrome.runtime.getURL('ffmpeg/ffmpeg-core.js'),
              wasmUrl: chrome.runtime.getURL('ffmpeg/ffmpeg-core.wasm'),
            }
          : {}),
        onProgress: setProgress,
      });
      const blob = new Blob([res.data.slice().buffer], { type: res.mime });
      const url = URL.createObjectURL(blob);
      setOutput({ url, filename: res.filename, mime: res.mime, bytes: res.data.byteLength });
      setMessage(
        `Remuxed locally (${formatSize(res.data.byteLength)}). Click Save output to download.`,
      );
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Local FFmpeg remux failed.');
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  async function queueDirectMedia(item: DetectedMedia): Promise<void> {
    setBusy(true);
    setError(false);
    try {
      const granted = await ensurePermissions({ origins: [hostPattern(item.url)] });
      if (!granted) throw new Error('Host permission denied for this media URL.');
      await mediaCall<{ id?: string }>('queue-direct', {
        input: {
          url: item.url,
          filename: item.filename,
          connections: 4,
          checksum: false,
          expectedSha256: null,
        },
      });
      setMessage(`Queued "${item.filename}" in the Download Manager.`);
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Failed to queue direct media.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageLayout title="Inspect & remux media." eyebrow="WORKSPACE / MEDIA & STREAMS">
      <p className="lede">
        Opt-in observational stream detector and local FFmpeg WASM remuxer for unencrypted HLS and
        DASH streams. Encrypted and DRM streams are explicitly refused.
      </p>
      <Notice message={message} error={error} />

      <section className="card">
        <h2>Observational media monitor</h2>
        <p>
          Disabled by default. When enabled with the optional <code>webRequest</code> permission,
          only Content-Type, Content-Length, URL, and tab ID are observed in session memory —
          cookies and authentication headers are never read or stored.
        </p>
        <div className="action-row">
          <button
            type="button"
            className="primary"
            onClick={() => void toggleMonitor()}
            disabled={busy || !isExtension}
          >
            {status.enabled ? 'Disable Media Monitor' : 'Enable Media Monitor'}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => void mediaCall<MediaStatus>('clear').then(setStatus)}
            disabled={busy || !status.items.length}
          >
            Clear detected ({status.items.length})
          </button>
        </div>

        {status.items.length > 0 && (
          <ul className="job-list" aria-label="Detected media streams">
            {status.items.map((item) => (
              <li key={item.id} className="job-card">
                <div>
                  <strong>{item.filename}</strong>{' '}
                  <span className="tag">{item.kind.toUpperCase()}</span>
                  <div className="meta">
                    <span>{item.mime}</span> · <span>{formatSize(item.size)}</span>
                  </div>
                  <div className="meta">{item.url}</div>
                </div>
                <div className="action-row">
                  {item.kind === 'hls' || item.kind === 'dash' ? (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => void inspectManifest(item.url)}
                      disabled={busy}
                    >
                      Inspect stream
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => void queueDirectMedia(item)}
                      disabled={busy}
                    >
                      Queue download
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>HLS / DASH manifest inspector &amp; local FFmpeg remux</h2>
        {!hasLocalFfmpeg && (
          <p className="notice" role="status">
            Local FFmpeg container remuxing is disabled in this redistributable store package
            because the GPL-2.0-or-later @ffmpeg/core WASM binary is omitted until upstream
            corresponding source obligations are packaged. HLS/DASH manifest parsing, DRM refusal,
            Media Monitor, and direct segmented downloads remain fully active.
          </p>
        )}
        <div className="field">
          <label htmlFor="manifest-url">Manifest URL (.m3u8 or .mpd)</label>
          <input
            id="manifest-url"
            type="url"
            value={manifestUrl}
            onChange={(e) => setManifestUrl(e.target.value)}
            placeholder="https://example.com/video/master.m3u8"
          />
        </div>
        <div className="action-row">
          <button
            type="button"
            className="primary"
            onClick={() => void inspectManifest()}
            disabled={busy}
          >
            Inspect manifest
          </button>
        </div>

        {manifest && !manifest.encrypted && (
          <div className="subpanel">
            <p className="meta">
              Format: <strong>{manifest.kind.toUpperCase()}</strong> ·{' '}
              {manifest.isLive ? 'Live/event stream' : 'VOD playlist'} · Max 256 MiB / 1000 segments
            </p>
            {manifest.variants.length > 0 && (
              <div className="field">
                <label htmlFor="variant-select">Stream variant</label>
                <select
                  id="variant-select"
                  value={variantId}
                  onChange={(e) => setVariantId(e.target.value)}
                >
                  {manifest.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                      {v.codecs ? ` [${v.codecs}]` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="action-row">
              <button
                type="button"
                className="primary"
                onClick={() => void startRemux()}
                disabled={busy || !hasLocalFfmpeg}
              >
                Remux locally (FFmpeg WASM)
              </button>
              {busy && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => abortRef.current?.abort()}
                >
                  Cancel remux
                </button>
              )}
            </div>
            {progress && (
              <p className="meta" role="status">
                {progress.phase === 'fetching' ? 'Fetching segments' : 'Remuxing in FFmpeg worker'}:{' '}
                {progress.completed} / {progress.total} ({formatSize(progress.bytes)})
              </p>
            )}
            {output && (
              <div className="action-row">
                <a className="button" href={output.url} download={output.filename}>
                  Save {output.filename} ({formatSize(output.bytes)})
                </a>
              </div>
            )}
          </div>
        )}
      </section>
    </PageLayout>
  );
}
