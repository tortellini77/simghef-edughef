import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const profile = { organization: 'external', discipline: 'paramedical', isManager: false, isIntern: false };
async function participant(page: import('@playwright/test').Page) {
  expect((await page.request.post('/api/auth/login', { data: { loginOrEmail:'owner', password:'audit-test-password' } })).ok()).toBeTruthy();
  await page.request.put('/api/visitor-profile', { data: { profile, confirmed: true } });
}
test('public startup avoids administrative lists and unknown pages recover', async ({ page }) => {
  const forbidden: string[] = [];
  page.on('request', (req) => { if (/\/api\/(?:admin|registrations|check-ins)/.test(req.url())) forbidden.push(req.url()); });
  await page.goto('/adresse-inexistante');
  await expect(page.getByRole('heading', { name:'Page introuvable' })).toBeVisible();
  expect(forbidden).toEqual([]);
});
for (const width of [390, 1280]) {
  test(`registration modal contains and restores focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await participant(page);
    await page.goto('/formation/programme-test');
    const trigger = page.getByRole('button', { name: /Déposer une demande d.inscription/ }).first();
    await trigger.click();
    const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBeTruthy();
    }
    const accessibility = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(accessibility.violations.map((v) => ({ id:v.id, nodes:v.nodes.map((n) => n.target) }))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: `test-results/inscription-${width}.png` });
    await page.keyboard.press('Escape'); await expect(dialog).not.toBeVisible(); await expect(trigger).toBeFocused();
  });
}
test('trainer sees assigned mission and cannot load another session', async ({ page }) => {
  await page.request.post('/api/auth/login', { data: { loginOrEmail:'trainer', password:'audit-test-password' } });
  await page.goto('/formateur/missions');
  await expect(page.getByText('Programme de recette', { exact:true })).toBeVisible();
  await page.goto('/formateur/missions/conference-session');
  await expect(page.getByText(/Accès refusé|affect|Impossible|introuvable/i).first()).toBeVisible();
});
test('individual trainer opens the assigned Jour J session and records attendance', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: { loginOrEmail:'trainer', password:'audit-test-password' } })).status()).toBe(200);
  const { programs } = await (await page.request.get('/api/formations')).json();
  const dayProgram = programs.find((program: { id: string }) => program.id === 'jour-j');
  expect(dayProgram.sessions.find((session: { id: string }) => session.id === 'session-today')).not.toHaveProperty('trainerIds');

  await page.goto('/formateur/missions/session-today');
  await page.getByRole('link', { name:'Ouvrir le parcours Jour J' }).click();
  await page.getByRole('button', { name:/Parcours Jour J formateur.*Votre session du jour/ }).click();
  await expect(page.getByRole('heading', { name:'Émargement des formateurs' })).toBeVisible();
  const sessionSelect = page.locator('select').filter({ has: page.locator('option[value="session-today"]') });
  await expect(sessionSelect).toHaveValue('session-today');
  await expect(sessionSelect.locator('option[value="second-today"]')).toHaveCount(1);
  await expect(sessionSelect.locator('option[value="other-today"]')).toHaveCount(0);

  const firstName = page.getByRole('textbox', { name:'Prénom', exact:true });
  await expect(firstName).toHaveValue('trainer');
  await firstName.fill('Camille');
  await page.getByRole('textbox', { name:'Nom', exact:true }).fill('Recette');
  const canvas = page.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 25, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 75, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name:'Valider les formateurs' }).click();
  await expect(page.getByText('Émargement formateurs enregistré pour la session.')).toBeVisible();

  const attendance = await page.request.get('/api/check-in-trainer-attendance/session-today');
  expect(attendance.status()).toBe(200);
  expect((await attendance.json()).records).toEqual([
    expect.objectContaining({ firstName:'Camille', lastName:'Recette', signatureDataUrl:expect.stringMatching(/^data:image\/png;base64,/) }),
  ]);
  expect((await page.request.get('/api/check-in-trainer-attendance/other-today')).status()).toBe(403);
  await page.goto('/jour-j-formateur?session=other-today');
  await page.getByRole('button', { name:/Parcours Jour J formateur.*Votre session du jour/ }).click();
  await expect(sessionSelect).not.toHaveValue('other-today');
});

test('shared Jour J account retains the console and stays outside the individual portal', async ({ page }) => {
  expect((await page.request.post('/api/trainer/auth/login', { data: { username:'recette-partage', password:'audit-test-password' } })).status()).toBe(200);
  await page.goto('/jour-j-formateur');
  await expect(page.getByRole('heading', { name:'Émargement des formateurs' })).toBeVisible();
  await expect(page.locator('option[value="other-today"]')).toHaveCount(1);
  expect((await page.request.get('/api/trainer/missions')).status()).toBe(401);
});

test('trainer documents and explicit mission confirmation work on mobile and desktop', async ({ page }) => {
  await page.request.post('/api/auth/login', { data:{ loginOrEmail:'trainer', password:'audit-test-password' } });
  for (const width of [390,1280]) {
    await page.setViewportSize({width,height:1000});
    await page.goto('/formateur/missions/session');
    await expect(page.getByRole('link',{name:'Support formateur',exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Support partagé',exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Support historique',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'J’ai pris connaissance et je confirme ma mission'})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({path:`test-results/lot3-mission-${width}.png`,fullPage:true});
  }
  const download = page.waitForEvent('download');
  await page.getByRole('link',{name:'Télécharger mon ordre de mission PDF'}).click();
  expect((await download).suggestedFilename()).toMatch(/ordre-mission-v\d+\.pdf/);
  await page.getByRole('button',{name:'J’ai pris connaissance et je confirme ma mission'}).click();
  await expect(page.locator('p').filter({hasText:/Version \d+ · Mission confirmée/})).toBeVisible();
  await page.reload();
  await expect(page.locator('p').filter({hasText:/Version \d+ · Mission confirmée/})).toBeVisible();
});

test('document administration shows mission history and confirmation', async ({ page }) => {
  await page.request.post('/api/admin/auth/login',{data:{username:'admin',password:'audit-test-password'}});
  await page.goto('/admin');
  await page.getByRole('link',{name:'Documents',exact:true}).click();
  const panel = page.locator('section[aria-labelledby="admin-mission-orders"]');
  await expect(panel.getByRole('heading',{name:'Ordres de mission formateurs'})).toBeVisible();
  await expect(panel.getByText(/Confirmation le/).first()).toBeVisible();
  const uncertain = panel.getByRole('listitem').filter({has:page.getByRole('button',{name:'Absence d’envoi vérifiée — reprendre'})});
  for (const width of [390,1280]) {
    await page.setViewportSize({width,height:1000});
    await uncertain.scrollIntoViewIfNeeded();
    await expect(uncertain.getByRole('button',{name:'Envoi vérifié dans la messagerie'})).toBeVisible();
    await expect(uncertain.getByRole('button',{name:'Absence d’envoi vérifiée — reprendre'})).toBeVisible();
    expect(await uncertain.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBeTruthy();
    await page.screenshot({path:`test-results/lot3-administration-${width}.png`});
  }
  await expect(uncertain).toContainText('Envoi à vérifier');
  await expect(uncertain.getByRole('button',{name:'Reprendre l’envoi',exact:true})).toHaveCount(0);
  await uncertain.getByRole('button',{name:'Absence d’envoi vérifiée — reprendre'}).click();
  await expect(panel.getByRole('button',{name:'Absence d’envoi vérifiée — reprendre'})).toHaveCount(0);
  const result = await (await page.request.get('/api/admin/trainer-mission-orders')).json();
  const latest = result.orders.find((order: {sessionId:string}) => order.sessionId==='smtp-session');
  expect(latest.mailStatus).toBe('queued');
  expect(latest.deliveryUncertain).toBeFalsy();
});

test('admin survives bootstrap and restricted secretary cannot write a formation', async ({ page }) => {
  expect((await page.request.post('/api/admin/auth/login', { data:{ username:'admin', password:'audit-test-password' } })).ok()).toBeTruthy();
  await page.goto('/admin/formations');
  const context = await (await page.request.get('/api/client-context')).json(); expect(context.adminSession).toBeTruthy();
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.reload(); expect((await (await page.request.get('/api/client-context')).json()).adminSession).toBeTruthy();
  expect(errors).toEqual([]);
  await page.goto('/jour-j-formateur');
  await expect(page.getByRole('heading', { name:'Émargement des formateurs' })).toBeVisible();
  await expect(page.locator('option[value="other-today"]')).toHaveCount(1);
  await page.request.post('/api/admin/auth/login', { data:{ username:'secretaire', password:'audit-test-password' } });
  expect((await page.request.put('/api/formations/program', { data:{} })).status()).toBe(403);
});

test('Excel parsing uses the worker and rejects oversized or malformed files', async ({ page }) => {
  await page.goto('/adresse-inexistante');
  await expect(page.getByRole('heading', { name:'Page introuvable' })).toBeVisible();
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Nom','Prénom','Profession','Site','Service'],['Recette','Élodie','IDE','Site test','Service test']]), 'Candidats');
  const bytes = Array.from(new Uint8Array(XLSX.write(workbook, { type:'array',bookType:'xlsx' })));
  const legacyBytes = Array.from(new Uint8Array(XLSX.write(workbook, { type:'array',bookType:'biff8' })));
  const csvBytes = Array.from(new Uint8Array(XLSX.write(workbook, { type:'array',bookType:'csv' })));
  const result = await page.evaluate(async ({ data, legacyBytes, csvBytes }) => {
    const { parseSessionCandidateImportFile } = await import('/src/lib/sessionCandidateImport.ts');
    const entries = await parseSessionCandidateImportFile(new File([new Uint8Array(data)], 'recette.xlsx'));
    const legacy = await parseSessionCandidateImportFile(new File([new Uint8Array(legacyBytes)], 'recette.xls'));
    const csv = await parseSessionCandidateImportFile(new File([new Uint8Array(csvBytes)], 'recette.csv'));
    let oversized = ''; let malformed = '';
    try { await parseSessionCandidateImportFile(new File([new Uint8Array(6*1024*1024)],'large.xlsx')); } catch (error) { oversized = String(error); }
    try { await parseSessionCandidateImportFile(new File([new Uint8Array([0,1,2,3])],'invalide.xlsx')); } catch (error) { malformed = String(error); }
    return { entries, legacy, csv, oversized, malformed };
  }, { data:bytes, legacyBytes, csvBytes });
  expect(result.entries).toEqual([{ firstName:'Élodie',lastName:'Recette',role:'IDE',site:'Site test',service:'Service test',sortOrder:0 }]);
  expect(result.legacy).toEqual(result.entries); expect(result.csv).toEqual(result.entries);
  expect(result.oversized).toContain('5 Mo'); expect(result.malformed).toBeTruthy();
});
for (const width of [390,1280]) {
 test(`trainer preparation and personal development remain usable at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  expect((await page.request.post('/api/auth/login',{data:{loginOrEmail:'trainer',password:'audit-test-password'}})).status()).toBe(200);
  await page.goto('/formateur/missions/session');
  await expect(page.getByRole('heading',{name:'Préparer mon intervention'})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Le groupe/})).toBeVisible();
  await page.getByRole('link',{name:'Bilan & progression',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Bilan & progression',exact:true})).toBeVisible();
  await page.getByLabel('Objectif',{exact:true}).fill(`Briefing mobile ${width}`);
  await page.getByLabel('Actions et éléments de suivi').fill('Partager une trame de briefing et la réévaluer ensemble.');
  await page.getByRole('button',{name:'Proposer cet objectif'}).click();
  await expect(page.getByRole('heading',{name:`Briefing mobile ${width}`})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.screenshot({path:`test-results/progression-${width}.png`,fullPage:true});
  const audit=await new AxeBuilder({page}).include('main').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await page.getByRole('link',{name:'Mon dossier',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Mon dossier annuel'})).toBeVisible();
  await expect(page.getByRole('heading',{name:/2026 · Validé/})).toBeVisible();
  await expect(page.getByRole('link',{name:/cv-2026.pdf/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.screenshot({path:`test-results/dossier-${width}.png`,fullPage:true});
 });
}
for(const width of [390,1280]){
 test(`public home controls avoid the introduction at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.goto('/');
  const pause=page.getByRole('button',{name:'Mettre en pause',exact:true});await expect(pause).toBeVisible();await pause.click();await expect(page.getByRole('button',{name:'Reprendre les images'})).toHaveAttribute('aria-pressed','true');
  const previous=await page.getByRole('button',{name:'Image précédente'}).boundingBox();const intro=await page.locator('.hero-body-text').first().boundingBox();expect(previous!.y).toBeGreaterThan(intro!.y+intro!.height);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect(await page.getByText('satisfaction', { exact:true }).first().evaluate(element => {
    const box = element.getBoundingClientRect();
    return box.right <= innerWidth && element.scrollWidth <= element.clientWidth;
  })).toBeTruthy();
  await page.evaluate(() => window.scrollTo(0, 0));await page.screenshot({path:`test-results/accueil-${width}.png`,fullPage:true});
 });
}
for(const width of [390,1280]){
 test(`administration can review trainer development at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});expect((await page.request.post('/api/admin/auth/login',{data:{username:'admin',password:'audit-test-password'}})).status()).toBe(200);
  await page.goto('/admin/utilisateurs?vue=accounts');await expect(page.getByRole('heading',{name:'Suivi pédagogique des formateurs'})).toBeVisible();
  await page.getByRole('combobox',{name:'Formateur',exact:true}).selectOption('trainer');await expect(page.getByRole('heading',{name:'2026 · Validé'})).toBeVisible();
  const audit=await new AxeBuilder({page}).include('[aria-labelledby="trainer-development-title"]').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(audit.violations.map(v=>v.id)).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();await page.screenshot({path:`test-results/suivi-formateur-admin-${width}.png`,fullPage:true});
 });
}

for (const theme of ['light', 'dark']) {
 test(`polished portal is readable in ${theme} mode on tablet`, async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1000 });
  await page.request.post('/api/auth/login', { data: { loginOrEmail:'trainer', password:'audit-test-password' } });
  await page.goto('/formateur/progression');
  await expect(page.getByRole('heading', { name:'Bilan & progression', exact:true })).toBeVisible();
  await page.evaluate((theme) => document.documentElement.setAttribute('data-theme', theme), theme);
  await expect(page.getByRole('link', { name:'Bilan & progression', exact:true })).toHaveAttribute('aria-current', 'page');
  const upload = page.getByLabel('Ajouter un justificatif PDF').first();
  await upload.focus();
  await expect(upload).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  const audit = await new AxeBuilder({ page }).include('main').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(audit.violations.map(v => ({ id:v.id, nodes:v.nodes.map(n => n.target) }))).toEqual([]);
  await page.screenshot({ path:`test-results/progression-${theme}-768.png`, fullPage:true });
 });
}
