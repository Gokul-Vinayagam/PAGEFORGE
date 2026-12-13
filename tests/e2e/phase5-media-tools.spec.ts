import { test, expect, chromium } from '@playwright/test';
import type { BrowserContext, Worker } from '@playwright/test';
import { createServer } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

let context: BrowserContext;
let worker: Worker;
let extensionId: string;
let temporary: string;
let extension: string;
let profile: string;
let serverUrl = '';
let closeServer: (() => Promise<void>) | undefined;
let uploadedTsSegment: Buffer = Buffer.alloc(0);

function makeSilentWav(seconds = 1.0, sampleRate = 44100): Buffer {
  const numSamples = Math.floor(seconds * sampleRate);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

async function startFixtureServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const wav = makeSilentWav();
  const svgLarge = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320"><rect width="520" height="320" fill="#2563eb"/></svg>`;
  const svgSmall = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#ef4444"/></svg>`;
  const server = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (req.method === 'POST' && reqUrl.pathname === '/upload-ts') {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        uploadedTsSegment = Buffer.concat(chunks);
        res.writeHead(200).end('ok');
      });
      return;
    }
    if (reqUrl.pathname === '/drm.m3u8') {
      res
        .writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' })
        .end(
          '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="https://keys.invalid/k"\n#EXTINF:2.0,\nseg1.ts\n#EXT-X-ENDLIST\n',
        );
      return;
    }
    if (reqUrl.pathname === '/drm.mpd') {
      res
        .writeHead(200, { 'Content-Type': 'application/dash+xml' })
        .end(
          '<MPD><Period><AdaptationSet><ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"/><Representation id="1"/></AdaptationSet></Period></MPD>',
        );
      return;
    }
    if (reqUrl.pathname === '/ok.m3u8') {
      res
        .writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' })
        .end('#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:1.0,\n/seg1.ts\n#EXT-X-ENDLIST\n');
      return;
    }
    if (reqUrl.pathname === '/seg1.ts') {
      res.writeHead(200, {
        'Content-Type': 'video/mp2t',
        'Content-Length': String(uploadedTsSegment.byteLength),
      });
      res.end(uploadedTsSegment);
      return;
    }
    if (reqUrl.pathname === '/sample.wav') {
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': String(wav.byteLength) });
      res.end(wav);
      return;
    }
    if (reqUrl.pathname === '/hero.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(svgLarge);
      return;
    }
    if (reqUrl.pathname === '/icon.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(svgSmall);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' })
      .end(`<!doctype html><html><head><title>Media Fixture</title></head>
      <body style="min-height:1400px;background:#101520;color:#fff">
        <h1>Power Tools Fixture</h1>
        <video id="clip" width="320" height="180" controls loop></video>
        <nav>
          <a href="${serverUrl}/page-a?id=1">Article One</a>
          <a href="${serverUrl}/page-b">Article Two</a>
        </nav>
        <img id="hero" src="/hero.svg" width="520" height="320" alt="Hero diagram" />
        <img id="tiny" src="/icon.svg" width="24" height="24" alt="Tiny badge" />
      </body></html>`);
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => resolveListen());
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
      }),
  };
}

test.beforeEach(async () => {
  const srv = await startFixtureServer();
  serverUrl = srv.url;
  closeServer = srv.close;

  temporary = await mkdtemp(join(tmpdir(), 'pageforge-p5mt-'));
  extension = join(temporary, 'extension');
  profile = join(temporary, 'profile');
  await mkdir(join(temporary, 'downloads'), { recursive: true });
  await cp(resolve('dist'), extension, { recursive: true });
  const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  manifest.permissions = [...(manifest.permissions as string[]), 'tabs', 'nativeMessaging'];
  manifest.host_permissions = ['<all_urls>'];
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));

  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    ...(process.env.PAGEFORGE_CHROMIUM_PATH
      ? { executablePath: process.env.PAGEFORGE_CHROMIUM_PATH }
      : {}),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(worker.url()).host;
});

test.afterEach(async () => {
  await context?.close();
  if (closeServer) await closeServer();
  await rm(temporary, { recursive: true, force: true });
});

