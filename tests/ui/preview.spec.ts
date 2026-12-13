import { test, expect } from '@playwright/test';

test('preview is honest and all UI entry points render without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/popup.html');
  await expect(page.getByText(/Design preview · Load dist/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open page panel' })).toBeDisabled();
  await expect(page.getByRole('link', { name: /Downloads/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Media & streams/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Power tools/ })).toBeVisible();
  await page.goto('/media.html');
  await expect(page.getByRole('heading', { name: 'Inspect & remux media.' })).toBeVisible();
  await page.goto('/tools.html');
  await expect(page.getByRole('heading', { name: 'Power tools & site modules.' })).toBeVisible();
  await page.goto('/options.html');
  await expect(page.getByLabel('Never-touch domains')).toHaveValue(/paypal\.com/u);
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeDisabled();
  await page.getByRole('link', { name: 'Downloads', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ready for the first byte.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('system appearance follows browser preference', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/options.html');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');
  const light = await page
    .locator('html')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await page
    .locator('html')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(light).not.toBe(dark);
  await expect(page.getByLabel('Enable page tools')).toBeChecked();
});

test('narrow settings layout stays within viewport and uses labeled controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/options.html');
  await expect(page.getByLabel('Appearance')).toBeVisible();
  await page.getByLabel('Never-touch domains').fill('bank.test');
  await page.getByRole('button', { name: 'Restore default domains' }).click();
  await expect(page.getByLabel('Never-touch domains')).toHaveValue(/paypal\.com/u);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('batch preview expands 50 URLs, enforces bounds, and integration defaults off', async ({
  page,
}) => {
  await page.goto('/downloads.html');
  await page.getByText('Download integration & queue settings', { exact: true }).click();
  await expect(page.getByLabel('Intercept eligible downloads')).not.toBeChecked();
  await expect(page.getByLabel('Auto-resume durable queue')).not.toBeChecked();
  await page.getByText('Batch URLs & grabbed links', { exact: true }).click();
  await page.getByLabel('URLs or numeric patterns').fill('https://files.test/file[001-050].jpg');
  await page.getByRole('button', { name: 'Preview batch' }).click();
  await expect(page.getByText('50 URLs in preview · 50 selected (maximum 200)')).toBeVisible();
  await expect(page.getByText('https://files.test/file050.jpg', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add selected to queue' })).toBeDisabled();
  await page.getByLabel('URLs or numeric patterns').fill('https://files.test/file[1-999999].jpg');
  await page.getByRole('button', { name: 'Preview batch' }).click();
  await expect(page.getByRole('alert')).toContainText('at most 200');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('blocker dashboard stages validated imports, stays off and fits mobile/dark theme', async ({
  page,
}) => {
  await page.goto('/blocker.html');
  await expect(page.getByRole('heading', { name: 'Less noise. More control.' })).toBeVisible();
  await expect(page.getByLabel('Global protection')).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Save protection' })).toBeDisabled();
  await page.getByText('Rules & bundled sets', { exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Custom rules', exact: true })
    .fill('||ads.example^$script\n##.advertisement');
  await page.getByRole('button', { name: 'Validate & diagnose' }).click();
  await expect(page.getByRole('status')).toContainText('1 network and 1 cosmetic');
  await page.getByRole('textbox', { name: 'Custom rules', exact: true }).fill('##body');
  await page.getByRole('button', { name: 'Validate & diagnose' }).click();
  await expect(page.locator('.blocker-diagnostics')).toContainText('Line 1');
  await page.getByText('Filter list manager', { exact: true }).click();
  await page
    .getByLabel('Filter list text', { exact: true })
    .fill('||analytics.example^$third-party\n||ads.example^$redirect=noop.js');
  await page.getByRole('button', { name: 'Validate list', exact: true }).click();
  await expect(
    page.getByText('1 network · 0 cosmetic · 1 rejected · 0 comments/duplicates'),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Phase 5 workspaces render cleanly on narrow dark viewport without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const path of ['/editor.html', '/scripts.html', '/media.html', '/tools.html']) {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(errors).toEqual([]);
  }
});
