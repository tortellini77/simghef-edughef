import { expect, test } from '@playwright/test';

test.skip(process.env.VISUAL_REVIEW !== 'yes', 'Dedicated three-variant visual run');

for (const width of [390, 1280]) {
  test(`public design fits a ${width}px viewport`, async ({ page }) => {
    const variant = process.env.VITE_SITE_VARIANT ?? 'simghef';
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(url => url.pathname.startsWith('/api/'), route => route.fulfill({ status: 503, json: { ok: false } }));
    await page.goto('/');
    const screenshot = `visual-review/${variant}-${width}.png`;
    try {
      await expect(page.locator('h1.public-heading')).toBeVisible({ timeout: 15000 });
    } catch (error) {
      await page.screenshot({ path: screenshot, animations: 'disabled' });
      throw new Error(`Page ${page.url()} | ${errors.join(', ')} | ${(await page.locator('main').first().textContent({ timeout: 1000 }).catch(() => '') ?? '').slice(0, 250)}`, { cause: error });
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const action = page.locator(variant === 'edughef' ? '.edughef-portal-card' : '.public-action--primary').first();
    await expect(action).toBeVisible();
    expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: screenshot, animations: 'disabled' });
    await page.keyboard.press('Tab');
    await action.focus();
    await expect(action).toHaveCSS('outline-style', 'solid');
  });
}
