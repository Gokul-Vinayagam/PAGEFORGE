import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { integrationDefaults, parseIntegration } from '../integration/settings';
import type { IntegrationSettings } from '../integration/settings';
import { integrationCall } from './integration-client';
import { ensurePermissions } from '../shared/permissions';
import { isExtension } from './use-settings';
function localDate(value: number | null): string {
  if (value === null) return '';
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}
export function DownloadIntegration({
  run,
}: {
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [settings, setSettings] = useState(integrationDefaults());
  const [error, setError] = useState('');
  useEffect(() => {
    if (isExtension)
      void integrationCall({ type: 'get' })
        .then((result) => {
          if (result.settings) setSettings(result.settings);
        })
        .catch(() => setError('Could not load download integration settings.'));
  }, []);
  function update<K extends keyof IntegrationSettings>(
    key: K,
    value: IntegrationSettings[K],
  ): void {
    setSettings((old) => ({ ...old, [key]: value }));
  }
  return (
    <details className="card integration-settings">
      <summary>Download integration &amp; queue settings</summary>
      {error && <p role="alert">{error}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const parsed = parseIntegration(settings);
            const permissions: chrome.permissions.Permissions['permissions'] = [];
            if (parsed.interception) permissions.push('downloads', 'webRequest');
            if (parsed.contextMenu) permissions.push('contextMenus');
            if (parsed.retryFailed || parsed.startAt !== null || parsed.stopAt !== null)
              permissions.push('alarms');
            if (permissions.length && !(await ensurePermissions({ permissions })))
              throw new Error('Optional permission declined; settings were not changed.');
            await integrationCall({ type: 'settings', settings: parsed });
            return 'Integration settings saved.';
          });
        }}
      >
        <label className="check-label">
          <input
            type="checkbox"
            checked={settings.interception}
            onChange={(e) => update('interception', e.target.checked)}
          />
          Intercept eligible downloads (off by default)
        </label>
        <p className="help">
          The original keeps running until PageForge has a complete validated copy. This can
          duplicate traffic. Signed/query-bearing, unsafe and uncertain requests stay with the
          browser. Grant a host below before interception can use it.
        </p>
        <div className="download-fields">
          <label>
            File extensions
            <input
              value={settings.extensions.join(', ')}
              onChange={(e) =>
                update(
                  'extensions',
                  e.target.value
                    .toLowerCase()
                    .split(/[\s,]+/u)
                    .filter(Boolean),
                )
              }
            />
          </label>
          <label>
            Minimum size (MiB)
            <input
              type="number"
              min="0"
              step="any"
              value={settings.minBytes / 1024 ** 2}
              onChange={(e) => update('minBytes', Math.round(Number(e.target.value) * 1024 ** 2))}
            />
          </label>
          <label>
            Maximum size (MiB)
            <input
              type="number"
              min="0"
              step="any"
              value={settings.maxBytes / 1024 ** 2}
              onChange={(e) => update('maxBytes', Math.round(Number(e.target.value) * 1024 ** 2))}
            />
          </label>
        </div>
        <label>
          Only these domains (blank = any granted host)
          <textarea
            value={settings.domains.join('\n')}
            onChange={(e) => update('domains', e.target.value.split(/\s+/u).filter(Boolean))}
          />
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={settings.contextMenu}
            onChange={(e) => update('contextMenu', e.target.checked)}
          />
          Enable “Download with PageForge” context menu
        </label>
        <div className="download-fields">
          <label>
            Concurrent downloads
            <input
              type="number"
              min="1"
              max="8"
              value={settings.concurrency}
              onChange={(e) => update('concurrency', Number(e.target.value))}
            />
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={settings.autoResume}
              onChange={(e) => update('autoResume', e.target.checked)}
            />
            Auto-resume durable queue after browser restart
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={settings.retryFailed}
              onChange={(e) => update('retryFailed', e.target.checked)}
            />
            Retry transient failures (up to 3 queue attempts)
          </label>
        </div>
        <div className="download-fields">
          <label>
            Start queue (local time)
            <input
              type="datetime-local"
              value={localDate(settings.startAt)}
              onChange={(e) => {
                const ms = e.target.value ? Date.parse(e.target.value) : NaN;
                update('startAt', Number.isFinite(ms) ? ms : null);
              }}
            />
          </label>
          <label>
            Stop queue (local time)
            <input
              type="datetime-local"
              value={localDate(settings.stopAt)}
              onChange={(e) => {
                const ms = e.target.value ? Date.parse(e.target.value) : NaN;
                update('stopAt', Number.isFinite(ms) ? ms : null);
              }}
            />
          </label>
        </div>
        <p className="help">
          Alarms work while the browser runs and can be delayed by sleep. A missed stop wins. After
          restart, schedules require re-arming unless auto-resume is enabled. Clear old times before
          saving another schedule.
        </p>
        <button type="submit" className="secondary" disabled={!isExtension}>
          Save integration settings
        </button>
      </form>
      <div className="download-actions">
        {(['pause-all', 'resume-all', 'retry-failed'] as const).map((type, i) => (
          <button
            className="secondary"
            key={type}
            disabled={!isExtension}
            onClick={() => {
              void run(async () => {
                await integrationCall({ type });
                const fresh = await integrationCall({ type: 'get' });
                if (fresh.settings) setSettings(fresh.settings);
                return (
                  [
                    'Queue paused.',
                    'Eligible queued jobs resumed.',
                    'Failed jobs queued for retry.',
                  ][i] ?? 'Queue updated.'
                );
              });
            }}
          >
            {['Pause all', 'Resume all', 'Retry failed'][i]}
          </button>
        ))}
      </div>
    </details>
  );
}
