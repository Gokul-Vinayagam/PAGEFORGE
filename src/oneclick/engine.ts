import { protectedElement } from '../blocker/page/selector';
import type { CssSnippetRecord } from '../userscripts/types';
import { defaultOneClick, urlMatchesPattern } from './types';
import type { OneClickConfig } from './types';

interface HiddenTouch {
  el: HTMLElement;
  prevDisplay: string;
  prevPriority: string;
}

export class OneClickController {
  private styleTag: HTMLStyleElement | null = null;
  private userCssTag: HTMLStyleElement | null = null;
  private readerHost: HTMLElement | null = null;
  private hidden: HiddenTouch[] = [];
  private copyActive = false;
  private config: OneClickConfig = defaultOneClick();

  private readonly stopCopyBlock = (event: Event): void => {
    event.stopPropagation();
  };

  private ensureTag(current: HTMLStyleElement | null, attr: string): HTMLStyleElement {
    if (current?.isConnected) return current;
    const tag = document.createElement('style');
    tag.setAttribute(attr, '1');
    (document.head ?? document.documentElement).append(tag);
    return tag;
  }

  private restoreHidden(): void {
    for (const item of this.hidden) {
      item.el.style.setProperty('display', item.prevDisplay, item.prevPriority);
    }
    this.hidden = [];
  }

  private hideEl(el: HTMLElement): void {
    if (el.localName.startsWith('pageforge-') || protectedElement(el)) return;
    if (this.hidden.some((h) => h.el === el)) return;
    this.hidden.push({
      el,
      prevDisplay: el.style.getPropertyValue('display'),
      prevPriority: el.style.getPropertyPriority('display'),
    });
    el.style.setProperty('display', 'none', 'important');
  }

  private setCopyUnlock(enable: boolean): void {
    if (enable === this.copyActive) return;
    this.copyActive = enable;
    const events = ['copy', 'cut', 'contextmenu', 'selectstart'] as const;
    for (const ev of events) {
      if (enable) window.addEventListener(ev, this.stopCopyBlock, true);
      else window.removeEventListener(ev, this.stopCopyBlock, true);
    }
  }

