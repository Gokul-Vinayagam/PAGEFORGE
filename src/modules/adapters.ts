import type { SiteId, SiteModuleConfig, SiteModuleHealth } from './types';

export interface SiteAdapterSpec {
  id: SiteId;
  name: string;
  hostPatterns: string[];
  appRootSelectors: string[];
  promoSelectors: string[];
  skipSelectors: string[];
  adActiveSelectors: string[];
  mediaSelector: string;
}

export const SITE_ADAPTERS: Record<SiteId, SiteAdapterSpec> = {
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    hostPatterns: ['*://*.youtube.com/*', '*://youtube.com/*'],
    appRootSelectors: ['ytd-app', '#movie_player', 'video'],
    promoSelectors: [
      'ytd-banner-promo-renderer',
      'ytd-statement-banner-renderer',
      '#masthead-ad',
      'ytd-ad-slot-renderer',
    ],
    skipSelectors: [
      '.ytp-skip-ad-button',
      '.ytp-ad-skip-button-modern',
      'button.ytp-ad-skip-button',
      '.ytp-ad-overlay-close-button',
    ],
    adActiveSelectors: ['#movie_player.ad-showing', '.ytp-ad-player-overlay-layout'],
    mediaSelector: 'video.html5-main-video, video',
  },
  netflix: {
    id: 'netflix',
    name: 'Netflix',
    hostPatterns: ['*://*.netflix.com/*', '*://netflix.com/*'],
    appRootSelectors: ['.watch-video', '[data-uia="video-canvas"]', '#appMountPoint'],
    promoSelectors: [
      '[data-uia="billboard-row"]',
      '.billboard-row',
      '.volatile-billboard-animations-container',
    ],
    skipSelectors: [
      '[data-uia="player-skip-intro"]',
      '[data-uia="player-skip-recap"]',
      'button[aria-label*="Skip Intro" i]',
      'button[aria-label*="Skip Recap" i]',
    ],
    adActiveSelectors: ['[data-uia="ad-badge"]'],
    mediaSelector: 'video',
  },
  jiohotstar: {
    id: 'jiohotstar',
    name: 'JioHotstar',
    hostPatterns: [
      '*://*.jiohotstar.com/*',
      '*://jiohotstar.com/*',
      '*://*.hotstar.com/*',
      '*://hotstar.com/*',
    ],
    appRootSelectors: ['#root', '.player-container', 'video'],
    promoSelectors: ['[data-testid="promo-banner"]', '.shimmer-promo', '[data-testid="ad-banner"]'],
    skipSelectors: [
      '[data-testid="skip-button"]',
      'button[aria-label*="Skip Intro" i]',
      'button[aria-label*="Skip Recap" i]',
    ],
    adActiveSelectors: ['[data-testid="ad-indicator"]'],
    mediaSelector: 'video',
  },
  spotify: {
    id: 'spotify',
    name: 'Spotify',
    hostPatterns: ['*://open.spotify.com/*'],
    appRootSelectors: ['#main', '[data-testid="root"]', '[data-testid="now-playing-bar"]'],
    promoSelectors: [
      '[data-testid="upgrade-banner"]',
      '[data-testid="upsell-banner"]',
      'button[aria-label*="Upgrade to Premium" i]',
    ],
    skipSelectors: [],
    adActiveSelectors: ['[data-testid="ad-slot"]', 'a[aria-label*="Advertisement" i]'],
    mediaSelector: 'audio, video',
  },
};

export function matchSiteIdFromHost(hostname: string): SiteId | null {
  const host = hostname.toLowerCase();
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube';
  if (host === 'netflix.com' || host.endsWith('.netflix.com')) return 'netflix';
  if (
    host === 'jiohotstar.com' ||
    host.endsWith('.jiohotstar.com') ||
    host === 'hotstar.com' ||
    host.endsWith('.hotstar.com')
  )
    return 'jiohotstar';
  if (host === 'open.spotify.com' || host === 'spotify.com' || host.endsWith('.spotify.com'))
    return 'spotify';
  return null;
}

