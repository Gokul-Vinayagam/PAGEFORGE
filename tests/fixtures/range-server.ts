import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';

export interface RequestLog {
  method: string;
  range: string | undefined;
  key: string;
  version: number;
}
export async function startRangeServer(port = 0) {
  const versions = new Map<string, number>(),
    dropped = new Set<string>();
  const consumed = new Set<string>();
  const requests: RequestLog[] = [];
  let active = 0,
    peak = 0,
    sharedNext = 0;
  const patterns = new Map<number, Buffer>();
  function bytes(version: number): Buffer {
    let data = patterns.get(version);
    if (!data) {
      data = Buffer.alloc(65536 + 256);
      for (let i = 0; i < data.length; i++) data[i] = (i + version) & 255;
      patterns.set(version, data);
    }
    return data;
  }
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const server = createServer((req, res) => {
    const origin = req.headers.origin;
    res.setHeader(
      'Access-Control-Allow-Origin',
      origin?.startsWith('http://127.0.0.1:') ? origin : '*',
    );
    if (origin?.startsWith('http://127.0.0.1:'))
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, If-Range');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Range, Content-Length, ETag, Last-Modified, Content-Encoding',
    );
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const key = url.searchParams.get('key') ?? url.pathname;
    if (url.pathname === '/fixture-login') {
      res.setHeader('Set-Cookie', 'pageforge_fixture=allowed; Path=/; HttpOnly; SameSite=Lax');
      res.end('Local fixture login enabled. No real account.');
      return;
    }
    if (url.pathname === '/redirect-download') {
      res.writeHead(302, { Location: '/downloads/fixture.zip' });
      res.end();
      return;
    }
    if (url.pathname === '/fixture-page') {
      res.setHeader('Content-Type', 'text/html');
      res.end(
        '<!doctype html><title>Download fixture</title><a href="/redirect-download">Redirected public file</a><a href="/downloads/protected.zip">Cookie file</a><a href="/downloads/once.zip">One-time file</a>' +
          Array.from(
            { length: 50 },
            (_, i) =>
              '<a href="/batch/file' +
              String(i + 1).padStart(3, '0') +
              '.jpg">File ' +
              (i + 1) +
              '</a>',
          ).join(''),
      );
      return;
    }
    if (
      url.pathname === '/downloads/protected.zip' &&
      !req.headers.cookie?.includes('pageforge_fixture=allowed')
    ) {
      res.writeHead(401);
      res.end();
      return;
    }
    if (url.pathname === '/downloads/login.zip') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<h1>Sign in</h1>');
      return;
    }
    if (url.pathname === '/downloads/once.zip') {
      if (consumed.has(key)) {
        res.writeHead(403);
        res.end();
        return;
      }
      if (req.method === 'GET' && !req.headers.range) consumed.add(key);
    }
    if (url.pathname === '/health') {
      res.end('ready');
      return;
    }
    if (url.pathname === '/control') {
      const version = Number(url.searchParams.get('version') ?? '1');
      versions.set(key, version);
      res.end(`Version ${version}`);
      return;
    }
    if (url.pathname === '/stats') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ active, peak, requests }));
      return;
    }
    if (url.pathname === '/redirect') {
      res.writeHead(302, { Location: '/file' });
      res.end();
      return;
    }
    const size = Number(url.searchParams.get('size') ?? 8 * 1024 * 1024);
    if (!Number.isSafeInteger(size) || size < 0 || size > 2 ** 40) {
      res.writeHead(400);
      res.end();
      return;
    }
    const mode =
      url.searchParams.get('mode') ?? (url.pathname.startsWith('/downloads/') ? 'slow' : 'range');
    const version = versions.get(key) ?? 1;
    const etag = `"${key}-${version}-${size}"`;
    const modified = new Date(Date.UTC(2025, 0, 1, 0, 0, version)).toUTCString();
    const range = req.headers.range;
    requests.push({ method: req.method ?? 'GET', range, key, version });
    if (requests.length > 10000) requests.shift();
    if (mode !== 'no-validator' && mode !== 'last-modified') res.setHeader('ETag', etag);
    if (mode !== 'no-validator') res.setHeader('Last-Modified', modified);
    res.setHeader(
      'Content-Type',
      url.pathname.endsWith('.zip') ? 'application/zip' : 'application/octet-stream',
    );
    if (url.pathname.startsWith('/downloads/'))
      res.setHeader('Content-Disposition', 'attachment; filename="server-suggested.zip"');
    if (req.method === 'HEAD') {
      if (mode === 'head-405') {
        res.writeHead(405);
        res.end();
        return;
      }
      if (mode !== 'unknown') res.setHeader('Content-Length', size);
      res.end();
      return;
    }
    const isProbe = range === 'bytes=0-0';
    let start = 0,
      end = size - 1;
    const honor =
      range &&
      !['ignore', 'unknown', 'reject'].includes(mode) &&
      !(mode === 'late-ignore' && !isProbe) &&
      (!req.headers['if-range'] || [etag, modified].includes(String(req.headers['if-range'])));
    if (range && (mode === 'reject' || (mode === 'late-416' && !isProbe) || size === 0)) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}`, 'Content-Length': 0 });
      res.end();
      return;
    }
    if (honor) {
      const match = /^bytes=(\d+)-(\d+)$/u.exec(range);
      if (!match) {
        res.writeHead(400);
        res.end();
        return;
      }
      start = Number(match[1]);
      end = Math.min(Number(match[2]), size - 1);
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        res.end();
        return;
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    if (mode !== 'unknown') res.setHeader('Content-Length', Math.max(0, end - start + 1));
    if (!isProbe) {
      active++;
      peak = Math.max(peak, active);
      res.once('close', () => {
        active--;
      });
    }
    const shouldDrop = mode === 'drop' && !isProbe && !dropped.has(key);
    if (shouldDrop) dropped.add(key);
    const send = async (response: ServerResponse): Promise<void> => {
      let sent = 0;
      for (let offset = start; offset <= end && !response.destroyed;) {
        const count = Math.min(65536, end - offset + 1);
        if (!isProbe) {
          const wait = Number(url.searchParams.get('delay') ?? (mode === 'slow' ? 5 : 0));
          if (wait > 0) await sleep(wait);
          if (mode === 'shared') {
            const now = performance.now();
            sharedNext = Math.max(now, sharedNext) + (count / (8 * 1024 * 1024)) * 1000;
            await sleep(Math.max(0, sharedNext - now));
          }
        }
        if (response.destroyed) return;
        const part = bytes(version).subarray(offset % 256, (offset % 256) + count);
        if (!response.write(part)) {
          await new Promise<void>((resolve) => {
            const done = (): void => {
              response.off('drain', done);
              response.off('close', done);
              resolve();
            };
            response.once('drain', done);
            response.once('close', done);
          });
          if (response.destroyed) return;
        }
        offset += count;
        sent += count;
        if (shouldDrop && sent >= 128 * 1024) {
          response.destroy();
          return;
        }
      }
      response.end();
    };
    void send(res).catch(() => res.destroy());
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture did not start.');
  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    stats: () => ({ active, peak }),
    setVersion: (key: string, version: number) => versions.set(key, version),
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = await startRangeServer(Number(process.env.PORT ?? 4180));
  console.log(`Range fixtures: ${fixture.url}/file?size=524288000&mode=slow&key=manual`);
  for (const event of ['SIGINT', 'SIGTERM'])
    process.on(event, () => {
      void fixture.close();
    });
}
