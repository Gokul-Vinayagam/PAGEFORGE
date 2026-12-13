import type { ExtractedImage, ExtractedLink } from './types';

export const TRACKING_QUERY_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_name',
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'yclid',
  'wickedid',
  '_hsenc',
  '_hsmi',
  'ref_src',
  'spm',
] as const;

const TRACKING_SET = new Set<string>(TRACKING_QUERY_PARAMS);

export function cleanTrackingUrl(raw: string): { cleaned: string; removed: string[] } {
  const url = new URL(raw.trim());
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new Error('Only http:// and https:// URLs can be cleaned.');
  const removed: string[] = [];
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_SET.has(lower)) {
      removed.push(key);
      url.searchParams.delete(key);
    }
  }
  return { cleaned: url.href, removed: [...new Set(removed)] };
}

export function cleanUrlsInText(input: string): { cleanedText: string; count: number } {
  let count = 0;
  const cleanedText = input.replace(/https?:\/\/[^\s<>"'`]+/giu, (match) => {
    try {
      const res = cleanTrackingUrl(match);
      if (res.removed.length > 0) count++;
      return res.cleaned;
    } catch {
      return match;
    }
  });
  return { cleanedText, count };
}

export function linksToMarkdown(links: ExtractedLink[]): string {
  return links
    .map((l) => `[${(l.text || l.url).replace(/[\r\n[\]]+/gu, ' ').trim()}](${l.url})`)
    .join('\n');
}

export function imagesToMarkdown(images: ExtractedImage[]): string {
  return images
    .map((img) => `![${img.alt.replace(/[\r\n[\]]+/gu, ' ').trim()}](${img.url})`)
    .join('\n');
}

export function filterImagesByDimension(
  images: ExtractedImage[],
  minWidth: number,
  minHeight: number,
): ExtractedImage[] {
  const w = Math.max(0, Math.floor(minWidth));
  const h = Math.max(0, Math.floor(minHeight));
  return images.filter((img) => img.width >= w && img.height >= h);
}
