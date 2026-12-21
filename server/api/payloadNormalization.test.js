import assert from 'node:assert/strict';
import test from 'node:test';
import { createPayloadNormalizationHelpers } from './payloadNormalization.js';

const payloadHelpers = createPayloadNormalizationHelpers({
  asTrimmedString(value) {
    return typeof value === 'string' ? value.trim() : '';
  },
  normalizeFiapStartAnswers(value) {
    const candidate = value && typeof value === 'object' ? value : {};
    return {
      completed: typeof candidate.completed === 'string' ? candidate.completed : '',
      programObjectives: Array.isArray(candidate.programObjectives) ? candidate.programObjectives : [],
      personalObjectives: Array.isArray(candidate.personalObjectives) ? candidate.personalObjectives : [],
    };
  },
  normalizeFiapEndAnswers(value) {
    const candidate = value && typeof value === 'object' ? value : {};
    return {
      completed: typeof candidate.completed === 'string' ? candidate.completed : '',
      programObjectiveResults: Array.isArray(candidate.programObjectiveResults)
        ? candidate.programObjectiveResults
        : [],
      personalObjectiveResults: Array.isArray(candidate.personalObjectiveResults)
        ? candidate.personalObjectiveResults
        : [],
      comments: typeof candidate.comments === 'string' ? candidate.comments : '',
    };
  },
  normalizeStringList(value) {
    return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : [];
  },
  isFiapStartComplete(answers) {
    return typeof answers?.completed === 'string' && answers.completed.trim().length > 0;
  },
  isFiapEndComplete(_startAnswers, endAnswers) {
    return typeof endAnswers?.completed === 'string' && endAnswers.completed.trim().length > 0;
  },
  DOCUMENT_LIFECYCLE_STAGES: new Set(['before_training', 'day_of_training', 'after_training']),
  DOCUMENT_DELIVERY_TIMINGS: new Set([
    'on_registration',
    'one_month_before',
    'j_minus_15',
    'j_minus_7',
    'j_minus_3',
    'j_plus_30',
    'j_plus_90',
  ]),
  QUALIOPI_SCOPES: new Set([
    'out_of_scope',
    'continuous_training',
    'initial_training_internal',
    'certifying_training',
    'apprenticeship_cfa',
  ]),
  TRAINING_CATEGORIES: new Set(['crisis', 'human_factors', 'procedures', 'regulatory']),
  TRAINING_SUBCATEGORIES: new Set([
    'obstetrics',
    'pediatrics_neonatology',
    'critical_care',
    'psychiatry',
    'care_units',
  ]),
  ACTIVITY_LOG_ACTOR_ROLES: new Set(['admin', 'secretary', 'user', 'system']),
  SESSION_GENERATED_DOCUMENT_KINDS: new Set([
    'session_attendance_sheet',
    'candidate_bundle',
    'attendance_certificate',
  ]),
  SESSION_GENERATED_DOCUMENT_STATUSES: new Set([
    'pending',
    'generated',
    'queued',
    'sent',
    'missing',
    'failed',
    'archived',
  ]),
});

test('validateCheckInDraftPayload rejects invalid raw discipline values', () => {
  const result = payloadHelpers.validateCheckInDraftPayload({
    draftId: 'draft-1',
    sessionId: 'session-1',
    discipline: 'other',
    imageConsent: 'accepted',
  });

  assert.equal(result, 'discipline_invalid');
});

test('normalizeProgramDocumentAssignment keeps only supported timings and step order', () => {
  const assignment = payloadHelpers.normalizeProgramDocumentAssignment({
    documentId: 'doc-1',
    stage: 'day_of_training',
    deliveryTimings: ['j_minus_7', 'bad_value', 'j_plus_30'],
    generatePdf: true,
    sendByEmail: false,
    displayOnTablet: true,
    tabletStepOrder: 3.7,
  });

  assert.deepEqual(assignment, {
    documentId: 'doc-1',
    stage: 'day_of_training',
    deliveryTimings: ['j_minus_7', 'j_plus_30'],
    generatePdf: true,
    sendByEmail: false,
    displayOnTablet: true,
    tabletStepOrder: 4,
  });
});

test('normalizeTrainingProgramPayload accepts programs without sessions and defaults activation to true', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-1',
    slug: 'programme-test',
    title: 'Programme test',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    sessions: [],
  });

  assert.equal(payload?.id, 'program-1');
  assert.equal(payload?.isActive, true);
  assert.deepEqual(payload?.sessions, []);
});

test('normalizeTrainingProgramPayload preserves only supported detail-section order keys', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-detail-order',
    slug: 'programme-detail-order',
    title: 'Programme ordre de fiche',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    detailSectionOrder: ['content', 'objectives', 'content', 'unknown', 'prerequisites'],
    sessions: [],
  });

  assert.deepEqual(payload?.detailSectionOrder, ['content', 'objectives', 'prerequisites']);
});

