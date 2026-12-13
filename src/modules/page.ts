import { applySiteAdapter, matchSiteIdFromHost, restoreSiteAdapter } from './adapters';
import type { SiteId, SiteModuleConfig } from './types';

declare global {
  interface Window {
    __pageforgeModulesCleanup?: () => void;
  }
}

function boot(): void {
  window.__pageforgeModulesCleanup?.();
  const siteId = matchSiteIdFromHost(location.hostname);
  if (!siteId) return;

  const state = { mutedByAdapter: false, previousMuted: false, appliedSpeed: false };
  let currentConfig: SiteModuleConfig | null = null;
  let lastReportedStatus = '';

  const apply = (): void => {
    if (!currentConfig) return;
    if (!currentConfig.enabled) {
      restoreSiteAdapter(document, state);
      return;
    }
    const res = applySiteAdapter(currentConfig, document, state);
    if (res.health.status !== lastReportedStatus) {
      lastReportedStatus = res.health.status;
      void chrome.runtime
        .sendMessage({ target: 'modules', type: 'report-health', health: res.health })
        .catch(() => undefined);
    }
  };

  const sync = (): void => {
    void chrome.runtime
      .sendMessage({ target: 'modules', type: 'page-config', siteId })
      .then((reply: unknown) => {
        const res = reply as { ok?: boolean; result?: { config?: SiteModuleConfig | null } } | null;
        currentConfig = res?.ok ? (res.result?.config ?? null) : null;
        apply();
      })
      .catch(() => undefined);
  };

  const observer = new MutationObserver(() => apply());
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  const onMessage = (msg: unknown): void => {
    const m = msg as { target?: string; type?: string; siteId?: SiteId } | null;
    if (m?.target === 'modules-page' && m.type === 'refresh') sync();
  };
  chrome.runtime.onMessage.addListener(onMessage);

  window.__pageforgeModulesCleanup = () => {
    observer.disconnect();
    chrome.runtime.onMessage.removeListener(onMessage);
    restoreSiteAdapter(document, state);
  };

  sync();
}

boot();
