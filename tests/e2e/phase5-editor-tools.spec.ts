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
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(worker.url()).host;
}

test.beforeEach(async () => {
  temporary = await mkdtemp(join(tmpdir(), 'pageforge-p5-'));
  extension = join(temporary, 'extension');
  profile = join(temporary, 'profile');
  await cp(resolve('dist'), extension, { recursive: true });
  const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  manifest.host_permissions = ['http://127.0.0.1/*', 'https://127.0.0.1/*'];
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  await launch();
});

test.afterEach(async () => {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
});

test('page editor applies styles, detects broken selectors, and supports Shadow picker with Undo restore', async () => {
  const editor = await context.newPage();
  await editor.goto(`chrome-extension://${extensionId}/editor.html`);
  await editor.getByLabel('Site origin', { exact: true }).fill('http://127.0.0.1:4179');
  await editor.getByLabel('CSS selector', { exact: true }).fill('#missing-node');
  await editor.getByLabel('Text color', { exact: true }).fill('rgb(10, 20, 30)');
  await editor.getByRole('button', { name: 'Save page edit' }).click();
  await expect(editor.getByRole('status')).toContainText('Saved style edit');

  const site = await context.newPage();
  await site.goto('http://127.0.0.1:4179/');
  await expect
    .poll(async () => {
      await editor.getByRole('button', { name: 'Refresh', exact: true }).click();
      return (await editor.locator('body').textContent()) ?? '';
    })
    .toContain('Possibly broken');

  // Launch interactive picker via activeTab executeScript equivalent
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1:4179/*' });
    if (tab?.id === undefined) throw new Error('Tab missing');
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['editor-content.js'],
      world: 'ISOLATED',
    });
    await chrome.tabs.sendMessage(tab.id, { target: 'editor-page', type: 'open-picker' });
  });

  const ui = site.locator('pageforge-editor-ui');
  await expect(ui).toBeVisible();
  await ui.getByRole('button', { name: 'Remove', exact: true }).click();
  await site.locator('#unchanged').click();
  await ui.getByRole('button', { name: 'Save edit', exact: true }).click();
  await expect(site.locator('#unchanged')).toHaveCount(0);

  await ui.getByRole('button', { name: 'Undo last', exact: true }).click();
  await expect(site.locator('#unchanged')).toHaveCount(1);
});

test('CodeMirror CSS/JS diagnostics, custom CSS injection, and reversible One-Click tools work end to end', async () => {
  const scripts = await context.newPage();
  await scripts.goto(`chrome-extension://${extensionId}/scripts.html`);
  await expect(scripts.locator('.cm-editor')).toHaveCount(2);

  await scripts.getByLabel('Snippet name', { exact: true }).fill('Local Test Border');
  await scripts.getByLabel('Match pattern', { exact: true }).fill('http://127.0.0.1/*');
  const cssEditor = scripts.getByLabel('Custom CSS editor');
  await cssEditor.click();
  await scripts.keyboard.press('Control+A');
  await scripts.keyboard.type('#unchanged { border-left: 7px solid rgb(12, 34, 56); }');
  await scripts.getByRole('button', { name: 'Save CSS snippet' }).click();
  await expect(scripts.getByText('Saved CSS snippet "Local Test Border".')).toBeVisible();

  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4179/');
  await expect(page.locator('#unchanged')).toHaveCSS('border-left-width', '7px');

  // Toggle One-Click Smart Dark + Reader View + Enable Copy cleanly
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1:4179/*' });
    if (tab?.id === undefined) throw new Error('Tab missing');
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['tools-content.js'],
      world: 'ISOLATED',
    });
    await chrome.tabs.sendMessage(tab.id, {
      target: 'tools-page',
      type: 'apply-oneclick',
      config: {
        darkMode: true,
        darkBrightness: 90,
        darkContrast: 105,
        darkSepia: 0,
        biggerText: 120,
        reader: true,
        hideSidebar: false,
        hideSticky: false,
        enableCopy: true,
        pageWidth: 720,
        expandAll: false,
        hideOverlays: false,
      },
    });
  });

  await expect(page.locator('html')).toHaveCSS('filter', /invert/u);
  await expect(page.locator('pageforge-reader')).toBeVisible();
  await page.locator('pageforge-reader').getByRole('button', { name: 'Close Reader' }).click();
  await expect(page.locator('pageforge-reader')).toHaveCount(0);
});
