import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { clearAllEdits, deleteEdit, listEdits, saveEdit } from '../../src/editor/store';
import {
  buildCssForEdit,
  matchesPath,
  parseEditorExport,
  parsePageEdit,
  parseStylePayload,
  serializeEditorExport,
  validateEditorSelector,
} from '../../src/editor/validate';

describe('phase 5A page editor validation and IDB persistence', () => {
  it('validates paths, origins, selectors, and protects forms/main from hiding', () => {
    expect(matchesPath('/*', '/articles/2026')).toBe(true);
    expect(matchesPath('/articles/*', '/articles/2026')).toBe(true);
    expect(matchesPath('/articles/*', '/about')).toBe(false);
    expect(matchesPath('/exact', '/exact')).toBe(true);
    expect(matchesPath('/exact', '/exact/more')).toBe(false);

    expect(() => validateEditorSelector('body', 'style')).toThrow();
    expect(() => validateEditorSelector('form', 'hide')).toThrow();
    expect(() => validateEditorSelector('main', 'remove')).toThrow();
    expect(validateEditorSelector('article > p', 'style')).toBe('article > p');
    expect(() => parseStylePayload({ color: 'red; background: url(https://evil.test)' })).toThrow();

    const edit = parsePageEdit(
      {
        origin: 'https://news.example/some/path',
        pathPattern: '/news/*',
        type: 'style',
        selector: '.hero-card',
        payload: { fontSize: '20px', maxWidth: '720px' },
      },
      ['paypal.com'],
    );
    expect(edit.origin).toBe('https://news.example');
    expect(buildCssForEdit(edit)).toContain('font-size: 20px !important');
    expect(() =>
      parsePageEdit({ origin: 'https://paypal.com', type: 'hide', selector: '#x' }, ['paypal.com']),
    ).toThrow('never-touch');
  });

  it('imports bundles disabled by default and stores CRUD cleanly in IDB', async () => {
    await clearAllEdits();
    const edit = parsePageEdit({
      origin: 'https://example.org',
      pathPattern: '/*',
      type: 'hide',
      selector: '#promo',
      enabled: true,
    });
    await saveEdit(edit);
    expect((await listEdits()).map((e) => e.id)).toContain(edit.id);

    const exported = serializeEditorExport([edit]);
    const imported = parseEditorExport(exported);
    expect(imported[0]?.enabled).toBe(false);

    await deleteEdit(edit.id);
    expect(await listEdits()).toEqual([]);
  });
});
