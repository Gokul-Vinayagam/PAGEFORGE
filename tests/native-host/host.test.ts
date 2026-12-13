import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { encodeNativeMessage, handleNativeRequest } from '../../native-host/host.mjs';

describe('optional native messaging helper protocol and safety bounds', () => {
  it('encodes 32-bit little-endian length-prefixed native framing accurately', () => {
    const frame = encodeNativeMessage({ action: 'ping' });
    const declaredLen = frame.readUInt32LE(0);
    const json = JSON.parse(frame.subarray(4).toString('utf8')) as { action: string };
    expect(declaredLen).toBe(frame.byteLength - 4);
    expect(json.action).toBe('ping');
  });

  it('allows only allowlisted safe actions and computes local SHA-256 without shell execution', async () => {
    const ping = await handleNativeRequest({ action: 'ping' });
    expect(ping.ok).toBe(true);
    expect(ping.name).toBe('com.pageforge.helper');

    const caps = await handleNativeRequest({ action: 'capabilities' });
    expect(caps.arbitraryExec).toBe(false);

    const bad = await handleNativeRequest({ action: 'execShell', cmd: 'whoami' });
    expect(bad.ok).toBe(false);
    expect(String(bad.error)).toContain('allowlist');

    const dir = mkdtempSync(join(tmpdir(), 'pf-native-'));
    try {
      const target = join(dir, 'sample.bin');
      const payload = Buffer.from('pageforge-native-hash-check');
      writeFileSync(target, payload);
      const expected = createHash('sha256').update(payload).digest('hex');
      const hashed = await handleNativeRequest({ action: 'hashFile', path: target });
      expect(hashed.ok).toBe(true);
      expect(hashed.sha256).toBe(expected);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
