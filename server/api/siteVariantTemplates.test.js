import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadVariantModules(variant) {
  const temporaryRoot = await mkdtemp(path.join(os.tmpdir(), 'simghef-site-variant-'));
  const modules = {};

  for (const [name, entry] of Object.entries({
    templates: 'src/lib/siteVariantTemplates.ts',
    formations: 'src/data/formations.ts',
  })) {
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
  const { templates, formations, cleanup } = await loadVariantModules('soirees');

  try {
    const customHome = { ...formations.defaultSiteHome, contactEmail: '' };

    assert.equal(templates.getDefaultSiteHomeForVariant().contactEmail, 'edughef@ghef.fr');
    assert.equal(templates.resolveSiteHomeForCurrentVariant(customHome), customHome);
  } finally {
    await cleanup();
  }
});
