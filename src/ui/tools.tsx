import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ensurePermissions } from '../shared/permissions';
import { hostPattern } from '../downloads/input';
import { SITE_ADAPTERS } from '../modules/adapters';
import type { SiteModuleConfig, SiteModuleHealth } from '../modules/types';
import {
  cleanUrlsInText,
  filterImagesByDimension,
  imagesToMarkdown,
  linksToMarkdown,
} from '../powertools/clean-url';
import { buildPdfFromJpegs, dataUrlToBytes } from '../powertools/pdf';
import { UA_PRESETS } from '../powertools/types';
import type {
  ExtractedImage,
  ExtractedLink,
  PowerToolsDnrPrefs,
  SelectionRect,
  TabSession,
  UaOverrideRule,
  VideoSnapshot,
} from '../powertools/types';
import { Notice, PageLayout } from './components';
import { isExtension } from './use-settings';

type SectionKey = 'modules' | 'video' | 'screenshots' | 'tabs' | 'links' | 'privacy';

interface ToolsState {
  sessions: TabSession[];
  uaRules: UaOverrideRule[];
  dnrPrefs: PowerToolsDnrPrefs;
  videoSpeeds: Record<string, number>;
  hasTabs: boolean;
  hasNative: boolean;
  latestCapture?: string | null;
}

interface ModulesState {
  configs: SiteModuleConfig[];
  health: SiteModuleHealth[];
  grants: Record<string, boolean>;
}

async function ptCall<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
  const reply = (await chrome.runtime.sendMessage({ target: 'powertools', type, ...extra })) as {
    ok: boolean;
    result: T;
    error?: string;
  };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Power tools coordinator unavailable.');
  return reply.result;
}

async function modCall<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
  const reply = (await chrome.runtime.sendMessage({ target: 'modules', type, ...extra })) as {
    ok: boolean;
    result: T;
    error?: string;
  };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Site modules coordinator unavailable.');
  return reply.result;
}

async function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode screenshot image.'));
    img.src = dataUrl;
  });
}

function triggerDownloadUrl(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
}

