import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { unzipSync } from 'fflate';

const PKG = JSON.parse(await readFile(resolve('package.json'), 'utf8'));
const VERSION = PKG.version;
const RELEASE_DIR = resolve('release', `v${VERSION}`);
const STORE_SHOT_DIR = resolve('docs/store-submission/screenshots');
const BASE_TEMP = join(tmpdir(), 'pageforge-release-verify');
const CAPTURE = process.argv.includes('--capture-screenshots');

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findExe(candidates, label) {
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error(`${label} executable not found.`);
  return found;
}

async function unpackZip(zipPath, targetDir) {
  await rm(targetDir, { recursive: true, force: true });
  await mkdir(targetDir, { recursive: true });
  const raw = new Uint8Array(await readFile(zipPath));
  const files = unzipSync(raw);
  for (const [rel, bytes] of Object.entries(files)) {
    assert(!rel.startsWith('ffmpeg/'), `${zipPath} leaked restricted ffmpeg entry: ${rel}`);
    assert(!rel.startsWith('_metadata/'), `${zipPath} leaked reserved _metadata entry: ${rel}`);
    const outPath = join(targetDir, rel);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, bytes);
  }
  return Object.keys(files);
}

function startFixtureServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('ok');
      return;
    }
    if (url.pathname === '/page') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><html><head><title>Standalone Verify</title></head><body><h1>OK</h1></body></html>',
      );
      return;
    }
    res.writeHead(404).end('not found');
  });
  return new Promise((resolvePromise) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

function convertPng24Bit(filePath) {
  const escaped = filePath.replace(/'/g, "''");
  const ps = `
Add-Type -AssemblyName System.Drawing
$tmp = '${escaped}.tmp.png'
$src = [System.Drawing.Bitmap]::FromFile('${escaped}')
$dst = New-Object System.Drawing.Bitmap($src.Width, $src.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($dst)
$g.DrawImage($src, 0, 0, $src.Width, $src.Height)
$g.Dispose()
$src.Dispose()
$dst.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
$dst.Dispose()
Move-Item -Force $tmp '${escaped}'
$chk = [System.Drawing.Bitmap]::FromFile('${escaped}')
if ($chk.Width -ne 1280 -or $chk.Height -ne 800 -or $chk.PixelFormat -ne [System.Drawing.Imaging.PixelFormat]::Format24bppRgb) {
  throw "Invalid PNG dimensions/format: $($chk.Width)x$($chk.Height) $($chk.PixelFormat)"
}
$chk.Dispose()
`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'pipe' });
}

