import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadAdminInsightsModule() {
  const outputDirectory = await mkdtemp(path.join(projectRoot, 'node_modules', '.tmp-admin-insights-'));
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--ssr', 'src/lib/adminInsights.ts', '--outDir', outputDirectory, '--emptyOutDir'],
    {
      cwd: projectRoot,
      env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  return {
    module: await import(pathToFileURL(path.join(outputDirectory, 'adminInsights.js')).href),
    cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
  };
}

test('category registration counts depend only on active participants with a known visitor profile', async () => {
  const { module, cleanup } = await loadAdminInsightsModule();

  try {
    const counts = module.getCategoryRegisteredCounts([
      {
        profile: { organization: 'ghef', discipline: 'medical' },
        participants: [{}, {}],
      },
      {
        profile: { organization: 'external', discipline: 'paramedical' },
        participants: [{}, { cancellationStatus: 'approved' }],
      },
      {
        profile: null,
        participants: [{}],
      },
      {
        profile: { organization: 'ghef', discipline: 'paramedical' },
      },
    ]);

    assert.deepEqual(counts, {
      ghef_medical: 2,
      ghef_paramedical: 0,
      external_medical: 0,
      external_paramedical: 1,
    });
  } finally {
    await cleanup();
  }
});
