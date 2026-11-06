import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`public design fits a ${width}px viewport`, async ({ page }) => {
    const variant = process.env.VITE_SITE_VARIANT ?? 'simghef';
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/**', route => route.fulfill({ json: { ok: true, formations: [], programs: [] } }));
    await page.goto('/');
    await expect(page.locator('h1.public-heading')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const action = page.locator(variant === 'edughef' ? '.edughef-portal-card' : '.public-action--primary').first();
    await expect(action).toBeVisible();
    expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: `visual-review/${variant}-${width}.png`, animations: 'disabled' });
    await page.keyboard.press('Tab');
    await action.focus();
    await expect(action).toHaveCSS('outline-style', 'solid');
  });
}
