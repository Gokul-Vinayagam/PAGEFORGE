import { describe, expect, it } from 'vitest';
import manifest from '../../public/manifest.json';

describe('production manifest contract', () => {
  it('keeps permissions minimal and has no automatic site access', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.version).toBe('0.5.0');
    expect(manifest.permissions).toEqual([
      'storage',
      'activeTab',
      'scripting',
      'offscreen',
      'declarativeNetRequest',
    ]);
    expect(manifest).not.toHaveProperty('host_permissions');
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('externally_connectable');
    expect(manifest).not.toHaveProperty('web_accessible_resources');
  });
  it('declares static blocker rulesets disabled by default', () => {
    expect(manifest.declarative_net_request.rule_resources).toEqual([
      { id: 'ads', enabled: false, path: 'rules/ads.json' },
      { id: 'trackers', enabled: false, path: 'rules/trackers.json' },
    ]);
  });
  it('restricts code and declares explicit optional download permissions on extension pages', () => {
    expect(manifest.optional_permissions).toEqual([
      'downloads',
      'contextMenus',
      'alarms',
      'downloads.open',
      'webRequest',
      'contentSettings',
      'tabs',
      'userScripts',
      'nativeMessaging',
    ]);
    expect(manifest.optional_host_permissions).toEqual(['http://*/*', 'https://*/*']);
    expect(manifest.content_security_policy.extension_pages).toContain("worker-src 'self'");
    expect(manifest.content_security_policy.extension_pages).toContain("'wasm-unsafe-eval'");
    expect(manifest.content_security_policy.extension_pages).not.toContain("'unsafe-eval'");
  });
});
