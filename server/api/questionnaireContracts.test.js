import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createQuestionnaireGenerationService } from './questionnaireGenerationService.js';
import { createServerBusinessHelpers } from './serverBusinessService.js';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadSourceModule(entry) {
  const outputDirectory = await mkdtemp(
    path.join(projectRoot, 'node_modules', '.tmp-questionnaire-contracts-'),
  );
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

test('JSON questionnaire import preserves valid question contracts and rejects an empty definition', async () => {
  const { module, cleanup } = await loadSourceModule('src/lib/questionnaires.ts');
  const fallback = {
    stage: 'pre_test',
    enabled: true,
    title: 'Titre par défaut',
    description: 'Description par défaut',
    scoringMode: 'none',
    questions: [],
  };

  try {
    const imported = module.parseImportedProgramQuestionnaire(
      'pre_test',
      JSON.stringify({
        enabled: false,
        title: ' Questionnaire importé ',
        description: '',
        scoringMode: 'sum',
        questions: [
          {
            id: 'single',
            prompt: ' Question simple ',
            description: '',
            kind: 'single_choice',
            evaluationMode: 'knowledge_check',
            audience: 'medical',
            required: false,
            placeholder: '',
            options: [
              { id: 'single-no', label: 'Non', value: 'no', score: 0 },
              { id: 'single-yes', label: 'Oui', value: 'yes', score: 1 },
            ],
            correctOptionValue: 'yes',
          },
          {
            id: 'multiple',
            prompt: 'Question multiple',
            kind: 'multiple_choice',
            evaluationMode: 'knowledge_check',
            audience: 'paramedical',
            required: true,
            options: [{ id: 'multiple-a', label: 'Option A', value: 'a', score: 0 }],
            correctOptionValues: [],
          },
          {
            id: 'text',
            prompt: 'Commentaire libre',
            kind: 'text',
            evaluationMode: 'knowledge_check',
            required: false,
            placeholder: '',
            options: [{ id: 'ignored', label: 'Ignorée', value: 'ignored', score: 0 }],
          },
        ],
      }),
      fallback
    );

    assert.equal(imported.enabled, false);
    assert.equal(imported.title, 'Questionnaire importé');
    assert.equal(imported.description, 'Description par défaut');
    assert.equal(imported.scoringMode, 'sum');
    assert.deepEqual(imported.questions.map(({ id, kind }) => ({ id, kind })), [
      { id: 'single', kind: 'single_choice' },
      { id: 'multiple', kind: 'multiple_choice' },
      { id: 'text', kind: 'text' },
    ]);
    assert.equal(imported.questions[0].required, false);
    assert.equal(imported.questions[0].description, '');
    assert.equal(imported.questions[0].placeholder, '');
    assert.equal(imported.questions[0].options[0].score, 0);
    assert.deepEqual(imported.questions[1].correctOptionValues, []);
    assert.equal(imported.questions[2].evaluationMode, 'self_assessment');
    assert.deepEqual(imported.questions[2].options, []);

    assert.throws(
      () =>
        module.parseImportedProgramQuestionnaire(
          'pre_test',
          JSON.stringify({ questions: [null, { prompt: '' }, { prompt: 'Sans option', kind: 'single_choice' }] }),
          fallback
        ),
      /Aucune question valide/
    );
  } finally {
    await cleanup();
  }
});

test('questionnaire source normalization preserves URL, generated and imported modes', async () => {
  const { module, cleanup } = await loadSourceModule('src/lib/storage.ts');

  try {
    assert.deepEqual(
      module.normalizeProgramQuestionnaireConfig('pre_test', {
        isActive: false,
        sourceMode: 'url',
        externalUrl: ' https://example.test/questionnaire ',
        knowledgeAudiences: ['medical', 'invalid', 'medical', 'paramedical'],
      }),
      {
        stage: 'pre_test',
        isActive: false,
        sourceMode: 'url',
        externalUrl: 'https://example.test/questionnaire',
        knowledgeAudiences: ['medical', 'paramedical'],
      }
    );

    for (const sourceMode of ['json_import', 'ai_generated']) {
      const normalized = module.normalizeProgramQuestionnaireConfig('post_test', {
        isActive: false,
        sourceMode,
        definition: {
          enabled: false,
          title: 'Historique',
          description: '',
          scoringMode: 'sum',
          questions: [
            {
              id: 'historical-question',
              prompt: 'Question historique',
              kind: 'multiple_choice',
              evaluationMode: 'knowledge_check',
              required: false,
              options: [{ id: 'zero', label: 'Zéro', value: 'zero', score: 0 }],
              correctOptionValues: [],
            },
          ],
        },
      });

      assert.equal(normalized.sourceMode, sourceMode);
      assert.equal(normalized.isActive, false);
      assert.equal(normalized.definition.enabled, false);
      assert.equal(normalized.definition.questions[0].required, false);
      assert.equal(normalized.definition.questions[0].options[0].score, 0);
      assert.deepEqual(normalized.definition.questions[0].correctOptionValues, []);
    }

    assert.equal(
      module.normalizeProgramQuestionnaireConfig('follow_up', {
        sourceMode: 'url',
        externalUrl: '',
      }),
      undefined
    );
  } finally {
    await cleanup();
  }
});

test('automatic generation preserves question order and includes the free-text question', async () => {
  const { module, cleanup } = await loadSourceModule('src/lib/questionnaires.ts');

  try {
    const generated = module.generateQuestionnaireDraft({
      stage: 'pre_test',
      title: '',
      scenario: 'Prioriser les actions',
      objectives: 'Communiquer efficacement;Coordonner l’équipe',
      questionCount: 4,
    });

    assert.equal(generated.stage, 'pre_test');
    assert.equal(generated.questions.length, 4);
    assert.equal(generated.questions.at(-1).kind, 'text');
    assert.equal(generated.questions.at(-1).required, false);
    assert.deepEqual(generated.questions.at(-1).options, []);
    assert.ok(generated.questions.slice(0, -1).some((question) => question.evaluationMode === 'knowledge_check'));
    assert.ok(generated.questions.flatMap((question) => question.options).some((option) => option.score === 0));
  } finally {
    await cleanup();
  }
});

test('historical questionnaire templates remain readable and save without losing normalized data', async () => {
  const { module, cleanup } = await loadSourceModule('src/lib/storage.ts');
  const values = new Map([
    ['simuweb_data_version', 'server-only-business-state-2026-04-30'],
    [
      'simuweb_templates',
      JSON.stringify({
        candidateQuestionnaires: {
          pre_test: {
            stage: 'pre_test',
            enabled: false,
            title: 'Questionnaire historique',
            description: '',
            scoringMode: 'sum',
            questions: [
              {
                id: 'historical-text',
                prompt: 'Commentaire historique',
                kind: 'text',
                evaluationMode: 'self_assessment',
                required: false,
                placeholder: '',
                options: [],
              },
              {
                id: 'historical-choice',
                prompt: 'Choix historique',
                kind: 'multiple_choice',
                evaluationMode: 'knowledge_check',
                audience: 'medical',
                required: true,
                options: [{ id: 'choice-zero', label: 'Choix zéro', value: 'zero', score: 0 }],
                correctOptionValues: [],
              },
            ],
          },
        },
      }),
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
    const templates = module.getAdminTemplates();
    const preTest = templates.candidateQuestionnaires.pre_test;

    assert.equal(preTest.enabled, false);
    assert.deepEqual(preTest.questions.map(({ id, kind }) => ({ id, kind })), [
      { id: 'historical-text', kind: 'text' },
      { id: 'historical-choice', kind: 'multiple_choice' },
    ]);
    assert.equal(preTest.questions[0].required, false);
    assert.deepEqual(preTest.questions[0].options, []);
    assert.equal(preTest.questions[1].options[0].score, 0);
    assert.deepEqual(preTest.questions[1].correctOptionValues, []);

    module.saveAdminTemplates(templates);
    assert.deepEqual(
      JSON.parse(values.get('simuweb_templates')).candidateQuestionnaires.pre_test,
      JSON.parse(JSON.stringify(preTest))
    );
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
    await cleanup();
  }
});

test('program serialization preserves activation and knowledge audiences for every source mode', async () => {
  const { module, cleanup } = await loadSourceModule('src/components/admin/adminPageUtils.ts');

  try {
    const form = module.createInitialProgramForm();
    form.id = 'program-characterization';
    form.title = 'Programme de caractérisation';
    form.questionnaireOverrides = {
      pre_test: {
        stage: 'pre_test',
        isActive: false,
        sourceMode: 'json_import',
        knowledgeAudiences: ['medical'],
        definition: {
          stage: 'pre_test',
          enabled: false,
          title: 'Pré-test caractérisé',
          description: '',
          scoringMode: 'none',
          questions: [
            {
              id: 'pre-question',
              prompt: 'Question pré-test',
              kind: 'text',
              evaluationMode: 'self_assessment',
              required: false,
              options: [],
            },
          ],
        },
      },
      post_test: {
        stage: 'post_test',
        isActive: true,
        sourceMode: 'url',
        externalUrl: ' https://example.test/post-test ',
        knowledgeAudiences: [],
      },
      follow_up: {
        stage: 'follow_up',
        isActive: true,
        sourceMode: 'ai_generated',
        knowledgeAudiences: ['paramedical'],
        definition: {
          stage: 'follow_up',
          enabled: true,
          title: 'Suivi généré',
          description: '',
          scoringMode: 'none',
          questions: [
            {
              id: 'follow-up-question',
              prompt: 'Question de suivi',
              kind: 'text',
              evaluationMode: 'self_assessment',
              required: false,
              options: [],
            },
          ],
        },
      },
    };

    const serialized = module.buildProgramFromForm(form);

    assert.equal(serialized.questionnaireOverrides.pre_test.sourceMode, 'json_import');
    assert.equal(serialized.questionnaireOverrides.pre_test.definition.enabled, false);
    assert.equal(serialized.questionnaireOverrides.post_test.externalUrl, 'https://example.test/post-test');
    assert.equal(serialized.questionnaireOverrides.pre_test.isActive, false);
    assert.deepEqual(serialized.questionnaireOverrides.pre_test.knowledgeAudiences, ['medical']);
    assert.equal(serialized.questionnaireOverrides.post_test.isActive, true);
    assert.deepEqual(serialized.questionnaireOverrides.post_test.knowledgeAudiences, []);
    assert.equal(serialized.questionnaireOverrides.follow_up.sourceMode, 'ai_generated');
    assert.equal(serialized.questionnaireOverrides.follow_up.isActive, true);
    assert.deepEqual(serialized.questionnaireOverrides.follow_up.knowledgeAudiences, ['paramedical']);

    const resavedForm = module.createInitialProgramForm();
    resavedForm.id = serialized.id;
    resavedForm.title = serialized.title;
    resavedForm.questionnaireOverrides = serialized.questionnaireOverrides;
    const resaved = module.buildProgramFromForm(resavedForm);

    assert.deepEqual(resaved.questionnaireOverrides, serialized.questionnaireOverrides);
  } finally {
    await cleanup();
  }
});

test('historical questionnaire fields keep their defaults when a program is saved again', async () => {
  const { module, cleanup } = await loadSourceModule('src/components/admin/adminPageUtils.ts');

  try {
    const form = module.createInitialProgramForm();
    form.title = 'Programme historique';
    form.questionnaireOverrides = {
      pre_test: {
        stage: 'pre_test',
        sourceMode: 'url',
        externalUrl: 'https://example.test/historical',
      },
    };

    const serialized = module.buildProgramFromForm(form);
    const persisted = JSON.parse(JSON.stringify(serialized.questionnaireOverrides));

    assert.equal(persisted.pre_test.isActive, true);
    assert.equal(Object.hasOwn(persisted.pre_test, 'knowledgeAudiences'), false);
  } finally {
    await cleanup();
  }
});

test('a questionnaire disabled in the form remains absent from the Jour J journey after serialization', async () => {
  const { module: formModule, cleanup: cleanupForm } = await loadSourceModule(
    'src/components/admin/adminPageUtils.ts'
  );
  const { module: journeyModule, cleanup: cleanupJourney } = await loadSourceModule('src/lib/checkInJourney.ts');
  const baseProgram = {
    checkInJourneySteps: journeyModule.createDefaultCheckInJourneySteps(),
    documentAssignments: [],
    sessions: [],
  };

  try {
    const form = formModule.createInitialProgramForm();
    form.title = 'Programme sans pré-test';
    form.questionnaireOverrides = {
      pre_test: {
        stage: 'pre_test',
        isActive: false,
        sourceMode: 'url',
        externalUrl: 'https://example.test/pre-test',
        knowledgeAudiences: ['medical'],
      },
    };
    const serialized = formModule.buildProgramFromForm(form);
    const inactiveJourney = journeyModule.buildCheckInJourney(
      {
        ...baseProgram,
        questionnaireOverrides: serialized.questionnaireOverrides,
      },
      undefined,
      { documents: [] }
    );
    const defaultedJourney = journeyModule.buildCheckInJourney(
      {
        ...baseProgram,
        questionnaireOverrides: {
          pre_test: {},
        },
      },
      undefined,
      { documents: [] }
    );

    assert.equal(inactiveJourney.some((step) => step.fixedStep === 'pre-test'), false);
    assert.equal(defaultedJourney.some((step) => step.fixedStep === 'pre-test'), true);
  } finally {
    await cleanupForm();
    await cleanupJourney();
  }
});

test('program persistence stores and reloads questionnaire activation and audiences unchanged', async () => {
  let storedQuestionnaireOverrides = null;
  const client = {
    async query(sql, params = []) {
      const normalizedSql = sql.replace(/\s+/g, ' ').trim();
      if (normalizedSql.startsWith('select document_assignments from training_programs')) {
        return { rows: [], rowCount: 0 };
      }
      if (normalizedSql.startsWith('insert into training_programs')) {
        storedQuestionnaireOverrides = JSON.parse(params[35]);
        return { rowCount: 1, rows: [] };
      }
      if (normalizedSql.startsWith('delete from training_sessions')) {
        return { rowCount: 0, rows: [] };
      }
      if (normalizedSql.startsWith('select * from training_programs')) {
        return {
          rowCount: 1,
          rows: [
            {
              id: 'program-persistence',
              title: 'Programme persistance',
              questionnaire_overrides: storedQuestionnaireOverrides,
            },
          ],
        };
      }
      if (normalizedSql.includes('from training_sessions sessions')) {
        return { rowCount: 0, rows: [] };
      }
      throw new Error(`Unexpected query: ${normalizedSql}`);
    },
  };
  const { upsertProgramWithSessions } = createServerBusinessHelpers({
    asTrimmedString: (value) => (typeof value === 'string' ? value.trim() : ''),
    normalizeProgramRow: (row, sessions) => ({
      id: row.id,
      title: row.title,
      questionnaireOverrides: row.questionnaire_overrides,
      sessions,
    }),
  });
  const questionnaireOverrides = {
    pre_test: {
      stage: 'pre_test',
      isActive: false,
      sourceMode: 'url',
      externalUrl: 'https://example.test/pre-test',
      knowledgeAudiences: ['medical'],
    },
    post_test: {
      stage: 'post_test',
      isActive: true,
      sourceMode: 'url',
      externalUrl: 'https://example.test/post-test',
      knowledgeAudiences: [],
    },
  };

  const reloaded = await upsertProgramWithSessions(
    client,
    {
      id: 'program-persistence',
      slug: 'program-persistence',
      title: 'Programme persistance',
      heroImageUrl: '',
      questionnaireOverrides,
      sessions: [],
    },
    { transactionStarted: true }
  );

  assert.deepEqual(storedQuestionnaireOverrides, questionnaireOverrides);
  assert.deepEqual(reloaded.questionnaireOverrides, questionnaireOverrides);
});

test('questionnaire generation uses the audience configuration reloaded from persistence', async () => {
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const { generateProgramQuestionnaire } = createQuestionnaireGenerationService({});
    const persistedProgram = {
      title: 'Programme ciblé',
      objectives: ['Adapter les priorités au public'],
      publicTarget: ['Professionnels médicaux'],
      scenarioSources: [],
      questionnaireOverrides: {
        pre_test: {
          stage: 'pre_test',
          isActive: true,
          sourceMode: 'json_import',
          knowledgeAudiences: ['medical'],
        },
      },
    };
    const result = await generateProgramQuestionnaire(
      { query: async () => ({ rowCount: 0, rows: [] }) },
      {
        program: persistedProgram,
        stage: 'pre_test',
        questionCount: 6,
        composition: {
          selfAssessmentCount: 1,
          knowledgeQuestionCount: 4,
          freeTextCount: 1,
        },
        knowledgeAudiences: persistedProgram.questionnaireOverrides.pre_test.knowledgeAudiences,
      }
    );
    const knowledgeAudiences = result.questionnaire.questions
      .filter((question) => question.evaluationMode === 'knowledge_check')
      .map((question) => question.audience);

    assert.equal(result.generator, 'fallback');
    assert.ok(knowledgeAudiences.includes('medical'));
    assert.equal(knowledgeAudiences.includes('paramedical'), false);
  } finally {
    if (previousOpenAiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousOpenAiKey;
    }
    if (previousGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = previousGeminiKey;
    }
  }
});
