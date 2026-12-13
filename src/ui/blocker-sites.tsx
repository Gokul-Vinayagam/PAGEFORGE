import { useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockerConfig, BlockerStatus } from '../blocker/types';
import { domainList } from '../blocker/config';
import { isExtension } from './use-settings';
import { ensurePermissions } from '../shared/permissions';
import { blockerCall } from './blocker-client';
export function BlockerSites({
  config,
  status,
  setStatus,
  update,
  run,
  busy,
}: {
  config: BlockerConfig;
  status: BlockerStatus | null;
  setStatus: (s: BlockerStatus) => void;
  update: <K extends keyof BlockerConfig>(key: K, value: BlockerConfig[K]) => void;
  run: (action: () => Promise<string>) => Promise<void>;
  busy: boolean;
}): ReactNode {
  const [domain, setDomain] = useState(''),
    [exception, setException] = useState('all');
  function oneDomain(): string {
    const d = domainList([domain]);
    if (d.length !== 1) throw new Error('Enter one hostname.');
    return d[0] ?? '';
  }
  return (
    <details className="card blocker-form">
      <summary>Sites, exceptions & troubleshooting</summary>
      <label>
        Website hostname
        <input
          placeholder="news.example"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        />
      </label>
      <label>
        Exception scope
        <select value={exception} onChange={(e) => setException(e.target.value)}>
          <option value="all">All protection</option>
          <option value="network">Network only</option>
          <option value="cosmetic">Cosmetics only</option>
          <option value="popup">Popups only</option>
        </select>
      </label>
      <div className="download-actions">
        <button
          className="secondary"
          onClick={() => {
            void run(async () => {
              const d = oneDomain();
              if (exception === 'all') update('allowlist', [...new Set([...config.allowlist, d])]);
              else {
                const site = config.sites.find((s) => s.domain === d) ?? {
                  domain: d,
                  network: true,
                  cosmetic: true,
                  popup: true,
                };
                update('sites', [
                  ...config.sites.filter((s) => s.domain !== d),
                  { ...site, [exception]: false },
                ]);
              }
              return 'Exception staged. Save protection to apply.';
            });
          }}
        >
          Allow this site / feature
        </button>
        <button
          className="secondary"
          onClick={() => {
            void run(async () => {
              update('cosmeticSites', [...new Set([...config.cosmeticSites, oneDomain()])]);
              return 'Cosmetic site staged. Save protection requests its host grant.';
            });
          }}
        >
          Add cosmetic site
        </button>
        <button
          className="secondary"
          disabled={!isExtension || busy}
          onClick={() => {
            void run(async () => {
              const d = oneDomain();
              if (!(await ensurePermissions({ permissions: ['alarms'] })))
                throw new Error('Automatic restoration needs alarms permission.');
              const s = await blockerCall<BlockerStatus>('pause', { domain: d });
              setStatus(s);
              return 'Troubleshooting pause active for five minutes. Reload the site; restoration may be delayed by sleep.';
            });
          }}
        >
          Troubleshoot: pause 5 minutes
        </button>
      </div>
      <label className="check-label">
        <input
          type="checkbox"
          checked={config.allCosmeticSites}
          onChange={(e) => update('allCosmeticSites', e.target.checked)}
        />
        Enable cosmetics on all HTTP(S) sites (requests broad host access)
      </label>
      <label>
        Cosmetic sites
        <textarea
          value={config.cosmeticSites.join('\n')}
          onChange={(e) => update('cosmeticSites', e.target.value.split('\n'))}
        />
      </label>
      <label>
        Popup protected sites (exact hostnames)
        <textarea
          value={config.popupSites.join('\n')}
          onChange={(e) => update('popupSites', e.target.value.split('\n'))}
        />
      </label>
      <p className="help">
        Native popup control applies only to these exact hosts while Popup protection is on.
        Exceptions restore your browser’s own policy, which may still block popups.
      </p>
      <div className="blocker-grid">
        <label>
          Allowlisted domains
          <textarea
            value={config.allowlist.join('\n')}
            onChange={(e) => update('allowlist', e.target.value.split('\n'))}
          />
        </label>
        <label>
          Blocked domains (includes navigations)
          <textarea
            value={config.blocklist.join('\n')}
            onChange={(e) => update('blocklist', e.target.value.split('\n'))}
          />
        </label>
      </div>
      {config.sites.map((s) => (
        <p key={s.domain}>
          {s.domain}: {(['network', 'cosmetic', 'popup'] as const).filter((k) => !s[k]).join(', ')}{' '}
          off{' '}
          <button
            className="text-button"
            onClick={() =>
              update(
                'sites',
                config.sites.filter((v) => v.domain !== s.domain),
              )
            }
          >
            Remove exception
          </button>
        </p>
      ))}
      {status?.pauses.map((p) => (
        <p key={p.domain}>
          {p.domain} paused until {new Date(p.until).toLocaleTimeString()}{' '}
          <button
            className="text-button"
            onClick={() => {
              void run(async () => {
                setStatus(await blockerCall('resume', { domain: p.domain }));
                return 'Protection restored; reload the site.';
              });
            }}
          >
            Resume now
          </button>
        </p>
      ))}
      <p className="help">
        Never-touch settings always win. Disabling protection does not restore requests already
        blocked; reload. No automated test can determine whether every login/payment flow still
        works.
      </p>
    </details>
  );
}