test('normalizeTrainingProgramPayload canonicalizes the historical soirees catalog variant', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-soirees',
    slug: 'programme-soirees',
    title: 'Programme historique',
    siteVariant: 'soirees',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    sessions: [],
  });

  assert.equal(payload?.siteVariant, 'conferences');
});

test('normalizeTrainingSessionPayload preserves historical session identifiers, schedule, trainer assignments and nullable meal status', () => {
  const session = payloadHelpers.normalizeTrainingSessionPayload(
    {
      id: 'session-historique-1',
      date: '2025-02-14',
      startTime: '08:30',
      endTime: '17:15',
      site: 'Site historique',
      room: 'Salle 4',
      mealIncluded: null,
      trainerIds: ['trainer-a', 'trainer-b'],
      seats: {
        ghef_medical: { total: 8, available: 2 },
        ghef_paramedical: { total: 10, available: 0 },
      },
    },
    3
  );

  assert.deepEqual(session, {
    id: 'session-historique-1',
    orderIndex: 3,
    date: '2025-02-14',
    startTime: '08:30',
    endTime: '17:15',
    site: 'Site historique',
    room: 'Salle 4',
    mealIncluded: null,
    trainerIds: ['trainer-a', 'trainer-b'],
    seats: {
      capacityMode: 'by_profile',
      ghef_medical: { total: 8, available: 2 },
      ghef_paramedical: { total: 10, available: 0 },
      external_medical: { total: 0, available: 0 },
      external_paramedical: { total: 0, available: 0 },
    },
  });
});

test('normalizeTrainingProgramPayload defaults scenario sources to questionnaire generation enabled', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-scenarios',
    slug: 'programme-scenarios',
    title: 'Programme scénarios',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    scenarioSources: [
      {
        id: 'scenario-1',
        title: 'Scénario 1',
        summary: 'Résumé court',
        sourceFile: {
          url: '/api/uploads/scenario-1',
          fileName: 'scenario-1.pdf',
        },
      },
      {
        id: 'scenario-2',
        title: 'Scénario 2',
        summary: 'Résumé 2',
        useForQuestionnaireGeneration: false,
        sourceFile: {
          url: '/api/uploads/scenario-2',
          fileName: 'scenario-2.pdf',
        },
      },
    ],
    sessions: [],
  });

  assert.equal(payload?.scenarioSources?.[0]?.useForQuestionnaireGeneration, true);
  assert.equal(payload?.scenarioSources?.[1]?.useForQuestionnaireGeneration, false);
});

test('normalizeTrainingProgramPayload preserves supported document source and delivery contracts', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-documents',
    slug: 'programme-documents',
    title: 'Programme documents',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    scenarioSources: [
      {
        id: 'scenario-tablette',
        title: 'Scénario tablette',
        summary: '',
        sourceFile: {
          kind: 'tablet_candidate_pdf',
          url: '/api/uploads/scenario-tablette',
          fileName: 'scenario-tablette.pdf',
        },
      },
    ],
    documentAssignments: [
      {
        documentId: 'document-1',
        stage: 'day_of_training',
        deliveryTimings: ['j_minus_7', 'invalid_timing'],
        generatePdf: true,
        sendByEmail: true,
        displayOnTablet: true,
      },
    ],
    sessions: [],
  });

  assert.deepEqual(payload?.scenarioSources?.[0]?.sourceFile.kind, 'tablet_candidate_pdf');
  assert.deepEqual(payload?.documentAssignments, [
    {
      documentId: 'document-1',
      stage: 'day_of_training',
      deliveryTimings: ['j_minus_7'],
      generatePdf: true,
      sendByEmail: true,
      displayOnTablet: true,
      tabletStepOrder: undefined,
    },
  ]);
});

test('normalizeTrainingProgramPayload preserves supported questionnaire configuration and mail timings', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-questionnaires',
    slug: 'programme-questionnaires',
    title: 'Programme questionnaires',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    questionnaireOverrides: {
      pre_test: {
        isActive: true,
        sourceMode: 'url',
        externalUrl: 'https://example.test/pre-test',
        knowledgeAudiences: ['medical', 'invalid', 'paramedical'],
      },
    },
    questionnaireMailSettings: {
      sendPreTestCorrectionEmail: true,
      preTestCorrectionDeliveryTiming: 'after_pre_test',
      sendPostTestCorrectionEmail: true,
      postTestCorrectionDeliveryTiming: 'after_post_test',
    },
    sessions: [],
  });

  assert.deepEqual(payload?.questionnaireOverrides, {
    pre_test: {
      stage: 'pre_test',
      isActive: true,
      sourceMode: 'url',
      externalUrl: 'https://example.test/pre-test',
      knowledgeAudiences: ['medical', 'paramedical'],
      definition: undefined,
    },
  });
  assert.deepEqual(payload?.questionnaireMailSettings, {
    sendPreTestCorrectionEmail: true,
    preTestCorrectionDeliveryTiming: 'after_pre_test',
    sendPostTestCorrectionEmail: true,
    postTestCorrectionDeliveryTiming: 'after_post_test',
  });
});

