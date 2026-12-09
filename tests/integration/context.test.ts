import { expect, it } from 'vitest';
import { contextUrl } from '../../src/integration/context';
it('selects links or media but checks the page and target never-touch policy', () => {
  expect(contextUrl({ linkUrl: 'https://files.test/a.zip' }, 'https://page.test', [])).toBe(
    'https://files.test/a.zip',
  );
  expect(contextUrl({ srcUrl: 'https://files.test/a.jpg' }, 'https://page.test', [])).toBe(
    'https://files.test/a.jpg',
  );
  expect(() =>
    contextUrl({ linkUrl: 'https://files.test/a' }, 'https://bank.test', ['bank.test']),
  ).toThrow();
  expect(() =>
    contextUrl({ linkUrl: 'https://bank.test/a' }, 'https://page.test', ['bank.test']),
  ).toThrow();
  expect(() =>
    contextUrl({ srcUrl: 'blob:https://page.test/id' }, 'https://page.test', []),
  ).toThrow();
});
