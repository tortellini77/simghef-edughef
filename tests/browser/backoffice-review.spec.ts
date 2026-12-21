import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const capture = process.env.BACKOFFICE_CAPTURE_LABEL || 'final';
const sections = [
  ['/admin/inscriptions', 'inscriptions'],
  ['/admin/presences', 'presences'],
  ['/admin/documents', 'documents'],
  ['/admin/formations', 'formations'],
  ['/admin/contenu', 'contenu'],
  ['/admin/utilisateurs', 'utilisateurs'],
  ['/admin/qualiopi', 'qualiopi'],
  ['/admin/parametres', 'parametres'],
] as const;

const secondaryViewBySection: Record<string, string> = {
  inscriptions: 'Sessions',
  presences: 'Journal documentaire',
  documents: 'Parcours & envois',
  formations: 'Nouvelle / édition',
  contenu: 'Carrousel',
  utilisateurs: 'Comptes',
  qualiopi: 'Preuves RNQ',
};

for (const width of [390, 1280]) {
  for (const theme of ['light', 'dark']) {
    test(`back-office operations remain usable at ${width}px in ${theme}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 1000 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(
        (await page.request.post('/api/admin/auth/login', {
          data: { username: 'admin', password: 'audit-test-password' },
        })).ok()
      ).toBeTruthy();

      for (const [path, name] of sections) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('main h1').first()).toBeVisible();
        await page.evaluate((nextTheme) => document.documentElement.setAttribute('data-theme', nextTheme), theme);
        await page.waitForTimeout(100);
        await page.screenshot({ path: `test-results/${capture}-backoffice-${name}-${theme}-${width}.png` });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();

        const audit = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        const issues = audit.violations.map((violation) => ({
          id: violation.id,
          nodes: violation.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
        }));

        if (capture !== 'final') {
          console.log(JSON.stringify({ name, theme, width, issues }));
        } else {
          expect(issues).toEqual([]);
        }

        const secondaryView = secondaryViewBySection[name];
        if (secondaryView) {
          const tab = page.getByRole('button', { name: secondaryView, exact: true }).first();
          await tab.click();
          await expect(tab).toHaveAttribute('aria-pressed', 'true');
        }
      }
    });
  }
}
