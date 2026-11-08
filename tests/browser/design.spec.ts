import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const capture = process.env.DESIGN_CAPTURE_LABEL || 'final';
for (const width of [390,1280]) for (const theme of ['light','dark']) {
 test(`catalogue agenda and trainer home at ${width}px in ${theme}`, async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width,height:1000});
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [path,name] of [['/formations','catalogue'],['/agenda','agenda']]) {
   await page.goto(path,{waitUntil:'domcontentloaded'});
   await expect(page.locator('main h1')).toBeVisible();
   await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
   await page.waitForTimeout(100);
   await page.screenshot({path:`test-results/${capture}-${name}-${theme}-${width}.png`,fullPage:true});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   const audit = await new AxeBuilder({page}).include('main').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
   const issues = audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
   if (capture==='before') console.log(JSON.stringify({name,theme,width,issues}));
   else expect(issues).toEqual([]);
  }
  await page.request.post('/api/auth/login',{data:{loginOrEmail:'trainer',password:'audit-test-password'}});
  await page.goto('/formateur');
  await expect(page.getByRole('heading',{name:/Bonjour trainer/})).toBeVisible();
  await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme);
  await page.waitForTimeout(100);
  await page.screenshot({path:`test-results/${capture}-portail-${theme}-${width}.png`,fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 });
}
