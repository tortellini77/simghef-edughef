import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadSourceModule(entry) {
  const outputDirectory = await mkdtemp(path.join(os.tmpdir(), 'simghef-qualiopi-contracts-'));
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--ssr', entry, '--outDir', outputDirectory, '--emptyOutDir'],
    {
      cwd: projectRoot,
      env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const modulePath = path.join(outputDirectory, `${path.basename(entry, path.extname(entry))}.js`);

  return {
    module: await import(pathToFileURL(modulePath).href),
    cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
  };
}

function createEvidenceItem(overrides = {}) {
  return {
    id: 'evidence-1',
    criterionId: 'criterion_1',
    indicatorId: 'indicator_1',
    title: 'Information du public',
    expectedEvidence: '',
    owner: '',
    dueDate: '',
    status: 'missing',
    auditWorkflowStatus: 'draft',
    reminderNote: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('RNQ migration updates recognized criteria without altering unknown or historical references', async () => {
  const { module, cleanup } = await loadSourceModule('src/lib/rnqReferenceUpdate.ts');
  const recognizedItem = createEvidenceItem();
  const unknownTargetItem = createEvidenceItem({ id: 'evidence-unknown-target', title: 'Référence externe inconnue' });
  const historicalItem = createEvidenceItem({
    id: 'evidence-historical',
    criterionId: 'criterion_legacy',
    indicatorId: 'indicator_legacy',
    title: 'Référence historique',
  });

  try {
    const migrated = module.applyCertainRnqMigration([recognizedItem, unknownTargetItem, historicalItem], [
      {
        evidenceId: recognizedItem.id,
        title: recognizedItem.title,
        fromIndicatorId: recognizedItem.indicatorId,
        toIndicatorId: 'indicator_2',
        toCriterionId: 'criterion_2',
        confidence: 'certain',
        reason: 'Référentiel valide',
      },
      {
        evidenceId: unknownTargetItem.id,
        title: unknownTargetItem.title,
        fromIndicatorId: unknownTargetItem.indicatorId,
        toIndicatorId: 'indicator-unknown',
        toCriterionId: 'criterion_unknown',
        confidence: 'certain',
        reason: 'Import externe invalide',
      },
    ]);
    assert.deepEqual(migrated, [
      { ...recognizedItem, indicatorId: 'indicator_2', criterionId: 'criterion_2' },
      unknownTargetItem,
      historicalItem,
    ]);
  } finally {
    await cleanup();
  }
});

test('historical Qualiopi evidence gets the server-compatible audit workflow default', async () => {
  const { module, cleanup } = await loadSourceModule('src/lib/storage.ts');
  const preservedItem = createEvidenceItem({
    id: 'historical-validated',
    auditWorkflowStatus: 'validated',
    relatedProgramId: '',
    relatedDocumentTitle: '',
    sourceKind: 'manual',
  });
  const values = new Map([
    ['simuweb_data_version', 'server-only-business-state-2026-04-30'],
    [
      'simuweb_qualiopi_evidence',
      JSON.stringify([
        createEvidenceItem({ id: 'historical-ready', status: 'ready', auditWorkflowStatus: undefined }),
        createEvidenceItem({ id: 'historical-to-review', status: 'to_review', auditWorkflowStatus: undefined }),
        createEvidenceItem({ id: 'historical-missing', auditWorkflowStatus: undefined }),
        preservedItem,
      ]),
    ],
  ]);
  const previousWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  };

  try {
    const items = module.getQualiopiEvidenceItems();
    assert.equal(items.find((item) => item.id === 'historical-ready')?.auditWorkflowStatus, 'to_verify');
    assert.equal(items.find((item) => item.id === 'historical-to-review')?.auditWorkflowStatus, 'to_verify');
    assert.equal(items.find((item) => item.id === 'historical-missing')?.auditWorkflowStatus, 'draft');
    assert.equal(items.find((item) => item.id === 'historical-validated')?.auditWorkflowStatus, 'validated');

    const persistedItems = JSON.parse(values.get('simuweb_qualiopi_evidence'));
    assert.equal(persistedItems.length, 4);
    assert.equal(persistedItems.find((item) => item.id === 'historical-ready').auditWorkflowStatus, 'to_verify');
    assert.equal(persistedItems.find((item) => item.id === 'historical-to-review').auditWorkflowStatus, 'to_verify');
    assert.equal(persistedItems.find((item) => item.id === 'historical-missing').auditWorkflowStatus, 'draft');
    assert.deepEqual(persistedItems.find((item) => item.id === 'historical-validated'), preservedItem);
  } finally {
    globalThis.window = previousWindow;
    await cleanup();
  }
});
