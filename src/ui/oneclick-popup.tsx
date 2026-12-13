import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { defaultOneClick, parseOneClick } from '../oneclick/types';
import type { OneClickConfig } from '../oneclick/types';
import { ensurePermissions } from '../shared/permissions';
import { sitePatterns } from '../blocker/policy';
import { isExtension } from './use-settings';

async function applyTools(config: OneClickConfig, persistForSite = false): Promise<OneClickConfig> {
  const reply = (await chrome.runtime.sendMessage({
    target: 'scripts',
    type: 'oneclick-apply',
    config,
    persistForSite,
  })) as { ok: boolean; result?: { config?: OneClickConfig }; error?: string };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Could not update page tools.');
  return parseOneClick(reply.result?.config ?? config);
}

export function OneClickPopup({ disabled, host }: { disabled: boolean; host: string }): ReactNode {
  const [config, setConfig] = useState<OneClickConfig>(defaultOneClick);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!isExtension || disabled) return;
    void chrome.runtime
      .sendMessage({ target: 'scripts', type: 'oneclick-get' })
      .then((res: { ok?: boolean; result?: { config?: unknown } }) => {
        if (res?.ok && res.result?.config) setConfig(parseOneClick(res.result.config));
      })
      .catch(() => undefined);
  }, [disabled]);

  async function update(next: OneClickConfig, persist = false): Promise<void> {
    setError(false);
    setStatus('');
    try {
      if (persist && host && !(await ensurePermissions({ origins: sitePatterns(host) })))
        throw new Error('Site origin grant declined.');
      const applied = await applyTools(next, persist);
      setConfig(applied);
      if (persist) setStatus(`Saved one-click preset for ${host}.`);
    } catch (e) {
      setError(true);
      setStatus(e instanceof Error ? e.message : 'One-click update failed.');
    }
  }

  const boolKeys: [keyof OneClickConfig, string][] = [
    ['darkMode', 'Smart dark'],
    ['reader', 'Reader view'],
    ['hideSidebar', 'Hide sidebar'],
    ['hideSticky', 'Hide sticky'],
    ['enableCopy', 'Enable copy'],
    ['expandAll', 'Expand read-more'],
    ['hideOverlays', 'Hide overlays'],
  ];

  return (
    <details className="popup-blocker">
      <summary>One-click tools for this page</summary>
      <div className="download-actions">
        {boolKeys.map(([key, label]) => (
          <button
            key={key}
            className={config[key] ? 'primary' : 'secondary'}
            disabled={disabled || !isExtension}
            onClick={() => {
              void update({ ...config, [key]: !config[key] });
            }}
          >
            {label}
          </button>
        ))}
        <button
          className={config.biggerText > 100 ? 'primary' : 'secondary'}
          disabled={disabled || !isExtension}
          onClick={() => {
            void update({
              ...config,
              biggerText: config.biggerText >= 130 ? 100 : config.biggerText + 15,
            });
          }}
        >
          Text {config.biggerText}%
        </button>
        <button
          className={config.pageWidth > 0 ? 'primary' : 'secondary'}
          disabled={disabled || !isExtension}
          onClick={() => {
            void update({ ...config, pageWidth: config.pageWidth > 0 ? 0 : 760 });
          }}
        >
          {config.pageWidth > 0 ? `${config.pageWidth}px` : 'Max width'}
        </button>
      </div>
      {config.darkMode && (
        <div className="download-fields">
          <label>
            Brightness ({config.darkBrightness}%)
            <input
              type="range"
              min="60"
              max="140"
              value={config.darkBrightness}
              onChange={(e) => void update({ ...config, darkBrightness: Number(e.target.value) })}
            />
          </label>
          <label>
            Contrast ({config.darkContrast}%)
            <input
              type="range"
              min="60"
              max="140"
              value={config.darkContrast}
              onChange={(e) => void update({ ...config, darkContrast: Number(e.target.value) })}
            />
          </label>
          <label>
            Sepia ({config.darkSepia}%)
            <input
              type="range"
              min="0"
              max="80"
              value={config.darkSepia}
              onChange={(e) => void update({ ...config, darkSepia: Number(e.target.value) })}
            />
          </label>
        </div>
      )}
      <div className="download-actions">
        <button
          className="text-button"
          disabled={disabled || !isExtension || !host}
          onClick={() => void update(config, true)}
        >
          Save preset for {host}
        </button>
        <button
          className="text-button"
          disabled={disabled || !isExtension}
          onClick={() => void update(defaultOneClick(), false)}
        >
          Reset page view
        </button>
      </div>
      {status && (
        <p role={error ? 'alert' : 'status'} className={`notice ${error ? 'error' : ''}`}>
          {status}
        </p>
      )}
    </details>
  );
}
