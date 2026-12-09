import { describe, expect, it } from 'vitest';
import manifest from '../../public/manifest.json';

describe('production manifest contract', () => {
  it('keeps phase one permissions minimal and has no automatic site access', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['storage', 'activeTab', 'scripting']);
    expect(manifest).not.toHaveProperty('host_permissions');
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('externally_connectable');
    expect(manifest).not.toHaveProperty('web_accessible_resources');
  });
  it('forbids external connections and dynamic code on extension pages', () => {
    expect(manifest.content_security_policy.extension_pages).toContain("connect-src 'none'");
    expect(manifest.content_security_policy.extension_pages).not.toMatch(/unsafe-eval|https?:/u);
  });
});