export function ToolsPage(): ReactNode {
  const [section, setSection] = useState<SectionKey>(
    location.hash === '#screenshots' ? 'screenshots' : 'modules',
  );
  const [state, setState] = useState<ToolsState>({
    sessions: [],
    uaRules: [],
    dnrPrefs: { stripTrackingParams: false, upgradeHttps: false },
    videoSpeeds: {},
    hasTabs: false,
    hasNative: false,
  });
  const [modules, setModules] = useState<ModulesState>({ configs: [], health: [], grants: {} });
  const [video, setVideo] = useState<VideoSnapshot | null>(null);
  const [speedInput, setSpeedInput] = useState(1);
  const [rememberSpeed, setRememberSpeed] = useState(false);
  const [allFrames, setAllFrames] = useState(false);
  const [captureDataUrl, setCaptureDataUrl] = useState<string | null>(null);
  const [sessionName, setSessionName] = useState('');
  const [links, setLinks] = useState<ExtractedLink[]>([]);
  const [images, setImages] = useState<ExtractedImage[]>([]);
  const [minWidth, setMinWidth] = useState(0);
  const [minHeight, setMinHeight] = useState(0);
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
  const [urlInput, setUrlInput] = useState('');
  const [cleanedPreview, setCleanedPreview] = useState('');
  const [uaDomain, setUaDomain] = useState('');
  const [uaValue, setUaValue] = useState(UA_PRESETS['Firefox Windows'] ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  async function refreshAll(): Promise<void> {
    if (!isExtension) return;
    const [pt, mod] = await Promise.all([
      ptCall<ToolsState>('state'),
      modCall<ModulesState>('list'),
    ]);
    setState(pt);
    setModules(mod);
    if (pt.latestCapture) setCaptureDataUrl(pt.latestCapture);
  }

  useEffect(() => {
    void refreshAll().catch((e) => {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Unable to load power tools state.');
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
      setMessage(e instanceof Error ? e.message : 'Power tools action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleModule(cfg: SiteModuleConfig): Promise<void> {
    await run(async () => {
      const nextEnabled = !cfg.enabled;
      if (nextEnabled) {
        const spec = SITE_ADAPTERS[cfg.id];
        const granted = await ensurePermissions({ origins: spec.hostPatterns });
        if (!granted) throw new Error(`Host permission denied for ${cfg.name}.`);
      }
      const res = await modCall<{ configs: SiteModuleConfig[]; health: SiteModuleHealth[] }>(
        'save',
        {
          config: { ...cfg, enabled: nextEnabled },
        },
      );
      setModules((prev) => ({
        ...prev,
        configs: res.configs,
        health: res.health,
        grants: { ...prev.grants, [cfg.id]: nextEnabled ? true : Boolean(prev.grants[cfg.id]) },
      }));
      return `${cfg.name} module ${nextEnabled ? 'enabled' : 'disabled'}.`;
    });
  }

  async function updateModuleField(
    cfg: SiteModuleConfig,
    patch: Partial<SiteModuleConfig>,
  ): Promise<void> {
    await run(async () => {
      const res = await modCall<{ configs: SiteModuleConfig[]; health: SiteModuleHealth[] }>(
        'save',
        {
          config: { ...cfg, ...patch },
        },
      );
      setModules((prev) => ({ ...prev, configs: res.configs, health: res.health }));
      return `Updated ${cfg.name} options.`;
    });
  }

  async function runVideoAction(action: string, value?: number): Promise<void> {
    await run(async () => {
      const res = await ptCall<{ snapshot: VideoSnapshot; frameDataUrl?: string }>(
        'video-control',
        {
          action,
          allFrames,
          rememberSite: rememberSpeed,
          ...(value !== undefined ? { value } : {}),
        },
      );
      setVideo(res.snapshot);
      setSpeedInput(res.snapshot.playbackRate);
      if (res.frameDataUrl) {
        triggerDownloadUrl(res.frameDataUrl, `pageforge-frame-${Date.now()}.png`);
        return 'Captured video frame PNG.';
      }
      return `Video updated (${res.snapshot.playbackRate}x).`;
    });
  }

  async function captureViewport(): Promise<void> {
    await run(async () => {
      const res = await ptCall<{ dataUrl: string }>('capture-visible');
      setCaptureDataUrl(res.dataUrl);
      return 'Captured visible viewport PNG.';
    });
  }

  async function captureSelection(): Promise<void> {
    await run(async () => {
      const picked = await ptCall<{ rect: SelectionRect | null }>('pick-rect');
      if (!picked.rect) return 'Area selection cancelled.';
      const shot = await ptCall<{ dataUrl: string }>('capture-visible');
      const img = await loadImageFromDataUrl(shot.dataUrl);
      const scale = picked.rect.devicePixelRatio || 1;
      const sx = Math.max(0, Math.round(picked.rect.x * scale));
      const sy = Math.max(0, Math.round(picked.rect.y * scale));
      const sw = Math.min(img.width - sx, Math.max(1, Math.round(picked.rect.width * scale)));
      const sh = Math.min(img.height - sy, Math.max(1, Math.round(picked.rect.height * scale)));
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to create crop canvas.');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      setCaptureDataUrl(canvas.toDataURL('image/png'));
      return `Cropped ${sw}x${sh} selection PNG.`;
    });
  }

  async function captureFullPage(): Promise<void> {
    await run(async () => {
      const metrics = await ptCall<{
        scrollHeight: number;
        innerHeight: number;
        innerWidth: number;
        originalY: number;
        devicePixelRatio: number;
      }>('scroll-metrics');
      const dpr = metrics.devicePixelRatio || 1;
      const cappedHeight = Math.min(metrics.scrollHeight, 12000);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(metrics.innerWidth * dpr);
      canvas.height = Math.round(cappedHeight * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to allocate full-page stitch canvas.');

      try {
        for (let y = 0; y < cappedHeight; y += metrics.innerHeight) {
          if (y > 0) await new Promise((r) => setTimeout(r, 560));
          const step = await ptCall<{ dataUrl: string }>('scroll-capture-step', {
            y,
            hideFixed: y > 0,
          });
          const slice = await loadImageFromDataUrl(step.dataUrl);
          ctx.drawImage(slice, 0, Math.round(y * dpr));
        }
      } finally {
        await ptCall('scroll-restore', { y: metrics.originalY }).catch(() => undefined);
      }

      setCaptureDataUrl(canvas.toDataURL('image/png'));
      return `Stitched full-page screenshot (${canvas.width}x${canvas.height}px).`;
    });
  }

  async function captureViaDisplayMedia(): Promise<void> {
    await run(async () => {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const [track] = stream.getVideoTracks();
      if (!track) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('No video track selected.');
      }
      try {
        const videoEl = document.createElement('video');
        videoEl.srcObject = stream;
        await videoEl.play();
        const canvas = document.createElement('canvas');
        canvas.width = videoEl.videoWidth || 1280;
        canvas.height = videoEl.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Unable to create screenshot canvas.');
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        setCaptureDataUrl(canvas.toDataURL('image/png'));
        return `Captured ${canvas.width}x${canvas.height} frame via browser picker.`;
      } finally {
        track.stop();
        stream.getTracks().forEach((t) => t.stop());
      }
    });
  }

  async function exportCaptureAsPdf(): Promise<void> {
    if (!captureDataUrl) return;
    await run(async () => {
      const img = await loadImageFromDataUrl(captureDataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to render PDF canvas.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const pdfBytes = buildPdfFromJpegs([
        { jpegBytes: dataUrlToBytes(jpegDataUrl), width: canvas.width, height: canvas.height },
      ]);
      const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      triggerDownloadUrl(url, `pageforge-capture-${Date.now()}.pdf`);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return `Exported valid PDF (${pdfBytes.byteLength} bytes).`;
    });
  }

  const filteredImages = filterImagesByDimension(images, minWidth, minHeight);

  return (
    <PageLayout title="Power tools & site modules." eyebrow="WORKSPACE / POWER TOOLS">
      <p className="lede">
        Opt-in site convenience modules, 0.1x–16x HTML5 video controls, screenshots &amp; PDF
        export, tab session management, link/image extractors, URL cleaner, and User-Agent
        overrides.
      </p>
      <Notice message={message} error={error} />

      <div className="action-row" role="tablist" aria-label="Power tools sections">
        {(
          [
            ['modules', 'Site Modules'],
            ['video', 'Video'],
            ['screenshots', 'Screenshots & PDF'],
            ['tabs', 'Tabs'],
            ['links', 'Links & Gallery'],
            ['privacy', 'URLs, UA & Helper'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={section === key}
            className={section === key ? 'primary' : 'secondary'}
            onClick={() => setSection(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'modules' && (
        <section className="card" aria-label="Site modules">
          <h2>Isolated site modules (all OFF by default)</h2>
          <p>
            No streaming module activates until you enable it and grant its host permission. Zero
            DRM or paywall circumvention; selector health is checked dynamically on page load.
          </p>
          <ul className="job-list">
            {modules.configs.map((cfg) => {
              const health = modules.health.find((h) => h.id === cfg.id);
              return (
                <li key={cfg.id} className="job-card">
                  <div>
                    <strong>{cfg.name}</strong>{' '}
                    <span className="tag">{cfg.enabled ? 'ENABLED' : 'OFF'}</span>{' '}
                    {health && <span className="tag">{health.status.toUpperCase()}</span>}
                    <div className="meta">Domains: {cfg.domains.join(', ')}</div>
                    {health && <div className="meta">{health.details}</div>}
                    <div className="action-row">
                      <label>
                        <input
                          type="checkbox"
                          checked={cfg.hidePromos}
                          onChange={(e) =>
                            void updateModuleField(cfg, { hidePromos: e.target.checked })
                          }
                          disabled={busy}
                        />{' '}
                        Hide promo cards
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={cfg.autoSkip}
                          onChange={(e) =>
                            void updateModuleField(cfg, { autoSkip: e.target.checked })
                          }
                          disabled={busy}
                        />{' '}
                        Auto-click skip
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={cfg.muteAds}
                          onChange={(e) =>
                            void updateModuleField(cfg, { muteAds: e.target.checked })
                          }
                          disabled={busy}
                        />{' '}
                        Mute ad slots
                      </label>
                    </div>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className={cfg.enabled ? 'secondary' : 'primary'}
                      onClick={() => void toggleModule(cfg)}
                      disabled={busy || !isExtension}
                    >
                      {cfg.enabled ? `Disable ${cfg.name}` : `Enable ${cfg.name}`}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {section === 'video' && (
        <section className="card" aria-label="HTML5 video controller">
          <h2>HTML5 Video Controller (0.1x – 16x)</h2>
          <div className="action-row">
            <label>
              <input
                type="checkbox"
                checked={rememberSpeed}
                onChange={(e) => setRememberSpeed(e.target.checked)}
              />{' '}
              Remember speed per site
            </label>
            <label>
              <input
                type="checkbox"
                checked={allFrames}
                onChange={(e) => setAllFrames(e.target.checked)}
              />{' '}
              Include embedded iframes
            </label>
          </div>
          <div className="field">
            <label htmlFor="video-speed-range">Playback speed: {speedInput}x</label>
            <input
              id="video-speed-range"
              type="range"
              min="0.1"
              max="16"
              step="0.1"
              value={speedInput}
              onChange={(e) => setSpeedInput(Number(e.target.value))}
            />
          </div>
          <div className="action-row">
            <button
              type="button"
              className="primary"
              onClick={() => void runVideoAction('speed', speedInput)}
              disabled={busy || !isExtension}
            >
              Apply {speedInput}x
            </button>
            {[0.5, 1, 1.5, 2, 4, 8, 16].map((rate) => (
              <button
                key={rate}
                type="button"
                className="secondary"
                onClick={() => void runVideoAction('speed', rate)}
                disabled={busy || !isExtension}
              >
                {rate}x
              </button>
            ))}
          </div>
          <div className="action-row">
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('toggle-play')}
              disabled={busy || !isExtension}
            >
              Play / Pause
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('toggle-mute')}
              disabled={busy || !isExtension}
            >
              Mute
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('toggle-loop')}
              disabled={busy || !isExtension}
            >
              Loop track
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('toggle-pip')}
              disabled={busy || !isExtension}
            >
              Picture-in-Picture
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('mark-a')}
              disabled={busy || !isExtension}
            >
              Mark A
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('mark-b')}
              disabled={busy || !isExtension}
            >
              Mark B &amp; loop
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void runVideoAction('clear-ab')}
              disabled={busy || !isExtension}
            >
              Clear A–B
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => void runVideoAction('capture-frame')}
              disabled={busy || !isExtension}
            >
              Grab PNG frame
            </button>
          </div>
          {video && (
            <p className="meta">
              Active videos: {video.count} · Speed: {video.playbackRate}x · A–B loop:{' '}
              {video.abActive
                ? `${video.abLoop.start?.toFixed(1)}s–${video.abLoop.end?.toFixed(1)}s`
                : 'off'}
            </p>
          )}
        </section>
      )}

      {section === 'screenshots' && (
        <section className="card" aria-label="Screenshots and PDF export">
          <h2>Screenshots &amp; Local PDF Export</h2>
          <p>
            Captures visible viewport, interactive marquee crop, or full-page scroll stitch, and
            exports to lossless PNG or standards-compliant PDF using only built-in browser APIs.
          </p>
          <div className="action-row">
            <button
              type="button"
              className="primary"
              onClick={() => void captureViewport()}
              disabled={busy || !isExtension}
            >
              Capture visible tab
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void captureSelection()}
              disabled={busy || !isExtension}
            >
              Select region to crop
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void captureFullPage()}
              disabled={busy || !isExtension}
            >
              Full-page scroll PNG
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void captureViaDisplayMedia()}
              disabled={busy}
            >
              Share &amp; capture tab
            </button>
          </div>
          {captureDataUrl && (
            <div className="subpanel">
              <div className="action-row">
                <a
                  className="button"
                  href={captureDataUrl}
                  download={`pageforge-shot-${Date.now()}.png`}
                >
                  Save PNG
                </a>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => void exportCaptureAsPdf()}
                  disabled={busy}
                >
                  Export as PDF
                </button>
              </div>
              <img
                src={captureDataUrl}
                alt="Latest screenshot capture preview"
                style={{
                  maxWidth: '100%',
                  maxHeight: '320px',
                  borderRadius: '8px',
                  marginTop: '12px',
                }}
              />
            </div>
          )}
        </section>
      )}

      {section === 'tabs' && (
        <section className="card" aria-label="Tab session manager">
          <h2>Tab Manager &amp; Local Sessions</h2>
          <div className="action-row">
            <button
              type="button"
              className="primary"
              onClick={() =>
                void run(async () => {
                  const ok = await ensurePermissions({ permissions: ['tabs'] });
                  if (!ok) throw new Error('Optional tabs permission is required.');
                  const res = await ptCall<{ discardedCount: number }>('suspend-inactive');
                  await refreshAll();
                  return `Suspended ${res.discardedCount} inactive tabs.`;
                })
              }
              disabled={busy || !isExtension}
            >
              Suspend inactive tabs
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                void run(async () => {
                  const ok = await ensurePermissions({ permissions: ['tabs'] });
                  if (!ok) throw new Error('Optional tabs permission is required.');
                  const res = await ptCall<{ closedCount: number }>('close-duplicates');
                  await refreshAll();
                  return `Closed ${res.closedCount} duplicate tabs.`;
                })
              }
              disabled={busy || !isExtension}
            >
              Close duplicate tabs
            </button>
          </div>
          <div className="field">
            <label htmlFor="session-name-input">Session label</label>
            <input
              id="session-name-input"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="Research tabs"
            />
          </div>
          <button
            type="button"
            className="primary"
            onClick={() =>
              void run(async () => {
                const ok = await ensurePermissions({ permissions: ['tabs'] });
                if (!ok) throw new Error('Optional tabs permission is required.');
                const res = await ptCall<{ sessions: TabSession[] }>('save-session', {
                  name: sessionName,
                });
                setState((prev) => ({ ...prev, sessions: res.sessions, hasTabs: true }));
                setSessionName('');
                return 'Saved current window session locally.';
              })
            }
            disabled={busy || !isExtension}
          >
            Save current window session
          </button>
          <ul className="job-list">
            {state.sessions.map((s) => (
              <li key={s.id} className="job-card">
                <div>
                  <strong>{s.name}</strong> ({s.tabs.length} tabs)
                  <div className="meta">{new Date(s.createdAt).toLocaleString()}</div>
                </div>
                <div className="action-row">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      void run(async () => {
                        const res = await ptCall<{ restored: number }>('restore-session', {
                          id: s.id,
                        });
                        return `Opened ${res.restored} saved tabs.`;
                      })
                    }
                    disabled={busy}
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      void run(async () => {
                        const res = await ptCall<{ sessions: TabSession[] }>('delete-session', {
                          id: s.id,
                        });
                        setState((prev) => ({ ...prev, sessions: res.sessions }));
                        return 'Deleted saved session.';
                      })
                    }
                    disabled={busy}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {section === 'links' && (
        <section className="card" aria-label="Links and image gallery">
          <h2>Links &amp; Image Gallery Extractor</h2>
          <div className="action-row">
            <button
              type="button"
              className="primary"
              onClick={() =>
                void run(async () => {
                  const res = await ptCall<{
                    links: ExtractedLink[];
                    images: ExtractedImage[];
                    title: string;
                  }>('extract-tab');
                  setLinks(res.links);
                  setImages(res.images);
                  setSelectedImages(new Set());
                  return `Extracted ${res.links.length} links and ${res.images.length} images from "${res.title}".`;
                })
              }
              disabled={busy || !isExtension}
            >
              Scan active tab
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                void run(async () => {
                  await navigator.clipboard.writeText(linksToMarkdown(links));
                  return `Copied ${links.length} Markdown links to clipboard.`;
                })
              }
              disabled={!links.length}
            >
              Copy links as Markdown ({links.length})
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                void run(async () => {
                  await navigator.clipboard.writeText(imagesToMarkdown(filteredImages));
                  return `Copied ${filteredImages.length} Markdown images to clipboard.`;
                })
              }
              disabled={!filteredImages.length}
            >
              Copy images Markdown ({filteredImages.length})
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                void run(async () => {
                  const res = await ptCall<{ opened: number }>('open-links', {
                    urls: links.slice(0, 10).map((l) => l.url),
                  });
                  return `Opened ${res.opened} links in background tabs.`;
                })
              }
              disabled={!links.length || !isExtension}
            >
              Open first 10 links
            </button>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="min-img-w">Min width (px)</label>
              <input
                id="min-img-w"
                type="number"
                min="0"
                value={minWidth}
                onChange={(e) => setMinWidth(Number(e.target.value) || 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="min-img-h">Min height (px)</label>
              <input
                id="min-img-h"
                type="number"
                min="0"
                value={minHeight}
                onChange={(e) => setMinHeight(Number(e.target.value) || 0)}
              />
            </div>
          </div>
          {filteredImages.length > 0 && (
            <>
              <div className="action-row">
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    void run(async () => {
                      const chosen = filteredImages.filter((i) => selectedImages.has(i.url));
                      if (!chosen.length) throw new Error('Select at least one image first.');
                      const origins = [...new Set(chosen.map((i) => hostPattern(i.url)))];
                      const ok = await ensurePermissions({ origins });
                      if (!ok) throw new Error('Host permission denied for selected image hosts.');
                      for (const img of chosen) {
                        await chrome.runtime.sendMessage({
                          target: 'media',
                          type: 'queue-direct',
                          input: {
                            url: img.url,
                            connections: 2,
                            checksum: false,
                            expectedSha256: null,
                          },
                        });
                      }
                      return `Queued ${chosen.length} images in Download Manager.`;
                    })
                  }
                  disabled={busy || !isExtension || !selectedImages.size}
                >
                  Download selected ({selectedImages.size})
                </button>
              </div>
              <ul className="job-list">
                {filteredImages.slice(0, 40).map((img) => {
                  const checked = selectedImages.has(img.url);
                  return (
                    <li key={img.url} className="job-card">
                      <label>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selectedImages);
                            if (checked) next.delete(img.url);
                            else next.add(img.url);
                            setSelectedImages(next);
                          }}
                        />{' '}
                        {img.alt || img.url} ({img.width}x{img.height})
                      </label>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      {section === 'privacy' && (
        <section className="card" aria-label="URL cleaner, UA switcher, and native helper">
          <h2>URL Cleaner, DNR Redirects, User-Agent Switcher &amp; Native Helper</h2>
          <div className="field">
            <label htmlFor="url-cleaner-input">Paste URL or text with tracking parameters</label>
            <textarea
              id="url-cleaner-input"
              rows={3}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/item?id=42&utm_source=newsletter&fbclid=123"
            />
          </div>
          <div className="action-row">
            <button
              type="button"
              className="primary"
              onClick={() => {
                const res = cleanUrlsInText(urlInput);
                setCleanedPreview(res.cleanedText);
                setError(false);
                setMessage(`Cleaned ${res.count} URLs.`);
              }}
            >
              Clean URLs
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                void run(async () => {
                  const raw = await navigator.clipboard.readText();
                  const res = cleanUrlsInText(raw);
                  await navigator.clipboard.writeText(res.cleanedText);
                  setUrlInput(raw);
                  setCleanedPreview(res.cleanedText);
                  return `Cleaned ${res.count} URL(s) in clipboard.`;
                })
              }
            >
              Clean clipboard URL
            </button>
          </div>
          {cleanedPreview && <pre className="code-preview">{cleanedPreview}</pre>}

          <hr />
          <h3>Network DNR Options (Opt-in)</h3>
          <div className="action-row">
            <label>
              <input
                type="checkbox"
                checked={state.dnrPrefs.stripTrackingParams}
                onChange={(e) =>
                  void run(async () => {
                    const res = await ptCall<{ dnrPrefs: PowerToolsDnrPrefs }>('save-dnr-prefs', {
                      ...state.dnrPrefs,
                      stripTrackingParams: e.target.checked,
                    });
                    setState((prev) => ({ ...prev, dnrPrefs: res.dnrPrefs }));
                    return `Tracking parameter DNR rule ${e.target.checked ? 'enabled' : 'disabled'}.`;
                  })
                }
                disabled={busy || !isExtension}
              />{' '}
              Strip tracking query params on navigation (DNR)
            </label>
            <label>
              <input
                type="checkbox"
                checked={state.dnrPrefs.upgradeHttps}
                onChange={(e) =>
                  void run(async () => {
                    const res = await ptCall<{ dnrPrefs: PowerToolsDnrPrefs }>('save-dnr-prefs', {
                      ...state.dnrPrefs,
                      upgradeHttps: e.target.checked,
                    });
                    setState((prev) => ({ ...prev, dnrPrefs: res.dnrPrefs }));
                    return `HTTPS upgrade DNR rule ${e.target.checked ? 'enabled' : 'disabled'}.`;
                  })
                }
                disabled={busy || !isExtension}
              />{' '}
              Upgrade http:// requests to https:// (excludes localhost)
            </label>
          </div>

          <hr />
          <h3>Per-Site User-Agent Override (DNR)</h3>
          <div className="field-row">
            <div className="field">
              <label htmlFor="ua-domain">Hostname</label>
              <input
                id="ua-domain"
                value={uaDomain}
                onChange={(e) => setUaDomain(e.target.value)}
                placeholder="example.org"
              />
            </div>
            <div className="field">
              <label htmlFor="ua-preset">Preset</label>
              <select
                id="ua-preset"
                value=""
                onChange={(e) => {
                  if (e.target.value) setUaValue(e.target.value);
                }}
              >
                <option value="">Choose preset…</option>
                {Object.entries(UA_PRESETS).map(([label, ua]) => (
                  <option key={label} value={ua}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="ua-string">User-Agent header</label>
            <input id="ua-string" value={uaValue} onChange={(e) => setUaValue(e.target.value)} />
          </div>
          <button
            type="button"
            className="primary"
            onClick={() =>
              void run(async () => {
                const res = await ptCall<{ uaRules: UaOverrideRule[] }>('save-ua', {
                  domain: uaDomain,
                  userAgent: uaValue,
                });
                setState((prev) => ({ ...prev, uaRules: res.uaRules }));
                setUaDomain('');
                return 'Saved per-site User-Agent DNR rule.';
              })
            }
            disabled={busy || !isExtension}
          >
            Save User-Agent rule
          </button>
          <ul className="job-list">
            {state.uaRules.map((rule) => (
              <li key={rule.id} className="job-card">
                <div>
                  <strong>{rule.domain}</strong>
                  <div className="meta">{rule.userAgent}</div>
                </div>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    void run(async () => {
                      const res = await ptCall<{ uaRules: UaOverrideRule[] }>('delete-ua', {
                        id: rule.id,
                      });
                      setState((prev) => ({ ...prev, uaRules: res.uaRules }));
                      return `Removed User-Agent override for ${rule.domain}.`;
                    })
                  }
                  disabled={busy}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <hr />
          <h3>Optional Local Native Helper (Phase 5G)</h3>
          <p className="meta">
            Entirely optional. PageForge works standalone without any native companion binary. Note:
            in Microsoft Edge, <code>Ctrl+Shift+K</code> defaults to Duplicate Tab — bind a custom
            shortcut under <code>edge://extensions/shortcuts</code> for global Command Palette
            invocation.
          </p>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              void run(async () => {
                const ok = await ensurePermissions({ permissions: ['nativeMessaging'] });
                if (!ok) throw new Error('Optional nativeMessaging permission declined.');
                const res = await ptCall<{ connected: boolean; reply?: unknown; error?: string }>(
                  'native-ping',
                );
                if (!res.connected) throw new Error(res.error ?? 'Native helper not registered.');
                return `Native helper responded: ${JSON.stringify(res.reply)}`;
              })
            }
            disabled={busy || !isExtension}
          >
            Check optional native helper
          </button>
        </section>
      )}
    </PageLayout>
  );
}
