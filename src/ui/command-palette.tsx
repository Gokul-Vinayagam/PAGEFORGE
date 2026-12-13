import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  href: string;
}

const ACTIONS: PaletteAction[] = [
  {
    id: 'downloads',
    label: 'Downloads Manager',
    hint: 'Queue, OPFS segments & integrity',
    href: 'downloads.html',
  },
  {
    id: 'media',
    label: 'Media & Streams',
    hint: 'HLS/DASH inspector & FFmpeg WASM',
    href: 'media.html',
  },
  {
    id: 'tools',
    label: 'Power Tools & Site Modules',
    hint: 'Video, screenshots, tabs, URL cleaner',
    href: 'tools.html',
  },
  {
    id: 'editor',
    label: 'Page Editor',
    hint: 'Visual CSS tweaks & element picker',
    href: 'editor.html',
  },
  {
    id: 'scripts',
    label: 'Scripts & CSS',
    hint: 'CodeMirror & isolated USER_SCRIPT',
    href: 'scripts.html',
  },
  {
    id: 'blocker',
    label: 'Content Blocker',
    hint: 'DNR lists & Element Zapper',
    href: 'blocker.html',
  },
  {
    id: 'options',
    label: 'Settings & Site Policy',
    hint: 'Never-touch domains & defaults',
    href: 'options.html',
  },
];

export function CommandPalette(): ReactNode {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery('');
        setActiveIndex(0);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onRuntimeMessage = (msg: unknown): void => {
      const m = msg as { target?: string; type?: string } | null;
      if (m?.target === 'pageforge-palette' && m.type === 'toggle') {
        setOpen((prev) => !prev);
        setQuery('');
        setActiveIndex(0);
      }
    };
    const onCustomToggle = (): void => {
      setOpen((prev) => !prev);
      setQuery('');
      setActiveIndex(0);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pageforge:toggle-palette', onCustomToggle);
    if (typeof chrome !== 'undefined') chrome.runtime?.onMessage?.addListener(onRuntimeMessage);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pageforge:toggle-palette', onCustomToggle);
      if (typeof chrome !== 'undefined')
        chrome.runtime?.onMessage?.removeListener(onRuntimeMessage);
    };
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? ACTIONS.filter((a) => `${a.label} ${a.hint}`.toLowerCase().includes(q))
    : ACTIONS;
  const safeIdx = filtered.length ? Math.min(activeIndex, filtered.length - 1) : 0;

  return (
    <div
      className="palette-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        className="palette-modal"
        role="dialog"
        aria-modal="true"
        aria-label="PageForge Command Palette"
      >
        <input
          type="search"
          className="palette-input"
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && filtered.length) {
              e.preventDefault();
              setActiveIndex((safeIdx + 1) % filtered.length);
            } else if (e.key === 'ArrowUp' && filtered.length) {
              e.preventDefault();
              setActiveIndex((safeIdx - 1 + filtered.length) % filtered.length);
            } else if (e.key === 'Enter' && filtered[safeIdx]) {
              e.preventDefault();
              location.href = filtered[safeIdx].href;
              setOpen(false);
            }
          }}
          placeholder="Jump to PageForge workspace… (Esc to close)"
          aria-label="Search commands"
        />
        <ul className="palette-list" role="listbox">
          {filtered.length ? (
            filtered.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={idx === safeIdx}
                  className={idx === safeIdx ? 'palette-item active' : 'palette-item'}
                  onClick={() => {
                    location.href = item.href;
                    setOpen(false);
                  }}
                >
                  <span>{item.label}</span>
                  <small>{item.hint}</small>
                </button>
              </li>
            ))
          ) : (
            <li className="meta">No matching PageForge pages.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
