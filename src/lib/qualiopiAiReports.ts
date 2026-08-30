import {
  ActivityLog,
  AdminTemplates,
  AiInsightsReport,
  AiInsightsReportSection,
  CandidateQuestionnaireDefinition,
  CandidateQuestionnaireQuestion,
  CheckInRecord,
  FollowUpQuestionnaireResponse,
  QualiopiEvidenceItem,
  QualiopiEvidenceSuggestion,
  QualiopiQualityActionSuggestion,
  TrainingProgram,
} from '../types';
import { parseMultipleChoiceAnswer } from './questionnaires';

type AnnualSatisfactionSummaryInput = {
  year: string;
  eligibleCount: number;
  responseCount: number;
  responseRate: number | null;
  overallAnsweredCount: number;
  positiveCount: number;
  positiveRate: number | null;
  averageOverallScore: number | null;
  overallMaxScore: number;
  averageContentScore: number | null;
  averageAnimationScore: number | null;
  averageTransferScore: number | null;
  commentsCount: number;
  sessionCount: number;
  programCount: number;
};

type CriterionCatalogItem = {
  id: string;
  number: number;
  title: string;
  shortTitle: string;
};

type IndicatorCatalogItem = {
  id: string;
  criterionId: string;
  number: number;
  title: string;
  applicability: 'common' | 'certifying_only' | 'cfa_only';
};

