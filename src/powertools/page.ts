import { controlVideo, clampPlaybackRate, findPrimaryVideo, getVideoSnapshot } from './video';
import { openPagePalette } from './palette';
import type { ExtractedImage, ExtractedLink, SelectionRect } from './types';

declare global {
  interface Window {
    __pageforgePowertoolsInstalled?: boolean;
    __pageforgePowertoolsCleanup?: () => void;
  }
}

const FIXED_MARK = 'data-pageforge-fixed-hidden';

function extractLinksAndImages(): { links: ExtractedLink[]; images: ExtractedImage[] } {
  const linkSeen = new Set<string>();
  const links: ExtractedLink[] = [];
  for (const a of document.querySelectorAll('a[href]')) {
    try {
      const url = new URL((a as HTMLAnchorElement).href, location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (linkSeen.has(url.href)) continue;
      linkSeen.add(url.href);
      links.push({
        url: url.href,
        text: (a.textContent ?? '').replace(/\s+/gu, ' ').trim().slice(0, 120),
      });
    } catch {
      // skip invalid href
    }
  }

  const imgSeen = new Set<string>();
  const images: ExtractedImage[] = [];
  for (const img of document.querySelectorAll('img[src]')) {
    try {
      const el = img as HTMLImageElement;
      const url = new URL(el.currentSrc || el.src, location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (imgSeen.has(url.href)) continue;
      imgSeen.add(url.href);
      images.push({
        url: url.href,
        alt: (el.alt ?? '').replace(/\s+/gu, ' ').trim().slice(0, 100),
        width: el.naturalWidth || el.clientWidth || 0,
        height: el.naturalHeight || el.clientHeight || 0,
      });
    } catch {
      // skip invalid image src
    }
  }
  return { links, images };
}

function selectScreenshotArea(): Promise<SelectionRect | null> {
  return new Promise((resolve) => {
    const id = 'pageforge-area-picker';
    document.getElementById(id)?.remove();
    const host = document.createElement('div');
    host.id = id;
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:crosshair;';
    const shadow = host.attachShadow({ mode: 'open' });

    const box = document.createElement('div');
    box.style.cssText =
      'position:fixed;border:2px solid #f4a261;background:rgba(244,162,97,0.16);display:none;pointer-events:none;';
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.22);';
    const banner = document.createElement('div');
    banner.textContent = 'Drag to select screenshot area · Press Esc to cancel';
    banner.style.cssText =
      'position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#141720;color:#fff;padding:8px 14px;border-radius:99px;font:600 13px system-ui,sans-serif;pointer-events:none;';

    let startX = 0;
    let startY = 0;
    let dragging = false;

    const cleanup = (): void => {
      document.removeEventListener('keydown', onKey, true);
      host.remove();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cleanup();
        resolve(null);
      }
    };
    document.addEventListener('keydown', onKey, true);

    overlay.onpointerdown = (e) => {
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      box.style.display = 'block';
      box.style.left = `${startX}px`;
      box.style.top = `${startY}px`;
      box.style.width = '0px';
      box.style.height = '0px';
    };

    overlay.onpointermove = (e) => {
      if (!dragging) return;
      const x = Math.min(startX, e.clientX);
      const y = Math.min(startY, e.clientY);
      const w = Math.abs(e.clientX - startX);
      const h = Math.abs(e.clientY - startY);
      box.style.left = `${x}px`;
      box.style.top = `${y}px`;
      box.style.width = `${w}px`;
      box.style.height = `${h}px`;
    };

    overlay.onpointerup = (e) => {
      if (!dragging) return;
      dragging = false;
      const x = Math.min(startX, e.clientX);
      const y = Math.min(startY, e.clientY);
      const width = Math.abs(e.clientX - startX);
      const height = Math.abs(e.clientY - startY);
      cleanup();
      if (width < 4 || height < 4) resolve(null);
      else resolve({ x, y, width, height, devicePixelRatio: window.devicePixelRatio || 1 });
    };

    shadow.append(overlay, box, banner);
    (document.body ?? document.documentElement).appendChild(host);
  });
}

function toggleFixedHeaders(hide: boolean): void {
  if (!hide) {
    for (const el of document.querySelectorAll(`[${FIXED_MARK}]`)) {
      if (el instanceof HTMLElement) {
        el.style.visibility = el.getAttribute(FIXED_MARK) ?? '';
        el.removeAttribute(FIXED_MARK);
      }
    }
    return;
  }
  for (const el of document.querySelectorAll('*')) {
    if (!(el instanceof HTMLElement)) continue;
    const pos = getComputedStyle(el).position;
    if ((pos === 'fixed' || pos === 'sticky') && !el.hasAttribute(FIXED_MARK)) {
      el.setAttribute(FIXED_MARK, el.style.visibility);
      el.style.visibility = 'hidden';
    }
  }
}

