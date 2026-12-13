import { sitePatterns } from '../blocker/policy';
import { BlockerSites } from './blocker-sites';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { PageLayout, Notice } from './components';
import { isExtension } from './use-settings';
import { defaults, importConfig, parseConfig } from '../blocker/config';
import { parseInWorker } from '../blocker/parse-client';
import { compile } from '../blocker/compile';
import type { BlockerConfig, BlockerStatus } from '../blocker/types';
import type { Settings } from '../shared/settings';
import { blockerCall } from './blocker-client';
import { BlockerLists } from './blocker-lists';
export function Blocker({ settings }: { settings: Settings }): ReactNode {
  const [config, setConfig] = useState(defaults),
    [status, setStatus] = useState<BlockerStatus | null>(null),
    [loaded, setLoaded] = useState(!isExtension),
    [message, setMessage] = useState(''),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [diagnostics, setDiagnostics] = useState('');
  useEffect(() => {
    if (isExtension)
      void blockerCall<BlockerStatus>('status')
        .then((s) => {
          setStatus(s);
          setConfig(s.config);
        })
        .catch((e) => {
          setError(true);
          setMessage(String(e));
        })
        .finally(() => setLoaded(true));
  }, []);
  function update<K extends keyof BlockerConfig>(key: K, value: BlockerConfig[K]): void {
    setConfig((old) => ({ ...old, [key]: value }));
  }
  async function run(action: () => Promise<string>): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage('');
    try {
      setMessage(await action());
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Blocker action failed.');
    } finally {
      setBusy(false);
    }
  }
  async function save(): Promise<string> {
    const next = parseConfig(config),
      permissions: chrome.runtime.ManifestPermission[] = [];
    if (next.enabled && next.network) permissions.push('declarativeNetRequest');
    if (next.enabled && next.popup) permissions.push('contentSettings');
    const origins =
      next.enabled && next.cosmetic
        ? next.allCosmeticSites
          ? ['http://*/*', 'https://*/*']
          : next.cosmeticSites.flatMap(sitePatterns)
        : [];
    if (
      (permissions.length || origins.length) &&
      !(await chrome.permissions.request({ permissions, origins }))
    )
      throw new Error('Permission declined; protection settings were not changed.');
    const parsed = await parseInWorker(next.custom);
    if (parsed.issues.length)
      throw new Error(`Custom line ${parsed.issues[0]?.line}: ${parsed.issues[0]?.reason}`);
    const result = await blockerCall<BlockerStatus>('apply', { config: next });
    setStatus(result);
    setConfig(result.config);
    return 'Protection saved. Reload existing pages to apply document-start rules and frame exceptions.';
  }
  const toggles: [keyof BlockerConfig, string, string][] = [
    [
      'enabled',
      'Global protection',
      'Opt in to local declarative blocking. No list downloads occur.',
    ],
    ['network', 'Network blocking', 'Block matching advertising and configured domains.'],
    [
      'trackers',
      'Tracker protection',
      'Enable tracking/analytics lists; custom rules keep their own meaning.',
    ],
    ['cosmetic', 'Cosmetic filtering', 'Hide matched containers only on explicitly granted sites.'],
    [
      'popup',
      'Popup protection',
      'Native popup blocking on explicitly listed hosts. May affect login popups; defaults off.',
    ],
    [
      'annoyances',
      'Promotional overlays',
      'Conservative newsletter/floating-ad selectors; restores scrolling after a hide.',
    ],
    [
      'consent',
      'Cookie-consent overlays',
      'Hide only; does not accept, reject or change consent. Defaults off.',
    ],
  ];
  return (
    <PageLayout title="Less noise. More control." eyebrow="WORKSPACE / BLOCKER">
      <p className="lede">
        Local rules. Explicit permissions. A clear way back when a site needs an exception.
      </p>
      <section className="blocker-summary" aria-label="Protection status">
        <div>
          <span className={`status-dot ${status?.config.enabled ? '' : 'paused'}`} />
          <strong>{status?.config.enabled ? 'Protection enabled' : 'Protection off'}</strong>
          <p>Saved configuration</p>
        </div>
        <div>
          <strong>{status ? status.dynamicCount : '—'}</strong>
          <p>Installed dynamic rules</p>
        </div>
        <div>
          <strong>{status?.recent ? status.recent.count : '—'}</strong>
          <p>Last requested tab snapshot</p>
        </div>
      </section>
      <Notice message={message} error={error} />
      {status?.error && <Notice message={status.error} error />}
      <section className="card">
        <h2>Protection controls</h2>
        {toggles.map(([key, label, help]) => (
          <label className="setting-row" key={key}>
            <span>
              <strong>{label}</strong>
              <small>{help}</small>
            </span>
            <input
              className="switch"
              type="checkbox"
              disabled={!loaded || busy}
              checked={config[key] === true}
              onChange={(e) => update(key, e.target.checked)}
            />
          </label>
        ))}
      </section>
      <BlockerSites
        config={config}
        status={status}
        setStatus={setStatus}
        update={update}
        run={run}
        busy={busy}
      />
      <details className="card blocker-form">
        <summary>Rules & bundled sets</summary>
        <label className="check-label">
          <input
            type="checkbox"
            checked={config.bundledAds}
            onChange={(e) => update('bundledAds', e.target.checked)}
          />
          Advertising starter · 12 rules
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={config.bundledTrackers}
            onChange={(e) => update('bundledTrackers', e.target.checked)}
          />
          Analytics / tracking starter · 11 rules
        </label>
        <p className="help">
          Original, small starter sets; not the full EasyList/EasyPrivacy corpus. Add your chosen
          lists below. Supports anchored domains, resource types, third-party, domain scopes,
          exceptions and restricted cosmetic selectors.
        </p>
        <label>
          Custom rules
          <textarea
            rows={8}
            placeholder={'||ads.example^$third-party\nnews.example##.advertisement'}
            value={config.custom}
            onChange={(e) => update('custom', e.target.value)}
          />
        </label>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            void run(async () => {
              const parsed = await parseInWorker(config.custom);
              const plan = compile(parseConfig(config), settings.neverTouch, 'previewextensionid');
              setDiagnostics(
                [
                  ...parsed.issues.map((i) => `Line ${i.line}: ${i.reason}`),
                  ...plan.conflicts,
                ].join('\n') || 'No unsupported custom rules or direct conflicts detected.',
              );
              return `${parsed.network.length} network and ${parsed.cosmetic.length} cosmetic rules parsed. Quota checked.`;
            });
          }}
        >
          Validate & diagnose
        </button>
        <pre className="blocker-diagnostics">{diagnostics}</pre>
      </details>
      <BlockerLists config={config} update={setConfig} />
      <div className="save-bar">
        <span>Changes apply only after saving.</span>
        <button
          className="primary"
          disabled={!isExtension || !loaded || busy}
          onClick={() => {
            void run(save);
          }}
        >
          Save protection
        </button>
      </div>
      <details className="card blocker-form">
        <summary>Recent matches & diagnostics</summary>
        <p className="help">
          Use “Inspect blocked matches” in the toolbar on a website. This five-minute,
          user-requested snapshot contains rule IDs and timestamps only. It expires after five
          minutes; no browsing history or lifetime total is kept. The badge is Chrome’s action
          count.
        </p>
        <button
          className="secondary"
          disabled={!isExtension || busy}
          onClick={() => {
            void run(async () => {
              setStatus(await blockerCall('status'));
              return 'Diagnostics refreshed.';
            });
          }}
        >
          Refresh diagnostics
        </button>
        <ul className="diagnostic-list">
          {status?.recent?.matches.map((m, i) => (
            <li key={i}>
              {new Date(m.timeStamp).toLocaleTimeString()} · {m.rulesetId} / rule {m.ruleId}
            </li>
          ))}
        </ul>
        {status?.conflicts.map((c, i) => (
          <p key={i}>{c}</p>
        ))}
        {Boolean(status?.issues.length) && (
          <p>
            {status?.issues.length} unsupported list lines are inactive. Review each list to see its
            diagnostics.
          </p>
        )}
      </details>
      <details className="card blocker-form">
        <summary>Import, export & reset</summary>
        <p className="help">
          Configuration only: lists and rules you selected, no activity snapshots. Imports are
          staged with protection off. Review and save to activate.
        </p>
        <div className="download-actions">
          <button
            className="secondary"
            onClick={() => {
              void run(async () => {
                const blob = new Blob([JSON.stringify(parseConfig(config), null, 2)], {
                    type: 'application/json',
                  }),
                  url = URL.createObjectURL(blob),
                  a = document.createElement('a');
                a.href = url;
                a.download = 'pageforge-blocker.json';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                return 'Configuration exported.';
              });
            }}
          >
            Export configuration
          </button>
          <label>
            Import configuration
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void run(async () => {
                    if (file.size > 20 * 1024 * 1024) throw new Error('Import exceeds 20 MiB.');
                    setConfig(importConfig(await file.text()));
                    return 'Imported configuration staged with protection off. Review, enable and save deliberately.';
                  });
              }}
            />
          </label>
          <button
            className="secondary"
            disabled={!isExtension || busy}
            onClick={() => {
              void run(async () => {
                const s = await blockerCall<BlockerStatus>('reset');
                setStatus(s);
                setConfig(s.config);
                return 'Blocker reset. Download data and host grants retained.';
              });
            }}
          >
            Reset blocker
          </button>
        </div>
      </details>
    </PageLayout>
  );
}
