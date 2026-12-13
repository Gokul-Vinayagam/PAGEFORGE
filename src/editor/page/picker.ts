import { pickEditorSelector } from '../selector';
import type { EditType, PageEdit, StylePayload } from '../types';
import { buildCssForEdit, parseStylePayload } from '../validate';
import type { PageEditorEngine } from './engine';

export interface PickerPorts {
  save(edit: Omit<PageEdit, 'id' | 'createdAt' | 'updatedAt'>): Promise<PageEdit>;
  remove(id: string): Promise<void>;
}

export function mountEditorPicker(
  engine: PageEditorEngine,
  ports: PickerPorts,
  onClose: () => void,
): () => void {
  const host = document.createElement('pageforge-editor-ui');
  host.style.cssText =
    'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { color-scheme: dark; }
    .outline { position: fixed; border: 2px solid #d4f494; background: #d4f49428; pointer-events: none; transition: all 60ms ease-out; }
    section {
      pointer-events: auto; position: fixed; right: 16px; bottom: 16px;
      width: min(420px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow-y: auto;
      box-sizing: border-box; background: #162622; color: #f4f7ed; padding: 18px;
      border: 1px solid #466058; border-radius: 14px; font: 12px/1.5 system-ui, sans-serif;
      box-shadow: 0 18px 60px #0006;
    }
    h2 { font-size: 16px; margin: 0 0 6px; }
    .row { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0; }
    label { display: grid; gap: 4px; font-size: 11px; color: #b7c9c0; }
    input, select, textarea {
      width: 100%; box-sizing: border-box; padding: 6px 8px; border-radius: 6px;
      border: 1px solid #466058; background: #111b18; color: #edf4e7; font: inherit;
    }
    button { font: inherit; font-weight: 600; padding: 7px 10px; border-radius: 7px; border: 0; cursor: pointer; background: #25372c; color: #edf4e7; border: 1px solid #466058; }
    button.primary { background: #d4f494; color: #162622; border-color: #d4f494; }
    button.active { outline: 2px solid #d4f494; }
    button:disabled { opacity: .45; cursor: not-allowed; }
    button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
    .warn { color: #ffcf8b; }
    .sel { font-family: ui-monospace, monospace; background: #111b18; padding: 6px 8px; border-radius: 6px; overflow-wrap: anywhere; margin: 6px 0; }
  `;

  const outline = document.createElement('div');
  outline.className = 'outline';
  outline.hidden = true;

  const panel = document.createElement('section');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'PageForge Page Editor');

  const h2 = document.createElement('h2');
  h2.textContent = 'Page Editor';

  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = 'Hover any page element and click to select. Press Escape to close.';

  const selectorBox = document.createElement('div');
  selectorBox.className = 'sel';
  selectorBox.textContent = 'No element selected';

  const modeRow = document.createElement('div');
  modeRow.className = 'row';

  const scopeRow = document.createElement('div');
  scopeRow.className = 'grid';

  const pathInput = document.createElement('input');
  pathInput.value = location.pathname || '/';
  pathInput.setAttribute('aria-label', 'Path pattern');
  const pathWrap = document.createElement('label');
  pathWrap.textContent = 'Path pattern';
  pathWrap.append(pathInput);

  const scopePreset = document.createElement('select');
  scopePreset.setAttribute('aria-label', 'Route scope');
  for (const [val, text] of [
    ['path', 'Current path only'],
    ['all', 'All paths on site (/*)'],
  ] as const) {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = text;
    scopePreset.append(o);
  }
  scopePreset.addEventListener('change', () => {
    pathInput.value = scopePreset.value === 'all' ? '/*' : location.pathname || '/';
  });
  const scopeWrap = document.createElement('label');
  scopeWrap.textContent = 'Route scope';
  scopeWrap.append(scopePreset);
  scopeRow.append(scopeWrap, pathWrap);

  // Visual style controls
  const styleGrid = document.createElement('div');
  styleGrid.className = 'grid';

  function field(
    label: string,
    initial = '',
    placeholder = '',
    tag: 'input' | 'select' | 'textarea' = 'input',
  ): {
    wrap: HTMLLabelElement;
    input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  } {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const el = document.createElement(tag);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.value = initial;
      if (placeholder) el.placeholder = placeholder;
    }
    wrap.append(el);
    return { wrap, input: el };
  }

  const fColor = field('Text color', '', '#203b32');
  const fBg = field('Background', '', '#ffffff');
  const fSize = field('Font size', '', '18px');
  const fFont = field('Font family', '', 'system-ui');
  const fPad = field('Padding', '', '16px');
  const fMargin = field('Margin', '', '0 auto');
  const fMaxW = field('Max width', '', '760px');
  const fDisplay = field('Display', '', '', 'select');
  for (const opt of ['', 'block', 'inline-block', 'flex', 'grid', 'inline', 'none']) {
    const o = document.createElement('option');
    o.value = opt;
    o.textContent = opt || '(unchanged)';
    fDisplay.input.append(o);
  }
  const fCustom = field(
    'Custom CSS declarations',
    '',
    'border-radius: 12px; opacity: 0.9',
    'textarea',
  );
  styleGrid.append(
    fColor.wrap,
    fBg.wrap,
    fSize.wrap,
    fFont.wrap,
    fPad.wrap,
    fMargin.wrap,
    fMaxW.wrap,
    fDisplay.wrap,
  );
  const customWrap = fCustom.wrap;
  customWrap.style.margin = '6px 0';

  const actionsRow = document.createElement('div');
  actionsRow.className = 'row';

  panel.append(h2, status, selectorBox, modeRow, scopeRow, styleGrid, customWrap, actionsRow);
  shadow.append(style, outline, panel);
  document.documentElement.append(host);

  let selected: Element | null = null;
  let selector = '';
  let actionType: EditType = 'style';
  let disposed = false;
  const savedHistory: string[] = [];

  function collectStyle(): StylePayload | null {
    return parseStylePayload({
      color: (fColor.input as HTMLInputElement).value,
      backgroundColor: (fBg.input as HTMLInputElement).value,
      fontSize: (fSize.input as HTMLInputElement).value,
      fontFamily: (fFont.input as HTMLInputElement).value,
      padding: (fPad.input as HTMLInputElement).value,
      margin: (fMargin.input as HTMLInputElement).value,
      maxWidth: (fMaxW.input as HTMLInputElement).value,
      display: (fDisplay.input as HTMLSelectElement).value,
      customCss: (fCustom.input as HTMLTextAreaElement).value,
    });
  }

  function updateLivePreview(): void {
    if (!selected || !selector) {
      engine.setPreview('');
      return;
    }
    try {
      const payload = actionType === 'style' ? collectStyle() : null;
      const css = buildCssForEdit({
        id: 'preview',
        origin: location.origin,
        pathPattern: '/*',
        type: actionType,
        selector,
        payload,
        enabled: true,
        createdAt: 0,
        updatedAt: 0,
      });
      engine.setPreview(
        actionType === 'remove'
          ? `${selector} { opacity: 0.35 !important; outline: 2px dashed #ff8c82 !important; }`
          : css,
      );
    } catch {
      engine.setPreview('');
    }
  }

  for (const el of [
    fColor.input,
    fBg.input,
    fSize.input,
    fFont.input,
    fPad.input,
    fMargin.input,
    fMaxW.input,
    fDisplay.input,
    fCustom.input,
  ]) {
    el.addEventListener('input', updateLivePreview);
    el.addEventListener('change', updateLivePreview);
  }

  function setMode(next: EditType): void {
    actionType = next;
    styleGrid.hidden = next !== 'style';
    customWrap.hidden = next !== 'style';
    for (const [k, btn] of Object.entries(modeButtons)) btn.classList.toggle('active', k === next);
    if (selected) {
      try {
        const picked = pickEditorSelector(selected, next, next === 'block-similar');
        selector = picked.selector;
        selectorBox.textContent = `${picked.selector} (${picked.matchCount} match${picked.matchCount === 1 ? '' : 'es'})`;
        status.className = picked.warning ? 'warn' : '';
        status.textContent = picked.warning ?? 'Ready to preview and save.';
      } catch (e) {
        status.className = 'warn';
        status.textContent = e instanceof Error ? e.message : 'Target unsupported for this action.';
        selector = '';
        selectorBox.textContent = 'Unavailable for selected element';
      }
    }
    updateLivePreview();
  }

  const modeButtons: Record<EditType, HTMLButtonElement> = {
    style: makeBtn(modeRow, 'Style', () => setMode('style')),
    hide: makeBtn(modeRow, 'Hide', () => setMode('hide')),
    remove: makeBtn(modeRow, 'Remove', () => setMode('remove')),
    'block-similar': makeBtn(modeRow, 'Block similar', () => setMode('block-similar')),
  };

  function makeBtn(
    parent: Element,
    text: string,
    fn: () => void | Promise<void>,
    primary = false,
  ): HTMLButtonElement {
    const b = document.createElement('button');
    if (primary) b.className = 'primary';
    b.textContent = text;
    b.addEventListener('click', () => {
      void Promise.resolve()
        .then(fn)
        .catch((e) => {
          status.className = 'warn';
          status.textContent = e instanceof Error ? e.message : 'Action failed.';
        });
    });
    parent.append(b);
    return b;
  }

  const saveBtn = makeBtn(
    actionsRow,
    'Save edit',
    async () => {
      if (!selected || !selector) throw new Error('Click a page element first.');
      const payload = actionType === 'style' ? collectStyle() : null;
      if (actionType === 'style' && !payload)
        throw new Error('Set at least one visual style value or custom declaration.');
      const saved = await ports.save({
        origin: location.origin,
        pathPattern: pathInput.value.trim() || '/*',
        type: actionType,
        selector,
        payload,
        enabled: true,
      });
      savedHistory.push(saved.id);
      engine.setPreview('');
      status.className = '';
      status.textContent = `Saved ${saved.type} rule for ${saved.selector}.`;
    },
    true,
  );
  saveBtn.disabled = true;

  makeBtn(actionsRow, 'Undo last', async () => {
    const last = savedHistory.pop();
    if (last) {
      engine.restoreRemoved(last);
      await ports.remove(last);
      status.textContent = 'Removed last saved edit and restored element.';
    } else {
      engine.undoAll();
      status.textContent = 'Restored local preview/DOM state for this view.';
    }
  });

  makeBtn(actionsRow, 'Undo all', () => {
    engine.undoAll();
    status.textContent = 'All PageForge edits reverted on this page until reload.';
  });

  makeBtn(actionsRow, 'Close', () => {
    dispose();
    onClose();
  });

  setMode('style');

  const showOutline = (el: Element): void => {
    const r = el.getBoundingClientRect();
    outline.hidden = false;
    outline.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px`;
  };

  const onMove = (e: MouseEvent): void => {
    if (!selected && e.target instanceof Element && !e.composedPath().includes(host))
      showOutline(e.target);
  };

  const onClick = (e: MouseEvent): void => {
    if (e.composedPath().includes(host) || !(e.target instanceof Element)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    selected = e.target;
    showOutline(selected);
    saveBtn.disabled = false;
    setMode(actionType);
  };

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dispose();
      onClose();
    }
  };

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    engine.setPreview('');
    host.remove();
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
  }

  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  return dispose;
}
