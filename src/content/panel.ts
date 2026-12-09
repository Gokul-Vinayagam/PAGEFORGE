export function mountPanel(onClose: () => void): HTMLElement {
  const host = document.createElement('pageforge-panel');
  // Shadow DOM isolates markup/styles; it is not a security boundary against the page.
  host.style.setProperty('all', 'initial', 'important');
  host.style.setProperty('position', 'fixed', 'important');
  host.style.setProperty('right', '20px', 'important');
  host.style.setProperty('bottom', '20px', 'important');
  host.style.setProperty('z-index', '2147483647', 'important');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { color-scheme: dark; }
    section { box-sizing: border-box; width: min(340px, calc(100vw - 40px)); padding: 22px;
      background: #162622; color: #f4f7ed; border: 1px solid #466058; border-radius: 16px;
      box-shadow: 0 16px 64px #0005; font: 14px/1.6 system-ui, sans-serif; }
    h2 { margin: 0 0 8px; font-size: 20px; } p { margin: 8px 0 16px; color: #b7c9c0; }
    button { padding: 8px 16px; border: 0; border-radius: 8px; background: #d5f690;
      color: #162622; font: 600 14px system-ui; cursor: pointer; }
    button:focus-visible { outline: 3px solid white; outline-offset: 3px; }
  `;
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'PageForge page panel');
  panel.setAttribute('role', 'region');
  const title = document.createElement('h2');
  title.textContent = 'PageForge is connected';
  const description = document.createElement('p');
  description.textContent =
    'Your local workspace is ready. The page editor arrives in Phase 5. This panel has not changed your page content.';
  const close = document.createElement('button');
  close.textContent = 'Dismiss';
  close.addEventListener('click', onClose);
  panel.append(title, description, close);
  shadow.append(style, panel);
  document.documentElement.append(host);
  return host;
}
