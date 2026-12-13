import { test, expect, chromium } from '@playwright/test';
import type { BrowserContext, Worker } from '@playwright/test';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

let context: BrowserContext;
let worker: Worker;
let extensionId: string;
let temporary: string;
let extension: string;
let profile: string;

async function launch(): Promise<void> {
  const downloads = join(temporary, 'downloads');
  await mkdir(downloads, { recursive: true });
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    ...(process.env.PAGEFORGE_CHROMIUM_PATH
      ? { executablePath: process.env.PAGEFORGE_CHROMIUM_PATH }
      : {}),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const target = context.pages()[0] ?? (await context.newPage());
  const cdp = await context.newCDPSession(target);
  // Preserve server-suggested filenames instead of Playwright's default extensionless UUID names.
  await cdp.send('Browser.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloads,
  });
  await cdp.detach();
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(worker.url()).host;
}

test.beforeEach(async () => {
  temporary = await mkdtemp(join(tmpdir(), 'pageforge-e2e-'));
  extension = join(temporary, 'extension');
  profile = join(temporary, 'profile');
  await cp(resolve('dist'), extension, { recursive: true });
  // Automation cannot click the browser toolbar to obtain activeTab. A disposable test-only
  // copy grants just the loopback fixture. Production manifest permissions are tested separately.
  const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  manifest.host_permissions = ['http://127.0.0.1/*', 'https://127.0.0.1/*'];
  manifest.permissions = [
    ...(manifest.permissions as string[]),
    'downloads',
    'webRequest',
    'contextMenus',
    'alarms',
    'contentSettings',
  ];
  manifest.optional_permissions = ['downloads.open'];
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  await launch();
});

test.afterEach(async () => {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
});

test('extension pages render, connect to the worker and make no web requests', async () => {
  const page = await context.newPage();
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/u.test(request.url())) requests.push(request.url());
  });
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(page.getByText('Service worker connected', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open page panel' })).toBeDisabled();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await expect(page.getByRole('heading', { name: 'Ready for the first byte.' })).toBeVisible();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.getByLabel('Never-touch domains')).toHaveValue(/paypal\.com/u);
  expect(errors).toEqual([]);
  expect(requests).toEqual([]);
});

test('settings validate and persist through a complete browser restart', async () => {
  let page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByLabel('Never-touch domains').fill('https://invalid.test');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid domain');
  await page.getByLabel('Never-touch domains').fill('bank.test\nprivate.test');
  await page.getByLabel('Appearance').selectOption('dark');
  await page.getByLabel('Enable page tools').uncheck();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('status')).toHaveText('Settings saved on this device.');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await context.close();
  await launch();
  page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.getByLabel('Appearance')).toHaveValue('dark');
  await expect(page.getByLabel('Enable page tools')).not.toBeChecked();
  await expect(page.getByLabel('Never-touch domains')).toHaveValue('bank.test\nprivate.test');
});