  private toggleReader(open: boolean): void {
    if (!open) {
      this.readerHost?.remove();
      this.readerHost = null;
      return;
    }
    if (this.readerHost?.isConnected) return;
    const host = document.createElement('pageforge-reader');
    host.style.cssText =
      'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483646!important;background:rgba(17,27,24,0.88)!important;overflow:auto!important;padding:32px 16px!important';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      article { max-width: 72ch; margin: 0 auto; background: #f6f7f2; color: #203b32; border-radius: 14px; padding: 36px 40px; font: 18px/1.75 Georgia, serif; box-shadow: 0 20px 60px #0006; }
      header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #dce3d9; padding-bottom: 12px; font-family: system-ui, sans-serif; }
      h1 { font-size: 28px; line-height: 1.25; margin: 0 0 18px; }
      p { margin: 0 0 16px; }
      button { background: #203b32; color: #f5f7ee; border: 0; border-radius: 8px; padding: 8px 14px; font: 600 13px system-ui; cursor: pointer; }
    `;
    const article = document.createElement('article');
    article.setAttribute('aria-label', 'PageForge Reader View');
    const hdr = document.createElement('header');
    const label = document.createElement('small');
    label.textContent = `Reader View · ${location.hostname}`;
    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Close Reader';
    closeBtn.addEventListener('click', () => {
      this.config.reader = false;
      this.toggleReader(false);
    });
    hdr.append(label, closeBtn);
    const h1 = document.createElement('h1');
    h1.textContent =
      document.querySelector('h1')?.textContent?.trim() || document.title || 'Article';
    article.append(hdr, h1);

    const root = document.querySelector('article, main, [role="main"]') ?? document.body;
    const blocks = root ? [...root.querySelectorAll('h2, h3, p, blockquote, li')] : [];
    let count = 0;
    for (const block of blocks) {
      const txt = block.textContent?.trim() ?? '';
      if (txt.length < 24 || txt.length > 5000) continue;
      const p = document.createElement(
        block.localName === 'h2' || block.localName === 'h3' ? block.localName : 'p',
      );
      p.textContent = txt;
      article.append(p);
      if (++count >= 250) break;
    }
    if (count === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'No structured article paragraphs were detected on this page.';
      article.append(empty);
    }
    shadow.append(style, article);
    document.documentElement.append(host);
    this.readerHost = host;
  }

  private expandSafeButtons(): void {
    const candidates = document.querySelectorAll('button, [role="button"]');
    let clicked = 0;
    for (const el of candidates) {
      if (clicked >= 25) break;
      if (!(el instanceof HTMLElement) || el.dataset.pfExpanded) continue;
      if (el.closest('form, pageforge-reader, pageforge-editor-ui, pageforge-blocker-ui')) continue;
      const label = (el.textContent ?? '').trim();
      if (/^(?:read|show|load|view|expand)\s+(?:more|all|comments|replies)\b/iu.test(label)) {
        el.dataset.pfExpanded = '1';
        el.click();
        clicked++;
      }
    }
  }

  apply(next: OneClickConfig, snippets: CssSnippetRecord[] = []): void {
    this.config = next;
    this.restoreHidden();

    const rules: string[] = [];
    if (next.darkMode) {
      rules.push(
        `html { filter: invert(0.92) hue-rotate(180deg) brightness(${next.darkBrightness}%) contrast(${next.darkContrast}%) sepia(${next.darkSepia}%) !important; background: #fff !important; }`,
        'html img, html video, html picture, html canvas, html svg { filter: invert(1) hue-rotate(180deg) !important; }',
      );
    }
    if (next.biggerText !== 100) {
      rules.push(`html { font-size: ${next.biggerText}% !important; }`);
    }
    if (next.hideSidebar) {
      rules.push('aside, [role="complementary"], .sidebar, #sidebar { display: none !important; }');
    }
    if (next.enableCopy) {
      rules.push('* { user-select: text !important; -webkit-user-select: text !important; }');
    }
    if (next.pageWidth > 0) {
      rules.push(
        `main, article, [role="main"] { max-width: ${next.pageWidth}px !important; margin-inline: auto !important; }`,
      );
    }

    if (rules.length) {
      this.styleTag = this.ensureTag(this.styleTag, 'data-pageforge-oneclick');
      this.styleTag.textContent = rules.join('\n');
    } else {
      this.styleTag?.remove();
      this.styleTag = null;
    }

    const cssBlocks = snippets
      .filter((s) => s.enabled && urlMatchesPattern(s.matchPattern, location.href))
      .map((s) => s.css)
      .filter(Boolean);
    if (cssBlocks.length) {
      this.userCssTag = this.ensureTag(this.userCssTag, 'data-pageforge-usercss');
      this.userCssTag.textContent = cssBlocks.join('\n\n');
    } else {
      this.userCssTag?.remove();
      this.userCssTag = null;
    }

    if (next.hideSticky || next.hideOverlays) {
      const nodes = document.querySelectorAll('header, div, section, aside, nav');
      let scanned = 0;
      for (const el of nodes) {
        if (++scanned > 1500) break;
        if (!(el instanceof HTMLElement)) continue;
        const cs = getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
        if (next.hideSticky && el.getBoundingClientRect().height <= 180) this.hideEl(el);
        if (
          next.hideOverlays &&
          Number(cs.zIndex || '0') >= 100 &&
          !el.matches('[role="dialog"][aria-modal="true"]') &&
          /(?:promo|newsletter|subscribe|banner|overlay|cookie|consent|popup)/iu.test(
            `${el.id} ${el.className}`,
          )
        )
          this.hideEl(el);
      }
    }

    this.setCopyUnlock(next.enableCopy);
    this.toggleReader(next.reader);
    if (next.expandAll) this.expandSafeButtons();
  }

  current(): OneClickConfig {
    return { ...this.config };
  }

  dispose(): void {
    this.setCopyUnlock(false);
    this.toggleReader(false);
    this.restoreHidden();
    this.styleTag?.remove();
    this.styleTag = null;
    this.userCssTag?.remove();
    this.userCssTag = null;
  }
}