test('media inspector refuses DRM streams and locally remuxes unencrypted HLS TS into valid MP4 via FFmpeg WASM', async () => {
  const media = await context.newPage();
  await media.goto(`chrome-extension://${extensionId}/media.html`);

  // Synthesize a genuine MPEG-TS AAC segment once inside Chrome's FFmpeg WASM core.
  await media.evaluate(async (baseUrl) => {
    const coreUrl = chrome.runtime.getURL('ffmpeg/ffmpeg-core.js');
    const wasmUrl = chrome.runtime.getURL('ffmpeg/ffmpeg-core.wasm');
    const coreMod = (await import(coreUrl)) as {
      default: (opts: { mainScriptUrlOrBlob: string }) => Promise<{
        FS: { writeFile(p: string, d: Uint8Array): void; readFile(p: string): Uint8Array };
        exec(...args: string[]): number;
      }>;
    };
    const core = await coreMod.default({
      mainScriptUrlOrBlob: `${coreUrl}#${btoa(JSON.stringify({ wasmURL: wasmUrl }))}`,
    });
    const wavBytes = new Uint8Array(await (await fetch(`${baseUrl}/sample.wav`)).arrayBuffer());
    core.FS.writeFile('in.wav', wavBytes);
    const code = core.exec(
      '-i',
      'in.wav',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-ar',
      '44100',
      '-ac',
      '1',
      '-f',
      'mpegts',
      'seg1.ts',
    );
    if (code !== 0) throw new Error(`Failed synthesizing TS fixture: ${code}`);
    const tsBytes = core.FS.readFile('seg1.ts');
    await fetch(`${baseUrl}/upload-ts`, { method: 'POST', body: tsBytes.slice().buffer });
  }, serverUrl);

  // 1. Refuse encrypted HLS manifest
  await media.getByLabel('Manifest URL (.m3u8 or .mpd)').fill(`${serverUrl}/drm.m3u8`);
  await media.getByRole('button', { name: 'Inspect manifest' }).click();
  await expect(media.getByRole('alert')).toContainText(/AES-128|refused/i);

  // 2. Refuse DRM DASH manifest
  await media.getByLabel('Manifest URL (.m3u8 or .mpd)').fill(`${serverUrl}/drm.mpd`);
  await media.getByRole('button', { name: 'Inspect manifest' }).click();
  await expect(media.getByRole('alert')).toContainText(/ContentProtection|DRM|refused/i);

  // 3. Remux clean unencrypted HLS TS playlist into MP4 via the MediaPage worker pipeline
  await media.getByLabel('Manifest URL (.m3u8 or .mpd)').fill(`${serverUrl}/ok.m3u8`);
  await media.getByRole('button', { name: 'Inspect manifest' }).click();
  await expect(media.getByLabel('Stream variant')).toContainText(/Direct stream \(1 segments\)/);
  await media.getByRole('button', { name: 'Remux locally (FFmpeg WASM)' }).click();
  const saveLink = media.getByRole('link', { name: /Save ok\.mp4/i });
  await expect(saveLink).toBeVisible({ timeout: 25000 });

  const mp4HeaderHex = await media.evaluate(async () => {
    const a = document.querySelector('a[download="ok.mp4"]') as HTMLAnchorElement | null;
    if (!a) return '';
    const bytes = new Uint8Array(await (await fetch(a.href)).arrayBuffer());
    return Array.from(bytes.slice(4, 8))
      .map((b) => String.fromCharCode(b))
      .join('');
  });
  expect(mp4HeaderHex).toBe('ftyp');

  // 4. Verify store-safe mode when ffmpeg-status.json indicates FFmpeg WASM is omitted
  const storeMedia = await context.newPage();
  const storeErrors: string[] = [];
  storeMedia.on('pageerror', (err) => storeErrors.push(err.message));
  storeMedia.on('console', (msg) => {
    if (msg.type() === 'error') storeErrors.push(msg.text());
  });
  await storeMedia.route('**/ffmpeg-status.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ bundled: false }),
    }),
  );
  await storeMedia.goto(`chrome-extension://${extensionId}/media.html`);
  await expect(storeMedia.getByText(/Local FFmpeg container remuxing is disabled/i)).toBeVisible();
  await storeMedia.getByLabel('Manifest URL (.m3u8 or .mpd)').fill(`${serverUrl}/ok.m3u8`);
  await storeMedia.getByRole('button', { name: 'Inspect manifest' }).click();
  await expect(storeMedia.getByLabel('Stream variant')).toContainText(/Direct stream/);
  await expect(
    storeMedia.getByRole('button', { name: 'Remux locally (FFmpeg WASM)' }),
  ).toBeDisabled();
  expect(storeErrors).toEqual([]);
});

