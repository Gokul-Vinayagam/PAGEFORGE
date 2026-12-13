import { describe, expect, it } from 'vitest';
import { lintSyntax } from '../../src/userscripts/lint';
import {
  buildUserScriptRecord,
  parseCssSnippet,
  parseScriptsExport,
  parseUserScriptMeta,
} from '../../src/userscripts/meta';

describe('phase 5B userscripts metadata and Lezer syntax checks', () => {
  it('parses UserScript metadata and enforces explicit trust confirmation', () => {
    const code = `// ==UserScript==
// @name        Clean Reader
// @namespace   test
// @version     1.2.0
// @description Adjust typography
// @match       https://example.org/*
// @exclude     *login*
// @run-at      document-start
// @grant       none
// ==/UserScript==
document.documentElement.dataset.ready = '1';`;

    const meta = parseUserScriptMeta(code);
    expect(meta.name).toBe('Clean Reader');
    expect(meta.matches).toEqual(['https://example.org/*']);
    expect(meta.excludes).toEqual(['*login*']);
    expect(meta.runAt).toBe('document_start');

    expect(() => buildUserScriptRecord({ code, enabled: true, trusted: false })).toThrow('warning');
    const saved = buildUserScriptRecord({ code, enabled: true, trusted: true });
    expect(saved.enabled).toBe(true);
    expect(saved.trusted).toBe(true);
  });

  it('validates CSS snippets, syntax errors, and disables imported bundles', () => {
    expect(lintSyntax('javascript', 'const x = ;')).not.toEqual([]);
    expect(lintSyntax('javascript', 'const x = 1;')).toEqual([]);
    expect(lintSyntax('css', 'body { color #fff;')).not.toEqual([]);
    expect(lintSyntax('css', 'body { color: #203b32; }')).toEqual([]);

    expect(() =>
      parseCssSnippet({ name: 'bad', matchPattern: 'https://a.test/*', css: '<script>' }),
    ).toThrow();
    const snippet = parseCssSnippet({
      name: 'Readable',
      matchPattern: 'https://example.org/*',
      css: 'article { max-width: 72ch; }',
      enabled: true,
    });
    const imported = parseScriptsExport({
      version: 1,
      scripts: [
        {
          code: '// ==UserScript==\n// @name Test\n// @match https://example.org/*\n// ==/UserScript==\nconsole.log(1);',
        },
      ],
      styles: [snippet],
    });
    expect(imported.scripts[0]?.enabled).toBe(false);
    expect(imported.scripts[0]?.trusted).toBe(false);
    expect(imported.styles[0]?.enabled).toBe(false);
  });
});
