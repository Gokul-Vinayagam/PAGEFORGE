/** Deliberately small CSS grammar: no pseudo selectors, escapes, lists, styles or code. */
export function validateSelector(raw: string): string {
  const s = raw.trim();
  if (!s || s.length > 256 || /[{};\\,:*+~]/u.test(s))
    throw new Error('Unsupported or broad CSS selector.');
  const atom =
    '(?:[a-z][a-z0-9-]*)?(?:[.#][a-zA-Z_][a-zA-Z0-9_-]*|\\[(?:id|class|role|aria-label|data-[a-z0-9-]+)(?:="[a-zA-Z0-9 _.-]{1,80}")?\\])+';
  if (!new RegExp(`^${atom}(?:\\s*(?:>|\\s)\\s*${atom}){0,3}$`, 'u').test(s))
    throw new Error(
      'Use specific IDs, classes, roles or data attributes; at most four selector parts.',
    );
  if (
    /(?:^|[ >])(?:html|body|main|form|input|textarea|select|button)(?:[.#[])/iu.test(s) ||
    /\[(?:id|class|role|aria-label)\]/u.test(s)
  )
    throw new Error('Root, form, main-content and generic attribute selectors are protected.');
  return s;
}
