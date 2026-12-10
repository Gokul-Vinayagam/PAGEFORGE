import { Icon } from './icon';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { defaultSettings, parseDomains } from '../shared/settings';
import type { Settings } from '../shared/settings';
import { errorMessage, request } from '../shared/protocol';
import { Notice, PageLayout } from './components';
import { isExtension } from './use-settings';

function SettingsForm({ settings }: { settings: Settings }): ReactNode {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [theme, setTheme] = useState(settings.theme);
  const [domains, setDomains] = useState(settings.neverTouch.join('\n'));
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setEnabled(settings.enabled);
    setTheme(settings.theme);
    setDomains(settings.neverTouch.join('\n'));
  }, [settings]);
  async function save(): Promise<void> {
    setBusy(true);
    setFailed(false);
    setNotice('');
    try {
      const next: Settings = { version: 1, enabled, theme, neverTouch: parseDomains(domains) };
      setNotice(await request({ type: 'settings:save', settings: next }));
    } catch (error) {
      setFailed(true);
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <section className="card">
        <div className="card-heading">
          <span className="step">01</span>
          <div>
            <h2>Make it yours</h2>
            <p>Small preferences. Saved only on this device.</p>
          </div>
        </div>
        <label className="setting-row">
          <span>
            <strong>Enable page tools</strong>
            <small>Allow the panel when you invoke PageForge.</small>
          </span>
          <input
            className="switch"
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
        </label>
        <label className="setting-row">
          <span>
            <strong>Appearance</strong>
            <small>Choose a theme for your workspace.</small>
          </span>
          <select
            value={theme}
            onChange={(event) => setTheme(event.target.value as Settings['theme'])}
          >
            <option value="system">Follow system</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </section>
      <section className="card">
        <div className="card-heading">
          <span className="step">02</span>
          <div>
            <h2>Keep some places untouched</h2>
            <p>PageForge excludes these domains from page tools and blocking.</p>
          </div>
        </div>
        <label htmlFor="never-touch" className="field-label">
          Never-touch domains
        </label>
        <textarea
          id="never-touch"
          rows={9}
          value={domains}
          onChange={(event) => setDomains(event.target.value)}
          spellCheck={false}
          aria-describedby="domain-help"
        />
        <p id="domain-help" className="help">
          One hostname per line, without https:// or a path. Includes subdomains. Defaults cover a
          starter set of banking and payment sites, not every financial site.
        </p>
        <button
          type="button"
          className="text-button"
          onClick={() => setDomains(defaultSettings().neverTouch.join('\n'))}
        >
          Restore default domains
        </button>
      </section>
      <div className="save-bar">
        <span>Changes apply after saving.</span>
        <button className="primary" type="submit" disabled={busy || !isExtension}>
          {busy ? 'Saving…' : 'Save settings'}{' '}
          <span>
            <Icon name="arrow" />
          </span>
        </button>
      </div>
      <Notice message={notice} error={failed} />
    </form>
  );
}

export function Options({ settings }: { settings: Settings }): ReactNode {
  return (
    <PageLayout title="Your browser. Your boundaries." eyebrow="WORKSPACE / SETTINGS">
      <p className="lede">Decide where PageForge belongs, and how it feels.</p>
      <SettingsForm settings={settings} />
      <section className="privacy-note">
        <h2>Private starts with less access.</h2>
        <p>
          The toolbar uses temporary tab access. Automatic cosmetics require explicitly granted
          sites. Downloads request access to the host you choose and fetch only your direct URL. No
          telemetry or form values are collected.
        </p>
      </section>
    </PageLayout>
  );
}
