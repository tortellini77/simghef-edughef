import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadVariantModules(variant, { includeAdminUtils = false } = {}) {
  const temporaryRoot = await mkdtemp(path.join(projectRoot, 'node_modules', '.tmp-site-variant-'));
  const modules = {};
  const entries = {
    templates: 'src/lib/siteVariantTemplates.ts',
    formations: 'src/data/formations.ts',
    catalog: 'src/lib/siteVariantCatalog.ts',
    variant: 'src/lib/siteVariant.ts',
  };

  if (includeAdminUtils) {
    entries.adminUtils = 'src/components/admin/adminPageUtils.ts';
  }

  try {
    for (const [name, entry] of Object.entries(entries)) {
      const outputDirectory = path.join(temporaryRoot, name);
      const result = spawnSync(
        process.execPath,
        [viteBin, 'build', '--ssr', entry, '--outDir', outputDirectory, '--emptyOutDir'],
        {
          cwd: projectRoot,
          env: { ...process.env, VITE_SITE_VARIANT: variant },
          encoding: 'utf8',
        }
      );

      assert.equal(result.status, 0, result.stderr || result.stdout);
      modules[name] = await import(pathToFileURL(path.join(outputDirectory, `${path.basename(entry, '.ts')}.js`)).href);
    }

    return {
      ...modules,
      cleanup: () => rm(temporaryRoot, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(temporaryRoot, { recursive: true, force: true });
    throw error;
  }
}

test('SIMGHEF preserves the current fallback behavior for absent and historical home customizations', async () => {
  const { templates, formations, cleanup } = await loadVariantModules('simghef');

  try {
    const historicalHome = {
      ...formations.defaultSiteHome,
      heroTitle: 'Des conférences scientifiques',
      heroTitleHighlights: [],
    };

    assert.deepEqual(templates.resolveSiteHomeForCurrentVariant(undefined), formations.defaultSiteHome);
    assert.deepEqual(templates.resolveSiteHomeForCurrentVariant(historicalHome), formations.defaultSiteHome);
    assert.strictEqual(templates.applyVariantAdminTemplates(formations.defaultAdminTemplates), formations.defaultAdminTemplates);
  } finally {
    await cleanup();
  }
});

test('conference variants preserve customized values while merging untouched defaults', async () => {
  const { templates, formations, cleanup } = await loadVariantModules('conferences');

  try {
    const customizedTemplates = {
      ...formations.defaultAdminTemplates,
      siteHome: { ...formations.defaultSiteHome, contactPhone: '' },
      siteMedia: {
        ...formations.defaultSiteMedia,
        headerBackgroundOpacity: 0,
        landingCarouselImages: [],
      },
      siteEvent: { ...formations.defaultSiteEvent, isVisible: false },
      siteResults: { ...formations.defaultSiteResults, qualityHighlights: [] },
    };
    const merged = templates.applyVariantAdminTemplates(customizedTemplates);

    assert.equal(templates.getDefaultSiteHomeForVariant().contactEmail, 'edughef@ghef.fr');
    assert.equal(templates.resolveSiteHomeForCurrentVariant(customizedTemplates.siteHome), customizedTemplates.siteHome);
    assert.equal(merged.siteHome.contactPhone, '');
    assert.equal(merged.siteMedia.headerBackgroundOpacity, 0);
    assert.deepEqual(merged.siteMedia.landingCarouselImages, []);
    assert.equal(merged.siteEvent.isVisible, false);
    assert.deepEqual(merged.siteResults.qualityHighlights, []);
  } finally {
    await cleanup();
  }
});

test('the legacy soirees variant uses the same current conference behavior', async () => {
  const { templates, formations, variant, cleanup } = await loadVariantModules('soirees');

  try {
    const customHome = { ...formations.defaultSiteHome, contactEmail: '' };

    assert.equal(templates.getDefaultSiteHomeForVariant().contactEmail, 'edughef@ghef.fr');
    assert.equal(templates.resolveSiteHomeForCurrentVariant(customHome), customHome);
    assert.equal(variant.getSiteVariantConfig().variant, 'conferences');
    assert.equal(variant.getPublicCatalogPath(), '/conferences');
  } finally {
    await cleanup();
  }
});

test('site variants preserve public catalog routes and the supplied catalog order', async () => {
  const simghef = await loadVariantModules('simghef');
  const conferences = await loadVariantModules('conferences');
  const edughef = await loadVariantModules('edughef');

  try {
    const simghefProgram = { ...simghef.formations.seedPrograms[0], id: 'simghef-1', slug: 'simghef-1' };
    const conferenceProgram = {
      ...simghef.formations.seedPrograms[1],
      id: 'conference-1',
      slug: 'conference-1',
      siteVariant: 'conferences',
    };
    const legacyConferenceProgram = {
      ...conferenceProgram,
      id: 'legacy-conference-1',
      slug: 'legacy-conference-1',
      siteVariant: 'soirees',
    };
    const inferredConferenceProgram = {
      ...conferenceProgram,
      id: 'inferred-conference-1',
      slug: 'soiree-historique',
      siteVariant: 'unknown_variant',
    };
    const programWithoutVariant = {
      ...simghefProgram,
      id: 'simghef-without-variant',
      slug: 'simghef-without-variant',
      siteVariant: undefined,
    };
    const programs = [
      simghefProgram,
      conferenceProgram,
      legacyConferenceProgram,
      inferredConferenceProgram,
      programWithoutVariant,
      { ...simghefProgram, id: 'simghef-2', slug: 'simghef-2' },
    ];

    assert.equal(simghef.variant.getSiteVariantConfig().variant, 'simghef');
    assert.equal(simghef.variant.getPublicCatalogPath(), '/formations');
    assert.equal(simghef.variant.getPublicCatalogDetailPath('simghef-1'), '/formation/simghef-1');
    assert.deepEqual(
      simghef.catalog.applyVariantPrograms(programs).map((program) => program.id),
      ['simghef-1', 'simghef-without-variant', 'simghef-2']
    );

    assert.equal(edughef.variant.getSiteVariantConfig().variant, 'edughef');
    assert.equal(edughef.variant.getPublicCatalogPath(), '/formations');
    assert.equal(edughef.variant.getPublicCatalogDetailPath('simghef-1'), '/formation/simghef-1');

    assert.equal(conferences.variant.getSiteVariantConfig().variant, 'conferences');
    assert.equal(conferences.variant.getPublicCatalogPath(), '/conferences');
    assert.equal(conferences.variant.getPublicCatalogDetailPath('conference-1'), '/conference/conference-1');
    assert.deepEqual(
      conferences.catalog.applyVariantPrograms(programs).map((program) => program.id),
      ['conference-1', 'legacy-conference-1', 'inferred-conference-1']
    );
    assert.equal(legacyConferenceProgram.siteVariant, 'soirees');
    assert.equal(inferredConferenceProgram.siteVariant, 'unknown_variant');

    assert.equal(conferences.variant.normalizeCatalogSiteVariant('conferences'), 'conferences');
    assert.equal(conferences.variant.normalizeCatalogSiteVariant('soirees'), 'conferences');
    assert.equal(conferences.variant.normalizeCatalogSiteVariant(undefined), 'simghef');
    assert.equal(conferences.variant.normalizeCatalogSiteVariant('unknown'), 'simghef');
    assert.equal(edughef.variant.getSiteVariantConfig().variant, 'edughef');
    assert.equal(edughef.variant.normalizeCatalogSiteVariant('edughef'), 'simghef');
  } finally {
    await Promise.all([simghef.cleanup(), conferences.cleanup(), edughef.cleanup()]);
  }
});

test('admin program form canonicalizes the historical soirees value without mutating its source', async () => {
  const { adminUtils, cleanup } = await loadVariantModules('simghef', { includeAdminUtils: true });

  try {
    const historicalForm = {
      ...adminUtils.createInitialProgramForm(),
      siteVariant: 'soirees',
      title: 'Conférence historique',
    };
    const sourceSnapshot = JSON.parse(JSON.stringify(historicalForm));

    const sanitized = adminUtils.sanitizeProgramFormState(historicalForm, new Map());

    assert.equal(sanitized.siteVariant, 'conferences');
    assert.equal(sanitized.title, 'Conférence historique');
    assert.deepEqual(historicalForm, sourceSnapshot);
  } finally {
    await cleanup();
  }
});
