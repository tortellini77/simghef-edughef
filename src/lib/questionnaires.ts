import {
  AdminTemplates,
  CandidateQuestionnaireAudience,
  CandidateQuestionnaireDefinition,
  CandidateQuestionnaireQuestion,
  CandidateQuestionnaireStage,
  ProgramQuestionnaireConfigStage,
  VisitorDiscipline,
} from '../types';
import { createClientId } from './id';

export const MIN_GENERATED_QUESTION_COUNT = 4;
export const MAX_GENERATED_QUESTION_COUNT = 30;

function createImportedQuestionId(stage: ProgramQuestionnaireConfigStage) {
  return `${stage}-question-${createClientId()}`;
}

function createImportedOptionId() {
  return `option-${createClientId()}`;
}

function stripJsonCodeFence(value: string) {
  const trimmed = value.trim();
  if (!trimmed.startsWith('```')) {
    return trimmed;
  }

  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

export function parseImportedProgramQuestionnaire(
  stage: ProgramQuestionnaireConfigStage,
  rawValue: string,
  fallback: CandidateQuestionnaireDefinition
): CandidateQuestionnaireDefinition {
  const parsed = JSON.parse(stripJsonCodeFence(rawValue)) as unknown;
  const candidate = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const rawQuestions = Array.isArray(candidate.questions) ? candidate.questions : [];

  const questions = rawQuestions
    .map((item): CandidateQuestionnaireQuestion | null => {
      if (typeof item !== 'object' || item === null) {
        return null;
      }

      const question = item as Record<string, unknown>;
      const prompt = typeof question.prompt === 'string' ? question.prompt.trim() : '';
      if (!prompt) {
        return null;
      }

      const kind =
        question.kind === 'text'
          ? 'text'
          : question.kind === 'multiple_choice'
            ? 'multiple_choice'
            : 'single_choice';
      const evaluationMode =
        kind !== 'text' && question.evaluationMode === 'knowledge_check'
          ? 'knowledge_check'
          : 'self_assessment';
      const audience =
        kind !== 'text' && evaluationMode === 'knowledge_check'
          ? question.audience === 'medical' || question.audience === 'paramedical'
            ? question.audience
            : 'all'
          : 'all';
      const options =
        kind !== 'text' && Array.isArray(question.options)
          ? question.options
              .map((option, optionIndex) => {
                if (typeof option !== 'object' || option === null) {
                  return null;
                }

                const candidateOption = option as Record<string, unknown>;
                const label = typeof candidateOption.label === 'string' ? candidateOption.label.trim() : '';
                if (!label) {
                  return null;
                }

                const value =
                  typeof candidateOption.value === 'string' && candidateOption.value.trim()
                    ? candidateOption.value.trim()
                    : `option_${optionIndex + 1}`;

                return {
                  id:
                    typeof candidateOption.id === 'string' && candidateOption.id.trim()
                      ? candidateOption.id.trim()
                      : createImportedOptionId(),
                  label,
                  value,
                  score:
                    typeof candidateOption.score === 'number' && Number.isFinite(candidateOption.score)
                      ? candidateOption.score
                      : 0,
                };
              })
              .filter((option): option is NonNullable<typeof option> => option !== null)
          : [];

      if (kind !== 'text' && options.length === 0) {
        return null;
      }

      const rawCorrectOptionValue =
        typeof question.correctOptionValue === 'string' ? question.correctOptionValue.trim() : '';
      const correctOptionValue =
        evaluationMode === 'knowledge_check' && kind === 'single_choice'
          ? options.some((option) => option.value === rawCorrectOptionValue)
            ? rawCorrectOptionValue
            : options[0]?.value ?? ''
          : '';
      const correctOptionValues =
        evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
          ? Array.from(
              new Set(
                (
                  Array.isArray(question.correctOptionValues)
                    ? question.correctOptionValues
                    : rawCorrectOptionValue
                      ? [rawCorrectOptionValue]
                      : []
                )
                  .map((item) => (typeof item === 'string' ? item.trim() : ''))
                  .filter((item) => item.length > 0 && options.some((option) => option.value === item))
              )
            )
          : [];

      return {
        id:
          typeof question.id === 'string' && question.id.trim()
            ? question.id.trim()
            : createImportedQuestionId(stage),
        prompt,
        description: typeof question.description === 'string' ? question.description.trim() : '',
        kind,
        evaluationMode,
        audience,
        required: question.required !== false,
        placeholder: typeof question.placeholder === 'string' ? question.placeholder.trim() : '',
        options,
        correctOptionValue,
        correctOptionValues,
        correctionExplanation:
          evaluationMode === 'knowledge_check' && typeof question.correctionExplanation === 'string'
            ? question.correctionExplanation.trim()
            : '',
      };
    })
    .filter((question): question is CandidateQuestionnaireQuestion => question !== null);

  if (questions.length === 0) {
    throw new Error('Aucune question valide n’a été trouvée dans le JSON fourni.');
  }

  return {
    stage,
    enabled: candidate.enabled !== false,
    title:
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title.trim()
        : fallback.title,
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description.trim()
        : fallback.description,
    scoringMode: candidate.scoringMode === 'sum' ? 'sum' : fallback.scoringMode,
    questions,
  };
}

function createChoice(id: string, label: string, score: number) {
  return {
    id,
    label,
    value: id,
    score,
  };
}

function createFourPointChoices(prefix: string) {
  return [
    createChoice(`${prefix}_not_yet`, 'Pas encore', 0),
    createChoice(`${prefix}_needs_work`, 'À consolider', 1),
    createChoice(`${prefix}_mostly_yes`, 'Plutôt oui', 2),
    createChoice(`${prefix}_yes`, 'Oui clairement', 3),
  ];
}

function createFivePointChoices(prefix: string) {
  return [
    createChoice(`${prefix}_1`, '1 - Très insuffisant', 1),
    createChoice(`${prefix}_2`, '2 - Insuffisant', 2),
    createChoice(`${prefix}_3`, '3 - Satisfaisant', 3),
    createChoice(`${prefix}_4`, '4 - Très satisfaisant', 4),
    createChoice(`${prefix}_5`, '5 - Excellent', 5),
  ];
}

function normalizePromptText(value: string) {
  const compact = value.trim().replace(/\s+/g, ' ');
  if (!compact) {
    return '';
  }

  return compact.endsWith('.') ? compact.slice(0, -1) : compact;
}

function extractQuestionnaireSeeds(...sections: string[]) {
  const candidates = sections
    .flatMap((section) => section.split(/\r?\n|[;•]+/))
    .map((item) => normalizePromptText(item))
    .filter(Boolean);

  const unique = new Set<string>();
  return candidates.filter((item) => {
    const key = item.toLowerCase();
    if (unique.has(key)) {
      return false;
    }
    unique.add(key);
    return true;
  });
}

function buildStagePrompt(stage: CandidateQuestionnaireStage, seed: string) {
  if (stage === 'pre_test') {
    return `Avant la session, je me sens capable de ${seed.charAt(0).toLowerCase()}${seed.slice(1)}.`;
  }

  if (stage === 'post_test') {
    return `Après la session, je me sens capable de ${seed.charAt(0).toLowerCase()}${seed.slice(1)}.`;
  }

  if (stage === 'follow_up') {
    return `Depuis la formation, je mobilise dans ma pratique : ${seed.charAt(0).toLowerCase()}${seed.slice(1)}.`;
  }

  return `La session a répondu à mon besoin concernant : ${seed.charAt(0).toLowerCase()}${seed.slice(1)}.`;
}

function buildStageTextQuestion(stage: CandidateQuestionnaireStage) {
  if (stage === 'pre_test') {
    return {
      prompt: 'Quel point souhaitez-vous particulièrement travailler pendant cette session ?',
      description: 'Réponse libre facultative.',
      placeholder: 'Exemple : prioriser les gestes, mieux communiquer, reconnaître plus vite la gravité...',
    };
  }

  if (stage === 'post_test') {
    return {
      prompt: 'Quel est votre principal acquis ou message clé à retenir ?',
      description: 'Réponse libre facultative.',
      placeholder: 'Exemple : une conduite à tenir, une vigilance, un réflexe ou un point de coordination...',
    };
  }

  if (stage === 'follow_up') {
    return {
      prompt: 'Pouvez-vous citer un exemple concret de réutilisation depuis la session ?',
      description: 'Réponse libre facultative.',
      placeholder: 'Exemple : meilleure priorisation, appel à l’aide plus rapide, communication plus structurée...',
    };
  }

  return {
    prompt: 'Quel point fort ou quelle amélioration souhaitez-vous partager ?',
    description: 'Réponse libre facultative.',
    placeholder: 'Vous pouvez préciser ici un point fort, un point à améliorer ou une suggestion.',
  };
}

function buildKnowledgeCheckQuestion(stage: 'pre_test' | 'post_test', seed: string, index: number) {
  const normalizedSeed = `${seed.charAt(0).toLowerCase()}${seed.slice(1)}`;
  const questionId = `${stage}_generated_knowledge_${index + 1}`;

  return {
    id: questionId,
    prompt:
      stage === 'pre_test'
        ? `Dans ce type de situation, quelle proposition est la plus adaptée pour ${normalizedSeed} ?`
        : `Après la session, quelle conduite est la plus juste concernant ${normalizedSeed} ?`,
    description:
      stage === 'pre_test'
        ? 'Question de repérage des connaissances initiales. Ajustez librement les distracteurs avant diffusion.'
        : 'Question corrigée de consolidation. Ajustez librement les distracteurs avant diffusion.',
    kind: 'single_choice' as const,
    evaluationMode: 'knowledge_check' as const,
    required: true,
    options: [
      {
        id: `${questionId}_best`,
        label: `Repérer rapidement ${normalizedSeed} et appliquer les priorités adaptées à la situation.`,
        value: `${questionId}_best`,
        score: 1,
      },
      {
        id: `${questionId}_wait`,
        label: 'Attendre des informations complètes avant toute action ou coordination.',
        value: `${questionId}_wait`,
        score: 0,
      },
      {
        id: `${questionId}_secondary`,
        label: 'Se concentrer d’abord sur une tâche secondaire sans hiérarchiser les risques.',
        value: `${questionId}_secondary`,
        score: 0,
      },
      {
        id: `${questionId}_alone`,
        label: "Agir seul sans verbaliser la situation ni répartir les rôles dans l'équipe.",
        value: `${questionId}_alone`,
        score: 0,
      },
    ],
    correctOptionValue: `${questionId}_best`,
    correctionExplanation:
      'La bonne réponse reste celle qui combine reconnaissance précoce, priorisation clinique et coordination explicite de l’équipe.',
  };
}

export function parseMultipleChoiceAnswer(value: string | undefined) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    return [];
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      return Array.from(
        new Set(
          parsed
            .map((item) => (typeof item === 'string' ? item.trim() : ''))
            .filter((item) => item.length > 0)
        )
      );
    }
  } catch {
    // Legacy / malformed value: fallback below.
  }

  return Array.from(
    new Set(
      trimmed
        .split(/[|,;]/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    )
  );
}

