import { protectedElement } from '../blocker/page/selector';
import { validateEditorSelector } from './validate';
import type { EditType } from './types';

export interface SelectorCandidate {
  selector: string;
  matchCount: number;
  warning: string | null;
}

const safeToken = (s: string): boolean =>
  /^[a-zA-Z_][a-zA-Z0-9_-]{1,60}$/u.test(s) && !/[a-f0-9]{8,}|\d{5,}/iu.test(s);

function nthOfType(el: Element): number {
  let index = 1;
  let prev = el.previousElementSibling;
  while (prev) {
    if (prev.localName === el.localName) index++;
    prev = prev.previousElementSibling;
  }
  return index;
}

function structuralPath(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  while (
    current &&
    current.localName !== 'html' &&
    current.localName !== 'body' &&
    parts.length < 5
  ) {
    if (safeToken(current.id)) {
      parts.unshift(`#${current.id}`);
      break;
    }
    const classes = [...current.classList].filter(safeToken).slice(0, 2);
    const base = classes.length
      ? `${current.localName}${classes.map((c) => `.${c}`).join('')}`
      : `${current.localName}:nth-of-type(${nthOfType(current)})`;
    parts.unshift(base);
    current = current.parentElement;
  }
  return parts.join(' > ');
}

export function pickEditorSelector(
  element: Element,
  type: EditType,
  similar = false,
): SelectorCandidate {
  if (type !== 'style' && protectedElement(element))
    throw new Error('Root, main-content, and form elements are protected from hiding/removal.');
  if (['HTML', 'BODY'].includes(element.tagName) || element.localName.startsWith('pageforge-'))
    throw new Error('Cannot target document root or PageForge overlay controls.');

  const candidates: string[] = [];
  if (!similar && safeToken(element.id)) candidates.push(`#${element.id}`);
  for (const attr of ['data-testid', 'data-ad-slot', 'data-ad', 'aria-label', 'role']) {
    const val = element.getAttribute(attr);
    if (val && /^[a-zA-Z0-9 _.-]{1,80}$/u.test(val))
      candidates.push(`${element.localName}[${attr}="${val}"]`);
  }
  const classes = [...element.classList].filter(safeToken).slice(0, 2);
  if (classes.length)
    candidates.push(`${element.localName}${classes.map((c) => `.${c}`).join('')}`);
  if (!similar) candidates.push(structuralPath(element));

  for (const raw of candidates) {
    try {
      const selector = validateEditorSelector(raw, type);
      const matchCount = document.querySelectorAll(selector).length;
      if (matchCount >= 1) {
        const warning =
          matchCount > 20
            ? `Broad selector (${matchCount} elements matched). Prefer an ID or narrower target.`
            : matchCount > 1 && type !== 'block-similar'
              ? `Matches ${matchCount} elements on this page.`
              : null;
        return { selector, matchCount, warning };
      }
    } catch {
      /* Try the next candidate. */
    }
  }
  throw new Error('Could not build a safe CSS selector for this element.');
}
