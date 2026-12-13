import { describe, expect, it } from 'vitest';
import { parseOneClick, urlMatchesPattern } from '../../src/oneclick/types';

describe('phase 5B one-click utilities', () => {
  it('clamps brightness/contrast/text values safely', () => {
    const cfg = parseOneClick({
      darkMode: true,
      darkBrightness: 500,
      darkContrast: 10,
      biggerText: 999,
      pageWidth: -20,
    });
    expect(cfg.darkBrightness).toBe(150);
    expect(cfg.darkContrast).toBe(50);
    expect(cfg.biggerText).toBe(220);
    expect(cfg.pageWidth).toBe(0);
  });

  it('matches extension match patterns cleanly without backtracking', () => {
    expect(
      urlMatchesPattern('https://*.example.org/docs/*', 'https://sub.example.org/docs/a'),
    ).toBe(true);
    expect(urlMatchesPattern('https://example.org/*', 'http://example.org/a')).toBe(false);
    expect(urlMatchesPattern('*://*/*', 'https://anything.test/path')).toBe(true);
  });
});
