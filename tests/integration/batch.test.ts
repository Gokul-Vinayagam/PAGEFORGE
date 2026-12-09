import { expect, it } from 'vitest';
import { expandBatch } from '../../src/integration/batch';
it('previews exactly 50 zero-padded URLs and deduplicates pasted lists', () => {
  const urls = expandBatch('https://files.test/file[001-050].jpg');
  expect(urls).toHaveLength(50);
  expect(urls[0]).toBe('https://files.test/file001.jpg');
  expect(urls[49]).toBe('https://files.test/file050.jpg');
  expect(expandBatch('https://files.test/a\nhttps://files.test/a')).toHaveLength(1);
});
it('rejects excessive, reversed, multidimensional or unsafe inputs before expansion', () => {
  for (const input of [
    'https://files.test/[1-999999]',
    'https://files.test/[50-1]',
    'https://files.test/[1-5][1-5]',
    'javascript:alert(1)',
    'https://user:secret@files.test/a',
  ])
    expect(() => expandBatch(input)).toThrow();
  expect(() => expandBatch('https://files.test/[1-200]\nhttps://files.test/another')).toThrow();
});
