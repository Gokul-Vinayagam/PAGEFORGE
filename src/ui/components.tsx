import { Icon } from './icon';
import { CommandPalette } from './command-palette';
import type { ReactNode } from 'react';

export function Brand(): ReactNode {
  return (
    <a className="brand" href="popup.html" aria-label="PageForge home">
      <span className="brand-mark" aria-hidden="true">
        P<span>F</span>
      </span>
      <span>
        PageForge<small>YOUR BROWSER, YOUR WORKSPACE</small>
      </span>
    </a>
  );
}

export function PhaseTag(): ReactNode {
  return (
    <span className="tag">
      PHASE 05 <span aria-hidden="true">/</span> LOCAL TOOLKIT
    </span>
  );
}

export function Notice({
  message,
  error = false,
}: {
  message: string;
  error?: boolean;
}): ReactNode {
  return message ? (
    <p className={`notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>
      {message}
    </p>
  ) : null;
}

export function PageLayout({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}): ReactNode {
  const page = document.body.dataset.page;
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Brand />
        <p className="nav-caption">WORKSPACE</p>
        <nav aria-label="Workspace">
          <a href="downloads.html" aria-current={page === 'downloads' ? 'page' : undefined}>
            <Icon name="download" /> <span>Downloads</span>
            <span className="nav-dot" />
          </a>
          <a href="blocker.html" aria-current={page === 'blocker' ? 'page' : undefined}>
            <Icon name="shield" />
            <span>Blocker</span>
          </a>
          <a href="editor.html" aria-current={page === 'editor' ? 'page' : undefined}>
            <Icon name="target" />
            <span>Page Editor</span>
          </a>
          <a href="scripts.html" aria-current={page === 'scripts' ? 'page' : undefined}>
            <Icon name="code" />
            <span>Scripts &amp; CSS</span>
          </a>
          <a href="media.html" aria-current={page === 'media' ? 'page' : undefined}>
            <Icon name="film" />
            <span>Media</span>
          </a>
          <a href="tools.html" aria-current={page === 'tools' ? 'page' : undefined}>
            <Icon name="zap" />
            <span>Power Tools</span>
          </a>
          <a href="options.html" aria-current={page === 'options' ? 'page' : undefined}>
            <Icon name="settings" /> <span>Settings</span>
          </a>
        </nav>
        <div className="sidebar-foot">
          <span className="status-dot" /> Local by design
          <p>
            No accounts. No telemetry.
            <br />
            Everything stays with you.
          </p>
          <small>PAGEFORGE / v0.4.0</small>
        </div>
      </aside>
      <main className="workspace-main">
        <div className="topline">
          <span>{eyebrow}</span>
          <button
            type="button"
            className="secondary palette-trigger"
            onClick={() => window.dispatchEvent(new Event('pageforge:toggle-palette'))}
          >
            Command Palette (Ctrl+Shift+K)
          </button>
          <PhaseTag />
        </div>
        <h1>{title}</h1>
        <CommandPalette />
        {children}
      </main>
    </div>
  );
}
