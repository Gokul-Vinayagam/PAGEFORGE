export interface FoundLink {
  url: string;
  size: number | null;
}
export function filterLinks(links: FoundLink[], extensions: string, pattern: string): FoundLink[] {
  if (links.length > 1000 || pattern.length > 256)
    throw new Error('Use at most 1000 links and a regex up to 256 characters.');
  const allowed = extensions
    .toLowerCase()
    .split(/[\s,]+/u)
    .map((e) => e.replace(/^\./u, ''))
    .filter(Boolean);
  const regex = pattern ? new RegExp(pattern, 'iu') : null;
  return links.filter((link) => {
    const path = new URL(link.url).pathname.toLowerCase(),
      ext = path.split('.').pop() ?? '';
    return (!allowed.length || allowed.includes(ext)) && (!regex || regex.test(link.url));
  });
}
