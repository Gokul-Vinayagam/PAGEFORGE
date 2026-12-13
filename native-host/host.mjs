import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const MAX_MESSAGE_BYTES = 1024 * 1024;
const ALLOWED_ACTIONS = new Set(['ping', 'capabilities', 'hashFile']);

export function encodeNativeMessage(payload) {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  if (json.byteLength > MAX_MESSAGE_BYTES)
    throw new Error('Native message exceeds 1 MiB protocol limit.');
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32LE(json.byteLength, 0);
  return Buffer.concat([header, json]);
}

export async function handleNativeRequest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return { ok: false, error: 'Malformed native request payload.' };
  const req = raw;
  const action = String(req.action ?? '');
  if (!ALLOWED_ACTIONS.has(action))
    return { ok: false, error: `Action "${action}" is not in the PageForge helper allowlist.` };

  if (action === 'ping') {
    return {
      ok: true,
      name: 'com.pageforge.helper',
      version: '0.4.0',
      nodeVersion: process.version,
    };
  }

  if (action === 'capabilities') {
    return {
      ok: true,
      actions: [...ALLOWED_ACTIONS],
      maxMessageBytes: MAX_MESSAGE_BYTES,
      arbitraryExec: false,
    };
  }

  if (action === 'hashFile') {
    const filePath = String(req.path ?? '');
    if (!filePath) return { ok: false, error: 'Missing file path.' };
    const abs = resolve(filePath);
    const bytes = await readFile(abs);
    if (bytes.byteLength > 64 * 1024 * 1024)
      return { ok: false, error: 'File exceeds 64 MiB helper hash ceiling.' };
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    return { ok: true, path: abs, bytes: bytes.byteLength, sha256 };
  }

  return { ok: false, error: 'Unhandled action.' };
}

function runStdioLoop() {
  let buffer = Buffer.alloc(0);
  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.byteLength >= 4) {
      const len = buffer.readUInt32LE(0);
      if (len > MAX_MESSAGE_BYTES) {
        process.stdout.write(encodeNativeMessage({ ok: false, error: 'Message too large.' }));
        process.exit(1);
      }
      if (buffer.byteLength < 4 + len) break;
      const body = buffer.subarray(4, 4 + len).toString('utf8');
      buffer = buffer.subarray(4 + len);
      void (async () => {
        try {
          const parsed = JSON.parse(body);
          const reply = await handleNativeRequest(parsed);
          process.stdout.write(encodeNativeMessage(reply));
        } catch (err) {
          process.stdout.write(
            encodeNativeMessage({
              ok: false,
              error: err instanceof Error ? err.message : 'Invalid JSON.',
            }),
          );
        }
      })();
    }
  });
}

const isEntry =
  typeof process.argv[1] === 'string' && process.argv[1].toLowerCase().endsWith('host.mjs');
if (isEntry) runStdioLoop();
