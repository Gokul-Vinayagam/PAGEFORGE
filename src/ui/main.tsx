import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Popup } from './popup';
import { Options } from './options';
import { Blocker } from './blocker';
import { PageEditor } from './editor';
import { ScriptsPage } from './scripts';
import { Downloads } from './downloads';
import { Notice } from './components';
import { isExtension, useSettings } from './use-settings';
import './styles.css';

function App(): ReactNode {
  const { settings, error } = useSettings();
  if (error)
    return (
      <main className="fatal">
        <h1>Settings could not be loaded</h1>
        <Notice message={error} error />
        <p>Page tools stay unavailable. Reload the extension and retry.</p>
      </main>
    );
  if (!settings)
    return (
      <p className="loading" role="status">
        Loading your workspace…
      </p>
    );
  const page = document.body.dataset.page;
  return (
    <>
      {!isExtension && (
        <div className="preview-banner">
          Design preview · Load dist/ as an unpacked extension to use PageForge.
        </div>
      )}
      {page === 'blocker' ? (
        <Blocker settings={settings} />
      ) : page === 'editor' ? (
        <PageEditor settings={settings} />
      ) : page === 'scripts' ? (
        <ScriptsPage />
      ) : page === 'options' ? (
        <Options settings={settings} />
      ) : page === 'downloads' ? (
        <Downloads settings={settings} />
      ) : (
        <Popup settings={settings} />
      )}
    </>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root.');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