export function serializeMultipleChoiceAnswer(values: string[]) {
  return JSON.stringify(
    Array.from(
      new Set(values.map((value) => value.trim()).filter((value) => value.length > 0))
    )
  );
}

export function getQuestionnaireSelectedValues(question: CandidateQuestionnaireQuestion, rawAnswer: string | undefined) {
  if (question.kind === 'multiple_choice') {
    return parseMultipleChoiceAnswer(rawAnswer);
  }

  const trimmed = typeof rawAnswer === 'string' ? rawAnswer.trim() : '';
  return trimmed ? [trimmed] : [];
}

export function isQuestionnaireAnswerFilled(question: CandidateQuestionnaireQuestion, rawAnswer: string | undefined) {
  if (question.kind === 'text') {
    return typeof rawAnswer === 'string' && rawAnswer.trim().length > 0;
  }

  return getQuestionnaireSelectedValues(question, rawAnswer).length > 0;
}

export function getQuestionnaireAudience(
  question: CandidateQuestionnaireQuestion
): CandidateQuestionnaireAudience {
  if (question.kind === 'text' || question.evaluationMode !== 'knowledge_check') {
    return 'all';
  }

  return question.audience === 'medical' || question.audience === 'paramedical'
    ? question.audience
    : 'all';
}

export function isQuestionVisibleForDiscipline(
  question: CandidateQuestionnaireQuestion,
  discipline?: VisitorDiscipline
) {
  const audience = getQuestionnaireAudience(question);
  if (audience === 'all' || !discipline) {
    return true;
  }

  return audience === discipline;
}