test('power tools, video speed, screenshots + PDF, link/image filters, URL cleaner, UA rules, and Command Palette work', async () => {
  const webPage = await context.newPage();
  await webPage.goto(`${serverUrl}/index.html`);
  await webPage.waitForLoadState('networkidle');

  const tools = await context.newPage();
  await tools.goto(`chrome-extension://${extensionId}/tools.html`);

  // 1. Site Modules all default OFF
  await expect(tools.getByRole('heading', { name: /Isolated site modules/i })).toBeVisible();
  await expect(tools.getByRole('button', { name: 'Enable YouTube' })).toBeVisible();
  await expect(tools.getByRole('button', { name: 'Enable Netflix' })).toBeVisible();
  await expect(tools.getByRole('button', { name: 'Enable JioHotstar' })).toBeVisible();
  await expect(tools.getByRole('button', { name: 'Enable Spotify' })).toBeVisible();

  // 2. HTML5 Video Speed control on recent web tab
  await tools.getByRole('tab', { name: 'Video' }).click();
  await tools.getByRole('button', { name: '4x', exact: true }).click();
  await expect(tools.getByText('Video updated (4x).')).toBeVisible();
  expect(await webPage.locator('#clip').evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(4);

  // 3. Screenshots & PDF Export
  await tools.getByRole('tab', { name: 'Screenshots & PDF' }).click();
  await tools.getByRole('button', { name: 'Capture visible tab' }).click();
  await expect(tools.getByRole('link', { name: 'Save PNG' })).toBeVisible();
  await tools.getByRole('button', { name: 'Export as PDF' }).click();
  await expect(tools.getByText(/Exported valid PDF \(\d+ bytes\)\./)).toBeVisible();

  // 4. Links & Gallery extractor + min-width filter
  await tools.getByRole('tab', { name: 'Links & Gallery' }).click();
  await tools.getByRole('button', { name: 'Scan active tab' }).click();
  await expect(tools.getByText(/Extracted 2 links and 2 images/)).toBeVisible();
  await expect(tools.getByText(/Tiny badge/)).toBeVisible();
  await tools.getByLabel('Min width (px)').fill('400');
  await expect(tools.getByText(/Hero diagram/)).toBeVisible();
  await expect(tools.getByText(/Tiny badge/)).toBeHidden();

  // 5. Tab sessions & duplicate cleanup
  await tools.getByRole('tab', { name: 'Tabs' }).click();
  await tools.getByLabel('Session label').fill('Acceptance Window');
  await tools.getByRole('button', { name: 'Save current window session' }).click();
  await expect(tools.getByText('Acceptance Window')).toBeVisible();

  const dup = await context.newPage();
  await dup.goto(`${serverUrl}/index.html`);
  await tools.bringToFront();
  await tools.getByRole('button', { name: 'Close duplicate tabs' }).click();
  await expect(tools.getByText(/Closed 1 duplicate tabs\./)).toBeVisible();

  // 6. URL cleaner, DNR rules, UA switcher, Native helper graceful check
  await tools.getByRole('tab', { name: 'URLs, UA & Helper' }).click();
  await tools
    .getByLabel('Paste URL or text with tracking parameters')
    .fill('https://shop.example/p?id=7&utm_source=x&fbclid=y&gclid=z');
  await tools.getByRole('button', { name: 'Clean URLs' }).click();
  await expect(tools.locator('.code-preview')).toContainText('https://shop.example/p?id=7');

  await tools.getByLabel('Hostname').fill('ua-test.example');
  await tools.getByRole('button', { name: 'Save User-Agent rule' }).click();
  await expect(tools.getByText('ua-test.example')).toBeVisible();

  await tools.getByRole('button', { name: /Check optional native helper/i }).click();
  await expect(tools.getByRole('alert')).toContainText(/native/i);

  // 7. Command Palette test
  await tools.getByRole('button', { name: 'Command Palette (Ctrl+Shift+K)' }).click();
  const dialog = tools.getByRole('dialog', { name: 'PageForge Command Palette' });
  await expect(dialog).toBeVisible();
  await tools.getByLabel('Search commands').fill('Media');
  await expect(dialog.getByRole('option', { name: /Media & Streams/i })).toBeVisible();
  await tools.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