function normalizeText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function limitText(value: string, maxLength = 220) {
  const compact = normalizeText(value).replace(/\s+/g, ' ');
  if (!compact) {
    return '';
  }

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function safeAverage(total: number, count: number) {
  if (count <= 0) {
    return null;
  }

  return Number((total / count).toFixed(2));
}

function extractYear(value: string | undefined) {
  const trimmed = normalizeText(value);
  const match = trimmed.match(/^(\d{4})/);
  return match ? match[1] : null;
}

function formatPercent(value: number | null) {
  return value === null ? '—' : `${value}%`;
}

function buildQuestionLabel(prompt: string, index: number) {
  const compact = limitText(prompt, 72);
  return compact || `Question ${index + 1}`;
}

function getSelectedOptionValues(rawAnswer: string, kind: 'single_choice' | 'multiple_choice') {
  if (kind === 'multiple_choice') {
    return parseMultipleChoiceAnswer(rawAnswer);
  }

  const value = normalizeText(rawAnswer);
  return value ? [value] : [];
}

function hasFilledAnswers(answers: Record<string, string>) {
  return Object.values(answers ?? {}).some((value) => normalizeText(value).length > 0);
}

function getQuestionMaxScore(question: AdminTemplates['candidateQuestionnaires']['pre_test']['questions'][number]) {
  if (question.kind === 'text') {
    return 0;
  }

  if (question.kind === 'multiple_choice') {
    const positiveScores = question.options.map((option) => option.score).filter((score) => score > 0);
    return positiveScores.length > 0 ? positiveScores.reduce((sum, score) => sum + score, 0) : Math.max(0, ...question.options.map((option) => option.score));
  }

  return Math.max(0, ...question.options.map((option) => option.score));
}

function resolveQuestionnaireDefinitionForResults(
  program: TrainingProgram | undefined,
  templates: AdminTemplates,
  stage: 'pre_test' | 'post_test' | 'satisfaction' | 'follow_up'
) {
  if (stage === 'satisfaction') {
    return templates.candidateQuestionnaires.satisfaction;
  }

  if (stage === 'follow_up') {
    return program?.questionnaireOverrides?.follow_up?.definition ?? templates.candidateQuestionnaires.follow_up;
  }

  return program?.questionnaireOverrides?.[stage]?.definition ?? templates.candidateQuestionnaires[stage];
}

function buildQuestionSignature(question: CandidateQuestionnaireQuestion) {
  const optionSignature =
    question.kind === 'text'
      ? 'text'
      : question.options
          .map((option) => `${normalizeText(option.value).toLowerCase()}::${normalizeText(option.label).toLowerCase()}`)
          .join('|');

  return [
    normalizeText(question.prompt).toLowerCase(),
    question.kind,
    question.evaluationMode,
    question.kind !== 'text' && question.evaluationMode === 'knowledge_check'
      ? question.audience === 'medical' || question.audience === 'paramedical'
        ? question.audience
        : 'all'
      : 'all',
    optionSignature,
  ].join('§');
}

type QuestionnaireAnalyticsRecord = {
  answers: Record<string, string>;
  completedAt: string;
  participantLabel: string;
  definition: CandidateQuestionnaireDefinition;
  programTitle?: string;
};

type QuestionAnalyticsAccumulator = {
  signature: string;
  prompt: string;
  label: string;
  kind: CandidateQuestionnaireQuestion['kind'];
  evaluationMode: CandidateQuestionnaireQuestion['evaluationMode'];
  eligibleCount: number;
  answeredCount: number;
  totalScore: number;
  maxScore: number;
  optionCounts: Map<string, number>;
  optionLabelByValue: Map<string, string>;
  textSamples: string[];
  programTitles: Set<string>;
};

function analyzeQuestionnaireStage(input: {
  id: 'pre_test' | 'post_test' | 'satisfaction' | 'follow_up';
  title: string;
  records: QuestionnaireAnalyticsRecord[];
  targetYear: string;
}) {
  const { id, title, records, targetYear } = input;
  const responseCount = records.filter((record) =>
    Object.values(record.answers ?? {}).some((value) => normalizeText(value).length > 0)
  ).length;

  const questionAccumulators = new Map<string, QuestionAnalyticsAccumulator>();

  records.forEach((record) => {
    record.definition.questions.forEach((question, questionIndex) => {
      const signature = buildQuestionSignature(question);
      const existing =
        questionAccumulators.get(signature) ??
        {
          signature,
          prompt: question.prompt,
          label: buildQuestionLabel(question.prompt, questionIndex),
          kind: question.kind,
          evaluationMode: question.evaluationMode,
          eligibleCount: 0,
          answeredCount: 0,
          totalScore: 0,
          maxScore: question.kind === 'text' ? 0 : getQuestionMaxScore(question),
          optionCounts: new Map<string, number>(),
          optionLabelByValue: new Map(question.options.map((option) => [option.value, option.label])),
          textSamples: [],
          programTitles: new Set<string>(),
        };

      existing.eligibleCount += 1;
      if (record.programTitle) {
        existing.programTitles.add(record.programTitle);
      }

      const rawAnswer = normalizeText(record.answers?.[question.id] ?? '');
      if (!rawAnswer) {
        questionAccumulators.set(signature, existing);
        return;
      }

      if (question.kind === 'text') {
        existing.answeredCount += 1;
        if (existing.textSamples.length < 10) {
          existing.textSamples.push(limitText(rawAnswer, 220));
        }
        questionAccumulators.set(signature, existing);
        return;
      }

      const selectedValues = getSelectedOptionValues(rawAnswer, question.kind);
      if (selectedValues.length === 0) {
        questionAccumulators.set(signature, existing);
        return;
      }

      existing.answeredCount += 1;
      selectedValues.forEach((value) => {
        existing.optionCounts.set(value, (existing.optionCounts.get(value) ?? 0) + 1);
        const selectedOption = question.options.find((option) => option.value === value);
        if (selectedOption) {
          existing.totalScore += selectedOption.score;
        }
      });

      questionAccumulators.set(signature, existing);
    });
  });

  const questionAnalytics = Array.from(questionAccumulators.values())
    .map((question) => ({
      id: question.signature,
      prompt: question.prompt,
      label: question.label,
      kind: question.kind,
      evaluationMode: question.evaluationMode,
      eligibleCount: question.eligibleCount,
      answeredCount: question.answeredCount,
      averageScore:
        question.kind === 'text' ? null : safeAverage(question.totalScore, Math.max(1, question.answeredCount)),
      maxScore: question.maxScore,
      optionBreakdown:
        question.kind === 'text'
          ? []
          : Array.from(question.optionCounts.entries())
              .map(([value, count]) => ({
                label: question.optionLabelByValue.get(value) ?? value,
                value,
                count,
              }))
              .sort((left, right) => right.count - left.count),
      textSamples: question.textSamples,
      programTitles: Array.from(question.programTitles).sort((left, right) => left.localeCompare(right, 'fr')),
    }))
    .sort((left, right) => {
      if (right.answeredCount !== left.answeredCount) {
        return right.answeredCount - left.answeredCount;
      }

      return left.label.localeCompare(right.label, 'fr');
    });

  const closedQuestions = questionAnalytics.filter((question) => question.kind !== 'text');
  const textQuestionSamples = questionAnalytics
    .filter((question) => question.kind === 'text')
    .flatMap((question) => question.textSamples.slice(0, 3))
    .slice(0, 10);

  const averageScore = safeAverage(
    closedQuestions.reduce((sum, question) => sum + (question.averageScore ?? 0), 0),
    closedQuestions.filter((question) => question.averageScore !== null).length
  );

  const charts: AiInsightsReportSection['charts'] = [];
  if (closedQuestions.length > 0) {
    charts.push({
      id: `${id}-avg-score`,
      title: 'Score moyen par question',
      type: 'bar',
      unit: 'points',
      description: 'Moyenne des points obtenus sur les questions fermées de cette évaluation.',
      data: closedQuestions.slice(0, 12).map((question) => ({
        label: question.label,
        value: question.averageScore ?? 0,
        secondaryValue: question.maxScore || undefined,
        note: question.maxScore ? `/ ${question.maxScore}` : undefined,
      })),
    });
    charts.push({
      id: `${id}-answer-rate`,
      title: 'Taux de réponse par question',
      type: 'line',
      unit: '%',
      description: 'Part des répondants éligibles ayant effectivement renseigné chaque question.',
      data: questionAnalytics.slice(0, 12).map((question) => ({
        label: question.label,
        value:
          question.eligibleCount > 0
            ? Number(((question.answeredCount / question.eligibleCount) * 100).toFixed(1))
            : 0,
      })),
    });
  }

  return {
    section: createEmptySection(
      id,
      title,
      responseCount > 0
        ? `${responseCount} réponse(s) exploitables pour ${title.toLowerCase()} sur ${targetYear}.`
        : `Aucune réponse exploitable pour ${title.toLowerCase()} sur ${targetYear}.`,
      charts
    ),
    digest: {
      id,
      title,
      responseCount,
      averageScore,
      questionCount: questionAnalytics.length,
      closedQuestionCount: closedQuestions.length,
      textSampleCount: textQuestionSamples.length,
      textSamples: textQuestionSamples,
      questions: questionAnalytics.map((question) => ({
        id: question.id,
        prompt: question.prompt,
        kind: question.kind,
        evaluationMode: question.evaluationMode,
        eligibleCount: question.eligibleCount,
        answeredCount: question.answeredCount,
        averageScore: question.averageScore,
        maxScore: question.maxScore,
        optionBreakdown: question.optionBreakdown.slice(0, 8),
        textSamples: question.textSamples.slice(0, 6),
        programTitles: question.programTitles.slice(0, 6),
      })),
    },
  };
}

function createEmptySection(
  id: string,
  title: string,
  summary: string,
  charts: AiInsightsReportSection['charts'] = []
): AiInsightsReportSection {
  return {
    id,
    title,
    summary,
    keyFindings: [],
    textInsights: [],
    charts,
  };
}

function mergeReportWithNarrative(
  baseReport: AiInsightsReport,
  narrativeReport: Partial<AiInsightsReport> | null
): AiInsightsReport {
  if (!narrativeReport) {
    return baseReport;
  }

  const narrativeSections = new Map(
    (Array.isArray(narrativeReport.sections) ? narrativeReport.sections : [])
      .filter((section): section is AiInsightsReportSection => Boolean(section && typeof section.id === 'string'))
      .map((section) => [section.id, section])
  );

  const mergedSections = baseReport.sections.map((section) => {
    const narrativeSection = narrativeSections.get(section.id);
    if (!narrativeSection) {
      return section;
    }

    narrativeSections.delete(section.id);
    return {
      ...section,
      title: normalizeText(narrativeSection.title, section.title) || section.title,
      summary: normalizeText(narrativeSection.summary, section.summary) || section.summary,
      keyFindings:
        Array.isArray(narrativeSection.keyFindings) && narrativeSection.keyFindings.length > 0
          ? narrativeSection.keyFindings.map((item) => limitText(String(item), 260)).filter(Boolean)
          : section.keyFindings,
      textInsights:
        Array.isArray(narrativeSection.textInsights) && narrativeSection.textInsights.length > 0
          ? narrativeSection.textInsights.map((item) => limitText(String(item), 320)).filter(Boolean)
          : section.textInsights,
      suggestions:
        Array.isArray(narrativeSection.suggestions) && narrativeSection.suggestions.length > 0
          ? narrativeSection.suggestions
          : section.suggestions,
    };
  });

  narrativeSections.forEach((section) => {
    mergedSections.push({
      ...section,
      charts: Array.isArray(section.charts) ? section.charts : [],
      keyFindings: Array.isArray(section.keyFindings) ? section.keyFindings : [],
      textInsights: Array.isArray(section.textInsights) ? section.textInsights : [],
    });
  });

  return {
    ...baseReport,
    title: normalizeText(narrativeReport.title, baseReport.title) || baseReport.title,
    subtitle: normalizeText(narrativeReport.subtitle, baseReport.subtitle) || baseReport.subtitle,
    summary: normalizeText(narrativeReport.summary, baseReport.summary) || baseReport.summary,
    keyFindings:
      Array.isArray(narrativeReport.keyFindings) && narrativeReport.keyFindings.length > 0
        ? narrativeReport.keyFindings.map((item) => limitText(String(item), 260)).filter(Boolean)
        : baseReport.keyFindings,
    recommendations:
      Array.isArray(narrativeReport.recommendations) && narrativeReport.recommendations.length > 0
        ? narrativeReport.recommendations.map((item) => limitText(String(item), 260)).filter(Boolean)
        : baseReport.recommendations,
    generator:
      narrativeReport.generator === 'gemini' || narrativeReport.generator === 'openai' || narrativeReport.generator === 'fallback'
        ? narrativeReport.generator
        : baseReport.generator,
    model: narrativeReport.model ?? baseReport.model,
    sections: mergedSections,
  };
}

export function mergeQualiopiAiReport(baseReport: AiInsightsReport, narrativeReport: Partial<AiInsightsReport> | null) {
  return mergeReportWithNarrative(baseReport, narrativeReport);
}

export function buildQualiopiResultsAiReportInput(input: {
  summary: AnnualSatisfactionSummaryInput;
  templates: AdminTemplates;
  programs: TrainingProgram[];
  checkIns: CheckInRecord[];
  followUpResponses: FollowUpQuestionnaireResponse[];
}): { promptData: Record<string, unknown>; fallbackReport: AiInsightsReport } {
  const { summary, templates, programs, checkIns, followUpResponses } = input;
  const programsById = new Map(programs.map((program) => [program.id, program]));
  const sessionMetaById = new Map(
    programs.flatMap((program) =>
      program.sessions.map((session) => [
        session.id,
        {
          sessionDate: session.date,
          sessionSite: session.site,
          programId: program.id,
          programTitle: program.title,
        },
      ] as const)
    )
  );

  const targetYear = summary.year;
  const checkInsInYear = checkIns.filter((record) => {
    const sessionYear = extractYear(sessionMetaById.get(record.sessionId)?.sessionDate);
    const submittedYear = extractYear(record.submittedAt);
    return sessionYear === targetYear || submittedYear === targetYear;
  });

  const followUpInYear = followUpResponses.filter((record) => {
    const sessionYear = extractYear(sessionMetaById.get(record.sessionId)?.sessionDate);
    const completedYear = extractYear(record.completedAt || record.updatedAt || record.createdAt);
    return sessionYear === targetYear || completedYear === targetYear;
  });

  const preTestStage = analyzeQuestionnaireStage({
    id: 'pre_test',
    title: 'Pré-test',
    targetYear,
    records: checkInsInYear.map((record) => {
      const program = programsById.get(record.programId);
      return {
        answers: record.preTestAnswers,
        completedAt: record.submittedAt,
        participantLabel: `${record.firstName} ${record.lastName}`.trim(),
        definition: resolveQuestionnaireDefinitionForResults(program, templates, 'pre_test'),
        programTitle: program?.title,
      };
    }),
  });

  const postTestStage = analyzeQuestionnaireStage({
    id: 'post_test',
    title: 'Post-test',
    targetYear,
    records: checkInsInYear.map((record) => {
      const program = programsById.get(record.programId);
      return {
        answers: record.postTestAnswers,
        completedAt: record.submittedAt,
        participantLabel: `${record.firstName} ${record.lastName}`.trim(),
        definition: resolveQuestionnaireDefinitionForResults(program, templates, 'post_test'),
        programTitle: program?.title,
      };
    }),
  });

  const satisfactionStage = analyzeQuestionnaireStage({
    id: 'satisfaction',
    title: 'Satisfaction',
    targetYear,
    records: checkInsInYear.map((record) => {
      const program = programsById.get(record.programId);
      return {
        answers: record.satisfactionAnswers,
        completedAt: record.checkedOutAt || record.submittedAt,
        participantLabel: `${record.firstName} ${record.lastName}`.trim(),
        definition: resolveQuestionnaireDefinitionForResults(program, templates, 'satisfaction'),
        programTitle: program?.title,
      };
    }),
  });

  const followUpStage = analyzeQuestionnaireStage({
    id: 'follow_up',
    title: 'Évaluation à distance J+90',
    targetYear,
    records: followUpInYear.map((record) => {
      const program = programsById.get(record.programId);
      return {
        answers: record.answers,
        completedAt: record.completedAt || record.updatedAt || record.createdAt,
        participantLabel: normalizeText(record.respondentEmail, 'Participant J+90'),
        definition: resolveQuestionnaireDefinitionForResults(program, templates, 'follow_up'),
        programTitle: program?.title,
      };
    }),
  });

  const stageSections = [preTestStage, postTestStage, satisfactionStage, followUpStage];

  const cntRecords = checkInsInYear.filter((record) => Object.keys(record.nonTechnicalCompetencyAnswers ?? {}).length > 0);
  const cntCompetencies = templates.checkInNonTechnicalCompetencies.map((competency) => {
    let acquired = 0;
    let toReinforce = 0;
    let notObserved = 0;

    cntRecords.forEach((record) => {
      const value = normalizeText(record.nonTechnicalCompetencyAnswers?.[competency.id]);
      if (value === 'acquired') {
        acquired += 1;
      } else if (value === 'to_reinforce') {
        toReinforce += 1;
      } else if (value === 'not_observed') {
        notObserved += 1;
      }
    });

    return {
      id: competency.id,
      label: competency.label,
      acquired,
      toReinforce,
      notObserved,
      acquiredRate:
        cntRecords.length > 0 ? Number(((acquired / cntRecords.length) * 100).toFixed(1)) : 0,
      reinforceRate:
        cntRecords.length > 0 ? Number(((toReinforce / cntRecords.length) * 100).toFixed(1)) : 0,
    };
  });

  const cntSection = createEmptySection(
    'cnt',
    'Compétences non techniques',
    cntRecords.length > 0
      ? `${cntRecords.length} grille(s) CNT exploitables sur ${targetYear}.`
      : `Aucune grille CNT exploitable sur ${targetYear}.`,
    [
      {
        id: 'cnt-acquired',
        title: 'Part de compétences évaluées comme acquises',
        type: 'bar',
        unit: '%',
        description: 'Pourcentage de réponses "Acquis" par compétence non technique.',
        data: cntCompetencies.map((competency) => ({
          label: buildQuestionLabel(competency.label, 0),
          value: competency.acquiredRate,
          secondaryValue: 100,
        })),
      },
      {
        id: 'cnt-reinforce',
        title: 'Part de compétences à renforcer',
        type: 'bar',
        unit: '%',
        description: 'Pourcentage de réponses "À renforcer" par compétence non technique.',
        data: cntCompetencies.map((competency) => ({
          label: buildQuestionLabel(competency.label, 0),
          value: competency.reinforceRate,
          secondaryValue: 100,
        })),
      },
    ]
  );

  const stageCountChartData = [
    { label: 'Pré-test', value: stageSections.find((item) => item.digest.id === 'pre_test')?.digest.responseCount ?? 0 },
    { label: 'Post-test', value: stageSections.find((item) => item.digest.id === 'post_test')?.digest.responseCount ?? 0 },
    { label: 'CNT', value: cntRecords.length },
    { label: 'Satisfaction', value: stageSections.find((item) => item.digest.id === 'satisfaction')?.digest.responseCount ?? 0 },
    { label: 'J+90', value: stageSections.find((item) => item.digest.id === 'follow_up')?.digest.responseCount ?? 0 },
  ];

  const averageScoreChartData = [
    { label: 'Pré-test', value: stageSections.find((item) => item.digest.id === 'pre_test')?.digest.averageScore ?? 0 },
    { label: 'Post-test', value: stageSections.find((item) => item.digest.id === 'post_test')?.digest.averageScore ?? 0 },
    { label: 'Satisfaction', value: summary.averageOverallScore ?? 0 },
    { label: 'J+90', value: stageSections.find((item) => item.digest.id === 'follow_up')?.digest.averageScore ?? 0 },
  ].filter((item) => item.value > 0);

  const fallbackReport: AiInsightsReport = {
    mode: 'qualiopi_results',
    title: `Analyse IA des évaluations ${targetYear}`,
    subtitle: 'Pré-test, post-test, CNT, satisfaction et J+90',
    generatedAt: new Date().toISOString(),
    generator: 'fallback',
    model: null,
    summary: `Le bilan ${targetYear} consolide ${summary.responseCount} retours de satisfaction, ${stageCountChartData[0].value} pré-test(s), ${stageCountChartData[1].value} post-test(s), ${stageCountChartData[2].value} grille(s) CNT et ${stageCountChartData[4].value} retour(s) J+90.`,
    keyFindings: [
      `Taux de réponse satisfaction : ${formatPercent(summary.responseRate)}.`,
      `Satisfaction positive : ${formatPercent(summary.positiveRate)}.`,
      `Commentaires libres exploitables : ${summary.commentsCount}.`,
    ],
    recommendations: [
      'Conserver ce rapport comme pièce de pilotage annuel qualité et support de restitution interne.',
      'Comparer les tendances satisfaction, transfert et J+90 avant la prochaine campagne annuelle.',
    ],
    sections: [
      createEmptySection(
        'global',
        'Vue globale',
        `Vue consolidée des évaluations pédagogiques et du ressenti candidat pour ${targetYear}.`,
        [
          {
            id: 'global-response-counts',
            title: 'Volumes de réponses par évaluation',
            type: 'bar',
            unit: 'réponses',
            description: 'Nombre de réponses ou grilles exploitables par étape du parcours qualité.',
            data: stageCountChartData,
          },
          {
            id: 'global-average-scores',
            title: 'Scores moyens par évaluation',
            type: 'line',
            unit: 'points',
            description: 'Lecture transversale des scores moyens sur les évaluations fermées.',
            data: averageScoreChartData,
          },
        ]
      ),
      ...stageSections.map((item) => item.section),
      cntSection,
    ],
  };

  const promptData = {
    year: targetYear,
    annualSummary: summary,
    globalOverview: {
      responseCounts: stageCountChartData,
      averageScores: averageScoreChartData,
    },
    sections: [
      {
        id: 'global',
        title: 'Vue globale',
        notes: [
          `Taux de réponse satisfaction : ${formatPercent(summary.responseRate)}`,
          `Satisfaction positive : ${formatPercent(summary.positiveRate)}`,
          `Commentaires exploitables : ${summary.commentsCount}`,
        ],
      },
      ...stageSections.map((item) => item.digest),
      {
        id: 'cnt',
        title: 'Compétences non techniques',
        responseCount: cntRecords.length,
        competencies: cntCompetencies,
      },
    ],
  };

  return {
    promptData,
    fallbackReport,
  };
}

export function buildQualiopiSuggestionsAiReportInput(input: {
  templates: AdminTemplates;
  programs: TrainingProgram[];
  checkIns: CheckInRecord[];
  annualSatisfactionSummaries: AnnualSatisfactionSummaryInput[];
  evidenceItems: QualiopiEvidenceItem[];
  autoSuggestions: QualiopiEvidenceSuggestion[];
  qualityActions: QualiopiQualityActionSuggestion[];
  recentActivityLogs: ActivityLog[];
  criteria: CriterionCatalogItem[];
  indicators: IndicatorCatalogItem[];
}): { promptData: Record<string, unknown>; fallbackReport: AiInsightsReport } {
  const {
    templates,
    programs,
    checkIns,
    annualSatisfactionSummaries,
    evidenceItems,
    autoSuggestions,
    qualityActions,
    recentActivityLogs,
    criteria,
    indicators,
  } = input;

  const scopeCounts = new Map<string, number>();
  programs.forEach((program) => {
    scopeCounts.set(program.qualiopiScope, (scopeCounts.get(program.qualiopiScope) ?? 0) + 1);
  });

  const evidenceByCriterion = criteria.map((criterion) => {
    const criterionItems = evidenceItems.filter((item) => item.criterionId === criterion.id);
    return {
      criterionId: criterion.id,
      label: `Critère ${criterion.number}`,
      count: criterionItems.length,
      readyCount: criterionItems.filter((item) => item.status === 'ready' || item.status === 'to_review').length,
      missingCount: criterionItems.filter((item) => item.status === 'missing').length,
      validatedCount: criterionItems.filter((item) => item.auditWorkflowStatus === 'validated').length,
      titles: criterionItems.slice(0, 5).map((item) => limitText(item.title, 90)),
    };
  });

  const documentByCategory = Array.from(
    templates.documents.reduce((accumulator, document) => {
      accumulator.set(document.category, (accumulator.get(document.category) ?? 0) + 1);
      return accumulator;
    }, new Map<string, number>())
  ).map(([label, value]) => ({ label, value }));

  const activeProgramCount = programs.filter((program) => program.isActive).length;
  const programsWithScenarios = programs.filter((program) => (program.scenarioSources?.length ?? 0) > 0).length;
  const totalCheckInCount = checkIns.length;
  const preTestResponseCount = checkIns.filter((record) => hasFilledAnswers(record.preTestAnswers)).length;
  const postTestResponseCount = checkIns.filter((record) => hasFilledAnswers(record.postTestAnswers)).length;
  const satisfactionResponseCount = checkIns.filter((record) => hasFilledAnswers(record.satisfactionAnswers)).length;

  const fallbackReport: AiInsightsReport = {
    mode: 'qualiopi_suggestions',
    title: 'Analyse IA des pistes Qualiopi',
    subtitle: 'Exploitation des fiches, documents, résultats et justificatifs existants',
    generatedAt: new Date().toISOString(),
    generator: 'fallback',
    model: null,
    summary: `L’état actuel combine ${programs.length} fiche(s) formation, ${templates.documents.length} document(s) de base documentaire, ${evidenceItems.length} justificatif(s) Qualiopi et ${autoSuggestions.length} suggestion(s) automatique(s) déjà détectée(s).`,
    keyFindings: [
      `${activeProgramCount} fiche(s) active(s) sur ${programs.length}.`,
      `${programsWithScenarios} fiche(s) disposent déjà de scénarios ou références source.`,
      `${qualityActions.length} action(s) qualité sont déjà proposées automatiquement.`,
    ],
    recommendations: [
      'Prioriser les indicateurs les moins documentés avec des preuves directement issues des fiches, documents et évaluations.',
      'Transformer les propositions IA retenues en justificatifs brouillons avant validation humaine finale.',
    ],
    sections: [
      createEmptySection(
        'overview',
        'Vue d’ensemble',
        'Vue croisée du périmètre, des documents disponibles et de la densité actuelle des preuves Qualiopi.',
        [
          {
            id: 'overview-scopes',
            title: 'Fiches par périmètre Qualiopi',
            type: 'donut',
            unit: 'fiches',
            description: 'Répartition du catalogue par périmètre Qualiopi.',
            data: Array.from(scopeCounts.entries()).map(([label, value]) => ({ label, value })),
          },
          {
            id: 'overview-criteria',
            title: 'Justificatifs par critère',
            type: 'bar',
            unit: 'justificatifs',
            description: 'Nombre de justificatifs actuellement saisis ou reliés par critère.',
            data: evidenceByCriterion.map((item) => ({ label: item.label, value: item.count })),
          },
          {
            id: 'overview-documents',
            title: 'Documents par catégorie',
            type: 'bar',
            unit: 'documents',
            description: 'Matière documentaire disponible dans la base pour nourrir les indicateurs.',
            data: documentByCategory,
          },
        ]
      ),
      ...criteria.map((criterion) =>
        createEmptySection(
          criterion.id,
          `Critère ${criterion.number} · ${criterion.shortTitle}`,
          `Pré-analyse IA des indicateurs du ${criterion.shortTitle.toLowerCase()} à partir des éléments déjà présents dans SIMGHEF.`,
          []
        )
      ),
    ],
  };

  const promptData = {
    siteResults: {
      satisfactionMetric: templates.siteResults.satisfactionMetric,
      trainedPeopleMetric: templates.siteResults.trainedPeopleMetric,
      qualityStatement: limitText(templates.siteResults.qualityStatement, 400),
      qualityHighlights: templates.siteResults.qualityHighlights.map((item) => limitText(item, 180)).filter(Boolean),
    },
    programOverview: {
      totalPrograms: programs.length,
      activeProgramCount,
      inactiveProgramCount: programs.length - activeProgramCount,
      programsWithScenarios,
      scopeCounts: Array.from(scopeCounts.entries()).map(([scope, count]) => ({ scope, count })),
      samplePrograms: programs.slice(0, 20).map((program) => ({
        id: program.id,
        title: program.title,
        isActive: program.isActive,
        scope: program.qualiopiScope,
        publicTarget: program.publicTarget,
        objectives: program.objectives.slice(0, 6).map((item) => limitText(item, 140)),
        sessionsCount: program.sessions.length,
        scenarioSourceCount: program.scenarioSources?.length ?? 0,
        questionnaireModes: {
          pre_test: program.questionnaireOverrides?.pre_test?.sourceMode ?? 'default',
          post_test: program.questionnaireOverrides?.post_test?.sourceMode ?? 'default',
          follow_up: program.questionnaireOverrides?.follow_up?.sourceMode ?? 'default',
        },
        linkedDocumentIds: program.documentAssignments.slice(0, 8).map((assignment) => assignment.documentId),
      })),
    },
    documentOverview: {
      totalDocuments: templates.documents.length,
      byCategory: documentByCategory,
      sampleDocuments: templates.documents.slice(0, 25).map((document) => ({
        id: document.id,
        title: document.title,
        category: document.category,
        subcategory: document.subcategory,
        questionnaireStage: document.questionnaireStage ?? null,
        hasExternalUrl: Boolean(document.externalUrl),
        sourceFileName: document.sourceFile?.fileName ?? null,
      })),
    },
    evidenceOverview: {
      totalEvidenceItems: evidenceItems.length,
      totalAutoSuggestions: autoSuggestions.length,
      totalQualityActions: qualityActions.length,
      byCriterion: evidenceByCriterion,
      sampleEvidenceItems: evidenceItems.slice(0, 30).map((item) => ({
        title: limitText(item.title, 120),
        criterionId: item.criterionId,
        indicatorId: item.indicatorId,
        status: item.status,
        workflow: item.auditWorkflowStatus,
        owner: item.owner,
        relatedProgramId: item.relatedProgramId ?? null,
        relatedDocumentTitle: item.relatedDocumentTitle ?? null,
      })),
      sampleAutoSuggestions: autoSuggestions.slice(0, 20).map((item) => ({
        title: limitText(item.title, 120),
        criterionId: item.criterionId,
        indicatorId: item.indicatorId,
        rationale: limitText(item.rationale, 220),
        sourceLabels: item.sourceLabels.slice(0, 6),
        })),
    },
    evaluationOverview: {
      satisfactionResponseCount,
      preTestResponseCount,
      postTestResponseCount,
      totalCheckInCount,
      satisfactionCoverage:
        totalCheckInCount > 0 ? Math.round((satisfactionResponseCount / totalCheckInCount) * 100) : null,
      postTestCoverage: totalCheckInCount > 0 ? Math.round((postTestResponseCount / totalCheckInCount) * 100) : null,
      annualSatisfactionSummary: annualSatisfactionSummaries[0] ?? null,
    },
    activityOverview: recentActivityLogs.slice(0, 20).map((log) => ({
      occurredAt: log.occurredAt,
      actionKey: log.actionKey,
      targetType: log.targetType,
      actorLabel: log.actorLabel || log.actorRole,
    })),
    criteria,
    indicators,
    sections: fallbackReport.sections.map((section) => ({
      id: section.id,
      title: section.title,
      existingSummary: section.summary,
      indicatorCatalog:
        section.id === 'overview'
          ? []
          : indicators
              .filter((indicator) => indicator.criterionId === section.id)
              .map((indicator) => ({
                id: indicator.id,
                number: indicator.number,
                title: indicator.title,
              })),
    })),
  };

  return {
    promptData,
    fallbackReport,
  };
}
