import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { hostPattern } from '../downloads/input';
import { pageRestriction } from '../shared/site-policy';
import type { Settings } from '../shared/settings';
import { isExtension } from './use-settings';
import { ensurePermissions } from '../shared/permissions';
export function DownloadGrants({
  settings,
  run,
}: {
  settings: Settings;
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [url, setUrl] = useState(''),
    [origins, setOrigins] = useState<string[]>([]);
  async function refresh(): Promise<void> {
    setOrigins((await chrome.permissions.getAll()).origins ?? []);
  }
  useEffect(() => {
    if (!isExtension) return;
    void refresh();
    const onChange = (): void => {
      void refresh();
    };
    chrome.permissions.onAdded.addListener(onChange);
    chrome.permissions.onRemoved.addListener(onChange);
    return () => {
      chrome.permissions.onAdded.removeListener(onChange);
      chrome.permissions.onRemoved.removeListener(onChange);
    };
  }, []);
  return (
    <details className="card download-grants">
      <summary>Granted download hosts</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const origin = hostPattern(url),
              reason = pageRestriction(url, settings.neverTouch);
            if (reason) throw new Error(reason);
            if (!(await ensurePermissions({ origins: [origin] })))
              throw new Error('Host access declined.');
            await refresh();
            setUrl('');
            return 'Host grant added. Chrome grants all paths and ports for this scheme/hostname.';
          });
        }}
      >
        <label>
          URL on the host to grant
          <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <button type="submit" className="secondary" disabled={!isExtension}>
          Grant host
        </button>
      </form>
      {origins.map((origin) => (
        <p key={origin}>
          {origin}{' '}
          <button
            className="text-button"
            onClick={() => {
              void run(async () => {
                await chrome.permissions.remove({ origins: [origin] });
                await refresh();
                return 'Host grant removed; active queue work is paused.';
              });
            }}
          >
            Revoke
          </button>
        </p>
      ))}
    </details>
  );
}
