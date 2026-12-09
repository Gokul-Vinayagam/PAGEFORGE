import { expect, it } from 'vitest';
import { filterLinks } from '../../src/integration/links';
it('filters by extension and regex without fetching sizes', () => {
  const links = [
    { url: 'https://files.test/a.JPG', size: 123 },
    { url: 'https://files.test/b.zip', size: null },
  ];
  expect(filterLinks(links, 'jpg', '/a')).toEqual([links[0]]);
  expect(filterLinks(links, '', '')).toEqual(links);
  expect(() => filterLinks(links, '', '[')).toThrow();
});
