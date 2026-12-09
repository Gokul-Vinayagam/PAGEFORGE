import { describe, expect, it } from 'vitest';
import { planSegments, probe, canResume } from '../../src/downloads/planner';
import type { Fetcher } from '../../src/downloads/http';
const source = { size: 10, ranges: true, etag: '"a"', lastModified: null, validator: '"a"' };
function fake(status: number, headers: Record<string, string>): Fetcher {
  return async (_url, init) =>
    init.method === 'HEAD'
      ? new Response(null, { status: 405 })
      : new Response(null, { status, headers });
}
describe('segment planning and probes', () => {
  it('covers each byte exactly once for 1–16 connections, including tiny files', () => {
    for (const size of [0, 1, 3, 17, 1024, 500 * 1024 * 1024])
      for (let n = 1; n <= 16; n++) {
        const segments = planSegments(size, n, true);
        expect(segments.length).toBeLessThanOrEqual(n);
        expect(segments.reduce((total, s) => total + (s.end ?? 0) - s.start + 1, 0)).toBe(size);
        segments.forEach((s, i) =>
          expect(s.start).toBe(i === 0 ? 0 : (segments[i - 1]?.end ?? -1) + 1),
        );
      }
  });
  it('uses one stream for unknown sizes and ignored ranges', () => {
    expect(planSegments(null, 16, false)).toEqual([
      { index: 0, start: 0, end: null, received: 0, retries: 0 },
    ]);
    expect(planSegments(50, 16, false)).toHaveLength(1);
    expect(() => planSegments(10, 17, true)).toThrow();
  });
  it('accepts 206 even when HEAD is unsupported and Content-Length is missing', async () => {
    expect(
      await probe(
        'https://test/file',
        new AbortController().signal,
        fake(206, { 'Content-Range': 'bytes 0-0/10', ETag: '"a"' }),
      ),
    ).toEqual(source);
  });
  it.each([200, 416])('falls back when the probe returns %s', async (status) => {
    expect(
      await probe(
        'https://test/file',
        new AbortController().signal,
        fake(status, { 'Content-Length': '10', 'Content-Range': 'bytes */10' }),
      ),
    ).toMatchObject({ size: 10, ranges: false });
  });
  it('handles unknown length and empty 416 without inventing a length', async () => {
    expect(
      await probe('https://test/file', new AbortController().signal, fake(200, {})),
    ).toMatchObject({ size: null, ranges: false });
    expect(
      await probe(
        'https://test/file',
        new AbortController().signal,
        fake(416, { 'Content-Range': 'bytes */0' }),
      ),
    ).toMatchObject({ size: 0 });
  });
  it('rejects malformed range metadata and avoids compressed range offsets', async () => {
    await expect(
      probe(
        'https://test/file',
        new AbortController().signal,
        fake(206, { 'Content-Range': 'bytes 1-2/10' }),
      ),
    ).rejects.toThrow('Content-Range');
    expect(
      await probe(
        'https://test/file',
        new AbortController().signal,
        fake(206, { 'Content-Range': 'bytes 0-0/10', 'Content-Encoding': 'gzip' }),
      ),
    ).toMatchObject({ size: null, ranges: false });
  });
  it('never resumes changed, missing-validator or non-range representations', () => {
    expect(canResume(source, source)).toBe(true);
    expect(canResume(source, { ...source, etag: '"b"', validator: '"b"' })).toBe(false);
    expect(canResume(source, { ...source, size: 11 })).toBe(false);
    expect(canResume({ ...source, validator: null }, { ...source, validator: null })).toBe(false);
    expect(canResume(source, { ...source, ranges: false })).toBe(false);
  });
});