export function evaluateSiteHealth(id: SiteId, doc: Document): SiteModuleHealth {
  const spec = SITE_ADAPTERS[id];
  const anyRoot = spec.appRootSelectors.some((sel) => Boolean(doc.querySelector(sel)));
  const allControls = [...spec.promoSelectors, ...spec.skipSelectors, ...spec.adActiveSelectors];
  const matchedControls = allControls.filter((sel) => Boolean(doc.querySelector(sel))).length;
  if (anyRoot || matchedControls > 0) {
    return {
      id,
      status: 'healthy',
      details: `${spec.name} adapter selectors matched page layout.`,
      checkedAt: Date.now(),
    };
  }
  return {
    id,
    status: 'outdated',
    details: `${spec.name} player or shell selectors were not found; site markup may have changed.`,
    checkedAt: Date.now(),
  };
}

export interface AdapterApplyResult {
  hiddenCount: number;
  clickedSkip: boolean;
  mutedForAd: boolean;
  health: SiteModuleHealth;
}

export function applySiteAdapter(
  config: SiteModuleConfig,
  doc: Document,
  state: { mutedByAdapter: boolean; previousMuted: boolean; appliedSpeed: boolean },
): AdapterApplyResult {
  const health = evaluateSiteHealth(config.id, doc);
  if (!config.enabled) {
    return {
      hiddenCount: 0,
      clickedSkip: false,
      mutedForAd: false,
      health: {
        id: config.id,
        status: 'disabled',
        details: 'Module disabled.',
        checkedAt: Date.now(),
      },
    };
  }

  const spec = SITE_ADAPTERS[config.id];
  let hiddenCount = 0;
  if (config.hidePromos) {
    for (const sel of spec.promoSelectors) {
      for (const el of doc.querySelectorAll(sel)) {
        if (el instanceof HTMLElement && el.dataset.pageforgeModuleHidden !== '1') {
          el.dataset.pageforgeModuleHidden = '1';
          el.dataset.pageforgePrevDisplay = el.style.display;
          el.style.setProperty('display', 'none', 'important');
          hiddenCount++;
        }
      }
    }
  } else {
    for (const el of doc.querySelectorAll('[data-pageforge-module-hidden="1"]')) {
      if (el instanceof HTMLElement) {
        el.style.display = el.dataset.pageforgePrevDisplay ?? '';
        delete el.dataset.pageforgeModuleHidden;
        delete el.dataset.pageforgePrevDisplay;
      }
    }
  }

  let clickedSkip = false;
  if (config.autoSkip) {
    for (const sel of spec.skipSelectors) {
      const btn = doc.querySelector(sel);
      if (btn instanceof HTMLElement && btn.offsetParent !== null) {
        btn.click();
        clickedSkip = true;
        break;
      }
    }
  }

  const media = doc.querySelector(spec.mediaSelector);
  const mediaEl = media instanceof HTMLMediaElement ? media : null;
  const adActive = spec.adActiveSelectors.some((sel) => Boolean(doc.querySelector(sel)));
  let mutedForAd = false;
  if (mediaEl) {
    if (config.muteAds && adActive) {
      if (!state.mutedByAdapter) {
        state.previousMuted = mediaEl.muted;
        state.mutedByAdapter = true;
      }
      mediaEl.muted = true;
      mutedForAd = true;
    } else if (state.mutedByAdapter && (!adActive || !config.muteAds)) {
      mediaEl.muted = state.previousMuted;
      state.mutedByAdapter = false;
    }

    if (
      !adActive &&
      !state.appliedSpeed &&
      Number.isFinite(config.preferredSpeed) &&
      config.preferredSpeed !== 1
    ) {
      mediaEl.playbackRate = Math.min(16, Math.max(0.1, config.preferredSpeed));
      state.appliedSpeed = true;
    }
  }

  return { hiddenCount, clickedSkip, mutedForAd, health };
}

export function restoreSiteAdapter(
  doc: Document,
  state: { mutedByAdapter: boolean; previousMuted: boolean },
): void {
  for (const el of doc.querySelectorAll('[data-pageforge-module-hidden="1"]')) {
    if (el instanceof HTMLElement) {
      el.style.display = el.dataset.pageforgePrevDisplay ?? '';
      delete el.dataset.pageforgeModuleHidden;
      delete el.dataset.pageforgePrevDisplay;
    }
  }
  if (state.mutedByAdapter) {
    const media = doc.querySelector('video, audio');
    if (media instanceof HTMLMediaElement) media.muted = state.previousMuted;
    state.mutedByAdapter = false;
  }
}
