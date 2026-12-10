import { test, expect } from '@playwright/test';
import type { BlockerPage } from '../../src/blocker/page/controller';
declare global {
  interface Window {
    blockerFixture: {
      page: BlockerPage;
      saved: string[];
      setRules(text: string): Promise<void>;
      selector(query: string): string;
      stats(): ReturnType<BlockerPage['engine']['diagnose']>;
    };
  }
}
test.beforeEach(async ({ page }) => {
  await page.goto('/tests/fixtures/blocker.html');
  await page.waitForFunction(() => Boolean(window.blockerFixture));
});
test('cosmetics protect forms/main, hide late ads, undo and disconnect cleanly', async ({
  page,
}) => {
  await expect(page.locator('#ad-banner')).toBeHidden();
  await expect(page.locator('form')).toBeVisible();
  await expect(page.locator('main')).toBeVisible();
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'advertisement';
    d.id = 'late-ad';
    document.body.append(d);
  });
  await expect(page.locator('#late-ad')).toBeHidden();
  await page.evaluate(() => window.blockerFixture.page.undo());
  await expect(page.locator('#ad-banner')).toBeVisible();
  const passes = await page.evaluate(() => window.blockerFixture.stats().passes);
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'advertisement';
    d.id = 'after-undo';
    d.textContent = 'Visible';
    document.body.append(d);
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.blockerFixture.stats().passes)).toBe(passes);
  await expect(page.locator('#after-undo')).toBeVisible();
});
test('zapper previews matching stable selectors and removes permanent rule on undo', async ({
  page,
}) => {
  await page.evaluate(() => window.blockerFixture.page.zap());
  await page.locator('.sponsored-card').first().click();
  await expect(page.getByRole('status')).toContainText('2 matches');
  await page
    .getByRole('button', { name: 'Hide permanently' })
    .isDisabled()
    .then((value) => expect(value).toBe(true));
  await page.getByRole('button', { name: 'Preview hide' }).click();
  await expect(page.locator('.sponsored-card').first()).toBeHidden();
  await page.getByRole('button', { name: 'Hide permanently' }).click();
  expect(await page.evaluate(() => window.blockerFixture.saved)).toEqual([
    'div[data-ad="sponsored"]',
  ]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.sponsored-card').first()).toBeVisible();
  expect(await page.evaluate(() => window.blockerFixture.saved)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('pageforge-blocker-ui')).toHaveCount(0);
});
test('SPA route changes reapply once and dispose removes navigation/listener work', async ({
  page,
}) => {
  await page.evaluate(() => window.blockerFixture.page.undo());
  await expect(page.locator('#ad-banner')).toBeVisible();
  await page.evaluate(() => history.pushState({}, '', '/tests/fixtures/blocker.html?route=2'));
  await expect(page.locator('#ad-banner')).toBeHidden();
  await page.evaluate(() => window.blockerFixture.page.dispose());
  await expect(page.locator('#ad-banner')).toBeVisible();
  await page.evaluate(() => history.pushState({}, '', '/tests/fixtures/blocker.html?route=3'));
  await page.waitForTimeout(1200);
  await expect(page.locator('#ad-banner')).toBeVisible();
});
test('long pages and mutation bursts are bounded; broad matches stay visible', async ({ page }) => {
  await page.evaluate(async () => {
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 20000; i++) {
      const d = document.createElement('div');
      d.className = 'ordinary-row';
      fragment.append(d);
    }
    document.body.append(fragment);
    await window.blockerFixture.setRules('##.ordinary-row');
  });
  await page.waitForTimeout(400);
  const stats = await page.evaluate(() => window.blockerFixture.stats());
  expect(stats.guarded).toBeGreaterThanOrEqual(20000);
  expect(stats.hidden).toBe(0);
  expect(stats.passes).toBeLessThan(10);
  expect(stats.queries).toBeLessThan(20);
  await page.evaluate(() => {
    for (let i = 0; i < 500; i++) {
      const d = document.createElement('span');
      document.body.append(d);
    }
  });
  await page.waitForTimeout(400);
  expect((await page.evaluate(() => window.blockerFixture.stats())).passes).toBeLessThan(15);
});
test('selector rejects hashed classes and overlay restoration is reversible', async ({ page }) => {
  await page.evaluate(async () => {
    window.blockerFixture.page.undo();
    document.body.style.overflow = 'hidden';
    await window.blockerFixture.setRules('##.promo-overlay');
  });
  await expect(page.locator('body')).toHaveCSS('overflow', 'auto');
  await page.evaluate(() => window.blockerFixture.page.undo());
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  expect(
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.className = 'css-ab1299fa221';
      document.body.append(d);
      try {
        return window.blockerFixture.selector('.css-ab1299fa221');
      } catch {
        return 'refused';
      }
    }),
  ).toBe('refused');
});

test('recycled SPA nodes restore their original style and cached-page lifecycle resumes safely', async ({
  page,
}) => {
  await expect(page.locator('#ad-banner')).toBeHidden();
  await page.locator('#ad-banner').evaluate((e) => e.classList.remove('advertisement'));
  await expect(page.locator('#ad-banner')).toBeVisible();
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  );
  await expect(page.locator('.promo-overlay')).toBeVisible();
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(page.locator('.promo-overlay')).toBeHidden();
});
