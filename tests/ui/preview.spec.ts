import { test, expect } from '@playwright/test';

test('preview is honest and all UI entry points render without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/popup.html');
  await expect(page.getByText(/Design preview · Load dist/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open page panel' })).toBeDisabled();
  await expect(page.getByText('Phase 04 · Planned')).toBeVisible();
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
