import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensurePermissions } from '../../src/shared/permissions';

describe('ensurePermissions helper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns true immediately when permissions and origins are already granted', async () => {
    const contains = vi.fn(async () => true);
    const request = vi.fn(async () => true);
    vi.stubGlobal('chrome', { permissions: { contains, request } });

    expect(
      await ensurePermissions({
        permissions: ['downloads', 'webRequest'],
        origins: ['http://127.0.0.1/*'],
      }),
    ).toBe(true);
    expect(contains).toHaveBeenCalledTimes(3);
    expect(request).not.toHaveBeenCalled();
  });

  it('requests only the subset of permissions and origins not yet granted', async () => {
    const contains = vi.fn(async (query: chrome.permissions.Permissions) =>
      Boolean(
        query.permissions?.includes('downloads') ||
        query.origins?.includes('https://granted.example/*'),
      ),
    );
    const request = vi.fn(async () => true);
    vi.stubGlobal('chrome', { permissions: { contains, request } });

    expect(
      await ensurePermissions({
        permissions: ['downloads', 'webRequest'],
        origins: ['https://granted.example/*', 'https://new.example/*'],
      }),
    ).toBe(true);
    expect(request).toHaveBeenCalledWith({
      permissions: ['webRequest'],
      origins: ['https://new.example/*'],
    });
  });

  it('returns true when empty permission object is passed', async () => {
    const request = vi.fn(async () => false);
    vi.stubGlobal('chrome', { permissions: { request } });
    expect(await ensurePermissions({})).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });
});
