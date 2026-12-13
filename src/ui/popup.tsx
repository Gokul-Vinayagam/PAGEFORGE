import { BlockerPopup } from './blocker-popup';
import { OneClickPopup } from './oneclick-popup';
import { integrationCall } from './integration-client';
import { Icon } from './icon';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Settings } from '../shared/settings';
import { errorMessage, request } from '../shared/protocol';
import { pageRestriction } from '../shared/site-policy';
import { Brand, Notice, PhaseTag } from './components';
import { CommandPalette } from './command-palette';
import { isExtension } from './use-settings';

export function Popup({ settings }: { settings: Settings }): ReactNode {
  const [status, setStatus] = useState('Connecting…');
  const [site, setSite] = useState('Current tab');
  const [restriction, setRestriction] = useState('Checking page access…');
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isExtension) {
      setStatus('Design preview');
      setRestriction('Load the unpacked extension to use page tools.');
      return;
    }
    void request({ type: 'status' })
      .then(setStatus)
      .catch((error: unknown) => setStatus(errorMessage(error)));
    void chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        const url = tab?.url;
        if (url) {
          try {
            setSite(new URL(url).hostname || 'Browser page');
          } catch {
            setSite('Unavailable page');
          }
        }
        setRestriction(pageRestriction(url, settings.neverTouch) ?? '');
      })
      .catch((error: unknown) => setRestriction(errorMessage(error)));
  }, [settings.neverTouch]);

  async function openPanel(): Promise<void> {
    setBusy(true);
    setFailed(false);
    setNotice('');
    try {
      setNotice(await request({ type: 'panel:open' }));
    } catch (error) {
      setFailed(true);
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function openEditorPicker(): Promise<void> {
    setBusy(true);
    setFailed(false);
    setNotice('');
    try {
      const reply = (await chrome.runtime.sendMessage({
        target: 'editor',
        type: 'open-picker',
      })) as { ok?: boolean; result?: { message?: string }; error?: string };
      if (!reply?.ok) throw new Error(reply?.error ?? 'Could not open Page Editor.');
      setNotice(reply.result?.message ?? 'Page Editor opened on this tab.');
    } catch (error) {
      setFailed(true);
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="popup">
      <header className="popup-header">
        <Brand />
        <a className="icon-link" href="options.html" target="_blank" aria-label="Open settings">
          <Icon name="settings" />
        </a>
      </header>
      <div className="popup-intro">
        <PhaseTag />
        <h1>
          Make room for
          <br />
          <em>your kind of browsing.</em>
        </h1>
        <p>A quieter, more capable browser. Built locally.</p>
      </div>
      <section className="site-card" aria-labelledby="current-site">
        <div className="site-heading">
          <span className={`status-dot ${settings.enabled ? '' : 'paused'}`} />
          <h2 id="current-site">{site}</h2>
          <span className="pill">{settings.enabled ? 'Ready' : 'Paused'}</span>
        </div>
        <p>
          {!settings.enabled
            ? 'Page tools are paused. Re-enable them in Settings.'
            : restriction || 'Open a small panel to check the page connection.'}
        </p>
        <button
          className="primary full"
          disabled={busy || !settings.enabled || Boolean(restriction) || !isExtension}
          onClick={() => {
            void openPanel();
          }}
        >
          {busy ? 'Opening…' : 'Open page panel'}{' '}
          <span>
            <Icon name="arrow" />
          </span>
        </button>
      </section>
      <button
        className="secondary full"
        disabled={busy || !settings.enabled || Boolean(restriction) || !isExtension}
        onClick={() => {
          void (async () => {
            setBusy(true);
            setFailed(false);
            setNotice('');
            try {
              await integrationCall({ type: 'scan' });
              setNotice('Links collected. Choose downloads in the manager.');
            } catch {
              setFailed(true);
              setNotice('Could not scan this page. Reopen PageForge on an allowed website.');
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        Grab all links
      </button>
      <button
        className="secondary full"
        disabled={busy || !settings.enabled || Boolean(restriction) || !isExtension}
        onClick={() => {
          void openEditorPicker();
        }}
      >
        Visual page editor
      </button>
      <button
        className="secondary full"
        disabled={busy || !settings.enabled || Boolean(restriction) || !isExtension}
        onClick={() => {
          void (async () => {
            setBusy(true);
            setFailed(false);
            setNotice('');
            try {
              const dataUrl = await chrome.tabs.captureVisibleTab({ format: 'png' });
              await chrome.runtime.sendMessage({
                target: 'powertools',
                type: 'save-capture',
                dataUrl,
              });
              await chrome.tabs.create({ url: chrome.runtime.getURL('tools.html#screenshots') });
            } catch (error: unknown) {
              setFailed(true);
              setNotice(errorMessage(error));
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        Capture tab screenshot
      </button>
      <BlockerPopup disabled={!settings.enabled || Boolean(restriction)} />
      <OneClickPopup
        disabled={!settings.enabled || Boolean(restriction)}
        host={
          site !== 'Current tab' && site !== 'Browser page' && site !== 'Unavailable page'
            ? site
            : ''
        }
      />
      <Notice message={notice} error={failed} />
      <div className="section-label">
        <h2>YOUR TOOLKIT</h2>
        <span>Local workspace</span>
      </div>
      <div className="tool-grid">
        <a href="downloads.html" target="_blank" className="tool">
          <span>
            <Icon name="download" />
          </span>
          <strong>Downloads</strong>
          <small>OPFS · Integrity</small>
        </a>
        <a href="blocker.html" target="_blank" className="tool">
          <span>
            <Icon name="shield" />
          </span>
          <strong>Blocker</strong>
          <small>DNR · Zapper</small>
        </a>
        <a href="editor.html" target="_blank" className="tool">
          <span>
            <Icon name="target" />
          </span>
          <strong>Page editor</strong>
          <small>Visual tweaks</small>
        </a>
        <a href="scripts.html" target="_blank" className="tool">
          <span>
            <Icon name="code" />
          </span>
          <strong>Scripts &amp; CSS</strong>
          <small>USER_SCRIPT</small>
        </a>
        <a href="media.html" target="_blank" className="tool">
          <span>
            <Icon name="film" />
          </span>
          <strong>Media &amp; streams</strong>
          <small>HLS · FFmpeg</small>
        </a>
        <a href="tools.html" target="_blank" className="tool">
          <span>
            <Icon name="zap" />
          </span>
          <strong>Power tools</strong>
          <small>Tabs · PDF · Video</small>
        </a>
      </div>
      <footer className="popup-footer">
        <span>
          <span className="status-dot" /> {status}
        </span>
        <button
          type="button"
          className="secondary"
          onClick={() => window.dispatchEvent(new Event('pageforge:toggle-palette'))}
        >
          Palette
        </button>
      </footer>
      <CommandPalette />
    </main>
  );
}
