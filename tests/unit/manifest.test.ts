import { describe, expect, it } from 'vitest';
import manifest from '../../public/manifest.json';

describe('production manifest contract', () => {
  it('keeps permissions minimal and has no automatic site access', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['storage', 'activeTab', 'scripting', 'offscreen']);
    expect(manifest).not.toHaveProperty('host_permissions');
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('externally_connectable');
    expect(manifest).not.toHaveProperty('web_accessible_resources');
  });
  it('restricts code and declares explicit optional download permissions on extension pages', () => {
    expect(manifest.optional_permissions).toEqual([
      'downloads',
      'contextMenus',
      'alarms',
      'downloads.open',
      'webRequest',
      'declarativeNetRequest',
      'contentSettings',
    ]);
    expect(manifest.optional_host_permissions).toEqual(['http://*/*', 'https://*/*']);
    expect(manifest.content_security_policy.extension_pages).toContain("worker-src 'self'");
    expect(manifest.content_security_policy.extension_pages).not.toMatch(/unsafe-eval/u);
  });
});
