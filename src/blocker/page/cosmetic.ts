import type { CosmeticRule } from '../types';
import { protectedElement } from './selector';
interface Prior {
  value: string;
  priority: string;
}
/** Only added/changed subtrees are revisited. No page text or form values are inspected. */
export class Cosmetics {
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private roots = new Map<Element, number>();
  private hidden = new Map<HTMLElement, Prior>();
  private scroll = new Map<HTMLElement, Prior>();
  private stopped = false;
  readonly stats = {
    passes: 0,
    queries: 0,
    hidden: 0,
    guarded: 0,
    capped: false,
    broken: [] as string[],
  };
  constructor(
    private rules: CosmeticRule[],
    private restoreScroll: boolean,
    private changed: () => void = () => undefined,
  ) {}
  configure(rules: CosmeticRule[], restoreScroll: boolean): void {
    this.stop();
    this.rules = rules;
    this.restoreScroll = restoreScroll;
  }
  start(): void {
    this.stop();
    this.stopped = false;
    this.observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'attributes' && record.target instanceof HTMLElement) {
          const target = record.target,
            prior = this.hidden.get(target);
          if (prior && !this.rules.some((r) => target.matches(r.selector))) {
            target.style.setProperty('display', prior.value, prior.priority);
            this.hidden.delete(target);
          }
          this.addRoot(target);
        }
        for (const node of record.addedNodes) if (node instanceof Element) this.addRoot(node);
      }
      this.schedule();
    });
    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'id', 'role', 'aria-label'],
    });
    this.addRoot(document.documentElement);
    this.schedule();
  }
  private addRoot(root: Element): void {
    if (root.closest('pageforge-blocker-ui')) return;
    if (this.roots.size >= 100) {
      this.stats.capped = true;
      return;
    }
    if (!this.roots.has(root)) this.roots.set(root, 0);
  }
  private schedule(): void {
    if (this.timer !== undefined || this.stopped || !this.roots.size) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.flush();
    }, 100);
  }
  private flush(): void {
    if (this.stopped) return;
    this.stats.passes++;
    const roots = [...this.roots];
    this.roots.clear();
    const began = performance.now();
    let work = 0;
    for (const [root, begin] of roots) {
      if (!root.isConnected) continue;
      for (let index = begin; index < this.rules.length; index++) {
        const rule = this.rules[index];
        if (!rule) continue;
        if (work++ >= 2000 || performance.now() - began > 16) {
          this.stats.capped = true;
          this.roots.set(root, index);
          break;
        }
        this.stats.queries++;
        const matches = [
          ...(root.matches(rule.selector) ? [root] : []),
          ...root.querySelectorAll(rule.selector),
        ];
        if (matches.length > 100) {
          this.stats.guarded += matches.length;
          continue;
        }
        for (const match of matches) this.hide(match);
      }
    }
    for (const element of this.hidden.keys()) if (!element.isConnected) this.hidden.delete(element);
    this.stats.hidden = this.hidden.size;
    this.changed();
    this.schedule();
  }
  hide(element: Element): boolean {
    if (!(element instanceof HTMLElement) || protectedElement(element)) {
      this.stats.guarded++;
      return false;
    }
    if (this.hidden.has(element)) return true;
    if (this.hidden.size >= 500) {
      this.stats.capped = true;
      return false;
    }
    const overlay =
      this.restoreScroll &&
      ['fixed', 'sticky'].includes(getComputedStyle(element).position) &&
      !document.querySelector('dialog[open], [role="dialog"] input');
    this.hidden.set(element, {
      value: element.style.getPropertyValue('display'),
      priority: element.style.getPropertyPriority('display'),
    });
    element.style.setProperty('display', 'none', 'important');
    if (overlay)
      for (const target of [document.documentElement, document.body]) {
        if (
          target &&
          ['hidden', 'clip'].includes(getComputedStyle(target).overflow) &&
          !this.scroll.has(target)
        ) {
          this.scroll.set(target, {
            value: target.style.getPropertyValue('overflow'),
            priority: target.style.getPropertyPriority('overflow'),
          });
          target.style.setProperty('overflow', 'auto', 'important');
        }
      }
    this.stats.hidden = this.hidden.size;
    return true;
  }
  diagnose(): typeof this.stats {
    this.stats.broken = this.rules
      .filter((r) => !document.querySelector(r.selector))
      .map((r) => r.selector)
      .slice(0, 30);
    return { ...this.stats };
  }
  stop(): void {
    this.stopped = true;
    this.observer?.disconnect();
    this.observer = null;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.roots.clear();
    for (const [element, prior] of this.hidden)
      if (
        element.style.getPropertyValue('display') === 'none' &&
        element.style.getPropertyPriority('display') === 'important'
      )
        element.style.setProperty('display', prior.value, prior.priority);
    for (const [element, prior] of this.scroll)
      if (
        element.style.getPropertyValue('overflow') === 'auto' &&
        element.style.getPropertyPriority('overflow') === 'important'
      )
        element.style.setProperty('overflow', prior.value, prior.priority);
    this.hidden.clear();
    this.scroll.clear();
    this.stats.hidden = 0;
    this.changed();
  }
}
