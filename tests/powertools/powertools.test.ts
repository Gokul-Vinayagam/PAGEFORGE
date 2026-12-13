import { describe, expect, it } from 'vitest';
import {
  cleanTrackingUrl,
  cleanUrlsInText,
  filterImagesByDimension,
  imagesToMarkdown,
  linksToMarkdown,
} from '../../src/powertools/clean-url';
import { buildPdfFromJpegs } from '../../src/powertools/pdf';
import { clampPlaybackRate } from '../../src/powertools/video';

describe('URL cleaner, Markdown formatter, and image filtering', () => {
  it('strips known tracking query parameters while keeping functional query params and hash', () => {
    const res = cleanTrackingUrl(
      'https://shop.example/item?id=99&utm_source=news&utm_custom=foo&fbclid=abc#reviews',
    );
    expect(res.cleaned).toBe('https://shop.example/item?id=99#reviews');
    expect(res.removed).toEqual(['utm_source', 'utm_custom', 'fbclid']);
  });

  it('cleans tracking parameters inside multi-line text blocks', () => {
    const out = cleanUrlsInText('Check https://a.test/p?gclid=1&v=2 and https://b.test/ok');
    expect(out.cleanedText).toBe('Check https://a.test/p?v=2 and https://b.test/ok');
    expect(out.count).toBe(1);
  });

  it('formats links and images as clean single-line Markdown and filters by resolution', () => {
    const links = linksToMarkdown([{ url: 'https://example.org/a', text: 'Read\n[Guide]' }]);
    expect(links).toBe('[Read Guide](https://example.org/a)');

    const imgs = [
      { url: 'https://example.org/icon.png', alt: 'Icon', width: 24, height: 24 },
      { url: 'https://example.org/hero.jpg', alt: 'Hero', width: 1200, height: 800 },
    ];
    const large = filterImagesByDimension(imgs, 400, 300);
    expect(large).toHaveLength(1);
    expect(imagesToMarkdown(large)).toBe('![Hero](https://example.org/hero.jpg)');
  });
});

describe('pure-TS PDF generator and video speed clamp', () => {
  it('generates a structurally valid multi-page %PDF-1.4 binary with xref offsets', () => {
    // Minimal synthetic JPEG-like bytes for structural PDF XObject verification.
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildPdfFromJpegs([
      { jpegBytes: fakeJpeg, width: 640, height: 480 },
      { jpegBytes: fakeJpeg, width: 800, height: 600 },
    ]);
    const text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/Type /Pages /Kids [3 0 R 6 0 R] /Count 2');
    expect(text).toContain('/Subtype /Image');
    expect(text).toContain('/Filter /DCTDecode');
    expect(text).toContain('\nxref\n0 9\n');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('clamps HTML5 playback speed between 0.1x and 16x', () => {
    expect(clampPlaybackRate(0.01)).toBe(0.1);
    expect(clampPlaybackRate(25)).toBe(16);
    expect(clampPlaybackRate(Number.NaN)).toBe(1);
    expect(clampPlaybackRate(1.75)).toBe(1.75);
  });
});
