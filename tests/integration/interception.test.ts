import { expect, it } from 'vitest';
import { candidateInput, handoffDecision } from '../../src/integration/interception';
import { integrationDefaults } from '../../src/integration/settings';
const item = {
  id: 1,
  url: 'https://files.test/redirect',
  finalUrl: 'https://files.test/a.zip',
  filename: '/tmp/server-name.zip',
  totalBytes: 2097152,
  mime: 'application/zip',
  state: 'in_progress',
  danger: 'safe',
  paused: false,
  incognito: false,
  referrer: '',
} as chrome.downloads.DownloadItem;
it('defaults off and uses final URL and server basename when enabled', () => {
  const settings = integrationDefaults();
  expect(candidateInput(item, settings, [])).toBeNull();
  settings.interception = true;
  expect(candidateInput(item, settings, [])).toMatchObject({
    url: item.finalUrl,
    filename: 'server-name.zip',
    sessionOnly: true,
  });
});
it('keeps uncertain, untrusted and excluded downloads browser-owned', () => {
  const settings = { ...integrationDefaults(), interception: true };
  for (const change of [
    { finalUrl: item.finalUrl + '?token=secret' },
    { totalBytes: -1 },
    { mime: 'text/html' },
    { byExtensionId: 'self' },
    { incognito: true },
    { danger: 'uncommon' },
    { paused: true },
    { filename: 'a.exe' },
  ])
    expect(
      candidateInput({ ...item, ...change } as chrome.downloads.DownloadItem, settings, []),
    ).toBeNull();
  expect(candidateInput(item, settings, ['files.test'])).toBeNull();
  expect(candidateInput(item, { ...settings, domains: ['other.test'] }, [])).toBeNull();
});
it('never cancels original merely because probing or data transfer started', () => {
  for (const status of ['probing', 'downloading', 'verifying'])
    expect(handoffDecision(item, { status, received: 100, sha256: null }, true)).toBe('wait');
  expect(handoffDecision(item, { status: 'failed', received: 100, sha256: null }, true)).toBe(
    'keep-browser',
  );
  expect(
    handoffDecision(
      item,
      { status: 'completed', received: item.totalBytes, sha256: 'digest' },
      true,
    ),
  ).toBe('cancel-browser');
  expect(
    handoffDecision(
      { ...item, state: 'complete' },
      { status: 'completed', received: item.totalBytes, sha256: 'digest' },
      true,
    ),
  ).toBe('keep-browser');
  expect(handoffDecision(item, { status: 'completed', received: 2, sha256: 'digest' }, true)).toBe(
    'keep-browser',
  );
});

it('does not start or cancel anything without a host grant and persists before starting', async () => {
  const { Handoffs } = await import('../../src/integration/handoffs');
  const events: string[] = [];
  let granted = false;
  const records: { browserId: number; jobId: string }[] = [];
  const handoffs = new Handoffs({
    load: async () => records,
    save: async () => {
      events.push('persist');
    },
    replayable: () => true,
    settings: async () => ({ ...integrationDefaults(), interception: true }),
    exclusions: async () => [],
    granted: async () => granted,
    stage: async () => {
      events.push('stage');
      return 'job';
    },
    start: async () => {
      events.push('start');
    },
    discard: async () => {
      events.push('discard');
    },
    jobs: async () => [],
    browser: async () => item,
    cancelOriginal: async () => {
      events.push('cancel-original');
    },
  });
  await handoffs.consider(item);
  expect(events).toEqual([]);
  granted = true;
  await Promise.all([handoffs.consider(item), handoffs.consider(item)]);
  expect(events).toEqual(['stage', 'persist', 'start']);
});

it('requires recent unambiguous GET evidence without collecting original request headers', async () => {
  const { ReplayEvidence } = await import('../../src/integration/replay-evidence');
  const evidence = new ReplayEvidence();
  const url = 'https://files.test/a';
  expect(evidence.canReplay(url, 100)).toBe(false);
  evidence.observe(url, 'GET', 100);
  expect(evidence.canReplay(url, 101)).toBe(true);
  evidence.observe(url, 'POST', 102);
  expect(evidence.canReplay(url, 103)).toBe(false);
  evidence.observe(url, 'GET', 104);
  expect(evidence.canReplay(url, 105)).toBe(false);
  expect(evidence.canReplay(url, 70000)).toBe(false);
});

it('controller cancels only after complete staging, and retains originals on candidate failure or a browser win', async () => {
  const { Handoffs } = await import('../../src/integration/handoffs');
  const original = { ...item };
  let status = 'downloading';
  const calls: string[] = [];
  let records = [{ browserId: item.id, jobId: 'job' }];
  const handoffs = new Handoffs({
    load: async () => records,
    save: async (value) => {
      records = value;
    },
    settings: async () => ({ ...integrationDefaults(), interception: true }),
    exclusions: async () => [],
    granted: async () => true,
    replayable: () => true,
    stage: async () => 'job',
    start: async () => undefined,
    discard: async () => {
      calls.push('discard');
    },
    jobs: async () => [
      {
        id: 'job',
        status,
        received: item.totalBytes,
        sha256: status === 'completed' ? 'digest' : null,
      } as import('../../src/downloads/types').JobView,
    ],
    browser: async () => original,
    cancelOriginal: async () => {
      calls.push('cancel-original');
    },
  });
  await handoffs.reconcile();
  expect(calls).toEqual([]);
  expect(records).toHaveLength(1);
  status = 'failed';
  await handoffs.reconcile();
  expect(calls).toEqual(['discard']);
  expect(records).toHaveLength(0);
  calls.length = 0;
  records = [{ browserId: item.id, jobId: 'job' }];
  status = 'completed';
  await handoffs.reconcile();
  expect(calls).toEqual(['cancel-original']);
  calls.length = 0;
  records = [{ browserId: item.id, jobId: 'job' }];
  original.state = 'complete';
  await handoffs.reconcile();
  expect(calls).toEqual(['discard']);
});
