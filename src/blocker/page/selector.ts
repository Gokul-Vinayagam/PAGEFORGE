import { validateSelector } from '../selectors';
const safe = (s: string): boolean =>
  /^[a-zA-Z_][a-zA-Z0-9_-]{1,60}$/u.test(s) && !/[a-f0-9]{8,}|\d{5,}/iu.test(s);
export function stableSelector(element: Element, similar = false): string {
  if (!similar && safe(element.id)) return validateSelector('#' + element.id);
  for (const name of ['data-testid', 'data-ad-slot', 'data-ad', 'aria-label', 'role']) {
    const value = element.getAttribute(name);
    if (value && /^[a-zA-Z0-9 _.-]{1,80}$/u.test(value)) {
      const selector = `${element.localName}[${name}="${value}"]`;
      try {
        return validateSelector(selector);
      } catch {
        /* Try the next stable identifier. */
      }
    }
  }
  const classes = [...element.classList].filter(safe).slice(0, 2);
  if (classes.length)
    return validateSelector(element.localName + classes.map((c) => '.' + c).join(''));
  throw new Error(
    'No safe stable selector. Hide once is available; choose a more specific container to save a rule.',
  );
}
export function protectedElement(element: Element): boolean {
  return (
    ['HTML', 'BODY', 'MAIN', 'FORM', 'INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(
      element.tagName,
    ) ||
    Boolean(
      element.closest(
        'form,main[data-essential],pageforge-blocker-ui,[role="main"],[contenteditable]:not([contenteditable="false"])',
      ),
    ) ||
    Boolean(
      element.querySelector(
        'main,[role="main"],input,textarea,select,form,[contenteditable]:not([contenteditable="false"])',
      ),
    )
  );
}