function runCommandPaletteOnPage(): void {
  const openPage = (page: string): void => {
    void chrome.runtime.sendMessage({ target: 'powertools', type: 'open-page', page });
  };
  openPagePalette([
    {
      id: 'dl',
      label: 'Open Downloads Manager',
      hint: 'Extension page',
      action: () => openPage('downloads.html'),
    },
    {
      id: 'media',
      label: 'Open Media & Streams',
      hint: 'HLS / DASH / FFmpeg',
      action: () => openPage('media.html'),
    },
    {
      id: 'tools',
      label: 'Open Power Tools & Modules',
      hint: 'Video / Screenshot / Tabs',
      action: () => openPage('tools.html'),
    },
    {
      id: 'editor',
      label: 'Open Page Editor',
      hint: 'Visual CSS tweaks',
      action: () => openPage('editor.html'),
    },
    {
      id: 'scripts',
      label: 'Open Scripts & CSS',
      hint: 'CodeMirror & USER_SCRIPT',
      action: () => openPage('scripts.html'),
    },
    {
      id: 'blocker',
      label: 'Open Content Blocker',
      hint: 'DNR & Zapper',
      action: () => openPage('blocker.html'),
    },
    {
      id: 'spd-15',
      label: 'Video: Set speed 1.5x',
      hint: 'Active video',
      action: () => void controlVideo(document, 'speed', 1.5).catch(() => undefined),
    },
    {
      id: 'spd-10',
      label: 'Video: Reset speed 1.0x',
      hint: 'Active video',
      action: () => void controlVideo(document, 'speed', 1.0).catch(() => undefined),
    },
    {
      id: 'pip',
      label: 'Video: Toggle Picture-in-Picture',
      hint: 'Active video',
      action: () => void controlVideo(document, 'toggle-pip').catch(() => undefined),
    },
  ]);
}

if (!window.__pageforgePowertoolsInstalled) {
  window.__pageforgePowertoolsInstalled = true;

  const onKeyDown = (e: KeyboardEvent): void => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      runCommandPaletteOnPage();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.isContentEditable ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    )
      return;
    const v = findPrimaryVideo(document);
    if (!v) return;
    if (e.key === '[' || e.key === ']') {
      const next = clampPlaybackRate(v.playbackRate + (e.key === ']' ? 0.25 : -0.25));
      v.playbackRate = next;
    } else if (e.key === '\\') {
      v.playbackRate = 1;
    }
  };
  document.addEventListener('keydown', onKeyDown, true);

  const onMessage = (
    raw: unknown,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (reply: unknown) => void,
  ): boolean => {
    const msg = raw as {
      target?: string;
      type?: string;
      action?: string;
      value?: number;
      y?: number;
      hideFixed?: boolean;
      speed?: number;
    } | null;
    if (!msg || msg.target !== 'powertools-page') return false;

    if (msg.type === 'extract') {
      const extracted = extractLinksAndImages();
      sendResponse({
        ok: true,
        result: { ...extracted, title: document.title, url: location.href },
      });
      return false;
    }
    if (msg.type === 'video-status') {
      sendResponse({ ok: true, result: getVideoSnapshot(document) });
      return false;
    }
    if (msg.type === 'video-control') {
      void controlVideo(document, String(msg.action ?? ''), msg.value).then(
        (result) => sendResponse({ ok: true, result }),
        (err: unknown) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : 'Video failed.' }),
      );
      return true;
    }
    if (msg.type === 'apply-speed') {
      const v = findPrimaryVideo(document);
      if (v && typeof msg.speed === 'number') v.playbackRate = clampPlaybackRate(msg.speed);
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'pick-screenshot-rect') {
      void selectScreenshotArea().then((rect) => sendResponse({ ok: true, result: { rect } }));
      return true;
    }
    if (msg.type === 'scroll-metrics') {
      sendResponse({
        ok: true,
        result: {
          scrollHeight: document.documentElement.scrollHeight,
          scrollWidth: document.documentElement.scrollWidth,
          innerHeight: window.innerHeight,
          innerWidth: window.innerWidth,
          originalY: window.scrollY,
          devicePixelRatio: window.devicePixelRatio || 1,
        },
      });
      return false;
    }
    if (msg.type === 'scroll-to') {
      if (typeof msg.hideFixed === 'boolean') toggleFixedHeaders(msg.hideFixed);
      window.scrollTo(0, Number(msg.y ?? 0));
      setTimeout(() => sendResponse({ ok: true, result: { scrollY: window.scrollY } }), 60);
      return true;
    }
    if (msg.type === 'scroll-restore') {
      toggleFixedHeaders(false);
      window.scrollTo(0, Number(msg.y ?? 0));
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'palette-toggle') {
      runCommandPaletteOnPage();
      sendResponse({ ok: true });
      return false;
    }
    return false;
  };

  chrome.runtime.onMessage.addListener(onMessage);
  window.__pageforgePowertoolsCleanup = () => {
    document.removeEventListener('keydown', onKeyDown, true);
    chrome.runtime.onMessage.removeListener(onMessage);
    toggleFixedHeaders(false);
    window.__pageforgePowertoolsInstalled = false;
  };
}
