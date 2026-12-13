import { describe, expect, it } from 'vitest';
import { defaultSiteModules } from '../../src/modules/types';
import { matchSiteIdFromHost, SITE_ADAPTERS } from '../../src/modules/adapters';

describe('site modules contract and host matching', () => {
  it('keeps all four site modules disabled by default', () => {
    const defaults = defaultSiteModules();
    expect(defaults.map((d) => d.id)).toEqual(['youtube', 'netflix', 'jiohotstar', 'spotify']);
    for (const mod of defaults) {
      expect(mod.enabled).toBe(false);
    }
  });

  it('matches known supported domains strictly and rejects unrelated hosts', () => {
    expect(matchSiteIdFromHost('www.youtube.com')).toBe('youtube');
    expect(matchSiteIdFromHost('netflix.com')).toBe('netflix');
    expect(matchSiteIdFromHost('www.jiohotstar.com')).toBe('jiohotstar');
    expect(matchSiteIdFromHost('www.hotstar.com')).toBe('jiohotstar');
    expect(matchSiteIdFromHost('open.spotify.com')).toBe('spotify');
    expect(matchSiteIdFromHost('evil-youtube.com')).toBeNull();
  });

  it('declares explicit host patterns and health root selectors for every site adapter', () => {
    for (const id of ['youtube', 'netflix', 'jiohotstar', 'spotify'] as const) {
      const spec = SITE_ADAPTERS[id];
      expect(spec.hostPatterns.length).toBeGreaterThan(0);
      expect(spec.appRootSelectors.length).toBeGreaterThan(0);
    }
  });
});