test('normalizeTrainingProgramPayload preserves historical defaults when questionnaire fields are omitted', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-questionnaire-characterization',
    slug: 'programme-questionnaire-characterization',
    title: 'Programme questionnaire caractérisation',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    questionnaireOverrides: {
      pre_test: {
        stage: 'pre_test',
        sourceMode: 'json_import',
        definition: {
          enabled: false,
          title: 'Pré-test',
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
        sourceMode: 'url',
        externalUrl: 'https://example.test/post-test',
      },
      follow_up: {
        title: 'Historique',
        description: '',
        questions: [
          {
            id: 'follow-up-question',
            prompt: 'Question historique',
            kind: 'text',
            required: false,
            options: [],
          },
        ],
      },
    },
    sessions: [],
  });

  assert.deepEqual(payload?.questionnaireOverrides, {
    pre_test: {
      stage: 'pre_test',
      isActive: true,
      sourceMode: 'json_import',
      externalUrl: undefined,
      knowledgeAudiences: undefined,
      definition: {
        stage: 'pre_test',
        enabled: false,
        title: 'Pré-test',
        description: '',
        scoringMode: 'none',
        questions: [
          {
            id: 'pre-question',
            prompt: 'Question pré-test',
            description: '',
            kind: 'text',
            evaluationMode: 'self_assessment',
            audience: 'all',
            required: false,
            placeholder: '',
            options: [],
            correctOptionValue: undefined,
            correctOptionValues: [],
            correctionExplanation: '',
          },
        ],
      },
    },
    post_test: {
      stage: 'post_test',
      isActive: true,
      sourceMode: 'url',
      externalUrl: 'https://example.test/post-test',
      knowledgeAudiences: undefined,
      definition: undefined,
    },
    follow_up: {
      stage: 'follow_up',
      isActive: true,
      sourceMode: 'json_import',
      externalUrl: undefined,
      knowledgeAudiences: undefined,
      definition: {
        stage: 'follow_up',
        enabled: true,
        title: 'Historique',
        description: '',
        scoringMode: 'none',
        questions: [
          {
            id: 'follow-up-question',
            prompt: 'Question historique',
            description: '',
            kind: 'text',
            evaluationMode: 'self_assessment',
            audience: 'all',
            required: false,
            placeholder: '',
            options: [],
            correctOptionValue: undefined,
            correctOptionValues: [],
            correctionExplanation: '',
          },
        ],
      },
    },
  });
});

test('normalizeTrainingProgramPayload preserves explicitly sent questionnaire activation and audiences', () => {
  const payload = payloadHelpers.normalizeTrainingProgramPayload({
    id: 'program-questionnaire-explicit',
    slug: 'programme-questionnaire-explicit',
    title: 'Programme questionnaire explicite',
    category: 'crisis',
    qualiopiScope: 'continuous_training',
    questionnaireOverrides: {
      pre_test: {
        isActive: false,
        sourceMode: 'url',
        externalUrl: 'https://example.test/pre-test',
        knowledgeAudiences: ['medical'],
      },
      post_test: {
        isActive: true,
        sourceMode: 'url',
        externalUrl: 'https://example.test/post-test',
        knowledgeAudiences: [],
      },
    },
    sessions: [],
  });

  assert.equal(payload?.questionnaireOverrides.pre_test?.isActive, false);
  assert.deepEqual(payload?.questionnaireOverrides.pre_test?.knowledgeAudiences, ['medical']);
  assert.equal(payload?.questionnaireOverrides.post_test?.isActive, true);
  assert.deepEqual(payload?.questionnaireOverrides.post_test?.knowledgeAudiences, []);
});

test('isCheckInJourneyComplete requires all critical answers to be present', () => {
  const completeRecord = {
    completionConfirmed: true,
    signatureDataUrl: 'data:image/png;base64,signature',
    fiapStartAnswers: { completed: 'yes' },
    preTestAnswers: { completed: 'yes' },
    postTestAnswers: { completed: 'yes' },
    fiapEndAnswers: { completed: 'yes' },
    nonTechnicalCompetencyAnswers: {
      communication: 'acquired',
      leadership: 'acquired',
      coordination: 'acquired',
      situation_awareness: 'acquired',
      decision_making: 'acquired',
      resource_use: 'acquired',
      stress_management: 'acquired',
      anticipation_planning: 'acquired',
    },
    satisfactionAnswers: { completed: 'yes' },
  };

  assert.equal(payloadHelpers.isCheckInJourneyComplete(completeRecord), true);
  assert.equal(
    payloadHelpers.isCheckInJourneyComplete({
      ...completeRecord,
      nonTechnicalCompetencyAnswers: {
        ...completeRecord.nonTechnicalCompetencyAnswers,
        leadership: '',
      },
    }),
    false
  );
});