export function filterQuestionnaireDefinitionForDiscipline<
  TDefinition extends AdminTemplates['candidateQuestionnaires'][keyof AdminTemplates['candidateQuestionnaires']],
>(definition: TDefinition, discipline?: VisitorDiscipline): TDefinition {
  const nextQuestions = definition.questions.filter((question) =>
    isQuestionVisibleForDiscipline(question, discipline)
  );

  if (nextQuestions.length === definition.questions.length) {
    return definition;
  }

  return {
    ...definition,
    questions: nextQuestions,
  };
}

function getKnowledgeCorrectValues(question: CandidateQuestionnaireQuestion) {
  const explicitValues =
    Array.isArray(question.correctOptionValues) && question.correctOptionValues.length > 0
      ? question.correctOptionValues
      : question.correctOptionValue
        ? [question.correctOptionValue]
        : [];

  return Array.from(
    new Set(
      explicitValues
        .map((value) => value.trim())
        .filter((value) => value.length > 0)
    )
  );
}

export function generateQuestionnaireDraft(input: {
  stage: CandidateQuestionnaireStage;
  title?: string;
  scenario: string;
  objectives: string;
  questionCount?: number;
}): CandidateQuestionnaireDefinition {
  const stage = input.stage;
  const numericQuestionCount =
    typeof input.questionCount === 'number' && Number.isFinite(input.questionCount) ? input.questionCount : 4;
  const requestedQuestionCount = Math.max(
    MIN_GENERATED_QUESTION_COUNT,
    Math.min(MAX_GENERATED_QUESTION_COUNT, Math.round(numericQuestionCount))
  );
  const coreQuestionCount = Math.max(1, requestedQuestionCount - 1);
  const seeds = extractQuestionnaireSeeds(input.objectives, input.scenario).slice(0, coreQuestionCount);
  const effectiveSeeds =
    seeds.length > 0
      ? seeds
      : [
          'identifier les signes d’alerte',
          'prioriser les actions initiales',
          "communiquer efficacement avec l'équipe",
          "déclencher l'appel à l'aide au bon moment",
          'utiliser les ressources matérielles disponibles',
          'annoncer clairement les constats et décisions',
          'transmettre les informations essentielles au reste de l’équipe',
        ].slice(0, coreQuestionCount);
  const scoringMode = 'sum' as const;
  const baseDescriptionByStage: Record<CandidateQuestionnaireStage, string> = {
    pre_test:
      "Brouillon hybride généré à partir du scénario et des objectifs saisis. Pensez à le relire et à l'ajuster avant diffusion.",
    post_test:
      "Brouillon hybride généré à partir du scénario et des objectifs saisis. Pensez à le relire et à l'ajuster avant diffusion.",
    satisfaction:
      "Brouillon généré à partir du scénario et des objectifs saisis. Pensez à le relire et à l'ajuster avant diffusion.",
    follow_up:
      "Brouillon généré à partir du scénario et des objectifs saisis pour mesurer le transfert à distance. Pensez à le relire et à l'ajuster avant diffusion.",
  };
  const optionFactory = stage === 'follow_up' || stage === 'satisfaction' ? createFivePointChoices : createFourPointChoices;
  const hybridKnowledgeQuestionCount =
    stage === 'pre_test' || stage === 'post_test'
      ? Math.min(2, Math.max(1, Math.floor(coreQuestionCount / 2)))
      : 0;
  const selfAssessmentQuestionCount = coreQuestionCount - hybridKnowledgeQuestionCount;
  const selfAssessmentQuestions = effectiveSeeds.slice(0, selfAssessmentQuestionCount).map((seed, index) => ({
    id: `${stage}_generated_${index + 1}`,
    prompt: buildStagePrompt(stage, seed),
    description:
      stage === 'satisfaction'
        ? 'Évaluez le bénéfice perçu par rapport au scénario ou à l’objectif travaillé.'
        : "Évaluez votre niveau de confiance sur ce point.",
    kind: 'single_choice' as const,
    evaluationMode: 'self_assessment' as const,
    required: true,
    options: optionFactory(`${stage}_generated_${index + 1}`),
  }));
  const hybridKnowledgeQuestions =
    stage === 'pre_test' || stage === 'post_test'
      ? effectiveSeeds
          .slice(selfAssessmentQuestionCount, selfAssessmentQuestionCount + hybridKnowledgeQuestionCount)
          .map((seed, index) => buildKnowledgeCheckQuestion(stage, seed, index))
      : [];
  const questions: CandidateQuestionnaireQuestion[] =
    stage === 'pre_test' || stage === 'post_test'
      ? [...selfAssessmentQuestions, ...hybridKnowledgeQuestions]
      : selfAssessmentQuestions;
  const textQuestion = buildStageTextQuestion(stage);

  questions.push({
    id: `${stage}_generated_comment`,
    prompt: textQuestion.prompt,
    description: textQuestion.description,
    kind: 'text' as const,
    evaluationMode: 'self_assessment' as const,
    required: false,
    placeholder: textQuestion.placeholder,
    options: [],
  });

  const fallbackTitles: Record<CandidateQuestionnaireStage, string> = {
    pre_test: 'Pré-test généré',
    post_test: 'Post-test généré',
    satisfaction: 'Satisfaction générée',
    follow_up: 'Évaluation à 3 mois générée',
  };

  return {
    stage,
    enabled: true,
    title: input.title?.trim() || fallbackTitles[stage],
    description: baseDescriptionByStage[stage],
    scoringMode,
    questions,
  };
}

