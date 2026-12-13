import { protectedElement } from '../../blocker/page/selector';
import type { PageEdit } from '../types';
import { buildCssForEdit, matchesPath } from '../validate';

interface RemovedSnapshot {
  editId: string;
  element: Element;
  parent: Node;
  nextSibling: Node | null;
}

export class PageEditorEngine {
  private edits: PageEdit[] = [];
  private styleTag: HTMLStyleElement | null = null;
  private previewCss = '';
  private removed: RemovedSnapshot[] = [];
  private observer: MutationObserver | null = null;
  private debounce: ReturnType<typeof setTimeout> | undefined;
  private navTimer: ReturnType<typeof setInterval> | undefined;
  private href = location.href;
  private suppressed = false;
  private disposed = false;

  constructor(private onBrokenReport?: (brokenIds: string[]) => void) {}

  private ensureStyleTag(): HTMLStyleElement {
    if (!this.styleTag || !this.styleTag.isConnected) {
      this.styleTag = document.createElement('style');
      this.styleTag.setAttribute('data-pageforge-editor', '1');
      (document.head ?? document.documentElement).append(this.styleTag);
    }
    return this.styleTag;
  }

  setPreview(css: string): void {
    this.previewCss = css;
    this.renderStyles();
  }

  private renderStyles(): void {
    const active = this.suppressed
      ? []
      : this.edits.filter((e) => e.enabled && matchesPath(e.pathPattern, location.pathname));
    const cssParts = active
      .filter((e) => e.type !== 'remove')
      .map(buildCssForEdit)
      .filter(Boolean);
    if (this.previewCss) cssParts.push(this.previewCss);
    const text = cssParts.join('\n');
    if (text) {
      this.ensureStyleTag().textContent = text;
    } else if (this.styleTag) {
      this.styleTag.textContent = '';
    }
  }

  private applyRemovals(): string[] {
    const broken: string[] = [];
    if (this.suppressed) return broken;
    const active = this.edits.filter(
      (e) => e.enabled && matchesPath(e.pathPattern, location.pathname),
    );
    for (const edit of active) {
      let count: number;
      try {
        const nodes = document.querySelectorAll(edit.selector);
        count = nodes.length;
        if (edit.type === 'remove') {
          for (const el of nodes) {
            if (protectedElement(el) || el.localName.startsWith('pageforge-')) continue;
            if (this.removed.length < 200 && el.parentNode) {
              this.removed.push({
                editId: edit.id,
                element: el,
                parent: el.parentNode,
                nextSibling: el.nextSibling,
              });
            }
            el.remove();
          }
        }
      } catch {
        count = 0;
      }
      const hasRemoved = this.removed.some((r) => r.editId === edit.id);
      if (count === 0 && !hasRemoved) broken.push(edit.id);
    }
    return broken;
  }

  configure(edits: PageEdit[]): string[] {
    this.edits = edits;
    this.suppressed = false;
    this.renderStyles();
    const broken = this.applyRemovals();
    this.onBrokenReport?.(broken);
    this.startWatching();
    return broken;
  }

  private startWatching(): void {
    if (this.disposed) return;
    if (!this.observer && document.documentElement) {
      this.observer = new MutationObserver(() => {
        if (this.suppressed || this.disposed) return;
        clearTimeout(this.debounce);
        this.debounce = setTimeout(() => {
          this.renderStyles();
          const broken = this.applyRemovals();
          this.onBrokenReport?.(broken);
        }, 100);
      });
      this.observer.observe(document.documentElement, { childList: true, subtree: true });
    }
    clearInterval(this.navTimer);
    this.navTimer = setInterval(() => {
      if (location.href !== this.href) {
        this.href = location.href;
        this.suppressed = false;
        this.renderStyles();
        const broken = this.applyRemovals();
        this.onBrokenReport?.(broken);
      }
    }, 1000);
  }

  restoreRemoved(filterEditId?: string): number {
    let restored = 0;
    const remaining: RemovedSnapshot[] = [];
    for (let i = this.removed.length - 1; i >= 0; i--) {
      const snap = this.removed[i];
      if (!snap) continue;
      if (filterEditId && snap.editId !== filterEditId) {
        remaining.unshift(snap);
        continue;
      }
      if (!snap.element.isConnected && snap.parent.isConnected) {
        const ref =
          snap.nextSibling && snap.nextSibling.parentNode === snap.parent ? snap.nextSibling : null;
        snap.parent.insertBefore(snap.element, ref);
        restored++;
      }
    }
    this.removed = remaining;
    return restored;
  }

  undoAll(): void {
    this.suppressed = true;
    this.previewCss = '';
    this.styleTag?.remove();
    this.styleTag = null;
    this.restoreRemoved();
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.debounce);
    clearInterval(this.navTimer);
    this.observer?.disconnect();
    this.observer = null;
    this.undoAll();
  }
}