async function launchIsolatedCdp({ browserName, exePath, profileDir, unpackedDir, port }) {
  await rm(profileDir, { recursive: true, force: true });
  await mkdir(profileDir, { recursive: true });
  const proc = spawn(
    exePath,
    [
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${port}`,
      '--enable-unsafe-extension-debugging',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--window-size=1280,800',
      'about:blank',
    ],
    { stdio: 'ignore', detached: false },
  );

  const procExit = new Promise((res) => proc.once('exit', res));
  let browser;
  for (let i = 0; i < 40; i += 1) {
    try {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  assert(browser, `${browserName} CDP failed to connect on port ${port}`);
  const context = browser.contexts()[0];
  const browserCdp = await browser.newBrowserCDPSession();
  const loaded = await browserCdp.send('Extensions.loadUnpacked', { path: resolve(unpackedDir) });
  assert(loaded?.id, `${browserName} Extensions.loadUnpacked did not return extension id`);
  const extOrigin = `chrome-extension://${loaded.id}`;

  let sw;
  for (let i = 0; i < 40; i += 1) {
    sw = context
      .serviceWorkers()
      .find((w) => w.url().startsWith(extOrigin) && w.url().endsWith('/background.js'));
    if (sw) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert(
    sw,
    `${browserName} PageForge service worker did not initialize at ${extOrigin}. Saw: ${context
      .serviceWorkers()
      .map((w) => w.url())
      .join(', ')}`,
  );

  return {
    browser,
    context,
    sw,
    extOrigin,
    async close() {
      try {
        await browserCdp.send('Browser.close').catch(() => undefined);
      } catch {
        // ignore
      }
      try {
        await browser.close();
      } catch {
        // ignore close race
      }
      const exited = await Promise.race([
        procExit.then(() => true),
        new Promise((r) => setTimeout(() => r(false), 3000)),
      ]);
      if (!exited && proc.pid) {
        try {
          execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
        } catch {
          // ignore
        }
      }
    },
  };
}

async function verifyBrowser({
  browserName,
  exePath,
  zipPath,
  unpackedDir,
  profileDir,
  port,
  fixtureUrl,
  captureShots,
}) {
  console.log(`\n=== Verifying ${browserName}: ${zipPath} ===`);
  const fileList = await unpackZip(zipPath, unpackedDir);
  for (const required of [
    'manifest.json',
    'ffmpeg-status.json',
    'background.js',
    'offscreen.html',
    'popup.html',
    'downloads.html',
    'blocker.html',
    'editor.html',
    'scripts.html',
    'media.html',
    'tools.html',
    'options.html',
    'content.js',
    'blocker-content.js',
    'editor-content.js',
    'tools-content.js',
    'modules-content.js',
    'powertools-content.js',
    'rules/ads.json',
    'rules/trackers.json',
    'icons/16.png',
    'icons/32.png',
    'icons/48.png',
    'icons/128.png',
    'THIRD-PARTY-NOTICES.txt',
  ]) {
    assert(fileList.includes(required), `${browserName} ZIP missing required file: ${required}`);
  }

  const manifest = JSON.parse(await readFile(join(unpackedDir, 'manifest.json'), 'utf8'));
  const ffStatus = JSON.parse(await readFile(join(unpackedDir, 'ffmpeg-status.json'), 'utf8'));
  const notices = await readFile(join(unpackedDir, 'THIRD-PARTY-NOTICES.txt'), 'utf8');
  assert(
    !manifest.content_security_policy.extension_pages.includes('wasm-unsafe-eval'),
    'Store CSP must omit wasm-unsafe-eval',
  );
  assert.equal(ffStatus.bundled, false, 'Expected ffmpeg-status.json bundled:false');
  assert(
    !/GNU GENERAL PUBLIC LICENSE|--- @ffmpeg\/core /i.test(notices),
    'Store notices still contain GPL text',
  );
  assert.equal(
    manifest.commands['command-palette'].suggested_key.default,
    browserName === 'Edge' ? 'Alt+Shift+K' : 'Ctrl+Shift+K',
  );

  const session = await launchIsolatedCdp({ browserName, exePath, profileDir, unpackedDir, port });
  const errors = [];
  const externalRequests = [];

  try {
    const verPage = await session.context.newPage();
    await verPage.goto(browserName === 'Edge' ? 'edge://version' : 'chrome://version', {
      waitUntil: 'domcontentloaded',
    });
    const profileText = await verPage.locator('#profile_path').textContent();
    assert(
      profileText && profileText.includes('pageforge-release-verify'),
      `${browserName} not using isolated profile! Actual: ${profileText}`,
    );
    await verPage.close();

    const page = await session.context.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('request', (req) => {
      const u = req.url();
      if (
        !u.startsWith(session.extOrigin) &&
        !u.startsWith(fixtureUrl) &&
        !u.startsWith('blob:') &&
        !u.startsWith('data:')
      ) {
        externalRequests.push(u);
      }
    });

    await page.goto(`${session.extOrigin}/popup.html`, { waitUntil: 'networkidle' });
    assert(await page.getByText('PageForge').first().isVisible());

    const cmds = await page.evaluate(() => chrome.commands.getAll());
    const paletteCmd = cmds.find((c) => c.name === 'command-palette');
    assert.equal(
      paletteCmd?.shortcut,
      browserName === 'Edge' ? 'Alt+Shift+K' : 'Ctrl+Shift+K',
      `${browserName} command shortcut mismatch: ${paletteCmd?.shortcut} (cmds=${JSON.stringify(cmds)})`,
    );

    await page.goto(`${session.extOrigin}/downloads.html`, { waitUntil: 'networkidle' });
    assert(
      await page
        .getByRole('heading', { name: /downloads/i })
        .first()
        .isVisible(),
    );
    if (captureShots) {
      await mkdir(STORE_SHOT_DIR, { recursive: true });
      const shot = join(STORE_SHOT_DIR, '01-downloads-workspace.png');
      await page.screenshot({ path: shot });
      convertPng24Bit(shot);
    }

    await page.goto(`${session.extOrigin}/blocker.html`, { waitUntil: 'networkidle' });
    await page.getByLabel(/Global protection/i).check();
    await page.getByLabel(/Network blocking/i).check();
    const rulesDetails = page.locator('details.blocker-form', { hasText: 'Rules & bundled sets' });
    await rulesDetails.locator('summary').click();
    await rulesDetails.getByLabel('Custom rules').fill('||blocked.invalid^\n##.ad-banner');
    await rulesDetails.getByRole('button', { name: 'Validate & diagnose' }).click();
    await page.getByText(/1 network and 1 cosmetic rules parsed/i).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Save protection' }).click();
    await page.getByText(/Protection enabled/i).waitFor({ state: 'visible' });
    const dynRules = await session.sw.evaluate(() =>
      chrome.declarativeNetRequest.getDynamicRules(),
    );
    assert(dynRules.length > 0, `${browserName} DNR engine did not register compiled dynamic rule`);
    if (captureShots) {
      const shot = join(STORE_SHOT_DIR, '02-blocker-rules.png');
      await page.screenshot({ path: shot });
      convertPng24Bit(shot);
    }

    await page.goto(`${session.extOrigin}/editor.html`, { waitUntil: 'networkidle' });
    await page.locator('h1').waitFor({ state: 'visible' });

    await page.goto(`${session.extOrigin}/scripts.html`, { waitUntil: 'networkidle' });
    await page.locator('.cm-editor').first().waitFor({ state: 'visible' });
    const cmCount = await page.locator('.cm-editor').count();
    assert(cmCount >= 2, `Expected >=2 CodeMirror editors, found ${cmCount}`);
    const scriptsStatus = await page.evaluate(() =>
      chrome.runtime.sendMessage({ target: 'scripts', type: 'status' }),
    );
    assert(scriptsStatus?.ok === true, `${browserName} scripts coordinator check failed`);
    if (captureShots) {
      const shot = join(STORE_SHOT_DIR, '03-scripts-codemirror.png');
      await page.screenshot({ path: shot });
      convertPng24Bit(shot);
    }

    await page.goto(`${session.extOrigin}/media.html`, { waitUntil: 'networkidle' });
    await page
      .getByText(/Local FFmpeg container remuxing is disabled/i)
      .waitFor({ state: 'visible' });
    if (captureShots) {
      const shot = join(STORE_SHOT_DIR, '04-media-inspector.png');
      await page.screenshot({ path: shot });
      convertPng24Bit(shot);
    }

    await page.goto(`${session.extOrigin}/tools.html`, { waitUntil: 'networkidle' });
    assert(
      await page
        .getByText(/YouTube/i)
        .first()
        .isVisible(),
    );
    await page.getByRole('tab', { name: 'URLs, UA & Helper' }).click();
    await page
      .locator('#url-cleaner-input')
      .fill('https://example.com/item?utm_source=test&fbclid=1&id=42');
    await page.getByRole('button', { name: 'Clean URLs' }).click();
    await page
      .locator('.code-preview')
      .getByText('https://example.com/item?id=42')
      .waitFor({ state: 'visible' });
    await page.locator('.palette-trigger').click();
    await page.locator('[role="dialog"].palette-modal').waitFor({ state: 'visible' });
    if (captureShots) {
      const shot = join(STORE_SHOT_DIR, '05-power-tools-palette.png');
      await page.screenshot({ path: shot });
      convertPng24Bit(shot);
    }
    await page.keyboard.press('Escape');

    await page.goto(`${session.extOrigin}/options.html`, { waitUntil: 'networkidle' });
    await page.locator('h1').waitFor({ state: 'visible' });

    assert.equal(
      externalRequests.length,
      0,
      `Unexpected network requests: ${externalRequests.join(', ')}`,
    );
    assert.equal(errors.length, 0, `${browserName} console/page errors:\n${errors.join('\n')}`);
    console.log(
      `${browserName} PASS: ${fileList.length} files, shortcut=${paletteCmd?.shortcut}, 0 errors, 0 external requests.`,
    );
  } finally {
    await session.close();
  }
}

const chromeExe = findExe(CHROME_CANDIDATES, 'Google Chrome');
const edgeExe = findExe(EDGE_CANDIDATES, 'Microsoft Edge');
const fixture = await startFixtureServer();
try {
  await verifyBrowser({
    browserName: 'Chrome',
    exePath: chromeExe,
    zipPath: join(RELEASE_DIR, `pageforge-chrome-v${VERSION}.zip`),
    unpackedDir: join(BASE_TEMP, 'chrome-unpacked'),
    profileDir: join(BASE_TEMP, 'chrome-profile'),
    port: 9455,
    fixtureUrl: fixture.baseUrl,
    captureShots: CAPTURE,
  });
  await verifyBrowser({
    browserName: 'Edge',
    exePath: edgeExe,
    zipPath: join(RELEASE_DIR, `pageforge-edge-v${VERSION}.zip`),
    unpackedDir: join(BASE_TEMP, 'edge-unpacked'),
    profileDir: join(BASE_TEMP, 'edge-profile'),
    port: 9456,
    fixtureUrl: fixture.baseUrl,
    captureShots: false,
  });
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await fixture.close();
  try {
    await rm(BASE_TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    // Non-fatal Windows file lock cleanup
  }
}
if (!process.exitCode) {
  console.log('\nStandalone Chrome & Edge store package verification passed.');
}
