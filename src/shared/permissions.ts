/** Check existing permissions before requesting so granted hosts/APIs avoid redundant prompts. */
export async function ensurePermissions(
  required: chrome.permissions.Permissions,
): Promise<boolean> {
  const permissions = [...new Set(required.permissions ?? [])];
  const origins = [...new Set(required.origins ?? [])];
  if (!permissions.length && !origins.length) return true;
  if (typeof chrome.permissions?.contains === 'function') {
    const missingPermissions = (
      await Promise.all(
        permissions.map(async (permission) =>
          (await chrome.permissions.contains({ permissions: [permission] })) ? null : permission,
        ),
      )
    ).filter((value): value is chrome.runtime.ManifestPermission => value !== null);
    const missingOrigins = (
      await Promise.all(
        origins.map(async (origin) =>
          (await chrome.permissions.contains({ origins: [origin] })) ? null : origin,
        ),
      )
    ).filter((value): value is string => value !== null);
    if (!missingPermissions.length && !missingOrigins.length) return true;
    const request: chrome.permissions.Permissions = {};
    if (missingPermissions.length) request.permissions = missingPermissions;
    if (missingOrigins.length) request.origins = missingOrigins;
    return chrome.permissions.request(request);
  }
  return chrome.permissions.request({
    ...(permissions.length ? { permissions } : {}),
    ...(origins.length ? { origins } : {}),
  });
}
