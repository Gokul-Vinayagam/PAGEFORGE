import { useState } from 'react';
import type { ReactNode } from 'react';
import { blockerCall } from './blocker-client';
import { isExtension } from './use-settings';
import type { MatchSnapshot } from '../blocker/types';
export function BlockerPopup({ disabled }: { disabled: boolean }): ReactNode {
  const [message, setMessage] = useState(''),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  async function action(type: string): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage('');
    try {
      const result = await blockerCall<
        MatchSnapshot & {
          message?: string;
          hidden?: number;
          guarded?: number;
          broken?: string[];
          capped?: boolean;
        }
      >(type);
      setMessage(
        type === 'matches'
          ? `${result.count} block-rule matches in Chrome’s available five-minute window. IDs appear in Blocker diagnostics.`
          : type === 'page-diagnostics'
            ? `${result.hidden ?? 0} currently hidden; ${result.guarded ?? 0} protected matches skipped; ${result.broken?.length ?? 0} selectors not matching. ${result.capped ? 'Work budget reached.' : ''}`
            : (result.message ?? 'Site exception updated. Reload the website.'),
      );
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : 'Action unavailable.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="popup-blocker">
      <summary>Blocker controls for this site</summary>
      <p className="help">
        Enable protection and cosmetic site access in the dashboard first. Inspections are explicit,
        never a browsing log.
      </p>
      <div className="download-actions">
        {[
          ['site-toggle', 'Toggle site allowlist'],
          ['matches', 'Inspect blocked matches'],
          ['zap', 'Element Zapper'],
          ['undo-page', 'Undo page hiding'],
          ['page-diagnostics', 'Page diagnostics'],
        ].map(([type, label]) => (
          <button
            key={type}
            className="secondary"
            disabled={disabled || busy || !isExtension}
            onClick={() => {
              void action(type ?? '');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {message && (
        <p role={error ? 'alert' : 'status'} className={`notice ${error ? 'error' : ''}`}>
          {message}
        </p>
      )}
    </details>
  );
}
