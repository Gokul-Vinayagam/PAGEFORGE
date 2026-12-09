import { describe, expect, it } from 'vitest';
import { defaultSettings, parseDomains, parseSettings } from '../../src/shared/settings';

describe('settings validation', () => {
  it('creates independent defaults with financial exclusions', () => {
    const first = defaultSettings();
    first.neverTouch.length = 0;
    expect(defaultSettings().neverTouch).toContain('paypal.com');
  });
  it('normalizes, deduplicates and sorts bare domains', () => {
    expect(parseDomains('EXAMPLE.com.\nexample.com, bank.test')).toEqual([
      'bank.test',
      'example.com',
    ]);
  });
  it.each([
    'https://example.com',
    '*.example.com',
    'a..com',
    '-bad.com',
    'bad_.com',
    'bank.com/path',
    '.com',
    'a'.repeat(254),
  ])('rejects malformed domain %s', (value) => {
    expect(() => parseDomains(value)).toThrow('Invalid domain');
  });
  it('bounds the list and permits an explicitly empty one', () => {
    expect(() =>
      parseDomains(Array.from({ length: 501 }, (_, i) => `host${i}.test`).join('\n')),
    ).toThrow('500');
    expect(parseDomains('')).toEqual([]);
  });
  it.each([
    null,
    [],
    {},
    { ...defaultSettings(), version: 2 },
    { ...defaultSettings(), theme: 'blue' },
    { ...defaultSettings(), enabled: 'true' },
    { ...defaultSettings(), neverTouch: [123] },
  ])('rejects malformed persisted data %#', (value) => {
    expect(() => parseSettings(value)).toThrow();
  });
  it('round-trips valid settings without unrelated properties', () => {
    const settings = defaultSettings();
    expect(parseSettings({ ...settings, arbitrary: 'ignored' })).toEqual({
      ...settings,
      neverTouch: [...settings.neverTouch].sort(),
    });
  });
});
