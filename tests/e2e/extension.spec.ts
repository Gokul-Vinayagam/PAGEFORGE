import { test, expect, chromium } from '@playwright/test';
import type { BrowserContext, Worker } from '@playwright/test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

let context: BrowserContext;
let worker: Worker;
let extensionId: string;
let temporary: string;
let extension: string;
let profile: string;

async function launch(): Promise<void> {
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
  manifest.host_permissions = ['http://127.0.0.1/*'];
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
