import { stableSelector, protectedElement } from './selector';
import type { Cosmetics } from './cosmetic';
export interface ZapperActions {
  save(selector: string): Promise<void>;
  remove(selector: string): Promise<void>;
}
export function mountZapper(
  engine: Cosmetics,
  actions: ZapperActions,
  onClose: () => void,
): () => void {
  const host = document.createElement('pageforge-blocker-ui');
  host.style.cssText =
    'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important';
  const shadow = host.attachShadow({ mode: 'open' }),
    style = document.createElement('style');
  style.textContent = `:host{color-scheme:dark} .outline{position:fixed;border:2px solid #b6db75;background:#b6db7525;pointer-events:none} section{pointer-events:auto;position:fixed;right:16px;bottom:16px;width:min(380px,calc(100vw - 32px));box-sizing:border-box;background:#192720;color:#edf4e7;padding:18px;border:1px solid #506344;border-radius:14px;font:13px/1.5 system-ui} h2{font-size:17px;margin:0 0 8px} p{overflow-wrap:anywhere} button{font:inherit;padding:8px;margin:4px;border-radius:6px;border:0;cursor:pointer;background:#d4f494;color:#17251c}button:disabled{opacity:.5}button:focus-visible{outline:3px solid white}`;
  const outline = document.createElement('div');
  outline.className = 'outline';
  outline.hidden = true;
  const panel = document.createElement('section');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Element Zapper');
  const heading = document.createElement('h2');
  heading.textContent = 'Element Zapper';
  const info = document.createElement('p');
  info.setAttribute('role', 'status');
  info.textContent =
    'Point to an element and click to select. Escape closes. No changes until Preview.';
  const actionsEl = document.createElement('div');
  panel.append(heading, info, actionsEl);
  shadow.append(style, outline, panel);
  document.documentElement.append(host);
  let selected: Element | null = null,
    selector = '',
    count = 0,
    saved = '',
    previewed = false,
    disposed = false;
  function button(text: string, action: () => void | Promise<void>): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', () => {
      void Promise.resolve()
        .then(action)
        .catch((e) => {
          info.textContent = e instanceof Error ? e.message : 'Action failed.';
        });
    });
    actionsEl.append(b);
    return b;
  }
  const preview = button('Preview hide', () => {
    if (!selected) throw new Error('Select an element first.');
    if (selector && count <= 20) {
      for (const el of document.querySelectorAll(selector)) engine.hide(el);
    } else engine.hide(selected);
    previewed = true;
    info.textContent =
      'Preview applied. Undo restores all PageForge cosmetic changes for this document.';
    permanent.disabled = !selector || count < 1 || count > 20;
  });
  const once = button('Hide once', () => {
    if (!selected) throw new Error('Select an element first.');
    if (!engine.hide(selected)) throw new Error('Essential/form content is protected.');
    info.textContent = 'Hidden for this document only. Undo restores it.';
  });
  const permanent = button('Hide permanently', async () => {
    if (!previewed || !selector || count > 20)
      throw new Error('Preview a specific selection first (at most 20 matches).');
    await actions.save(selector);
    saved = selector;
    info.textContent = 'Rule saved for this hostname. Undo also removes this saved rule.';
  });
  permanent.disabled = true;
  const similar = button('Block similar elements', () => {
    if (!selected) throw new Error('Select an element first.');
    selector = stableSelector(selected, true);
    count = document.querySelectorAll(selector).length;
    previewed = false;
    permanent.disabled = true;
    info.textContent = `${selector} — ${count} matches. ${count > 20 ? 'Too broad to save.' : 'Preview before saving.'}`;
  });
  button('Undo', async () => {
    if (saved) {
      await actions.remove(saved);
      saved = '';
    }
    engine.stop();
    previewed = false;
    permanent.disabled = true;
    info.textContent =
      'Cosmetic changes restored. Automatic cosmetics paused until reload or settings refresh.';
  });
  button('Close', () => {
    dispose();
    onClose();
  });
  for (const b of [preview, once, similar]) b.disabled = true;
  function show(element: Element): void {
    const r = element.getBoundingClientRect();
    outline.hidden = false;
    outline.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px`;
  }
  const move = (e: MouseEvent): void => {
    if (!selected && e.target instanceof Element && !e.composedPath().includes(host))
      show(e.target);
  };
  const click = (e: MouseEvent): void => {
    if (e.composedPath().includes(host) || !(e.target instanceof Element)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (protectedElement(e.target)) {
      info.textContent =
        'Root, main/form controls and containers with editable content are protected.';
      return;
    }
    selected = e.target;
    show(selected);
    selector = '';
    count = 1;
    previewed = false;
    permanent.disabled = true;
    try {
      selector = stableSelector(selected);
      count = document.querySelectorAll(selector).length;
      info.textContent = `${selector} — ${count} matches. ${count > 20 ? 'Too broad to save.' : 'Preview before saving.'}`;
    } catch (e) {
      info.textContent = e instanceof Error ? e.message : 'Cannot generate selector.';
    }
    for (const b of [preview, once, similar]) b.disabled = false;
  };
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dispose();
      onClose();
    }
  };
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    host.remove();
    document.removeEventListener('mousemove', move, true);
    document.removeEventListener('click', click, true);
    document.removeEventListener('keydown', key, true);
  }
  document.addEventListener('mousemove', move, true);
  document.addEventListener('click', click, true);
  document.addEventListener('keydown', key, true);
  actionsEl.querySelector('button')?.focus();
  return dispose;
}
