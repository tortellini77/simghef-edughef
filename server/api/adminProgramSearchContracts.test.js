import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadAdminComputedDataModule() {
  const outputDirectory = await mkdtemp(path.join(projectRoot, 'node_modules', '.tmp-admin-program-search-'));
  const result = spawnSync(
    process.execPath,
    [
      viteBin,
      'build',
      '--ssr',
      'src/components/admin/useAdminComputedData.ts',
      '--outDir',
      outputDirectory,
      '--emptyOutDir',
    ],
    {
      cwd: projectRoot,
      env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  return {
    module: await import(pathToFileURL(path.join(outputDirectory, 'useAdminComputedData.js')).href),
    cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
  };
}

test('admin program search indexes business category labels while preserving its existing criteria', async () => {
  const { module, cleanup } = await loadAdminComputedDataModule();
  const programs = [
    {
      id: 'crisis',
      title: 'Atelier Alpha',
      reference: 'CRISIS-001',
      shortDescription: 'Formation pratique',
      category: 'crisis',
      qualiopiScope: 'out_of_scope',
      subcategories: [],
    },
    {
      id: 'human_factors',
      title: 'Briefing équipe',
      reference: 'HF-002',
      shortDescription: 'Formation continue',
      category: 'human_factors',
      qualiopiScope: 'continuous_training',
      subcategories: ['critical_care'],
    },
    {
      id: 'procedures',
      title: 'Parcours opératoire',
      reference: 'PROC-003',
      shortDescription: 'Formation pratique',
      category: 'procedures',
      qualiopiScope: 'out_of_scope',
      subcategories: ['obstetrics'],
    },
    {
      id: 'regulatory',
      title: 'Mise à jour annuelle',
      reference: 'REG-004',
      shortDescription: 'Formation pratique',
      category: 'regulatory',
      qualiopiScope: 'out_of_scope',
      subcategories: ['care_units'],
    },
    {
      id: 'legacy',
      title: 'Archive historique',
      reference: 'LEG-005',
      shortDescription: undefined,
      category: 'legacy_category',
      qualiopiScope: 'legacy_scope',
      subcategories: [],
    },
  ];
  const filter = module.filterProgramsForAdminSearch;
  const matchingIds = (query) => filter(programs, query).map((program) => program.id);

  try {
    assert.strictEqual(filter(programs, '   '), programs);
    assert.deepEqual(matchingIds('atelier alpha'), ['crisis']);
    assert.deepEqual(matchingIds('HF-002'), ['human_factors']);
    assert.deepEqual(matchingIds('soins critiques'), ['human_factors']);
    assert.deepEqual(matchingIds('action de formation - formation continue'), ['human_factors']);

    assert.deepEqual(matchingIds('GESTION DE CRISES'), ['crisis']);
    assert.deepEqual(matchingIds('facteurs humains'), ['human_factors']);
    assert.deepEqual(matchingIds('PROCÉDURES'), ['procedures']);
    assert.deepEqual(matchingIds('RÉGLEMENTAIRE'), ['regulatory']);
    assert.deepEqual(matchingIds('reglementaire'), []);

    assert.deepEqual(matchingIds('formation pratique'), ['crisis', 'procedures', 'regulatory']);
    assert.deepEqual(
      filter(
        programs.filter((program) => program.id !== 'procedures'),
        'formation pratique'
      ).map((program) => program.id),
      ['crisis', 'regulatory']
    );
    assert.deepEqual(matchingIds('introuvable'), []);
    assert.deepEqual(matchingIds('archive historique'), ['legacy']);
    assert.deepEqual(matchingIds('legacy_category'), []);
  } finally {
    await cleanup();
  }
});