export function buildQuestionnaireAnswersPayload(
  definition: AdminTemplates['candidateQuestionnaires'][keyof AdminTemplates['candidateQuestionnaires']],
  rawAnswers: Record<string, string>,
  markCompleted: boolean
) {
  const nextAnswers: Record<string, string> = { definitionSignature: JSON.stringify(definition.questions.map(q => [q.id,q.kind,q.evaluationMode,q.audience,q.required,q.correctOptionValue,q.correctOptionValues,q.prompt,(q.options || []).map(o => [o.value,o.score])])) };
  let answeredCount = 0;
  let scoreTotal = 0;
  let scoreMax = 0;
  let knowledgeQuestionCount = 0;
  let knowledgeAnsweredCount = 0;
  let knowledgeCorrectCount = 0;
  let selfAssessmentQuestionCount = 0;
  let selfAssessmentAnsweredCount = 0;
  let selfAssessmentScoreTotal = 0;
  let selfAssessmentScoreMax = 0;

  definition.questions.forEach((question) => {
    const rawAnswer = typeof rawAnswers[question.id] === 'string' ? rawAnswers[question.id] : '';
    const selectedValues = getQuestionnaireSelectedValues(question, rawAnswer);
    const textAnswer = typeof rawAnswer === 'string' ? rawAnswer.trim() : '';
    const normalizedAnswer =
      question.kind === 'multiple_choice'
        ? selectedValues.length > 0
          ? serializeMultipleChoiceAnswer(selectedValues)
          : ''
        : textAnswer;

    if (normalizedAnswer) {
      nextAnswers[question.id] = normalizedAnswer;
      answeredCount += 1;
    }

    if (
      (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
      definition.scoringMode === 'sum' &&
      question.options.length > 0
    ) {
      if (question.kind === 'multiple_choice') {
        const positiveScores = question.options
          .map((option) => option.score)
          .filter((score) => Number.isFinite(score) && score > 0);
        scoreMax += positiveScores.reduce((total, score) => total + score, 0);
        scoreTotal += question.options
          .filter((option) => selectedValues.includes(option.value))
          .reduce((total, option) => total + option.score, 0);
      } else {
        const highestOptionScore = Math.max(...question.options.map((option) => option.score));
        scoreMax += highestOptionScore > 0 ? highestOptionScore : 0;
        const selectedOption = question.options.find((option) => option.value === normalizedAnswer);
        if (selectedOption) {
          scoreTotal += selectedOption.score;
        }
      }
    }

    if (
      (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
      question.evaluationMode === 'knowledge_check'
    ) {
      knowledgeQuestionCount += 1;
      if (selectedValues.length > 0) {
        knowledgeAnsweredCount += 1;
        const expectedValues = getKnowledgeCorrectValues(question);
        const normalizedSelectedValues = Array.from(new Set(selectedValues)).sort();
        const normalizedExpectedValues = [...expectedValues].sort();
        if (
          normalizedExpectedValues.length > 0 &&
          normalizedSelectedValues.length === normalizedExpectedValues.length &&
          normalizedSelectedValues.every((value, index) => value === normalizedExpectedValues[index])
        ) {
          knowledgeCorrectCount += 1;
        }
      }
    }

    if (
      (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
      question.evaluationMode !== 'knowledge_check'
    ) {
      selfAssessmentQuestionCount += 1;
      if (question.kind === 'multiple_choice') {
        const positiveScores = question.options
          .map((option) => option.score)
          .filter((score) => Number.isFinite(score) && score > 0);
        selfAssessmentScoreMax += positiveScores.reduce((total, score) => total + score, 0);
      } else {
        const highestOptionScore = Math.max(0, ...question.options.map((option) => option.score));
        selfAssessmentScoreMax += highestOptionScore;
      }
      if (selectedValues.length > 0) {
        selfAssessmentAnsweredCount += 1;
        if (question.kind === 'multiple_choice') {
          selfAssessmentScoreTotal += question.options
            .filter((option) => selectedValues.includes(option.value))
            .reduce((total, option) => total + option.score, 0);
        } else {
          const selectedOption = question.options.find((option) => option.value === normalizedAnswer);
          if (selectedOption) {
            selfAssessmentScoreTotal += selectedOption.score;
          }
        }
      }
    }
  });

  nextAnswers.answeredCount = String(answeredCount);
  nextAnswers.questionCount = String(definition.questions.length);
  nextAnswers.knowledgeQuestionCount = String(knowledgeQuestionCount);
  nextAnswers.knowledgeAnsweredCount = String(knowledgeAnsweredCount);
  nextAnswers.knowledgeCorrectCount = String(knowledgeCorrectCount);
  nextAnswers.selfAssessmentQuestionCount = String(selfAssessmentQuestionCount);
  nextAnswers.selfAssessmentAnsweredCount = String(selfAssessmentAnsweredCount);
  nextAnswers.selfAssessmentScoreTotal = String(selfAssessmentScoreTotal);
  nextAnswers.selfAssessmentScoreMax = String(selfAssessmentScoreMax);
  nextAnswers.selfAssessmentScorePercent =
    selfAssessmentScoreMax > 0 ? String(Math.round((selfAssessmentScoreTotal / selfAssessmentScoreMax) * 100)) : '0';

  if (definition.scoringMode === 'sum') {
    nextAnswers.scoreTotal = String(scoreTotal);
    nextAnswers.scoreMax = String(scoreMax);
    nextAnswers.scorePercent = scoreMax > 0 ? String(Math.round((scoreTotal / scoreMax) * 100)) : '0';
  } else {
    delete nextAnswers.scoreTotal;
    delete nextAnswers.scoreMax;
    delete nextAnswers.scorePercent;
  }

  if (markCompleted) {
    nextAnswers.completed = 'yes';
  }

  return nextAnswers;
}

export function countAnsweredQuestionnaireItems(
  definition: AdminTemplates['candidateQuestionnaires'][keyof AdminTemplates['candidateQuestionnaires']],
  answers: Record<string, string>
) {
  return definition.questions.filter((question) => isQuestionnaireAnswerFilled(question, answers[question.id])).length;
}
