import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadActionModule() {
  const outputDirectory = await mkdtemp(path.join(os.tmpdir(), 'simghef-qualiopi-ai-action-'));
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--ssr', 'src/lib/qualiopiAiSuggestionsAction.ts', '--outDir', outputDirectory, '--emptyOutDir'],
    {
      cwd: projectRoot,
      env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  return {
    module: await import(pathToFileURL(path.join(outputDirectory, 'qualiopiAiSuggestionsAction.js')).href),
    cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
  };
}

function createFallbackReport() {
  return {
    mode: 'qualiopi_suggestions',
    title: 'Analyse Qualiopi',
    subtitle: 'Synthèse',
    generatedAt: '2026-01-01T00:00:00.000Z',
    generator: 'fallback',
    model: null,
    summary: 'Rapport de secours',
    keyFindings: ['Constat initial'],
    recommendations: ['Action initiale'],
    sections: [],
  };
}

test('AI suggestion failure keeps Qualiopi data unchanged and reports the API message as an error', async () => {
  const { module, cleanup } = await loadActionModule();
  const evidenceItems = [{ id: 'evidence-1', status: 'ready' }];
  const promptData = { evidenceItems };
  const promptBefore = JSON.stringify(promptData);
  const feedbacks = [];
  const reports = [];
  const loadingStates = [];
  const openedReports = [];
  const events = [];
  const failureMessage = 'Le serveur de génération ne répond pas pour le moment. Merci de réessayer.';

  try {
    await module.generateQualiopiSuggestionsAiReport({
      promptData,
      fallbackReport: createFallbackReport(),
      generateAiInsights: async (kind, receivedPromptData) => {
        events.push('api');
        assert.equal(kind, 'qualiopi_suggestions');
        assert.strictEqual(receivedPromptData, promptData);
        return { ok: false, message: failureMessage };
      },
      mergeAiReport: () => {
        throw new Error('The merge must not run after an API failure.');
      },
      setSuggestionsAiReport: (report) => {
        events.push('report');
        reports.push(report);
      },
      setIsGenerating: (value) => {
        events.push('loading');
        loadingStates.push(value);
      },
      openStoredAiReport: (report) => {
        events.push('open');
        openedReports.push(report);
      },
      setFeedback: (feedback) => {
        events.push('feedback');
        feedbacks.push(feedback);
      },
      now: () => new Date('2026-02-03T04:05:06.000Z'),
    });

    assert.deepEqual(events, ['api', 'report', 'loading', 'open', 'feedback']);
    assert.deepEqual(loadingStates, [false]);
    assert.equal(reports.length, 1);
    assert.strictEqual(openedReports[0], reports[0]);
    assert.deepEqual(feedbacks, [{ tone: 'error', message: failureMessage }]);
    assert.equal(feedbacks.some((feedback) => feedback.tone === 'success'), false);
    assert.equal(JSON.stringify(promptData), promptBefore);
    assert.deepEqual(evidenceItems, [{ id: 'evidence-1', status: 'ready' }]);
  } finally {
    await cleanup();
  }
});

test('AI suggestion success preserves the existing success path and effect order', async () => {
  const { module, cleanup } = await loadActionModule();
  const feedbacks = [];
  const reports = [];
  const events = [];
  const fallbackReport = createFallbackReport();

  try {
    await module.generateQualiopiSuggestionsAiReport({
      promptData: { source: 'existing-qualiopi-data' },
      fallbackReport,
      generateAiInsights: async () => ({
        ok: true,
        report: { ...fallbackReport, title: 'Analyse enrichie' },
        generator: 'openai',
        model: 'gpt-test',
        message: 'Analyse IA générée.',
      }),
      mergeAiReport: (baseReport, narrativeReport) => ({
        ...baseReport,
        ...narrativeReport,
      }),
      setSuggestionsAiReport: (report) => {
        events.push('report');
        reports.push(report);
      },
      setIsGenerating: (value) => {
        events.push(`loading:${value}`);
      },
      openStoredAiReport: () => {
        events.push('open');
      },
      setFeedback: (feedback) => {
        events.push('feedback');
        feedbacks.push(feedback);
      },
      now: () => new Date('2026-02-03T04:05:06.000Z'),
    });

    assert.deepEqual(events, ['report', 'loading:false', 'open', 'feedback']);
    assert.equal(reports[0].title, 'Analyse enrichie');
    assert.equal(reports[0].generator, 'openai');
    assert.deepEqual(feedbacks, [{ tone: 'success', message: 'Analyse IA générée.' }]);
  } finally {
    await cleanup();
  }
});
