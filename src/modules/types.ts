export type SiteId = 'youtube' | 'netflix' | 'jiohotstar' | 'spotify';

export interface SiteModuleConfig {
  id: SiteId;
  name: string;
  domains: string[];
  enabled: boolean;
  autoSkip: boolean;
  muteAds: boolean;
  hidePromos: boolean;
  preferredSpeed: number;
}

export interface SiteModuleHealth {
  id: SiteId;
  status: 'healthy' | 'outdated' | 'disabled';
  details: string;
  checkedAt: number;
}

export function defaultSiteModules(): SiteModuleConfig[] {
  return [
    {
      id: 'youtube',
      name: 'YouTube',
      domains: ['youtube.com'],
      enabled: false,
      autoSkip: true,
      muteAds: true,
      hidePromos: true,
      preferredSpeed: 1,
    },
    {
      id: 'netflix',
      name: 'Netflix',
      domains: ['netflix.com'],
      enabled: false,
      autoSkip: true,
      muteAds: false,
      hidePromos: true,
      preferredSpeed: 1,
    },
    {
      id: 'jiohotstar',
      name: 'JioHotstar',
      domains: ['jiohotstar.com', 'hotstar.com'],
      enabled: false,
      autoSkip: true,
      muteAds: false,
      hidePromos: true,
      preferredSpeed: 1,
    },
    {
      id: 'spotify',
      name: 'Spotify',
      domains: ['open.spotify.com'],
      enabled: false,
      autoSkip: false,
      muteAds: true,
      hidePromos: true,
      preferredSpeed: 1,
    },
  ];
}
