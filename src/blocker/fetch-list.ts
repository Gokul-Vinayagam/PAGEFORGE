import { listUrl } from './config';
import { MAX_TEXT } from './parser';
export async function fetchList(raw: unknown, fetcher: typeof fetch = fetch): Promise<string> {
  const url = listUrl(raw);
  const response = await fetcher(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !response.body)
    throw new Error(`List fetch failed (HTTP ${response.status}).`);
  const reader = response.body.getReader();
  let bytes = 0,
    text = '';
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_TEXT) throw new Error('Filter download exceeds 2 MiB.');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (/<\s*(?:html|script|!doctype)/iu.test(text.slice(0, 1000)))
    throw new Error('Received a web page instead of a text filter list.');
  return text;
}
export async function digestText(text: string): Promise<string> {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
}
