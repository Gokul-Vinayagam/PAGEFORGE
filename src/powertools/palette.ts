export interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  action: () => void;
}

const HOST_ID = 'pageforge-command-palette-host';

export function closePagePalette(): void {
  document.getElementById(HOST_ID)?.remove();
}

export function openPagePalette(items: PaletteItem[]): void {
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    existing.remove();
    return;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .backdrop {
      position: fixed; inset: 0; background: rgba(10, 12, 18, 0.56);
      display: flex; align-items: flex-start; justify-content: center; padding-top: 12vh;
      font-family: system-ui, -apple-system, Segoe UI, sans-serif;
    }
    .panel {
      width: min(560px, 92vw); background: #141720; color: #f3f5fa;
      border: 1px solid #2e3446; border-radius: 14px; box-shadow: 0 24px 64px rgba(0,0,0,.55);
      overflow: hidden;
    }
    .search {
      width: 100%; box-sizing: border-box; padding: 14px 16px; border: 0;
      border-bottom: 1px solid #262b3b; background: transparent; color: inherit;
      font-size: 15px; outline: none;
    }
    .list { max-height: 55vh; overflow-y: auto; padding: 6px; margin: 0; list-style: none; }
    .item {
      width: 100%; text-align: left; display: flex; justify-content: space-between;
      align-items: center; gap: 12px; padding: 10px 12px; border: 0; border-radius: 8px;
      background: transparent; color: inherit; cursor: pointer; font-size: 14px;
    }
    .item[aria-selected="true"], .item:hover { background: #26314a; }
    .hint { font-size: 12px; opacity: .7; }
    .empty { padding: 16px; font-size: 13px; opacity: .7; text-align: center; }
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'PageForge Command Palette');

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'search';
  input.placeholder = 'Search PageForge actions and pages…';
  input.setAttribute('aria-label', 'Filter commands');

  const list = document.createElement('ul');
  list.className = 'list';
  list.setAttribute('role', 'listbox');

  let filtered = items;
  let activeIndex = 0;

  const render = (): void => {
    list.textContent = '';
    if (!filtered.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'No matching commands.';
      list.appendChild(empty);
      return;
    }
    if (activeIndex >= filtered.length) activeIndex = 0;
    filtered.forEach((item, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === activeIndex));
      const label = document.createElement('span');
      label.textContent = item.label;
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = item.hint;
      btn.append(label, hint);
      btn.onclick = () => {
        closePagePalette();
        item.action();
      };
      li.appendChild(btn);
      list.appendChild(li);
    });
  };

  input.oninput = () => {
    const q = input.value.trim().toLowerCase();
    filtered = q ? items.filter((i) => `${i.label} ${i.hint}`.toLowerCase().includes(q)) : items;
    activeIndex = 0;
    render();
  };

  input.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePagePalette();
    } else if (e.key === 'ArrowDown' && filtered.length) {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % filtered.length;
      render();
    } else if (e.key === 'ArrowUp' && filtered.length) {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
      render();
    } else if (e.key === 'Enter') {
      const picked = filtered[activeIndex];
      if (!picked) return;
      e.preventDefault();
      closePagePalette();
      picked.action();
    }
  };

  backdrop.onclick = (e) => {
    if (e.target === backdrop) closePagePalette();
  };

  panel.append(input, list);
  backdrop.appendChild(panel);
  shadow.append(style, backdrop);
  (document.body ?? document.documentElement).appendChild(host);
  render();
  input.focus();
}