async function injectPanel(): Promise<void> {
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1/*' });
    if (tab?.id === undefined) throw new Error('Fixture tab missing');
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
      world: 'ISOLATED',
    });
  });
}

test('panel uses shadow DOM, is idempotent and cleans up', async () => {
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4179');
  await expect(page.locator('pageforge-panel')).toHaveCount(0);
  await injectPanel();
  await expect(page.getByRole('heading', { name: 'PageForge is connected' })).toBeVisible();
  expect(
    await page
      .getByRole('button', { name: 'Dismiss' })
      .evaluate((button) => getComputedStyle(button).fontSize),
  ).toBe('14px');
  await injectPanel();
  await expect(page.locator('pageforge-panel')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('pageforge-panel')).toHaveCount(0);
  await injectPanel();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(page.locator('pageforge-panel')).toHaveCount(0);
  await expect(page.locator('#unchanged')).toHaveText('Page content should stay intact.');
  await expect(page.getByLabel('Private form field')).toHaveValue('fixture-only-secret');
});

test('saving exclusions dismisses panels and prevents re-injection', async () => {
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4179');
  await injectPanel();
  await expect(page.locator('pageforge-panel')).toHaveCount(1);
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByLabel('Never-touch domains').fill('127.0.0.1');
  await options.getByRole('button', { name: 'Save settings' }).click();
  await expect(options.getByRole('status')).toHaveText('Settings saved on this device.');
  await expect(page.locator('pageforge-panel')).toHaveCount(0);
  await injectPanel();
  // Await a subsequent worker round trip so authorization has completed before inspection.
  await options.reload();
  await expect(options.getByLabel('Never-touch domains')).toHaveValue('127.0.0.1');
  await expect(page.locator('pageforge-panel')).toHaveCount(0);
});

test('manager routes a download through the offscreen worker and stages correct bytes', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=1048576&key=extension');
  await page.getByLabel('Compute SHA-256').check();
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  const job = page.getByRole('article', { name: 'Download file', exact: true });
  await expect(job).toHaveAttribute('data-status', 'completed', { timeout: 20000 });
  await expect(job.locator('.checksum code')).toHaveText(/^[0-9a-f]{64}$/u);
  await expect(job.getByRole('button', { name: 'Save to folder' })).toBeEnabled();
  await job.getByRole('button', { name: 'Remove local copy' }).click();
  await expect(job).toHaveCount(0);
});

test('engine keeps progressing after the manager closes', async () => {
  let page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=8388608&mode=slow&key=closed-manager');
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  await expect(page.getByRole('article')).toHaveAttribute('data-status', 'downloading');
  await page.close();
  // No manager or runtime polling during this interval; only the offscreen host remains.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await expect(page.getByRole('article')).toHaveAttribute('data-status', 'completed', {
    timeout: 20000,
  });
});

test('interrupted download checkpoints recover after a complete browser restart', async () => {
  test.setTimeout(60000);
  let page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await page.getByLabel('Global limit').fill('512');
  await page.getByRole('button', { name: 'Apply limits' }).click();
  await expect(page.getByRole('status')).toHaveText('Global download limits saved.');
  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=16777216&key=browser-restart');
  await page.getByLabel('Remember URL for restart').check();
  await page.getByLabel('Compute SHA-256').check();
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  const persistedBytes = () =>
    page.evaluate(async () => {
      const request = indexedDB.open('pageforge-downloads-v1');
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const read = db.transaction('jobs').objectStore('jobs').getAll();
        const records = await new Promise<{ segments: { received: number }[] }[]>(
          (resolve, reject) => {
            read.onsuccess = () => resolve(read.result as { segments: { received: number }[] }[]);
            read.onerror = () => reject(read.error);
          },
        );
        return records[0]?.segments.reduce((total, segment) => total + segment.received, 0) ?? 0;
      } finally {
        db.close();
      }
    });
  await expect.poll(persistedBytes, { timeout: 15000 }).toBeGreaterThan(1048576);
  await context.close();
  await launch();
  page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await expect(page.getByRole('article')).toHaveAttribute('data-status', 'paused');
  expect(await persistedBytes()).toBeGreaterThan(0);
  await page.getByLabel('Global limit').fill('0');
  await page.getByRole('button', { name: 'Apply limits' }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('article')).toHaveAttribute('data-status', 'completed', {
    timeout: 20000,
  });
  await expect(page.getByRole('article').locator('.checksum code')).toHaveText(/^[0-9a-f]{64}$/u);
});

async function enableInterception(): Promise<import('@playwright/test').Page> {
  const manager = await context.newPage();
  await manager.goto(`chrome-extension://${extensionId}/downloads.html`);
  await manager.getByText('Download integration & queue settings', { exact: true }).click();
  await manager.getByLabel('Intercept eligible downloads').check();
  await manager.getByRole('button', { name: 'Save integration settings' }).click();
  await expect(manager.getByRole('status')).toHaveText('Integration settings saved.');
  return manager;
}
async function browserItems(): Promise<chrome.downloads.DownloadItem[]> {
  return worker.evaluate(() => chrome.downloads.search({}));
}

test('opt-in interception uses redirected final URL and suggested filename after complete staging', async () => {
  const manager = await enableInterception();
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4180/fixture-page');
  await page.getByRole('link', { name: 'Redirected public file' }).click();
  await expect(
    manager.getByRole('article', { name: 'Download server-suggested.zip' }),
  ).toHaveAttribute('data-status', 'completed', { timeout: 20000 });
  await expect
    .poll(
      async () =>
        (await browserItems()).find((item) => item.finalUrl.endsWith('/downloads/fixture.zip'))
          ?.state,
    )
    .toBe('interrupted');
  const original = (await browserItems()).find((item) =>
    item.finalUrl.endsWith('/downloads/fixture.zip'),
  );
  expect(original?.error).toBe('USER_CANCELED');
});

test('interception off and unreplayable cookie/one-time requests retain the browser original', async () => {
  const manager = await context.newPage();
  await manager.goto(`chrome-extension://${extensionId}/downloads.html`);
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4180/fixture-page');
  await page.getByRole('link', { name: 'Redirected public file' }).click();
  await expect
    .poll(
      async () =>
        (await browserItems()).find((item) => item.finalUrl.endsWith('/downloads/fixture.zip'))
          ?.state,
    )
    .toBe('complete');
  await expect(manager.getByRole('article')).toHaveCount(0);
  await enableInterception();
  await context.addCookies([
    { name: 'pageforge_fixture', value: 'allowed', url: 'http://127.0.0.1:4180' },
  ]);
  for (const [link, path] of [
    ['Cookie file', '/downloads/protected.zip'],
    ['One-time file', '/downloads/once.zip'],
  ]) {
    if (!link || !path) throw new Error('Missing fixture');
    await page.getByRole('link', { name: link, exact: true }).click();
    await expect
      .poll(
        async () => (await browserItems()).find((item) => item.finalUrl.endsWith(path))?.state,
        { timeout: 20000 },
      )
      .toBe('complete');
  }
  await expect(manager.getByRole('article')).toHaveCount(0);
});

test('50-URL batch is previewed, queued paused, and survives a browser restart', async () => {
  let manager = await context.newPage();
  await manager.goto(`chrome-extension://${extensionId}/downloads.html`);
  await manager.getByText('Download integration & queue settings', { exact: true }).click();
  await manager.getByRole('button', { name: 'Pause all', exact: true }).click();
  await expect(manager.getByRole('status')).toHaveText('Queue paused.');
  await manager.getByText('Batch URLs & grabbed links', { exact: true }).click();
  await manager
    .getByLabel('URLs or numeric patterns')
    .fill('http://127.0.0.1:4180/batch/file[001-050].jpg');
  await manager.getByRole('button', { name: 'Preview batch' }).click();
  await expect(manager.getByText('50 URLs in preview · 50 selected (maximum 200)')).toBeVisible();
  await manager.getByLabel('Remember these URLs for restart').check();
  await manager.getByRole('button', { name: 'Add selected to queue' }).click();
  await expect(manager.getByRole('article')).toHaveCount(50);
  await context.close();
  await launch();
  manager = await context.newPage();
  await manager.goto(`chrome-extension://${extensionId}/downloads.html`);
  await expect(manager.getByRole('article')).toHaveCount(50);
  await expect(manager.locator('article[data-status="downloading"]')).toHaveCount(0);
});

test('explicit popup scan previews and filters page links without automatically downloading', async () => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const fixture = await context.newPage();
  await fixture.goto('http://127.0.0.1:4180/fixture-page');
  const opened = context.waitForEvent('page');
  await popup.evaluate(async () => {
    const result = (await chrome.runtime.sendMessage({ target: 'integration', type: 'scan' })) as {
      ok: boolean;
    };
    if (!result.ok) throw new Error('Scan failed');
  });
  const manager = await opened;
  await manager.waitForURL(`chrome-extension://${extensionId}/downloads.html`);
  await manager.getByLabel('Link extensions', { exact: true }).fill('jpg');
  await manager.getByRole('button', { name: 'Filter grabbed links' }).click();
  await expect(manager.getByText('50 URLs in preview · 50 selected (maximum 200)')).toBeVisible();
  await expect(manager.getByRole('article')).toHaveCount(0);
});

test('DNR blocks page requests, honors allowlist and keeps extension-origin downloads working', async () => {
  const dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/blocker.html`);
  await dashboard.getByLabel('Global protection').check();
  await dashboard.getByText('Rules & bundled sets', { exact: true }).click();
  await dashboard
    .getByRole('textbox', { name: 'Custom rules', exact: true })
    .fill('||127.0.0.1/file*$xmlhttprequest');
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');
  const fixture = await context.newPage();
  await fixture.goto('http://127.0.0.1:4180/fixture-page');
  expect(
    await fixture.evaluate(async () => {
      try {
        await fetch('/file?size=10');
        return false;
      } catch {
        return true;
      }
    }),
  ).toBe(true);
  const extensionFetch = await dashboard.evaluate(async () => {
    const response = await fetch('http://127.0.0.1:4180/file?size=10');
    return response.status;
  });
  expect(extensionFetch).toBe(200);
  await dashboard.getByText('Sites, exceptions & troubleshooting', { exact: true }).click();
  await dashboard.getByLabel('Allowlisted domains', { exact: true }).fill('127.0.0.1');
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');
  await fixture.reload();
  expect(
    await fixture.evaluate(async () => {
      try {
        return (await fetch('/file?size=10')).status;
      } catch {
        return 0;
      }
    }),
  ).toBe(200);
});

test('cosmetic registration and disabled protection do not change download settings', async () => {
  const dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/blocker.html`);
  await dashboard.getByLabel('Global protection').check();
  await dashboard.getByText('Sites, exceptions & troubleshooting', { exact: true }).click();
  await dashboard.getByLabel('Cosmetic sites', { exact: true }).fill('127.0.0.1');
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');
  const registered = await worker.evaluate(async () =>
    chrome.scripting.getRegisteredContentScripts(),
  );
  expect(registered.some((s) => s.id === 'pageforge-blocker')).toBe(true);
  await dashboard.getByLabel('Global protection').uncheck();
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');
  expect(
    await worker.evaluate(async () => chrome.declarativeNetRequest.getEnabledRulesets()),
  ).toEqual([]);
  await dashboard.goto(`chrome-extension://${extensionId}/downloads.html`);
  await dashboard.getByText('Download integration & queue settings', { exact: true }).click();
  await expect(dashboard.getByLabel('Intercept eligible downloads')).not.toBeChecked();
});

test('blocker starter rulesets stay disabled by default, toggle explicitly, and persist across restarts', async () => {
  expect(
    await worker.evaluate(async () => ({
      rulesets: await chrome.declarativeNetRequest.getEnabledRulesets(),
      dynamic: await chrome.declarativeNetRequest.getDynamicRules(),
    })),
  ).toEqual({ rulesets: [], dynamic: [] });

  let dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/blocker.html`);
  await expect(dashboard.getByLabel('Global protection')).not.toBeChecked();
  await dashboard.getByLabel('Global protection').check();
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');
  expect(
    await worker.evaluate(async () => chrome.declarativeNetRequest.getEnabledRulesets()),
  ).toEqual(['ads', 'trackers']);

  await context.close();
  await launch();
  dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/blocker.html`);
  await expect(dashboard.getByLabel('Global protection')).toBeChecked();
  expect(
    await worker.evaluate(async () => chrome.declarativeNetRequest.getEnabledRulesets()),
  ).toEqual(['ads', 'trackers']);

  await dashboard.getByLabel('Global protection').uncheck();
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');
  expect(
    await worker.evaluate(async () => ({
      rulesets: await chrome.declarativeNetRequest.getEnabledRulesets(),
      dynamic: await chrome.declarativeNetRequest.getDynamicRules(),
    })),
  ).toEqual({ rulesets: [], dynamic: [] });

  await context.close();
  await launch();
  dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/blocker.html`);
  await expect(dashboard.getByLabel('Global protection')).not.toBeChecked();
  expect(
    await worker.evaluate(async () => ({
      rulesets: await chrome.declarativeNetRequest.getEnabledRulesets(),
      dynamic: await chrome.declarativeNetRequest.getDynamicRules(),
    })),
  ).toEqual({ rulesets: [], dynamic: [] });
});

test('download fallbacks, zero-byte empty hash, and mismatched SHA-256 behave safely', async () => {
  test.setTimeout(60000);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);

  for (const mode of ['ignore', 'unknown', 'reject', 'head-405', 'late-ignore']) {
    await page
      .getByLabel('File URL', { exact: true })
      .fill(`http://127.0.0.1:4180/file?size=131072&mode=${mode}&key=e2e-${mode}`);
    await page.getByLabel('Compute SHA-256').check();
    await page.getByRole('button', { name: 'Add download', exact: true }).click();
    const row = page.getByRole('article').first();
    await expect(row).toHaveAttribute('data-status', 'completed', { timeout: 15000 });
    await expect(row.locator('.checksum code')).toHaveText(/^[0-9a-f]{64}$/u);
    await row.getByRole('button', { name: 'Remove local copy' }).click();
    await expect(page.getByRole('article')).toHaveCount(0);
  }

  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=0&key=e2e-empty');
  await page.getByLabel('Compute SHA-256').check();
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  let row = page.getByRole('article').first();
  await expect(row).toHaveAttribute('data-status', 'completed', { timeout: 15000 });
  await expect(row.locator('.checksum code')).toHaveText(
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
  await row.getByRole('button', { name: 'Remove local copy' }).click();

  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=65536&mode=late-416&key=e2e-416');
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  row = page.getByRole('article').first();
  await expect(row).toHaveAttribute('data-status', 'failed', { timeout: 15000 });
  await row.getByRole('button', { name: 'Remove local copy' }).click();

  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=4096&key=e2e-badhash');
  await page.getByLabel('Compute SHA-256').check();
  await page.getByLabel('Expected SHA-256').fill('0'.repeat(64));
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  row = page.getByRole('article').first();
  await expect(row).toHaveAttribute('data-status', 'failed', { timeout: 15000 });
  await expect(row.getByRole('button', { name: 'Save to folder' })).toHaveCount(0);
  await expect(row).toContainText('SHA-256 mismatch');
});

test('validator change on resume restarts cleanly and private URLs redact across restart', async () => {
  test.setTimeout(60000);
  let page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await page.getByLabel('Global limit').fill('512');
  await page.getByRole('button', { name: 'Apply limits' }).click();
  await expect(page.getByRole('status')).toHaveText('Global download limits saved.');

  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=8388608&mode=slow&key=e2e-v2');
  await page.getByLabel('Remember URL for restart').check();
  await page.getByLabel('Compute SHA-256').check();
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  const row = page.getByRole('article').first();
  await expect(row).toHaveAttribute('data-status', 'downloading');
  await expect
    .poll(async () => (await row.textContent()) ?? '', { timeout: 15000 })
    .toMatch(/\d+ (?:KiB|MiB)/u);
  await row.getByRole('button', { name: 'Pause' }).click();
  await expect(row).toHaveAttribute('data-status', 'paused');

  const control = await context.newPage();
  await control.goto('http://127.0.0.1:4180/control?key=e2e-v2&version=2');
  await control.close();
  await page.getByLabel('Global limit').fill('0');
  await page.getByRole('button', { name: 'Apply limits' }).click();
  await row.getByRole('button', { name: 'Resume' }).click();
  await expect(row).toHaveAttribute('data-status', 'completed', { timeout: 20000 });
  const v2Hash = (await row.locator('.checksum code').textContent())?.trim();
  await row.getByRole('button', { name: 'Remove local copy' }).click();

  await page
    .getByLabel('File URL', { exact: true })
    .fill('http://127.0.0.1:4180/file?size=4096&key=e2e-private&token=secret-abc');
  await page.getByLabel('Remember URL for restart').uncheck();
  await page.getByRole('button', { name: 'Add download', exact: true }).click();
  await expect(page.getByRole('article').first()).toHaveAttribute('data-status', 'completed', {
    timeout: 15000,
  });

  const idbJson = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('pageforge-downloads-v1');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const list = await new Promise<unknown>((resolve) => {
      const r = db.transaction('jobs').objectStore('jobs').getAll();
      r.onsuccess = () => resolve(r.result);
    });
    db.close();
    return JSON.stringify(list);
  });
  expect(idbJson).not.toContain('secret-abc');
  expect(v2Hash).toMatch(/^[0-9a-f]{64}$/u);

  await context.close();
  await launch();
  page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/downloads.html`);
  await expect(page.getByRole('article')).toHaveAttribute('data-status', 'completed');
});

test('popup protection and main-frame domain blocklist enforce and undo cleans up without race', async () => {
  const dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/blocker.html`);
  await dashboard.getByLabel('Global protection').check();
  await dashboard.getByLabel('Popup protection').check();
  await dashboard.getByText('Sites, exceptions & troubleshooting', { exact: true }).click();
  await dashboard.getByLabel('Cosmetic sites', { exact: true }).fill('127.0.0.1');
  await dashboard.getByLabel('Popup protected sites (exact hostnames)').fill('127.0.0.1');
  await dashboard.getByLabel('Blocked domains (includes navigations)').fill('blocked-nav.test');
  await dashboard.getByRole('button', { name: 'Save protection' }).click();
  await expect(dashboard.getByRole('status')).toContainText('Protection saved');

  const popupSetting = await worker.evaluate(() =>
    chrome.contentSettings.popups.get({ primaryUrl: 'http://127.0.0.1/' }),
  );
  expect(popupSetting.setting).toBe('block');

  const navPage = await context.newPage();
  await expect(navPage.goto('http://blocked-nav.test/')).rejects.toThrow(/ERR_BLOCKED_BY_CLIENT/u);
  await navPage.close();

  const cosmeticPage = await context.newPage();
  await cosmeticPage.goto('http://127.0.0.1:4179/');
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1:4179/*' });
    if (tab?.id === undefined) throw new Error('Tab missing');
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['blocker-content.js'],
      world: 'ISOLATED',
    });
    await chrome.tabs.sendMessage(tab.id, { target: 'blocker-page', type: 'zap' });
  });
  await expect(cosmeticPage.locator('pageforge-blocker-ui')).toHaveCount(1);
  await cosmeticPage.locator('#unchanged').click();
  await cosmeticPage
    .locator('pageforge-blocker-ui')
    .getByRole('button', { name: 'Preview hide' })
    .click();
  await expect(cosmeticPage.locator('#unchanged')).toBeHidden();
  await cosmeticPage
    .locator('pageforge-blocker-ui')
    .getByRole('button', { name: 'Hide permanently' })
    .click();
  await expect(cosmeticPage.locator('pageforge-blocker-ui').getByRole('status')).toContainText(
    'Rule saved',
  );
  await cosmeticPage
    .locator('pageforge-blocker-ui')
    .getByRole('button', { name: 'Undo', exact: true })
    .click();
  await expect(cosmeticPage.locator('#unchanged')).toBeVisible();
  await cosmeticPage.waitForTimeout(400);
  await expect(cosmeticPage.locator('#unchanged')).toBeVisible();
});

test('queue concurrency, pause all, and host grants render consistently', async () => {
  test.setTimeout(45000);
  const manager = await context.newPage();
  await manager.goto(`chrome-extension://${extensionId}/downloads.html`);
  await manager.getByText('Granted download hosts', { exact: true }).click();
  await expect(manager.locator('.download-grants')).toContainText('http://127.0.0.1/*');

  await manager.getByLabel('Global limit').fill('512');
  await manager.getByRole('button', { name: 'Apply limits' }).click();
  await manager.getByText('Download integration & queue settings', { exact: true }).click();
  await manager.getByLabel('Concurrent downloads').fill('1');
  await manager.getByRole('button', { name: 'Save integration settings' }).click();
  await expect(manager.getByRole('status')).toHaveText('Integration settings saved.');

  await manager.getByText('Batch URLs & grabbed links', { exact: true }).click();
  await manager
    .getByLabel('URLs or numeric patterns')
    .fill(
      'http://127.0.0.1:4180/file?size=8388608&mode=slow&key=queue-1\nhttp://127.0.0.1:4180/file?size=8388608&mode=slow&key=queue-2',
    );
  await manager.getByRole('button', { name: 'Preview batch' }).click();
  await manager.getByRole('button', { name: 'Add selected to queue' }).click();
  await expect(manager.getByRole('article')).toHaveCount(2);
  await expect(manager.locator('article[data-status="downloading"]')).toHaveCount(1, {
    timeout: 15000,
  });
  await manager.getByRole('button', { name: 'Pause all', exact: true }).click();
  await expect(manager.locator('article[data-status="downloading"]')).toHaveCount(0, {
    timeout: 15000,
  });
});
