import { inflateRawSync, inflateSync } from 'node:zlib';

function normalizeString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

const MIN_GENERATED_QUESTION_COUNT = 4;
const MAX_GENERATED_QUESTION_COUNT = 30;

function clampGeneratedQuestionCount(value, fallback = 6) {
  return Math.max(
    MIN_GENERATED_QUESTION_COUNT,
    Math.min(MAX_GENERATED_QUESTION_COUNT, Math.round(Number(value) || fallback))
  );
}

function normalizeKnowledgeAudiences(value) {
  const normalized = Array.isArray(value)
    ? Array.from(
        new Set(
          value.filter(
            (item) => item === 'medical' || item === 'paramedical'
          )
        )
      )
    : [];

  return normalized.length > 0 ? normalized : ['paramedical', 'medical'];
}

function describeKnowledgeAudiences(audiences) {
  const normalized = normalizeKnowledgeAudiences(audiences);
  if (normalized.length === 1) {
    return normalized[0] === 'medical' ? 'médical uniquement' : 'paramédical uniquement';
  }

  return 'médical et paramédical';
}

function isKnowledgeQuestion(question) {
  return (
    question &&
    (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
    question.evaluationMode === 'knowledge_check'
  );
}

function isCommonCntQuestion(question) {
  if (!isKnowledgeQuestion(question)) {
    return false;
  }

  const haystack = `${normalizeString(question.prompt)} ${normalizeString(question.description)}`.toLowerCase();
  return /\b(crm|cnt|facteurs humains|communication|coordination|équipe|equipe|leadership|rôles|roles|boucle fermée|boucle fermee|transmission|appel à l'aide|appel a l'aide)\b/.test(
    haystack
  );
}

function computeKnowledgeAudienceDistribution(visibleKnowledgeQuestionCount, knowledgeAudiences) {
  const normalizedAudiences = normalizeKnowledgeAudiences(knowledgeAudiences);
  const suggestedSpecificCount =
    visibleKnowledgeQuestionCount <= 3
      ? 1
      : Math.max(1, Math.min(4, Math.round(visibleKnowledgeQuestionCount * 0.2)));

  if (normalizedAudiences.length <= 1) {
    const maxCommonCount = Math.max(0, visibleKnowledgeQuestionCount - 1);
    const commonKnowledgeCount = Math.max(
      0,
      Math.min(maxCommonCount, visibleKnowledgeQuestionCount - suggestedSpecificCount)
    );
    const perAudienceKnowledgeCount = Math.max(
      0,
      visibleKnowledgeQuestionCount - commonKnowledgeCount
    );

    return {
      audiences: normalizedAudiences,
      commonKnowledgeCount,
      perAudienceKnowledgeCount,
      totalKnowledgeQuestionCount: visibleKnowledgeQuestionCount,
    };
  }

  const maxCommonCount = Math.max(0, visibleKnowledgeQuestionCount - 1);
  const commonKnowledgeCount = Math.max(
    0,
    Math.min(maxCommonCount, visibleKnowledgeQuestionCount - suggestedSpecificCount)
  );
  const perAudienceKnowledgeCount = Math.max(1, visibleKnowledgeQuestionCount - commonKnowledgeCount);

  return {
    audiences: normalizedAudiences,
    commonKnowledgeCount,
    perAudienceKnowledgeCount,
    totalKnowledgeQuestionCount:
      commonKnowledgeCount + perAudienceKnowledgeCount * normalizedAudiences.length,
  };
}

function finalizeQuestionAudiences(questions) {
  return (Array.isArray(questions) ? questions : []).map((question) => ({
    ...question,
    audience: isKnowledgeQuestion(question)
      ? isCommonCntQuestion(question)
        ? 'all'
        : question.audience === 'medical' || question.audience === 'paramedical' || question.audience === 'all'
          ? question.audience
          : 'all'
      : 'all',
  }));
}

function computeQuestionnaireGenerationPlan(
  stage,
  questionCount,
  requestedComposition = null,
  knowledgeAudiences = null
) {
  const composition = computeQuestionnaireComposition(stage, questionCount, requestedComposition);
  const knowledgeDistribution = computeKnowledgeAudienceDistribution(
    composition.knowledgeQuestionCount,
    knowledgeAudiences
  );

  return {
    composition,
    knowledgeDistribution,
    generatedQuestionCount:
      composition.selfAssessmentCount +
      composition.freeTextCount +
      knowledgeDistribution.totalKnowledgeQuestionCount,
  };
}

function getKnowledgeAudienceBucket(question, knowledgeAudiences) {
  if (!isKnowledgeQuestion(question)) {
    return 'all';
  }

  if (isCommonCntQuestion(question)) {
    return 'all';
  }

  if (question?.audience === 'all') {
    return 'all';
  }

  const normalizedAudiences = normalizeKnowledgeAudiences(knowledgeAudiences);
  if (question?.audience === 'medical' || question?.audience === 'paramedical') {
    return normalizedAudiences.includes(question.audience)
      ? question.audience
      : normalizedAudiences[0] || 'all';
  }

  if (normalizedAudiences.length <= 1) {
    return normalizedAudiences[0] || 'all';
  }

  return 'flex';
}

function buildKnowledgeQuestionBuckets(questions, knowledgeAudiences) {
  const buckets = {
    all: [],
    medical: [],
    paramedical: [],
    flex: [],
  };

  for (const question of Array.isArray(questions) ? questions : []) {
    const bucket = getKnowledgeAudienceBucket(question, knowledgeAudiences);
    if (!buckets[bucket]) {
      continue;
    }

    buckets[bucket].push(question);
  }

  return buckets;
}

function buildAudienceSpecificPrefix(stage) {
  if (stage === 'pre_test') {
    return 'Avant la session';
  }

  if (stage === 'follow_up') {
    return 'Trois mois après la session';
  }

  return 'Après la session';
}

function createAudienceSpecificPrompt(stage, audience, index) {
  const prefix = buildAudienceSpecificPrefix(stage);
  const templates =
    audience === 'medical'
      ? [
          `${prefix}, je me sens capable de choisir une décision médicale prioritaire dans les premières minutes.`,
          `${prefix}, je me sens capable d'ajuster la stratégie thérapeutique si le patient se dégrade rapidement.`,
          `${prefix}, je me sens capable d'ordonner les premières décisions diagnostiques ou thérapeutiques utiles.`,
          `${prefix}, je me sens capable de réévaluer l'effet des premières décisions médicales prises.`,
        ]
      : [
          `${prefix}, je me sens capable de mettre en œuvre sans tarder les premières mesures de surveillance utiles.`,
          `${prefix}, je me sens capable de préparer les gestes prioritaires adaptés à la situation clinique.`,
          `${prefix}, je me sens capable de transmettre rapidement les signes d'aggravation observés au lit du patient.`,
          `${prefix}, je me sens capable d'anticiper le matériel et l'aide nécessaires dans les premières minutes.`,
        ];

  return templates[index % templates.length];
}

function buildFallbackAudienceSpecificQuestions(stage, audience, desiredCount) {
  return Array.from({ length: desiredCount }, (_, index) => ({
    id: `${stage}_generated_self_assessment_${audience}_${index + 1}`,
    prompt: createAudienceSpecificPrompt(stage, audience, index),
    description: "Évaluez votre niveau de confiance sur ce point.",
    kind: 'single_choice',
    evaluationMode: 'self_assessment',
    audience: 'all',
    required: true,
    placeholder: '',
    options: createSelfAssessmentChoices(
      `${stage}_generated_self_assessment_${audience}_${index + 1}`
    ),
    correctOptionValue: '',
    correctionExplanation: '',
  }));
}

function appendUniqueQuestions(target, sources, desiredCount, audienceOverride = null) {
  const safeSources = Array.isArray(sources) ? sources : [];
  for (const question of safeSources) {
    if (target.length >= desiredCount) {
      break;
    }

    if (!question) {
      continue;
    }

    const isDuplicate = target.some((existingQuestion) =>
      areQuestionPromptsTooSimilar(existingQuestion?.prompt, question?.prompt)
    );
    if (isDuplicate) {
      continue;
    }

    const clonedQuestion = cloneQuestion(question);
    if (audienceOverride && isKnowledgeQuestion(clonedQuestion)) {
      clonedQuestion.audience = audienceOverride;
    }

    target.push(clonedQuestion);
  }
}

function excludeDuplicateQuestions(sources, existingQuestions) {
  const safeSources = Array.isArray(sources) ? sources : [];
  return safeSources.filter(
    (question) =>
      !existingQuestions.some((existingQuestion) =>
        areQuestionPromptsTooSimilar(existingQuestion?.prompt, question?.prompt)
      )
  );
}

function ensureMinimumQuestionCountByAudience(
  questions,
  stage,
  composition,
  knowledgeAudiences
) {
  const normalizedAudiences = normalizeKnowledgeAudiences(knowledgeAudiences);
  if (normalizedAudiences.length === 0) {
    return questions;
  }

  const visibleSelfAssessmentCount = questions.filter(
    (question) =>
      question?.evaluationMode === 'self_assessment' &&
      (question?.kind === 'single_choice' || question?.kind === 'multiple_choice')
  ).length;
  const visibleFreeTextCount = questions.filter((question) => question?.kind === 'text').length;
  const visibleKnowledgeCountByAudience = Object.fromEntries(
    normalizedAudiences.map((audience) => [
      audience,
      questions.filter(
        (question) =>
          isKnowledgeQuestion(question) &&
          (question.audience === 'all' || question.audience === audience)
      ).length,
    ])
  );

  const missingSelfAssessmentCount = Math.max(
    0,
    composition.selfAssessmentCount - visibleSelfAssessmentCount
  );
  const missingFreeTextCount = Math.max(0, composition.freeTextCount - visibleFreeTextCount);
  const missingQuestions = [];

  if (missingSelfAssessmentCount > 0) {
    missingQuestions.push(
      ...buildFallbackAudienceSpecificQuestions(stage, normalizedAudiences[0], missingSelfAssessmentCount)
    );
  }

  for (const audience of normalizedAudiences) {
    const missingKnowledgeCount = Math.max(
      0,
      composition.knowledgeQuestionCount - (visibleKnowledgeCountByAudience[audience] || 0)
    );
    if (missingKnowledgeCount <= 0) {
      continue;
    }

    missingQuestions.push(
      ...Array.from({ length: missingKnowledgeCount }, (_, index) =>
        buildKnowledgeCheckQuestion(
          stage,
          audience === 'medical'
            ? 'choisir la décision prioritaire adaptée à la situation'
            : 'mettre en œuvre les premières mesures prioritaires adaptées',
          index,
          ''
        )
      ).map((question, index) => ({
        ...question,
        id: `${stage}_generated_fallback_${audience}_${index + 1}`,
        audience,
        options: question.options.map((option, optionIndex) => ({
          ...option,
          id: `${stage}_generated_fallback_${audience}_${index + 1}_option_${optionIndex + 1}`,
          value:
            option.score > 0
              ? `${stage}_generated_fallback_${audience}_${index + 1}_best`
              : `${stage}_generated_fallback_${audience}_${index + 1}_distractor_${optionIndex + 1}`,
        })),
        correctOptionValue: `${stage}_generated_fallback_${audience}_${index + 1}_best`,
        correctOptionValues: [],
      }))
    );
  }

  if (missingFreeTextCount > 0) {
    missingQuestions.push(
      ...Array.from({ length: missingFreeTextCount }, (_, index) => ({
        id: `${stage}_generated_free_text_fallback_${index + 1}`,
        prompt:
          stage === 'pre_test'
            ? 'Quel point souhaitez-vous particulièrement travailler pendant cette session ?'
            : stage === 'follow_up'
              ? 'Qu’avez-vous réellement réutilisé dans votre pratique depuis la session ?'
              : 'Quel point souhaitez-vous encore consolider après cette session ?',
        description: '',
        kind: 'text',
        evaluationMode: 'self_assessment',
        audience: 'all',
        required: false,
        placeholder: 'Votre réponse',
        options: [],
        correctOptionValue: '',
        correctOptionValues: [],
        correctionExplanation: '',
      }))
    );
  }

  return [...questions, ...missingQuestions];
}

function normalizeRequestedQuestionnaireComposition(questionCount, requestedComposition) {
  if (!requestedComposition || typeof requestedComposition !== 'object') {
    return null;
  }

  const total = clampGeneratedQuestionCount(questionCount, 6);
  const selfAssessmentCount = Math.max(0, Math.round(Number(requestedComposition.selfAssessmentCount) || 0));
  const knowledgeQuestionCount = Math.max(0, Math.round(Number(requestedComposition.knowledgeQuestionCount) || 0));
  const freeTextCount = Math.max(0, Math.round(Number(requestedComposition.freeTextCount) || 0));

  if (selfAssessmentCount + knowledgeQuestionCount + freeTextCount !== total) {
    return null;
  }

  if (selfAssessmentCount < 2 || knowledgeQuestionCount < 2) {
    return null;
  }

  return {
    total,
    freeTextCount,
    selfAssessmentCount,
    knowledgeQuestionCount,
  };
}

function computeQuestionnaireComposition(stage, questionCount, requestedComposition = null) {
  const requested = normalizeRequestedQuestionnaireComposition(questionCount, requestedComposition);
  if (requested) {
    return requested;
  }

  const total = clampGeneratedQuestionCount(questionCount, 6);
  const freeTextCount = 1;
  const closedQuestionCount = Math.max(3, total - freeTextCount);

  let selfAssessmentRatio = 0.5;
  if (stage === 'post_test') {
    selfAssessmentRatio = 0.35;
  } else if (stage === 'follow_up') {
    selfAssessmentRatio = 0.55;
  }

  let selfAssessmentCount = Math.round(closedQuestionCount * selfAssessmentRatio);
  selfAssessmentCount = Math.max(2, Math.min(closedQuestionCount - 2, selfAssessmentCount));
  const knowledgeQuestionCount = Math.max(2, closedQuestionCount - selfAssessmentCount);

  return {
    total,
    freeTextCount,
    selfAssessmentCount,
    knowledgeQuestionCount,
  };
}

function normalizeInlineText(value, maxLength = 240) {
  const compact = normalizeString(value).replace(/\s+/g, ' ');
  if (!compact) {
    return '';
  }

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function parseMultipleChoiceAnswer(value) {
  const trimmed = normalizeString(value);
  if (!trimmed) {
    return [];
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return Array.from(
        new Set(
          parsed
            .map((item) => normalizeString(item))
            .filter(Boolean)
        )
      );
    }
  } catch {
    // Fallback below for legacy values.
  }

  return Array.from(
    new Set(
      trimmed
        .split(/[|,;]/)
        .map((item) => normalizeString(item))
        .filter(Boolean)
    )
  );
}

function getKnowledgeCorrectValues(question) {
  const values = Array.isArray(question?.correctOptionValues) && question.correctOptionValues.length > 0
    ? question.correctOptionValues
    : normalizeString(question?.correctOptionValue)
      ? [question.correctOptionValue]
      : [];

  return Array.from(
    new Set(values.map((value) => normalizeString(value)).filter(Boolean))
  );
}

function normalizePromptText(value) {
  const compact = normalizeString(value).replace(/\s+/g, ' ');
  if (!compact) {
    return '';
  }

  return compact.endsWith('.') ? compact.slice(0, -1) : compact;
}

const NOISY_SOURCE_PATTERNS = [
  /texte extrait/i,
  /r[ée]sum[ée] saisi/i,
  /source clinique/i,
  /\btitre\s*:/i,
  /contextualisation du sc[ée]nario/i,
  /centre de simulation/i,
  /\br[ée]dacteur/i,
  /\bmail contact\b/i,
  /\bdate de r[ée]vision\b/i,
  /objectifs p[ée]dagogiques principaux/i,
  /sc[ée]nario\s+\d+\s*:/i,
  /\b[sS]IMGHEF\b/i,
];

function containsNoisySourceMarker(value) {
  const text = normalizeString(value);
  if (!text) {
    return false;
  }

  return NOISY_SOURCE_PATTERNS.some((pattern) => pattern.test(text));
}

const IRREGULAR_FRENCH_INFINITIVES = new Set([
  'être',
  'etre',
  'avoir',
  'faire',
  'aller',
  'dire',
  'pouvoir',
  'vouloir',
  'savoir',
  'voir',
  'mettre',
  'prendre',
  'surprendre',
  'apprendre',
  'comprendre',
  'transmettre',
  'admettre',
  'permettre',
  'promettre',
  'répondre',
  'repondre',
  'attendre',
  'entendre',
  'descendre',
]);

function looksLikeFrenchInfinitive(word) {
  const normalizedWord = normalizeString(word).toLowerCase();
  if (!normalizedWord) {
    return false;
  }

  return (
    IRREGULAR_FRENCH_INFINITIVES.has(normalizedWord) ||
    /(er|ir|re|oir)$/.test(normalizedWord)
  );
}

function sanitizeSeedCandidate(value) {
  const compact = normalizePromptText(value)
    .replace(/^source clinique\s+\d+\s*[—:-]\s*titre\s*:\s*/i, '')
    .replace(/^(?:sc[ée]nario|source)\s+\d+\s*:\s*/i, '')
    .replace(/^r[ée]sum[ée] saisi\s*:\s*/i, '')
    .replace(/^texte extrait\s*:\s*/i, '')
    .replace(/^(?:etre|être)\s+capable\s+de\s+/i, '')
    .replace(/^capable\s+de\s+/i, '')
    .replace(/^[\-\u2022•\d.)\s]+/, '')
    .replace(/\s+\(\d+\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!compact) {
    return '';
  }

  if (
    containsNoisySourceMarker(compact) ||
    /@|https?:\/\//i.test(compact) ||
    compact.length > 110 ||
    compact.split(/\s+/).length > 16 ||
    /(?:\d[\d\s-]){6,}/.test(compact)
  ) {
    return '';
  }

  return compact
    .replace(/\btrouver son positionnement\b/gi, 'se positionner avec justesse')
    .replace(/\bde sc[ée]nario\b/gi, '')
    .replace(/^savoir\s+/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeActionSeed(value) {
  const cleaned = sanitizeSeedCandidate(value)
    .replace(/^source clinique\b.*$/i, '')
    .replace(/^titre\s*:\s*/i, '')
    .replace(/^scenar(?:io)?\s+complet\b[\s:—-]*/i, '')
    .replace(/^scenar\b[\s:—-]*/i, '')
    .replace(/\s+\(\d+\)\s*$/g, '')
    .trim();

  if (!cleaned) {
    return '';
  }

  const firstWord = cleaned
    .replace(/^(?:me|m'|se|s')\s+/i, '')
    .split(/\s+/)[0];
  if (!looksLikeFrenchInfinitive(firstWord)) {
    return '';
  }

  return cleaned;
}

function normalizeSelfAssessmentPrompt(stage, rawPrompt) {
  const prompt = normalizeString(rawPrompt).replace(/\s+/g, ' ');
  if (!prompt) {
    return '';
  }

  const stageSpecificPrefix =
    stage === 'pre_test'
      ? /^avant la session,\s*je me sens capable de\s*/i
      : stage === 'follow_up'
        ? /^trois mois apr[eè]s la session,\s*je me sens capable de\s*/i
        : /^apr[eè]s la session,\s*je me sens capable de\s*/i;

  const genericPrefix = /^je me sens capable de\s*/i;
  const tail = prompt.replace(stageSpecificPrefix, '').replace(genericPrefix, '').trim();
  const sanitizedTail = normalizeActionSeed(tail);
  if (!sanitizedTail) {
    return '';
  }

  if (
    /\b(prendre(?:\s+\w+){0,3}\s+mes?\s+rep[eè]res|mettre en pratique cet apprentissage|utiliser ce point de rep[eè]re|utiliser ce rep[eè]re|traduire ce rep[eè]re|situation clinique r[eée]lle|savoir quoi faire|aupr[eè]s du patient et de l['’]?[ée]quipe)\b/i.test(
      sanitizedTail
    )
  ) {
    return '';
  }

  return buildStagePrompt(stage, sanitizedTail);
}

function normalizeGeneratedPrompt(stage, rawPrompt, evaluationMode) {
  if (evaluationMode === 'self_assessment') {
    return normalizeSelfAssessmentPrompt(stage, rawPrompt);
  }

  const prompt = normalizeString(rawPrompt).replace(/\s+/g, ' ').trim();
  if (!prompt) {
    return '';
  }

  if (
    containsNoisySourceMarker(prompt) ||
    /@|https?:\/\//i.test(prompt) ||
    prompt.split(/\s+/).length > 34 ||
    prompt.length > 280
  ) {
    return '';
  }

  return prompt;
}

function hasOrderingConstraint(prompt) {
  const text = normalizeString(prompt).toLowerCase();
  return /\bdans l['’]ordre\b|\bordre des [ée]tapes\b|\bclasser\b|\bclassement\b|\bdans quel ordre\b/.test(
    text
  );
}

function buildCompatibleKnowledgePrompt(stage, kind, rawPrompt) {
  const basePrompt = normalizeString(rawPrompt).replace(/\s+/g, ' ');
  const theme = detectClinicalTheme(basePrompt, basePrompt);
  const profile = getClinicalThemeProfile(theme);

  if (kind === 'multiple_choice') {
    if (/arr[eê]t cardio|arr[eê]t cardio-respiratoire|\bacr\b/i.test(basePrompt)) {
      return `Quelles actions font partie des priorités initiales devant ${profile.label} ?`;
    }
    if (/anaphylax/i.test(basePrompt)) {
      return `Quelles actions font partie de la prise en charge initiale devant ${profile.label} ?`;
    }
    if (/respiratoire/i.test(basePrompt)) {
      return `Quelles actions font partie des premières priorités devant ${profile.label} ?`;
    }
    if (/surveill|r[eé][ée]valu/i.test(basePrompt)) {
      return "Quels éléments faut-il surveiller ou réévaluer précocement ?";
    }
    if (/communication|transmission|coordination|[ée]quipe/i.test(basePrompt)) {
      return "Quelles actions favorisent une coordination d'équipe sûre dès les premières minutes ?";
    }

    return "Quelles actions font partie des priorités initiales dans cette situation ?";
  }

  if (/arr[eê]t cardio|arr[eê]t cardio-respiratoire|\bacr\b/i.test(basePrompt)) {
    return `Quelle action doit être engagée en premier devant ${profile.label} ?`;
  }

  return `Quelle action doit être engagée en premier dans cette situation ?`;
}

function buildComparableQuestionPrompt(value) {
  return normalizeString(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9']+/g, ' ')
    .trim();
}

function buildComparablePromptTokens(value) {
  const stopWords = new Set([
    'a',
    'au',
    'aux',
    'avec',
    'ce',
    'cet',
    'cette',
    'ces',
    'dans',
    'de',
    'des',
    'du',
    'en',
    'et',
    'est',
    'face',
    'il',
    'la',
    'le',
    'les',
    'ou',
    'par',
    'pour',
    'plus',
    'premieres',
    'priorite',
    'priorites',
    'quel',
    'quelle',
    'quelles',
    'quels',
    'situation',
    'sur',
    'une',
    'un',
  ]);

  return buildComparableQuestionPrompt(value)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !stopWords.has(token));
}

function areQuestionPromptsTooSimilar(leftPrompt, rightPrompt) {
  const leftKey = buildComparableQuestionPrompt(leftPrompt);
  const rightKey = buildComparableQuestionPrompt(rightPrompt);
  if (!leftKey || !rightKey) {
    return false;
  }

  if (leftKey === rightKey) {
    return true;
  }

  const leftTokens = buildComparablePromptTokens(leftPrompt);
  const rightTokens = buildComparablePromptTokens(rightPrompt);
  if (leftTokens.length === 0 || rightTokens.length === 0) {
    return false;
  }

  const leftSet = new Set(leftTokens);
  const rightSet = new Set(rightTokens);
  let intersection = 0;
  leftSet.forEach((token) => {
    if (rightSet.has(token)) {
      intersection += 1;
    }
  });

  const denominator = Math.max(leftSet.size, rightSet.size);
  const similarity = denominator > 0 ? intersection / denominator : 0;
  return similarity >= 0.72;
}

function extractQuestionnaireSeeds(...sections) {
  const candidates = sections
    .flatMap((section) => String(section || '').split(/\r?\n|[;•]+/))
    .map((item) => normalizeActionSeed(item))
    .filter(Boolean);

  const unique = new Set();
  return candidates.filter((item) => {
    const key = item.toLowerCase();
    if (unique.has(key)) {
      return false;
    }
    unique.add(key);
    return true;
  });
}

function extractObjectiveReferencePhrases(objectivesText) {
  const candidates = String(objectivesText || '')
    .split(/\r?\n|[;•]+/)
    .map((item) =>
      sanitizeSeedCandidate(
        normalizePromptText(item)
          .replace(/^objectif[s]?\s*p[ée]dagogique[s]?\s*:?\s*/i, '')
          .replace(/^(?:etre|être)\s+capable\s+de\s+/i, '')
          .replace(/^savoir\s+/i, '')
      )
    )
    .filter(Boolean);

  const unique = new Set();
  return candidates.filter((item) => {
    const key = buildComparableQuestionPrompt(item);
    if (!key || unique.has(key)) {
      return false;
    }
    unique.add(key);
    return true;
  });
}

function stripSelfAssessmentPromptPrefix(stage, value) {
  const prompt = normalizeString(value).replace(/\s+/g, ' ');
  if (!prompt) {
    return '';
  }

  const stageSpecificPrefix =
    stage === 'pre_test'
      ? /^avant la session,\s*je me sens capable de\s*/i
      : stage === 'follow_up'
        ? /^trois mois apr[eè]s la session,\s*je me sens capable de\s*/i
        : /^apr[eè]s la session,\s*je me sens capable de\s*/i;

  return prompt.replace(stageSpecificPrefix, '').replace(/^je me sens capable de\s*/i, '').trim();
}

function isSelfAssessmentPromptTooCloseToObjectives(stage, prompt, objectiveReferences) {
  if (!Array.isArray(objectiveReferences) || objectiveReferences.length === 0) {
    return false;
  }

  const normalizedTail = normalizeActionSeed(stripSelfAssessmentPromptPrefix(stage, prompt));
  if (!normalizedTail) {
    return false;
  }

  const promptKey = buildComparableQuestionPrompt(normalizedTail);
  const promptTokens = buildComparablePromptTokens(normalizedTail);
  if (!promptKey || promptTokens.length === 0) {
    return false;
  }

  return objectiveReferences.some((reference) => {
    const referenceKey = buildComparableQuestionPrompt(reference);
    if (!referenceKey) {
      return false;
    }

    if (areQuestionPromptsTooSimilar(normalizedTail, reference)) {
      return true;
    }

    if (referenceKey.includes(promptKey) || promptKey.includes(referenceKey)) {
      return true;
    }

    const referenceTokens = buildComparablePromptTokens(reference);
    if (referenceTokens.length === 0) {
      return false;
    }

    const promptSet = new Set(promptTokens);
    const referenceSet = new Set(referenceTokens);
    let sharedTokens = 0;
    promptSet.forEach((token) => {
      if (referenceSet.has(token)) {
        sharedTokens += 1;
      }
    });

    const denominator = Math.max(promptSet.size, referenceSet.size);
    const overlap = denominator > 0 ? sharedTokens / denominator : 0;
    return sharedTokens >= 3 && overlap >= 0.66;
  });
}

function createChoice(id, label, score) {
  return {
    id,
    label,
    value: id,
    score,
  };
}

function createSelfAssessmentChoices(prefix) {
  return [
    createChoice(`${prefix}_not_yet`, 'Pas encore', 0),
    createChoice(`${prefix}_needs_work`, 'À consolider', 1),
    createChoice(`${prefix}_mostly_yes`, 'Plutôt oui', 2),
    createChoice(`${prefix}_yes`, 'Oui clairement', 3),
  ];
}

function detectSeedCategory(seed) {
  const normalizedSeed = normalizeActionSeed(seed).toLowerCase();
  if (!normalizedSeed) {
    return 'generic';
  }

  if (/\b(reconna[iî]tre|identifier|rep[eé]rer)\b/.test(normalizedSeed)) {
    return 'recognition';
  }
  if (/\b(prioriser|hi[eé]rarchiser)\b/.test(normalizedSeed)) {
    return 'prioritization';
  }
  if (/\b(appeler|alerter|d[eé]clencher l'appel|demander du renfort)\b/.test(normalizedSeed)) {
    return 'help';
  }
  if (/\b(communiquer|transmettre|annoncer)\b/.test(normalizedSeed)) {
    return 'communication';
  }
  if (/\b(coordonn|r[eé]partir les r[oô]les|travailler en [ée]quipe)\b/.test(normalizedSeed)) {
    return 'teamwork';
  }
  if (/\b(anticiper|pr[eé]voir|projeter)\b/.test(normalizedSeed)) {
    return 'anticipation';
  }
  if (/\b(reformuler|faire reformuler|boucle ferm[ée]e|faire r[eé]p[eé]ter)\b/.test(normalizedSeed)) {
    return 'closed_loop';
  }
  if (/\b(exprimer|signaler|faire remonter un doute|oser dire)\b/.test(normalizedSeed)) {
    return 'assertiveness';
  }
  if (/\b(piloter|donner le cap|leader)\b/.test(normalizedSeed)) {
    return 'leadership';
  }
  if (/\b(g[eé]rer sa charge|rester disponible|garder son calme)\b/.test(normalizedSeed)) {
    return 'workload';
  }
  if (/\b(r[eé][ée]valuer|surveiller|monitorer|s[eé]curiser la surveillance)\b/.test(normalizedSeed)) {
    return 'monitoring';
  }
  if (/\b(appliquer|mettre en œuvre|mettre en oeuvre|suivre un algorithme|algorithme)\b/.test(normalizedSeed)) {
    return 'algorithm';
  }
  if (/\b(adapter|d[eé]cider|conduite [àa] tenir)\b/.test(normalizedSeed)) {
    return 'decision';
  }

  return 'generic';
}

function detectClinicalTheme(seed, contextText = '') {
  const haystack = `${normalizeActionSeed(seed)} ${normalizeString(contextText)}`.toLowerCase();
  if (!haystack.trim()) {
    return 'generic';
  }

  if (/anaphylax|allerg/.test(haystack)) {
    return 'anaphylaxis';
  }
  if (/\bacr\b|arr[eê]t cardio|arr[eê]t cardio-respiratoire|massage cardiaque|d[eé]fibrill/.test(haystack)) {
    return 'acr';
  }
  if (/respiratoire|dyspn[eé]e|d[eé]saturation|saturation|bronchospasme|ventilation|oxyg[èe]ne/.test(haystack)) {
    return 'respiratory';
  }
  if (/choc|hypotension|h[ée]modynam|circulatoire/.test(haystack)) {
    return 'circulatory';
  }
  if (/idm|infarctus|coronar|douleur thoracique|isch[eé]mie/.test(haystack)) {
    return 'coronary';
  }
  if (/neurolog|avc|convulsion|coma|glasgow/.test(haystack)) {
    return 'neurological';
  }

  return 'generic';
}

function getClinicalThemeProfile(theme) {
  const profiles = {
    anaphylaxis: {
      label: 'une anaphylaxie sévère',
      hallmark: "une aggravation respiratoire ou circulatoire rapide après une exposition déclenchante",
      initialAction: "engager sans délai le traitement initial recommandé et la surveillance rapprochée",
      monitoring: "réévaluer rapidement la respiration, la circulation et la réponse au traitement",
      coordination: "annoncer la gravité, répartir le traitement, la surveillance et l'alerte",
    },
    acr: {
      label: 'un arrêt cardio-respiratoire',
      hallmark: "une absence de réponse associée à une respiration absente ou anormale",
      initialAction: "déclencher immédiatement l'alerte et engager la séquence initiale de réanimation",
      monitoring: "réévaluer à chaque étape la qualité des actions entreprises et l'évolution du patient",
      coordination: "structurer l'équipe autour de l'alerte, du rythme des actions et de la surveillance",
    },
    respiratory: {
      label: 'une détresse respiratoire aiguë',
      hallmark: 'des signes de lutte respiratoire, une mauvaise tolérance ou une aggravation rapide',
      initialAction: "sécuriser d'emblée la respiration, l'oxygénation et l'évaluation clinique initiale",
      monitoring: "surveiller étroitement la respiration, la tolérance et l'effet des premières mesures",
      coordination: "annoncer le risque respiratoire et répartir clairement surveillance, aide et traitement",
    },
    circulatory: {
      label: 'une défaillance circulatoire aiguë',
      hallmark: "des signes d'hypoperfusion ou une instabilité hémodynamique menaçante",
      initialAction: "traiter en priorité l'instabilité circulatoire et sécuriser les premières mesures utiles",
      monitoring: "réévaluer précocement la perfusion, la pression artérielle et la réponse initiale",
      coordination: "partager le niveau de gravité et organiser ensemble les premières priorités",
    },
    coronary: {
      label: 'une urgence coronarienne',
      hallmark: "une douleur évocatrice avec retentissement ou aggravation clinique préoccupante",
      initialAction: "sécuriser l'évaluation initiale, l'alerte adaptée et les premières mesures prioritaires",
      monitoring: "surveiller les constantes, la douleur et l'évolution clinique immédiate",
      coordination: "transmettre rapidement les éléments clés pour orienter la stratégie collective",
    },
    neurological: {
      label: 'une urgence neurologique',
      hallmark: 'un trouble neurologique brutal, focal ou avec altération de la vigilance',
      initialAction: "prioriser l'évaluation neurologique initiale et la sécurisation des fonctions vitales",
      monitoring: "réévaluer rapidement la vigilance, les signes focaux et l'évolution clinique",
      coordination: "partager sans délai les repères neurologiques utiles et les priorités de prise en charge",
    },
    generic: {
      label: 'une situation de détresse vitale',
      hallmark: 'un signe de gravité imposant une réaction rapide et coordonnée',
      initialAction: "engager sans délai les premières mesures prioritaires et annoncer la stratégie",
      monitoring: "réévaluer régulièrement l'état du patient et l'effet des premières actions",
      coordination: "verbaliser la priorité, répartir les rôles et sécuriser la suite de la prise en charge",
    },
  };

  return profiles[theme] || profiles.generic;
}

function buildSelfAssessmentSeedBank(contextText = '') {
  const theme = detectClinicalTheme('', contextText);
  const profile = getClinicalThemeProfile(theme);
  const genericSeeds = [
    'identifier rapidement les signes de gravité',
    'prioriser les premières actions utiles',
    "appeler à l'aide au bon moment",
    'transmettre un bilan bref et structuré',
    "répartir clairement les rôles dans l'équipe",
    "réévaluer régulièrement l'état du patient",
    'appliquer une démarche structurée en situation urgente',
    "adapter la stratégie à l'évolution clinique",
    "annoncer clairement une priorité à l'équipe",
    "partager une lecture commune de la gravité",
    "verbaliser la stratégie retenue à l'équipe",
    "anticiper une aggravation possible du patient",
    'utiliser une communication en boucle fermée',
    "exprimer un doute ou une alerte à voix haute",
    "piloter les premières minutes de l'intervention",
    'gérer sa charge de travail en situation tendue',
    "mobiliser un renfort lorsque la situation se dégrade",
    "surveiller l'effet des premières actions entreprises",
    "réduire les gestes non prioritaires en début d'intervention",
    "faire un point de synthèse bref avec l'équipe",
    "maintenir une communication calme et structurée",
    "coordonner l'équipe autour d'une priorité commune",
  ];

  const themedSeedsByTheme = {
    anaphylaxis: [
      "reconnaître l'aggravation rapide d'une anaphylaxie",
      "coordonner l'équipe face à une anaphylaxie sévère",
      "surveiller l'effet du traitement initial d'une anaphylaxie",
      "anticiper une dégradation respiratoire ou circulatoire lors d'une anaphylaxie",
    ],
    acr: [
      "reconnaître immédiatement un arrêt cardio-respiratoire",
      "organiser les rôles autour d'une réanimation initiale",
      "maintenir un rythme de coordination clair pendant une réanimation",
      "réévaluer collectivement l'efficacité des actions en cours de réanimation",
    ],
    respiratory: [
      "repérer une aggravation respiratoire sans tarder",
      "surveiller la tolérance clinique d'une détresse respiratoire",
      "coordonner l'équipe autour d'une priorité respiratoire",
      "anticiper une dégradation rapide dans une détresse respiratoire",
    ],
    circulatory: [
      "reconnaître une instabilité circulatoire menaçante",
      "prioriser les premières mesures devant une défaillance circulatoire",
      "réévaluer la perfusion après les premières actions",
      "transmettre clairement le niveau de gravité hémodynamique",
    ],
    coronary: [
      "repérer les signes d'une aggravation coronarienne",
      "transmettre rapidement les éléments clés d'une douleur thoracique grave",
      "prioriser les premières actions face à une urgence coronarienne",
      "surveiller l'évolution clinique immédiate d'un patient coronarien instable",
    ],
    neurological: [
      "repérer un signe neurologique de gravité",
      "prioriser l'évaluation initiale d'une urgence neurologique",
      "transmettre un bilan neurologique bref et utile",
      "réévaluer rapidement la vigilance et l'évolution clinique",
    ],
    generic: [
      `reconnaître rapidement ${profile.label}`,
      profile.initialAction,
      profile.monitoring,
      profile.coordination,
    ],
  };

  const themedSeeds = themedSeedsByTheme[theme] || themedSeedsByTheme.generic;
  return [...themedSeeds, ...genericSeeds]
    .map((seed) => normalizeActionSeed(seed))
    .filter(Boolean)
    .filter((seed, index, array) => array.findIndex((item) => item.toLowerCase() === seed.toLowerCase()) === index);
}

function buildStageSelfAssessmentPrefix(stage) {
  if (stage === 'pre_test') {
    return 'Avant la session';
  }

  if (stage === 'follow_up') {
    return 'Trois mois après la session';
  }

  return 'Après la session';
}

function buildSelfAssessmentPrompt(stage, seed, index) {
  const cleanedSeed = normalizeActionSeed(seed) || 'gérer la situation clinique';
  const category = detectSeedCategory(cleanedSeed);
  const prefix = buildStageSelfAssessmentPrefix(stage);
  const theme = detectClinicalTheme(cleanedSeed, cleanedSeed);
  const profile = getClinicalThemeProfile(theme);

  const templatesByCategory = {
    recognition: [
      `${prefix}, je me sens capable de reconnaître rapidement qu'un patient présente ${profile.label}.`,
      `${prefix}, je me sens capable de repérer sans tarder les premiers signes d'aggravation chez un patient.`,
      `${prefix}, je me sens capable d'identifier les signes qui imposent une réaction immédiate.`,
      `${prefix}, je me sens capable de distinguer rapidement une situation stable d'une situation qui se dégrade.`,
      `${prefix}, je me sens capable de reconnaître qu'un patient ne tolère plus la situation clinique en cours.`,
      `${prefix}, je me sens capable de détecter tôt une évolution vers ${profile.label}.`,
    ],
    prioritization: [
      `${prefix}, je me sens capable de choisir la première action utile sans me disperser.`,
      `${prefix}, je me sens capable de hiérarchiser mes actions dès le début de la prise en charge.`,
      `${prefix}, je me sens capable de traiter en priorité le risque le plus urgent pour le patient.`,
      `${prefix}, je me sens capable de distinguer ce qui doit être fait tout de suite de ce qui peut attendre.`,
      `${prefix}, je me sens capable d'ordonner les premières mesures de façon cohérente.`,
      `${prefix}, je me sens capable de démarrer une prise en charge urgente en restant centré sur l'essentiel.`,
    ],
    help: [
      `${prefix}, je me sens capable d'appeler à l'aide au bon moment.`,
      `${prefix}, je me sens capable de demander du renfort sans tarder si la situation l'exige.`,
      `${prefix}, je me sens capable d'alerter l'équipe dès qu'un seuil de gravité est franchi.`,
      `${prefix}, je me sens capable de solliciter un renfort adapté avant d'être débordé.`,
      `${prefix}, je me sens capable d'anticiper le moment où l'équipe doit être renforcée.`,
      `${prefix}, je me sens capable de ne pas attendre d'être en difficulté pour faire appel à un renfort utile.`,
    ],
    communication: [
      `${prefix}, je me sens capable de transmettre un bilan bref, clair et utile à l'équipe.`,
      `${prefix}, je me sens capable de communiquer les informations essentielles sans ambiguïté.`,
      `${prefix}, je me sens capable d'annoncer clairement ce qui devient prioritaire pour le patient.`,
      `${prefix}, je me sens capable de reformuler la situation pour que toute l'équipe partage la même lecture.`,
      `${prefix}, je me sens capable d'exprimer simplement la stratégie retenue à l'équipe.`,
      `${prefix}, je me sens capable de faire circuler les informations importantes au bon moment.`,
    ],
    teamwork: [
      `${prefix}, je me sens capable de coordonner les premiers rôles au sein de l'équipe.`,
      `${prefix}, je me sens capable de répartir clairement les tâches entre les intervenants.`,
      `${prefix}, je me sens capable de faire travailler l'équipe dans une stratégie commune.`,
      `${prefix}, je me sens capable d'organiser les rôles dès les premières secondes de l'intervention.`,
      `${prefix}, je me sens capable de maintenir une coordination fluide malgré la pression.`,
      `${prefix}, je me sens capable de réorganiser les rôles si la situation change.`,
    ],
    anticipation: [
      `${prefix}, je me sens capable d'anticiper une aggravation possible avant qu'elle ne survienne.`,
      `${prefix}, je me sens capable de prévoir la prochaine difficulté probable dans la prise en charge.`,
      `${prefix}, je me sens capable de me projeter sur l'évolution immédiate de la situation.`,
      `${prefix}, je me sens capable d'anticiper le matériel, l'aide ou la surveillance à préparer.`,
      `${prefix}, je me sens capable de préparer la suite de la prise en charge avant d'être pris de court.`,
    ],
    closed_loop: [
      `${prefix}, je me sens capable d'utiliser une communication en boucle fermée pour sécuriser les consignes.`,
      `${prefix}, je me sens capable de faire reformuler une consigne importante pour vérifier sa bonne compréhension.`,
      `${prefix}, je me sens capable de confirmer à voix haute qu'une action demandée a bien été comprise.`,
      `${prefix}, je me sens capable de sécuriser les échanges clés par reformulation.`,
      `${prefix}, je me sens capable de vérifier qu'une consigne importante a bien été reçue et exécutée.`,
    ],
    assertiveness: [
      `${prefix}, je me sens capable d'exprimer un doute ou une alerte à voix haute même sous pression.`,
      `${prefix}, je me sens capable de signaler une incohérence ou un risque sans attendre.`,
      `${prefix}, je me sens capable d'oser interrompre une dynamique inadaptée si la sécurité du patient est en jeu.`,
      `${prefix}, je me sens capable de faire remonter une préoccupation clinique de manière claire et respectueuse.`,
      `${prefix}, je me sens capable de dire qu'une situation m'inquiète même si l'équipe est déjà très engagée.`,
    ],
    leadership: [
      `${prefix}, je me sens capable de donner un cap clair à l'équipe dans les premières minutes.`,
      `${prefix}, je me sens capable de piloter la prise en charge sans perdre de vue la priorité clinique.`,
      `${prefix}, je me sens capable de guider l'équipe tout en gardant une vision d'ensemble de la situation.`,
      `${prefix}, je me sens capable de relancer l'équipe quand la coordination se disperse.`,
      `${prefix}, je me sens capable de reprendre la main sur l'organisation si la situation devient confuse.`,
    ],
    workload: [
      `${prefix}, je me sens capable de gérer ma charge mentale dans une situation tendue.`,
      `${prefix}, je me sens capable de rester disponible pour réfléchir malgré la pression opérationnelle.`,
      `${prefix}, je me sens capable de ne pas me laisser absorber par une tâche secondaire.`,
      `${prefix}, je me sens capable de garder mon calme et ma lucidité dans une situation instable.`,
      `${prefix}, je me sens capable de rester attentif au patient tout en gérant plusieurs sollicitations.`,
    ],
    monitoring: [
      `${prefix}, je me sens capable de réévaluer le patient après chaque action importante.`,
      `${prefix}, je me sens capable d'organiser une surveillance clinique pertinente dès les premières minutes.`,
      `${prefix}, je me sens capable de détecter rapidement une aggravation au cours de la prise en charge.`,
      `${prefix}, je me sens capable de vérifier rapidement si les premières mesures améliorent l'état du patient.`,
      `${prefix}, je me sens capable d'adapter la surveillance à l'évolution clinique du patient.`,
      `${prefix}, je me sens capable de garder un suivi clinique utile sans perdre de vue les priorités.`,
    ],
    algorithm: [
      `${prefix}, je me sens capable de suivre une conduite structurée face à ${profile.label}.`,
      `${prefix}, je me sens capable de dérouler les étapes essentielles d'une prise en charge urgente.`,
      `${prefix}, je me sens capable de m'appuyer sur un cadre simple pour ne pas oublier l'essentiel.`,
      `${prefix}, je me sens capable de suivre une séquence logique d'actions dans une situation critique.`,
      `${prefix}, je me sens capable d'utiliser une méthode structurée sans perdre la priorité clinique de vue.`,
      `${prefix}, je me sens capable d'appliquer une conduite organisée dès les premières minutes auprès du patient.`,
    ],
    decision: [
      `${prefix}, je me sens capable d'adapter ma conduite si l'état du patient évolue rapidement.`,
      `${prefix}, je me sens capable de prendre une décision adaptée dans les premières minutes.`,
      `${prefix}, je me sens capable d'ajuster la stratégie selon la situation rencontrée.`,
      `${prefix}, je me sens capable de modifier la prise en charge si les premières actions ne suffisent pas.`,
      `${prefix}, je me sens capable de choisir une conduite prudente mais efficace en situation d'incertitude.`,
      `${prefix}, je me sens capable de réorienter les priorités si la situation change brutalement.`,
    ],
    generic: [
      `${prefix}, je me sens capable de démarrer une prise en charge urgente de façon organisée.`,
      `${prefix}, je me sens capable d'annoncer clairement à l'équipe ce que je fais en premier.`,
      `${prefix}, je me sens capable de garder une vision d'ensemble du patient dans les premières minutes.`,
      `${prefix}, je me sens capable de réévaluer la situation si l'état du patient évolue rapidement.`,
      `${prefix}, je me sens capable de rester centré sur la priorité clinique malgré la pression.`,
      `${prefix}, je me sens capable d'adapter ma conduite si les premières mesures ne suffisent pas.`,
    ],
  };

  const templates = templatesByCategory[category] || templatesByCategory.generic;
  return templates[index % templates.length];
}

function buildKnowledgePrompt(stage, seed, index, contextText = '') {
  const cleanedSeed = normalizeActionSeed(seed) || 'gérer la situation clinique';
  const category = detectSeedCategory(cleanedSeed);
  const theme = detectClinicalTheme(cleanedSeed, contextText);
  const profile = getClinicalThemeProfile(theme);
  const promptsByCategory = {
    recognition: [
      `Quel signe fait évoquer en priorité ${profile.label} ?`,
      `Quel élément doit d'abord alerter l'équipe devant ${profile.label} ?`,
      `Quel repère clinique doit faire penser immédiatement à ${profile.label} ?`,
    ],
    prioritization: [
      `Quelle action doit être engagée en premier devant ${profile.label} ?`,
      `Quelle priorité doit guider les premières minutes face à ${profile.label} ?`,
      `Quelle action ou priorité doit guider le début de la prise en charge ?`,
    ],
    help: [
      `À quel moment faut-il renforcer immédiatement l'équipe face à ${profile.label} ?`,
      `Dans cette situation, quand l'appel à l'aide devient-il prioritaire ?`,
      `Quel élément justifie d'alerter sans attendre un renfort adapté ?`,
    ],
    communication: [
      `Quelle information doit être transmise en premier à l'équipe ?`,
      `Quel message initial aide le mieux à partager la gravité de la situation ?`,
      `Quelle transmission favorise le mieux la coordination immédiate ?`,
    ],
    teamwork: [
      `Quelle répartition des rôles est la plus adaptée au début de la prise en charge ?`,
      `Quel mode de coordination est le plus sûr au lancement de l'intervention ?`,
      `Quelle organisation d'équipe permet de sécuriser le démarrage de la prise en charge ?`,
    ],
    monitoring: [
      `Quelle surveillance doit être mise en place en priorité ?`,
      `Quel élément faut-il réévaluer régulièrement au cours de l'intervention ?`,
      `Quelle réévaluation précoce paraît la plus pertinente ici ?`,
    ],
    algorithm: [
      `Quelle séquence initiale est la plus cohérente devant ${profile.label} ?`,
      `Quelle étape structurée doit guider les premières minutes de prise en charge ?`,
      `Quelle démarche standardisée est la plus pertinente pour débuter l'intervention ?`,
    ],
    decision: [
      `Quelle décision initiale paraît la plus pertinente devant ${profile.label} ?`,
      `Quel choix clinique semble le plus cohérent au début de l'intervention ?`,
      `Quelle conduite à tenir est la plus défendable dans cette situation ?`,
    ],
    generic: [
      `Quel choix initial paraît le plus pertinent dans cette situation ?`,
      `Quelle proposition paraît la plus juste pour ${cleanedSeed} ?`,
      `Quelle approche est la plus pertinente pour ${cleanedSeed} ?`,
    ],
  };

  const templates = promptsByCategory[category] || promptsByCategory.generic;
  const prompt = templates[index % templates.length];
  if (stage === 'follow_up') {
    return `Avec le recul de la pratique, ${prompt.charAt(0).toLowerCase()}${prompt.slice(1)}`;
  }

  if (stage === 'post_test') {
    return `Après la session, ${prompt.charAt(0).toLowerCase()}${prompt.slice(1)}`;
  }

  return prompt;
}

function buildMultipleChoiceKnowledgePrompt(stage, seed, index, contextText = '') {
  const cleanedSeed = normalizeActionSeed(seed) || 'gérer la situation clinique';
  const category = detectSeedCategory(cleanedSeed);
  const theme = detectClinicalTheme(cleanedSeed, contextText);
  const profile = getClinicalThemeProfile(theme);
  const promptsByCategory = {
    recognition: [
      `Quels éléments doivent faire évoquer en priorité ${profile.label} ?`,
      `Quels signes doivent alerter rapidement l'équipe devant ${profile.label} ?`,
      `Quels repères cliniques doivent faire penser sans tarder à ${profile.label} ?`,
    ],
    prioritization: [
      `Quelles actions font partie des priorités initiales devant ${profile.label} ?`,
      `Quelles premières mesures sont cohérentes face à ${profile.label} ?`,
      `Quelles actions doivent être engagées sans tarder au début de la prise en charge ?`,
    ],
    help: [
      `Quels éléments justifient d'alerter ou de renforcer rapidement l'équipe ?`,
      `Quelles actions rendent l'appel à l'aide pertinent dans cette situation ?`,
      `Quels éléments doivent faire envisager sans attendre un renfort adapté ?`,
    ],
    communication: [
      `Quelles transmissions favorisent la coordination immédiate de l'équipe ?`,
      `Quels messages initiaux aident le mieux à partager la gravité de la situation ?`,
      `Quelles informations doivent être transmises d'emblée à l'équipe ?`,
    ],
    teamwork: [
      `Quelles actions d'équipe sécurisent le début de la prise en charge ?`,
      `Quelles mesures de coordination sont pertinentes dans les premières minutes ?`,
      `Quelles organisations d'équipe aident à sécuriser l'intervention initiale ?`,
    ],
    monitoring: [
      `Quels éléments faut-il surveiller ou réévaluer précocement ?`,
      `Quels repères cliniques doivent être revérifiés dans les premières minutes ?`,
      `Quelles surveillances initiales sont pertinentes dans cette situation ?`,
    ],
    algorithm: [
      `Quelles étapes font partie de la séquence initiale attendue devant ${profile.label} ?`,
      `Quelles actions s'intègrent dans une conduite structurée dès le début de la prise en charge ?`,
      `Quelles étapes doivent être retrouvées dans la phase initiale de l'intervention ?`,
    ],
    generic: [
      `Quelles actions ou priorités sont pertinentes dans cette situation ?`,
      `Quelles mesures initiales sont cohérentes au début de la prise en charge ?`,
      `Quelles actions contribuent à sécuriser la situation dans les premières minutes ?`,
    ],
  };

  const templates = promptsByCategory[category] || promptsByCategory.generic;
  const prompt = templates[index % templates.length];
  if (stage === 'follow_up') {
    return `Avec le recul de la pratique, ${prompt.charAt(0).toLowerCase()}${prompt.slice(1)}`;
  }

  if (stage === 'post_test') {
    return `Après la session, ${prompt.charAt(0).toLowerCase()}${prompt.slice(1)}`;
  }

  return prompt;
}

function buildKnowledgeOptions(seed, index, contextText = '') {
  const cleanedSeed = normalizeActionSeed(seed) || 'gérer la situation clinique';
  const category = detectSeedCategory(cleanedSeed);
  const theme = detectClinicalTheme(cleanedSeed, contextText);
  const profile = getClinicalThemeProfile(theme);
  const optionSets = {
    recognition: {
      positive: [
        `Repérer ${profile.hallmark} et l'annoncer clairement à l'équipe.`,
        `Identifier sans délai le signe de gravité, le verbaliser et engager la suite de la prise en charge.`,
        `Reconnaître rapidement le risque principal puis partager une lecture commune de la situation.`,
      ],
      distractors: [
        "Attendre d'avoir un tableau complet avant de signaler la gravité.",
        'Se rassurer sur un paramètre isolé et différer le signalement.',
        "Poursuivre l'évaluation seul sans annoncer le risque immédiat au reste de l'équipe.",
      ],
    },
    prioritization: {
      positive: [
        `Traiter d'abord la menace immédiate puis coordonner la suite de la prise en charge.`,
        `Hiérarchiser les actions dès le début et sécuriser les premières mesures utiles.`,
        `Choisir une priorité claire, l'annoncer et organiser la suite immédiatement.`,
      ],
      distractors: [
        'Commencer par compléter le contexte avant de traiter le risque immédiat.',
        "Réaliser d'abord une action utile mais non prioritaire au regard de la gravité.",
        "Multiplier les gestes sans annoncer d'ordre commun à l'équipe.",
      ],
    },
    help: {
      positive: [
        "Appeler du renfort dès que la gravité ou la charge de travail dépasse les ressources disponibles.",
        "Déclencher rapidement l'aide quand la situation ne peut plus être sécurisée à effectif constant.",
        "Alerter sans attendre dès qu'un risque vital ou une dégradation rapide apparaît.",
      ],
      distractors: [
        "Attendre plusieurs minutes pour voir si la situation s'améliore seule.",
        "Reporter l'alerte tant que toutes les données ne sont pas confirmées.",
        "Préférer gérer seul avant de solliciter un renfort explicite.",
      ],
    },
    communication: {
      positive: [
        "Donner un message bref, structuré et centré sur l'essentiel clinique.",
        `Partager immédiatement les informations clés pour aligner l'équipe autour de ${profile.label}.`,
        'Formuler un bilan court avec la situation, le risque et la priorité attendue.',
      ],
      distractors: [
        'Décrire tous les détails sans hiérarchiser les informations utiles.',
        "Ne transmettre qu'une partie des données pour éviter d'interrompre les autres.",
        "Attendre la fin de l'évaluation complète avant de partager la situation.",
      ],
    },
    teamwork: {
      positive: [
        'Attribuer les rôles clairement dès le début pour éviter les doublons.',
        "Nommer les tâches prioritaires et vérifier qu'elles sont effectivement prises en charge.",
        `Organiser l'équipe autour d'un plan simple, partagé et annoncé à voix haute.`,
      ],
      distractors: [
        'Laisser chacun choisir sa tâche sans coordination explicite.',
        'Changer plusieurs fois les rôles sans reformuler la stratégie.',
        "Se concentrer sur sa propre action sans organiser le travail de l'équipe.",
      ],
    },
    monitoring: {
      positive: [
        `${profile.monitoring.charAt(0).toUpperCase()}${profile.monitoring.slice(1)}.`,
        "Surveiller les paramètres utiles et annoncer toute aggravation sans délai.",
        'Réévaluer fréquemment le patient pour ajuster la suite de la prise en charge.',
      ],
      distractors: [
        'Supposer que la situation reste stable une fois la première action réalisée.',
        'Reporter la surveillance à plus tard pour finir des tâches secondaires.',
        "Réévaluer uniquement s'il existe une nouvelle alerte verbalisée par l'équipe.",
      ],
    },
    algorithm: {
      positive: [
        `Suivre une séquence structurée pour ${profile.initialAction}.`,
        'Appliquer un cadre de prise en charge simple pour sécuriser la situation.',
        'Dérouler les étapes essentielles dans un ordre cohérent et annoncé.',
      ],
      distractors: [
        "Improviser la conduite sans cadre partagé avec l'équipe.",
        'Passer directement à un geste technique sans évaluation structurée.',
        'Mélanger plusieurs séquences sans vérifier leur pertinence clinique.',
      ],
    },
    decision: {
      positive: [
        'Prendre une décision proportionnée à la gravité et la partager clairement.',
        `Choisir une conduite cohérente avec le risque immédiat lié à ${profile.label}.`,
        'Adapter rapidement la stratégie à la situation observée.',
      ],
      distractors: [
        "Différer toute décision tant que la situation n'est pas parfaitement documentée.",
        'Choisir une action rassurante mais peu adaptée au risque immédiat.',
        "Changer de stratégie sans justifier ni partager la décision avec l'équipe.",
      ],
    },
    generic: {
      positive: [
        `Choisir une conduite cohérente pour ${cleanedSeed}.`,
        `Appliquer une réponse priorisée et adaptée pour ${cleanedSeed}.`,
        `Engager une action pertinente et coordonnée pour ${cleanedSeed}.`,
      ],
      distractors: [
        "Recueillir encore des informations avant d'agir sur la priorité clinique.",
        "Démarrer une tâche secondaire utile mais non prioritaire dans l'immédiat.",
        "Agir seul sans annoncer la priorité retenue à l'équipe.",
      ],
    },
  };

  const optionSet = optionSets[category] || optionSets.generic;
  return {
    positive: optionSet.positive[index % optionSet.positive.length],
    distractors: Array.from({ length: 3 }, (_, distractorIndex) =>
      optionSet.distractors[(index + distractorIndex) % optionSet.distractors.length]
    ),
  };
}

function shouldUseMultipleChoiceKnowledgeQuestion(seed, index, stage) {
  const category = detectSeedCategory(seed);
  const categoriesFavoringMultiple = new Set([
    'help',
    'communication',
    'teamwork',
    'monitoring',
    'algorithm',
    'prioritization',
  ]);

  if (!categoriesFavoringMultiple.has(category)) {
    return false;
  }

  if (stage === 'follow_up') {
    return index % 3 === 1;
  }

  return index % 4 === 1;
}

function buildAdditionalCorrectKnowledgeOptions(seed, index, contextText = '') {
  const cleanedSeed = normalizeActionSeed(seed) || 'gérer la situation clinique';
  const category = detectSeedCategory(cleanedSeed);
  const theme = detectClinicalTheme(cleanedSeed, contextText);
  const profile = getClinicalThemeProfile(theme);
  const optionSets = {
    recognition: [
      `Partager immédiatement le signe de gravité repéré avec le reste de l'équipe.`,
      `Confirmer sans délai les éléments cliniques qui orientent vers ${profile.label}.`,
    ],
    prioritization: [
      "Annoncer explicitement la priorité retenue à l'équipe avant de poursuivre.",
      "Écarter d'emblée les tâches secondaires pour rester centré sur le risque immédiat.",
    ],
    help: [
      "Préciser clairement le type d'aide ou de renfort attendu.",
      "Anticiper la montée en charge de la situation avant d'être débordé.",
    ],
    communication: [
      "Structurer le message avec la situation, le risque et l'attente immédiate.",
      "Vérifier que l'information prioritaire a bien été comprise par l'équipe.",
    ],
    teamwork: [
      "Confirmer à voix haute qui prend chaque tâche prioritaire.",
      "Réajuster les rôles si une zone critique n'est pas couverte.",
    ],
    monitoring: [
      "Vérifier rapidement l'effet des premières actions entreprises.",
      "Adapter la surveillance si l'état clinique évolue dans les premières minutes.",
    ],
    algorithm: [
      "Respecter l'ordre logique des premières étapes de la prise en charge.",
      "S'appuyer sur un cadre simple pour ne pas perdre la priorité clinique.",
    ],
    decision: [
      "Réévaluer la décision initiale si l'évolution clinique la remet en cause.",
      "Partager la décision prise et son objectif immédiat avec l'équipe.",
    ],
    generic: [
      "Associer l'action choisie à une coordination explicite de l'équipe.",
      "Réévaluer rapidement si la première réponse ne produit pas l'effet attendu.",
    ],
  };

  const pool = optionSets[category] || optionSets.generic;
  return Array.from({ length: 2 }, (_, optionIndex) => pool[(index + optionIndex) % pool.length]);
}

function buildStagePrompt(stage, seed, index = 0) {
  return buildSelfAssessmentPrompt(stage, seed, index);
}

function buildUniqueQuestionCollection({ seeds, desiredCount, builder }) {
  const safeSeeds = Array.isArray(seeds) && seeds.length > 0 ? seeds : ['gérer la situation clinique'];
  const questions = [];
  const maxAttempts = Math.max(desiredCount * 8, safeSeeds.length * 4);

  for (let attemptIndex = 0; attemptIndex < maxAttempts && questions.length < desiredCount; attemptIndex += 1) {
    const seed = safeSeeds[attemptIndex % safeSeeds.length] || 'gérer la situation clinique';
    const question = builder(seed, attemptIndex, questions.length);
    const promptKey = buildComparableQuestionPrompt(question?.prompt);
    const isDuplicate = questions.some((existingQuestion) =>
      areQuestionPromptsTooSimilar(existingQuestion?.prompt, question?.prompt)
    );
    if (!promptKey || isDuplicate) {
      continue;
    }
    questions.push(question);
  }

  return questions;
}

function buildKnowledgeCheckQuestion(stage, seed, index, contextText = '') {
  const cleanedSeed = normalizeActionSeed(seed) || 'gérer la situation clinique';
  const questionId = `${stage}_generated_knowledge_${index + 1}`;
  const description =
    stage === 'pre_test'
      ? 'Question de repérage des connaissances initiales. Ajustez librement les distracteurs avant diffusion.'
      : stage === 'follow_up'
        ? 'Question de transfert différé dans la pratique. Ajustez librement les distracteurs avant diffusion.'
        : 'Question corrigée de consolidation. Ajustez librement les distracteurs avant diffusion.';

  const { positive, distractors } = buildKnowledgeOptions(cleanedSeed, index, contextText);
  const useMultipleChoice = shouldUseMultipleChoiceKnowledgeQuestion(cleanedSeed, index, stage);
  const prompt = useMultipleChoice
    ? buildMultipleChoiceKnowledgePrompt(stage, cleanedSeed, index, contextText)
    : buildKnowledgePrompt(stage, cleanedSeed, index, contextText);
  const additionalCorrectOptions = useMultipleChoice
    ? buildAdditionalCorrectKnowledgeOptions(cleanedSeed, index, contextText)
    : [];

  if (useMultipleChoice) {
    const correctOptionValues = [
      `${questionId}_best_1`,
      `${questionId}_best_2`,
    ];

    return {
      id: questionId,
      prompt,
      description,
      kind: 'multiple_choice',
      evaluationMode: 'knowledge_check',
      required: true,
      placeholder: '',
      options: [
        {
          id: `${questionId}_best_1`,
          label: positive,
          value: `${questionId}_best_1`,
          score: 1,
        },
        {
          id: `${questionId}_best_2`,
          label: additionalCorrectOptions[0],
          value: `${questionId}_best_2`,
          score: 1,
        },
        {
          id: `${questionId}_wait`,
          label: distractors[0],
          value: `${questionId}_wait`,
          score: 0,
        },
        {
          id: `${questionId}_secondary`,
          label: distractors[1],
          value: `${questionId}_secondary`,
          score: 0,
        },
        {
          id: `${questionId}_alone`,
          label: distractors[2],
          value: `${questionId}_alone`,
          score: 0,
        },
      ],
      correctOptionValue: '',
      correctOptionValues,
      correctionExplanation:
        "Les réponses attendues associent plusieurs actions complémentaires : priorisation clinique, sécurisation immédiate et coordination explicite de l'équipe.",
    };
  }

  return {
    id: questionId,
    prompt,
    description,
    kind: 'single_choice',
    evaluationMode: 'knowledge_check',
    required: true,
    placeholder: '',
    options: [
      {
        id: `${questionId}_best`,
        label: positive,
        value: `${questionId}_best`,
        score: 1,
      },
      {
        id: `${questionId}_wait`,
        label: distractors[0],
        value: `${questionId}_wait`,
        score: 0,
      },
      {
        id: `${questionId}_secondary`,
        label: distractors[1],
        value: `${questionId}_secondary`,
        score: 0,
      },
      {
        id: `${questionId}_alone`,
        label: distractors[2],
        value: `${questionId}_alone`,
        score: 0,
      },
    ],
    correctOptionValue: `${questionId}_best`,
    correctionExplanation:
      'La bonne réponse reste celle qui combine reconnaissance précoce, priorisation clinique et coordination explicite de l’équipe.',
  };
}

function buildHybridQuestionnaireFallback({
  stage,
  title,
  objectives,
  scenario,
  publicTarget,
  questionCount,
  composition: requestedComposition,
  knowledgeAudiences,
}) {
  const {
    composition,
    knowledgeDistribution: audienceDistribution,
  } = computeQuestionnaireGenerationPlan(
    stage,
    questionCount,
    requestedComposition,
    knowledgeAudiences
  );
  const seeds = extractQuestionnaireSeeds(objectives, scenario);
  const combinedSourceText = `${normalizeString(objectives)}\n${normalizeString(scenario)}`.toLowerCase();
  const dominantTheme = detectClinicalTheme('', combinedSourceText);
  const dominantClinicalProfile = getClinicalThemeProfile(dominantTheme);
  const thematicSeedBank = [
    { pattern: /\bacr\b|arr[eê]t cardio|arr[eê]t cardio-respiratoire/, seeds: [
      "reconnaître un arrêt cardio-respiratoire",
      "déclencher l'alerte devant un arrêt cardio-respiratoire",
      "prioriser les premières actions devant un arrêt cardio-respiratoire",
      "coordonner l'équipe dès le début d'un arrêt cardio-respiratoire",
      "mettre en place une réévaluation structurée pendant la réanimation",
      "transmettre un bilan utile pendant une réanimation",
      "repérer une respiration anormale évocatrice d'arrêt cardio-respiratoire",
      "organiser les rôles autour de la réanimation initiale",
    ] },
    { pattern: /anaphylax/, seeds: [
      'reconnaître un choc anaphylactique',
      'administrer le traitement initial face à une anaphylaxie',
      "réévaluer l'efficacité des premières mesures face à une anaphylaxie",
      "repérer l'aggravation respiratoire ou circulatoire d'une anaphylaxie",
      "alerter rapidement face à une anaphylaxie sévère",
      "coordonner l'équipe lors d'une anaphylaxie",
      "surveiller l'évolution clinique après les premières mesures d'une anaphylaxie",
      "prioriser les premières actions lors d'une anaphylaxie",
    ] },
    { pattern: /d[eé]tresse respiratoire|respiratoire/, seeds: [
      'identifier une aggravation respiratoire',
      'sécuriser la prise en charge initiale d’une détresse respiratoire',
      'surveiller un patient présentant une détresse respiratoire',
      "prioriser les premières actions devant une détresse respiratoire",
      "demander du renfort face à une détresse respiratoire qui s'aggrave",
      "transmettre un bilan clair lors d'une détresse respiratoire",
      "réévaluer l'effet des premières mesures dans une détresse respiratoire",
      "coordonner l'équipe autour d'une détresse respiratoire aiguë",
    ] },
    { pattern: /d[eé]tresse vitale|grave/, seeds: [
      'reconnaître une détresse vitale',
      'prioriser les premières actions face à une détresse vitale',
      'adapter la conduite à tenir en cas de détresse vitale',
      "répartir les rôles face à une détresse vitale",
      "communiquer la gravité à l'équipe sans délai",
      "réévaluer rapidement un patient en détresse vitale",
    ] },
    { pattern: /\babcde\b/, seeds: [
      'appliquer une approche ABCDE',
      'structurer une évaluation initiale complète',
      'réévaluer un patient selon une approche séquencée',
      'hiérarchiser les priorités selon une approche ABCDE',
      "transmettre les éléments utiles issus d'une évaluation ABCDE",
    ] },
    { pattern: /\bcrm\b|facteurs humains|[ée]quipe/, seeds: [
      "coordonner l'équipe en situation dégradée",
      'répartir les rôles de façon explicite',
      'transmettre un bilan clair à l’équipe',
      "annoncer clairement une priorité à l'équipe",
      "réévaluer collectivement la stratégie en cours",
      "demander un feed-back fermé à l'équipe",
    ] },
  ]
    .filter((entry) => entry.pattern.test(combinedSourceText))
    .flatMap((entry) => entry.seeds);
  const genericSeedBank = [
    'identifier les signes d’alerte',
    'prioriser les actions initiales',
    "communiquer efficacement avec l'équipe",
    "déclencher l'appel à l'aide au bon moment",
    'transmettre les informations essentielles',
    'adapter la conduite à tenir au contexte',
    'répartir les rôles de façon explicite',
    'sécuriser la surveillance initiale',
    'réévaluer régulièrement un patient instable',
    'appliquer une démarche structurée en situation urgente',
    'décider rapidement face à une aggravation clinique',
    'organiser les premières minutes de prise en charge',
    "annoncer la situation clinique de manière concise",
    "choisir un message d'alerte adapté à la gravité",
    'mettre en place une surveillance initiale pertinente',
    "repérer une dégradation malgré une première mesure",
    'adapter la stratégie à une évolution défavorable',
    "identifier l'information à transmettre en priorité",
    "mobiliser un renfort lorsque la situation se dégrade",
    "structurer la prise en charge autour d'une priorité commune",
    "réduire les gestes non prioritaires en début d'intervention",
    "verbaliser la stratégie retenue à l'équipe",
    "partager une lecture commune de la gravité",
    "mettre en oeuvre une première réponse coordonnée",
  ];
  const selfAssessmentSeedBank = buildSelfAssessmentSeedBank(combinedSourceText);
  const baseSeeds = [...seeds, ...thematicSeedBank, ...genericSeedBank]
    .map((seed) => normalizeActionSeed(seed))
    .filter(Boolean)
    .filter((seed, index, array) => array.findIndex((item) => item.toLowerCase() === seed.toLowerCase()) === index);
  const commonKnowledgeCategories = new Set([
    'recognition',
    'prioritization',
    'help',
    'communication',
    'teamwork',
    'anticipation',
    'closed_loop',
    'assertiveness',
    'leadership',
    'workload',
    'monitoring',
  ]);
  const commonKnowledgeSeedBank = [
    ...selfAssessmentSeedBank.filter((seed) => commonKnowledgeCategories.has(detectSeedCategory(seed))),
    ...baseSeeds.filter((seed) => commonKnowledgeCategories.has(detectSeedCategory(seed))),
    `reconnaître rapidement ${dominantClinicalProfile.label}`,
    `choisir la première action réellement prioritaire devant ${dominantClinicalProfile.label}`,
    `surveiller l'évolution clinique immédiate d'un patient présentant ${dominantClinicalProfile.label}`,
    `transmettre clairement les signes de gravité liés à ${dominantClinicalProfile.label}`,
    `réévaluer l'effet des premières mesures devant ${dominantClinicalProfile.label}`,
    "annoncer clairement la priorité clinique à l'équipe",
    "répartir les rôles dès le début de la prise en charge",
    "transmettre un bilan court et utile à l'équipe",
    "utiliser une boucle fermée pour sécuriser une consigne importante",
  ]
    .map((seed) => normalizeActionSeed(seed))
    .filter(Boolean)
    .filter((seed, index, array) => array.findIndex((item) => item.toLowerCase() === seed.toLowerCase()) === index);
  const paramedicalKnowledgeSeedBank = [
    ...baseSeeds.filter((seed) =>
      ['monitoring', 'help', 'communication', 'teamwork'].includes(
        detectSeedCategory(seed)
      )
    ),
    `mettre en place les premières mesures utiles devant ${dominantClinicalProfile.label}`,
    `surveiller l'évolution clinique immédiate d'un patient présentant ${dominantClinicalProfile.label}`,
    `transmettre rapidement les signes de gravité liés à ${dominantClinicalProfile.label}`,
    `préparer le matériel et l'aide nécessaires devant ${dominantClinicalProfile.label}`,
    `adapter la surveillance et les gestes de soutien face à ${dominantClinicalProfile.label}`,
  ]
    .map((seed) => normalizeActionSeed(seed))
    .filter(Boolean)
    .filter((seed, index, array) => array.findIndex((item) => item.toLowerCase() === seed.toLowerCase()) === index);
  const medicalKnowledgeSeedBank = [
    ...baseSeeds.filter((seed) =>
      ['algorithm', 'decision'].includes(
        detectSeedCategory(seed)
      )
    ),
    `choisir la stratégie initiale la plus adaptée devant ${dominantClinicalProfile.label}`,
    `déterminer la décision médicale prioritaire face à ${dominantClinicalProfile.label}`,
    `adapter la prise en charge si ${dominantClinicalProfile.label} persiste malgré les premières mesures`,
    `ordonner les premières décisions diagnostiques ou thérapeutiques devant ${dominantClinicalProfile.label}`,
    `réévaluer l'efficacité des premières décisions prises face à ${dominantClinicalProfile.label}`,
  ]
    .map((seed) => normalizeActionSeed(seed))
    .filter(Boolean)
    .filter((seed, index, array) => array.findIndex((item) => item.toLowerCase() === seed.toLowerCase()) === index);

  const selfAssessmentQuestionCount = composition.selfAssessmentCount;
  const selfAssessmentSeeds = Array.from({ length: selfAssessmentQuestionCount }, (_, index) => {
    return selfAssessmentSeedBank[index % selfAssessmentSeedBank.length] || 'gérer la situation clinique';
  });
  const selfAssessmentQuestions = buildUniqueQuestionCollection({
    seeds: selfAssessmentSeeds,
    desiredCount: selfAssessmentQuestionCount,
    builder: (seed, attemptIndex, outputIndex) => ({
      id: `${stage}_generated_${outputIndex + 1}`,
      prompt: buildStagePrompt(stage, seed, attemptIndex),
      description: "Évaluez votre niveau de confiance sur ce point.",
      kind: 'single_choice',
      evaluationMode: 'self_assessment',
      audience: 'all',
      required: true,
      placeholder: '',
      options: createSelfAssessmentChoices(`${stage}_generated_${outputIndex + 1}`),
      correctOptionValue: '',
      correctionExplanation: '',
    }),
  });
  const makeNormalizedKnowledgeQuestion = (question, index, audience) => ({
    ...question,
    id: `${stage}_generated_knowledge_${audience}_${index + 1}`,
    audience,
    options: question.options.map((option, optionIndex) => ({
      ...option,
      id: `${stage}_generated_knowledge_${audience}_${index + 1}_option_${optionIndex + 1}`,
      value:
        option.score > 0
          ? `${stage}_generated_knowledge_${audience}_${index + 1}_best`
          : `${stage}_generated_knowledge_${audience}_${index + 1}_distractor_${optionIndex + 1}`,
    })),
    correctOptionValue:
      question.kind === 'single_choice' ? `${stage}_generated_knowledge_${audience}_${index + 1}_best` : '',
    correctOptionValues:
      question.kind === 'multiple_choice'
        ? [`${stage}_generated_knowledge_${audience}_${index + 1}_best`]
        : [],
  });
  const commonKnowledgeQuestions = buildUniqueQuestionCollection({
    seeds: commonKnowledgeSeedBank,
    desiredCount: audienceDistribution.commonKnowledgeCount,
    builder: (seed, attemptIndex, outputIndex) =>
      buildKnowledgeCheckQuestion(stage, seed, outputIndex + attemptIndex, combinedSourceText),
  }).map((question, index) => makeNormalizedKnowledgeQuestion(question, index, 'all'));
  const audienceSpecificKnowledgeQuestions = audienceDistribution.audiences.flatMap((audience) => {
    const knowledgeSeedBank = audience === 'medical' ? medicalKnowledgeSeedBank : paramedicalKnowledgeSeedBank;
    return buildUniqueQuestionCollection({
      seeds: knowledgeSeedBank,
      desiredCount: audienceDistribution.perAudienceKnowledgeCount,
      builder: (seed, attemptIndex, outputIndex) =>
        buildKnowledgeCheckQuestion(stage, seed, outputIndex + attemptIndex, combinedSourceText),
    }).map((question, index) => makeNormalizedKnowledgeQuestion(question, index, audience));
  });
  const knowledgeQuestions = [...commonKnowledgeQuestions, ...audienceSpecificKnowledgeQuestions];

  const freeTextQuestionTemplates =
    stage === 'pre_test'
      ? [
          {
            prompt: 'Quel point souhaitez-vous particulièrement travailler pendant cette session ?',
            placeholder: 'Exemple : prioriser les gestes, mieux communiquer, reconnaître plus vite la gravité...',
          },
          {
            prompt: 'Quelle situation vous semble aujourd’hui la plus difficile à gérer ?',
            placeholder: 'Exemple : décision initiale, coordination, communication, priorisation...',
          },
        ]
      : stage === 'follow_up'
        ? [
            {
              prompt: 'Quel exemple concret pouvez-vous citer de réutilisation depuis la session ?',
              placeholder: 'Exemple : changement de conduite, réflexe acquis, transmission plus structurée...',
            },
            {
              prompt: 'Qu’est-ce qui reste encore à consolider dans votre pratique depuis cette session ?',
              placeholder: 'Exemple : répétition, coordination, confiance, adaptation au contexte...',
            },
          ]
        : [
            {
              prompt: 'Quel est votre principal acquis ou message clé à retenir ?',
              placeholder: 'Exemple : une conduite à tenir, une vigilance, un réflexe ou un point de coordination...',
            },
            {
              prompt: 'Quel point mérite encore un entraînement complémentaire après cette session ?',
              placeholder: 'Exemple : raisonnement, hiérarchisation, communication, travail en équipe...',
            },
          ];

  const freeTextQuestions = Array.from({ length: composition.freeTextCount }, (_, index) => {
    const template = freeTextQuestionTemplates[index % freeTextQuestionTemplates.length];
    return {
      id: `${stage}_generated_comment_${index + 1}`,
      prompt: template.prompt,
      description: 'Réponse libre facultative.',
      kind: 'text',
      evaluationMode: 'self_assessment',
      audience: 'all',
      required: false,
      placeholder: template.placeholder,
      options: [],
      correctOptionValue: '',
      correctionExplanation: '',
    };
  });

  return {
    stage,
    enabled: true,
    title:
      normalizeString(title) ||
      (stage === 'pre_test'
        ? 'Pré-test spécifique'
        : stage === 'post_test'
          ? 'Post-test spécifique'
          : 'Questionnaire J+90 spécifique'),
    description:
      stage === 'pre_test'
        ? `Brouillon hybride généré localement à partir des objectifs, du public cible${
            publicTarget ? ` (${publicTarget})` : ''
          } et des sources saisies. Relisez-le avant diffusion.`
        : stage === 'follow_up'
          ? `Brouillon J+90 généré localement à partir des objectifs, du public cible${
              publicTarget ? ` (${publicTarget})` : ''
            } et des sources saisies. Relisez-le avant diffusion.`
          : `Brouillon hybride généré localement à partir des objectifs, du public cible${
              publicTarget ? ` (${publicTarget})` : ''
            } et des sources saisies. Relisez-le avant diffusion.`,
    scoringMode: 'sum',
    questions: finalizeQuestionAudiences([...selfAssessmentQuestions, ...knowledgeQuestions, ...freeTextQuestions]),
  };
}

function isTextLikeSource(mimeType, fileName) {
  const normalizedMimeType = normalizeString(mimeType).toLowerCase();
  const normalizedFileName = normalizeString(fileName).toLowerCase();

  return (
    normalizedMimeType.startsWith('text/') ||
    normalizedMimeType === 'application/json' ||
    normalizedMimeType === 'application/xml' ||
    normalizedMimeType === 'application/pdf' ||
    normalizedMimeType === 'application/msword' ||
    normalizedMimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    normalizedMimeType === 'text/csv' ||
    normalizedFileName.endsWith('.txt') ||
    normalizedFileName.endsWith('.md') ||
    normalizedFileName.endsWith('.markdown') ||
    normalizedFileName.endsWith('.json') ||
    normalizedFileName.endsWith('.csv') ||
    normalizedFileName.endsWith('.pdf') ||
    normalizedFileName.endsWith('.doc') ||
    normalizedFileName.endsWith('.docx')
  );
}

function decodeUploadedAssetText(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return '';
  }

  return buffer.toString('utf8').replace(/\u0000/g, ' ').replace(/\s+/g, ' ').trim();
}

function decodeXmlEntities(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, codePoint) => {
      const value = Number(codePoint);
      return Number.isFinite(value) ? String.fromCharCode(value) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hexCodePoint) => {
      const value = Number.parseInt(hexCodePoint, 16);
      return Number.isFinite(value) ? String.fromCharCode(value) : '';
    });
}

function normalizeExtractedText(value) {
  return normalizeString(String(value || '').replace(/\s+/g, ' '));
}

function decodeDocxXmlToText(xmlContent) {
  const rawText = xmlContent
    .replace(/<w:tab[^>]*\/>/gi, '\t')
    .replace(/<w:br[^>]*\/>/gi, '\n')
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<\/w:tr>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  return normalizeExtractedText(decodeXmlEntities(rawText));
}

function listDocxArchiveEntries(buffer) {
  const entries = [];
  const endSignature = 0x06054b50;
  let endOffset = -1;

  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset -= 1) {
    if (buffer.readUInt32LE(offset) === endSignature) {
      endOffset = offset;
      break;
    }
  }

  if (endOffset < 0) {
    return entries;
  }

  const centralDirectorySize = buffer.readUInt32LE(endOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endOffset + 16);
  let cursor = centralDirectoryOffset;
  const end = centralDirectoryOffset + centralDirectorySize;

  while (cursor + 46 <= end && cursor + 46 <= buffer.length) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      break;
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const fileName = buffer.slice(cursor + 46, cursor + 46 + fileNameLength).toString('utf8');

    entries.push({
      fileName,
      compressionMethod,
      compressedSize,
      localHeaderOffset,
    });

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
}

function readDocxArchiveEntry(buffer, entry) {
  const localHeaderOffset = entry.localHeaderOffset;
  if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
    return null;
  }

  const fileNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
  const extraLength = buffer.readUInt16LE(localHeaderOffset + 28);
  const dataOffset = localHeaderOffset + 30 + fileNameLength + extraLength;
  const dataEnd = dataOffset + entry.compressedSize;
  if (dataEnd > buffer.length) {
    return null;
  }

  const dataSlice = buffer.slice(dataOffset, dataEnd);
  if (entry.compressionMethod === 0) {
    return dataSlice;
  }

  if (entry.compressionMethod === 8) {
    return inflateRawSync(dataSlice);
  }

  return null;
}

function extractDocxTextFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return '';
  }

  try {
    const entries = listDocxArchiveEntries(buffer)
      .filter(
        (entry) =>
          entry.fileName.startsWith('word/') &&
          entry.fileName.endsWith('.xml') &&
          !entry.fileName.includes('_rels/')
      )
      .filter(
        (entry) =>
          entry.fileName === 'word/document.xml' ||
          entry.fileName.startsWith('word/header') ||
          entry.fileName.startsWith('word/footer') ||
          entry.fileName.startsWith('word/footnotes') ||
          entry.fileName.startsWith('word/endnotes')
      );

    const parts = entries
      .map((entry) => readDocxArchiveEntry(buffer, entry))
      .filter((entryBuffer) => Buffer.isBuffer(entryBuffer))
      .map((entryBuffer) => decodeDocxXmlToText(entryBuffer.toString('utf8')))
      .filter(Boolean);

    return normalizeExtractedText(parts.join('\n'));
  } catch {
    return '';
  }
}

function decodePdfLiteralString(value) {
  return value
    .replace(/\\([\\()])/g, '$1')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\b/g, '\b')
    .replace(/\\f/g, '\f')
    .replace(/\\([0-7]{1,3})/g, (_, octal) => {
      const code = Number.parseInt(octal, 8);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function extractPdfTextFromContent(content) {
  const matches = [];
  const literalStringPattern = /\((?:\\.|[^\\)])*\)\s*T[Jj]/g;
  for (const match of content.matchAll(literalStringPattern)) {
    const literal = match[0].replace(/\)\s*T[Jj]$/, '').slice(1);
    matches.push(decodePdfLiteralString(literal));
  }

  const arrayPattern = /\[(.*?)\]\s*TJ/gs;
  for (const match of content.matchAll(arrayPattern)) {
    const segment = match[1];
    for (const stringMatch of segment.matchAll(/\((?:\\.|[^\\)])*\)/g)) {
      matches.push(decodePdfLiteralString(stringMatch[0].slice(1, -1)));
    }
  }

  return normalizeExtractedText(matches.join('\n'));
}

function extractPdfTextFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return '';
  }

  try {
    const raw = buffer.toString('latin1');
    const streamPattern = /<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/gs;
    const extractedParts = [];

    for (const match of raw.matchAll(streamPattern)) {
      const dictionary = match[1] || '';
      const streamData = Buffer.from(match[2] || '', 'latin1');
      let decodedContent = '';

      try {
        if (/\/FlateDecode\b/.test(dictionary)) {
          decodedContent = inflateSync(streamData).toString('latin1');
        } else {
          decodedContent = streamData.toString('latin1');
        }
      } catch {
        decodedContent = streamData.toString('latin1');
      }

      const extracted = extractPdfTextFromContent(decodedContent);
      if (extracted) {
        extractedParts.push(extracted);
      }
    }

    if (extractedParts.length > 0) {
      return normalizeExtractedText(extractedParts.join('\n'));
    }

    return extractPdfTextFromContent(raw);
  } catch {
    return '';
  }
}

function extractLegacyDocTextFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return '';
  }

  const asciiMatches = buffer
    .toString('latin1')
    .match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 ,;:()'"’/\n\r-]{5,}/g);
  const utf16Matches = [];
  for (let offset = 0; offset + 12 <= buffer.length; offset += 2) {
    let cursor = offset;
    let chunk = '';
    while (cursor + 1 < buffer.length) {
      const code = buffer.readUInt16LE(cursor);
      if (
        code === 0x0009 ||
        code === 0x000a ||
        code === 0x000d ||
        (code >= 0x0020 && code <= 0x007e) ||
        (code >= 0x00a0 && code <= 0x024f)
      ) {
        chunk += String.fromCharCode(code);
        cursor += 2;
      } else {
        break;
      }
    }

    if (chunk.trim().length >= 6) {
      utf16Matches.push(chunk);
      offset = cursor;
    }
  }

  const combined = [...(asciiMatches || []), ...utf16Matches]
    .map((item) => normalizeExtractedText(item))
    .filter((item) => item.length >= 6);

  const seen = new Set();
  return combined
    .filter((item) => {
      const key = item.toLowerCase();
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .join('\n');
}

function extractUploadedAssetTextByType(buffer, mimeType, fileName) {
  const normalizedMimeType = normalizeString(mimeType).toLowerCase();
  const normalizedFileName = normalizeString(fileName).toLowerCase();

  if (
    normalizedMimeType.startsWith('text/') ||
    normalizedMimeType === 'application/json' ||
    normalizedMimeType === 'application/xml' ||
    normalizedMimeType === 'text/csv' ||
    normalizedFileName.endsWith('.txt') ||
    normalizedFileName.endsWith('.md') ||
    normalizedFileName.endsWith('.markdown') ||
    normalizedFileName.endsWith('.json') ||
    normalizedFileName.endsWith('.csv')
  ) {
    return decodeUploadedAssetText(buffer);
  }

  if (
    normalizedMimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    normalizedFileName.endsWith('.docx')
  ) {
    return extractDocxTextFromBuffer(buffer);
  }

  if (normalizedMimeType === 'application/pdf' || normalizedFileName.endsWith('.pdf')) {
    return extractPdfTextFromBuffer(buffer);
  }

  if (normalizedMimeType === 'application/msword' || normalizedFileName.endsWith('.doc')) {
    return extractLegacyDocTextFromBuffer(buffer);
  }

  return '';
}

function shortenText(value, limit = 4000) {
  const text = normalizeString(value);
  if (!text) {
    return '';
  }

  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function sanitizeQuestionOption(option, fallbackId, fallbackValue) {
  const id = normalizeString(option?.id) || fallbackId;
  const value = normalizeString(option?.value) || fallbackValue || id;
  const label = normalizeInlineText(option?.label, 120);
  if (!label) {
    return null;
  }

  return {
    id,
    value,
    label,
    score: typeof option?.score === 'number' && Number.isFinite(option.score) ? option.score : 0,
  };
}

function normalizeGeneratedQuestionnaireDefinition(stage, rawDefinition, fallbackTitle) {
  const candidate = rawDefinition && typeof rawDefinition === 'object' ? rawDefinition : {};
  const rawQuestions = Array.isArray(candidate.questions) ? candidate.questions : [];

  const questions = rawQuestions
    .map((question, index) => {
      if (!question || typeof question !== 'object') {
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
      const normalizedPrompt = normalizeGeneratedPrompt(stage, question.prompt, question.evaluationMode);
      const prompt =
        evaluationMode === 'knowledge_check' &&
        normalizedPrompt &&
        hasOrderingConstraint(normalizedPrompt)
          ? buildCompatibleKnowledgePrompt(stage, kind, normalizedPrompt)
          : normalizedPrompt;
      if (!prompt) {
        return null;
      }
      const audience =
        kind !== 'text' && evaluationMode === 'knowledge_check'
          ? question.audience === 'medical' || question.audience === 'paramedical' || question.audience === 'all'
            ? question.audience
            : 'all'
          : 'all';
      const options =
        kind !== 'text' && Array.isArray(question.options)
          ? question.options
              .map((option, optionIndex) =>
                sanitizeQuestionOption(
                  option,
                  `${stage}-option-${index + 1}-${optionIndex + 1}`,
                  normalizeString(option?.value) || `${stage}-option-${index + 1}-${optionIndex + 1}`
                )
              )
              .filter((option) => option !== null)
          : [];

      const normalizedCorrectOptionValue = normalizeString(question.correctOptionValue);
      const correctOptionValue =
        evaluationMode === 'knowledge_check' && kind === 'single_choice'
          ? options.some((option) => option.value === normalizedCorrectOptionValue)
            ? normalizedCorrectOptionValue
            : options[0]?.value || ''
          : '';
      const correctOptionValues =
        evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
          ? Array.from(
              new Set(
                (
                  Array.isArray(question.correctOptionValues)
                    ? question.correctOptionValues
                    : normalizeString(question.correctOptionValue)
                      ? [question.correctOptionValue]
                    : []
                )
                  .map((value) => normalizeString(value))
                  .filter((value) => value && options.some((option) => option.value === value))
              )
            )
          : [];
      const fallbackCorrectOptionLabel =
        evaluationMode === 'knowledge_check'
          ? kind === 'multiple_choice'
            ? options
                .filter((option) => correctOptionValues.includes(option.value))
                .map((option) => option.label)
                .join(', ')
            : options.find((option) => option.value === correctOptionValue)?.label || ''
          : '';

      return {
        id: normalizeString(question.id) || `${stage}-question-${index + 1}`,
        prompt,
        description: normalizeInlineText(question.description, 220),
        kind,
        evaluationMode,
        audience,
        required: question.required !== false,
        placeholder: normalizeInlineText(question.placeholder, 140),
        options,
        correctOptionValue,
        correctOptionValues,
        correctionExplanation:
          evaluationMode === 'knowledge_check'
            ? normalizeInlineText(question.correctionExplanation, 280) ||
              (fallbackCorrectOptionLabel
                ? `La réponse attendue est « ${fallbackCorrectOptionLabel} », car elle correspond à la conduite prioritaire et la plus sûre dans cette situation.`
                : 'Cette réponse correspond à la conduite prioritaire et la plus sûre dans cette situation.')
            : '',
      };
    })
    .filter((question) => question !== null);

  if (questions.length === 0) {
    throw new Error('generated_questionnaire_empty');
  }

  return {
    stage,
    enabled: candidate.enabled !== false,
    title: normalizeInlineText(candidate.title, 120) || fallbackTitle,
    description: normalizeInlineText(candidate.description, 260),
    scoringMode: candidate.scoringMode === 'sum' ? 'sum' : 'sum',
    questions,
  };
}

function buildOpenAiQuestionnaireSchema(questionCount) {
  const normalizedQuestionCount = Math.max(1, Math.round(Number(questionCount) || 6));
  return {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'description', 'scoringMode', 'questions'],
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      scoringMode: { type: 'string', enum: ['sum'] },
      questions: {
        type: 'array',
        minItems: normalizedQuestionCount,
        maxItems: normalizedQuestionCount,
        items: {
          type: 'object',
          additionalProperties: false,
          required: [
            'id',
            'prompt',
            'description',
            'kind',
            'evaluationMode',
            'audience',
            'required',
            'placeholder',
            'options',
            'correctOptionValue',
            'correctionExplanation',
          ],
          properties: {
            id: { type: 'string' },
            prompt: { type: 'string' },
            description: { type: 'string' },
            kind: { type: 'string', enum: ['single_choice', 'multiple_choice', 'text'] },
            evaluationMode: { type: 'string', enum: ['self_assessment', 'knowledge_check'] },
            audience: { type: 'string', enum: ['all', 'medical', 'paramedical'] },
            required: { type: 'boolean' },
            placeholder: { type: 'string' },
            options: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['id', 'label', 'value', 'score'],
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  value: { type: 'string' },
                  score: { type: 'number' },
                },
              },
            },
            correctOptionValue: { type: 'string' },
            correctOptionValues: {
              type: 'array',
              items: { type: 'string' },
            },
            correctionExplanation: { type: 'string' },
          },
        },
      },
    },
  };
}

function cloneQuestion(question) {
  return {
    ...question,
    options: Array.isArray(question.options) ? question.options.map((option) => ({ ...option })) : [],
    correctOptionValues: Array.isArray(question.correctOptionValues) ? [...question.correctOptionValues] : [],
  };
}

function deduplicateQuestionsByPrompt(questions) {
  const keptQuestions = [];
  for (const question of Array.isArray(questions) ? questions : []) {
    const promptKey = buildComparableQuestionPrompt(question?.prompt);
    const isDuplicate = keptQuestions.some((existingQuestion) =>
      areQuestionPromptsTooSimilar(existingQuestion?.prompt, question?.prompt)
    );
    if (!promptKey || isDuplicate) {
      continue;
    }

    keptQuestions.push(question);
  }

  return keptQuestions;
}

function reconcileGeneratedQuestionnaire(
  generatedQuestionnaire,
  fallbackQuestionnaire,
  requestedQuestionCount,
  requestedComposition = null,
  objectiveReferences = [],
  knowledgeAudiences = null
) {
  const targetCount = clampGeneratedQuestionCount(requestedQuestionCount, fallbackQuestionnaire?.questions?.length || 6);
  const questionnaireStage = generatedQuestionnaire?.stage || fallbackQuestionnaire?.stage || 'pre_test';
  const {
    composition,
    knowledgeDistribution,
  } = computeQuestionnaireGenerationPlan(
    questionnaireStage,
    targetCount,
    requestedComposition,
    knowledgeAudiences
  );
  const normalizedKnowledgeAudiences = knowledgeDistribution.audiences;
  const normalizedGeneratedQuestions = deduplicateQuestionsByPrompt(generatedQuestionnaire?.questions);
  const fallbackQuestions = deduplicateQuestionsByPrompt(fallbackQuestionnaire?.questions);

  const generatedSelfAssessment = normalizedGeneratedQuestions.filter(
    (question) =>
      (question?.kind === 'single_choice' || question?.kind === 'multiple_choice') &&
      question?.evaluationMode !== 'knowledge_check' &&
      Array.isArray(question?.options) &&
      question.options.length >= 2 &&
      !isSelfAssessmentPromptTooCloseToObjectives(questionnaireStage, question?.prompt, objectiveReferences)
  );
  const generatedKnowledge = normalizedGeneratedQuestions.filter(
    (question) =>
      (question?.kind === 'single_choice' || question?.kind === 'multiple_choice') &&
      question?.evaluationMode === 'knowledge_check' &&
      Array.isArray(question?.options) &&
      question.options.length >= 2
  );
  const generatedFreeText = normalizedGeneratedQuestions.filter((question) => question?.kind === 'text');

  const fallbackSelfAssessment = fallbackQuestions.filter(
    (question) =>
      (question?.kind === 'single_choice' || question?.kind === 'multiple_choice') &&
      question?.evaluationMode !== 'knowledge_check' &&
      !isSelfAssessmentPromptTooCloseToObjectives(questionnaireStage, question?.prompt, objectiveReferences)
  );
  const fallbackKnowledge = fallbackQuestions.filter(
    (question) =>
      (question?.kind === 'single_choice' || question?.kind === 'multiple_choice') &&
      question?.evaluationMode === 'knowledge_check'
  );
  const fallbackFreeText = fallbackQuestions.filter((question) => question?.kind === 'text');
  const generatedKnowledgeBuckets = buildKnowledgeQuestionBuckets(
    generatedKnowledge,
    normalizedKnowledgeAudiences
  );
  const fallbackKnowledgeBuckets = buildKnowledgeQuestionBuckets(
    fallbackKnowledge,
    normalizedKnowledgeAudiences
  );

  const pickQuestions = (preferredQuestions, backupQuestions, desiredCount) => {
    const picked = [];
    const tryAppend = (question) => {
      if (!question) {
        return;
      }

      const isDuplicate = picked.some((existingQuestion) =>
        areQuestionPromptsTooSimilar(existingQuestion?.prompt, question?.prompt)
      );
      if (isDuplicate) {
        return;
      }

      picked.push(cloneQuestion(question));
    };

    for (const question of preferredQuestions) {
      if (picked.length >= desiredCount) {
        break;
      }
      tryAppend(question);
    }

    if (picked.length >= desiredCount) {
      return picked;
    }

    for (const question of backupQuestions) {
      if (picked.length >= desiredCount) {
        break;
      }
      tryAppend(question);
    }

    return picked;
  };

  const reconciledSelfAssessment = pickQuestions(
    generatedSelfAssessment,
    fallbackSelfAssessment,
    composition.selfAssessmentCount
  );
  const reconciledFreeText = pickQuestions(
    generatedFreeText,
    fallbackFreeText,
    composition.freeTextCount
  );
  const reconciledKnowledge = [];

  appendUniqueQuestions(
    reconciledKnowledge,
    generatedKnowledgeBuckets.all,
    knowledgeDistribution.commonKnowledgeCount,
    'all'
  );
  appendUniqueQuestions(
    reconciledKnowledge,
    fallbackKnowledgeBuckets.all,
    knowledgeDistribution.commonKnowledgeCount,
    'all'
  );

  const flexKnowledgePool = deduplicateQuestionsByPrompt([
    ...generatedKnowledgeBuckets.flex,
    ...fallbackKnowledgeBuckets.flex,
  ]);

  for (const audience of normalizedKnowledgeAudiences) {
    const audienceQuestions = [];
    appendUniqueQuestions(
      audienceQuestions,
      excludeDuplicateQuestions(generatedKnowledgeBuckets[audience], reconciledKnowledge),
      knowledgeDistribution.perAudienceKnowledgeCount,
      audience
    );
    appendUniqueQuestions(
      audienceQuestions,
      excludeDuplicateQuestions(fallbackKnowledgeBuckets[audience], [
        ...reconciledKnowledge,
        ...audienceQuestions,
      ]),
      knowledgeDistribution.perAudienceKnowledgeCount,
      audience
    );
    appendUniqueQuestions(
      audienceQuestions,
      excludeDuplicateQuestions(flexKnowledgePool, [
        ...reconciledKnowledge,
        ...audienceQuestions,
      ]),
      knowledgeDistribution.perAudienceKnowledgeCount,
      audience
    );
    appendUniqueQuestions(reconciledKnowledge, audienceQuestions, Number.POSITIVE_INFINITY);
  }

  const reconciledQuestions = deduplicateQuestionsByPrompt([
    ...reconciledSelfAssessment,
    ...reconciledKnowledge,
    ...reconciledFreeText,
  ]);
  const completedQuestions = deduplicateQuestionsByPrompt(
    ensureMinimumQuestionCountByAudience(
      reconciledQuestions,
      questionnaireStage,
      composition,
      normalizedKnowledgeAudiences
    )
  );

  return {
    ...generatedQuestionnaire,
    title: normalizeInlineText(generatedQuestionnaire?.title || fallbackQuestionnaire?.title, 120) || fallbackQuestionnaire?.title,
    description:
      normalizeInlineText(generatedQuestionnaire?.description || fallbackQuestionnaire?.description, 260) ||
      fallbackQuestionnaire?.description ||
      '',
    questions: finalizeQuestionAudiences(completedQuestions),
  };
}

function stripMarkdownCodeFences(value) {
  const trimmed = normalizeString(value);
  if (!trimmed.startsWith('```')) {
    return trimmed;
  }

  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function extractBalancedJsonPayload(value) {
  const text = stripMarkdownCodeFences(value);
  const startIndex = text.search(/[\[{]/);
  if (startIndex < 0) {
    return text;
  }

  const stack = [];
  let inString = false;
  let isEscaped = false;

  for (let index = startIndex; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (isEscaped) {
        isEscaped = false;
        continue;
      }

      if (char === '\\') {
        isEscaped = true;
        continue;
      }

      if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === '{' || char === '[') {
      stack.push(char);
      continue;
    }

    if (char === '}' || char === ']') {
      const expected = char === '}' ? '{' : '[';
      if (stack[stack.length - 1] === expected) {
        stack.pop();
        if (stack.length === 0) {
          return text.slice(startIndex, index + 1).trim();
        }
      }
    }
  }

  return text.slice(startIndex).trim();
}

function escapeLikelyInnerQuotes(value) {
  const text = String(value || '');
  let result = '';
  let inString = false;
  let isEscaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (!inString) {
      if (char === '"') {
        inString = true;
      }
      result += char;
      continue;
    }

    if (isEscaped) {
      result += char;
      isEscaped = false;
      continue;
    }

    if (char === '\\') {
      result += char;
      isEscaped = true;
      continue;
    }

    if (char === '"') {
      let lookahead = index + 1;
      while (lookahead < text.length && /\s/.test(text[lookahead])) {
        lookahead += 1;
      }

      const nextChar = text[lookahead];
      const isClosingQuote =
        lookahead >= text.length ||
        nextChar === ',' ||
        nextChar === '}' ||
        nextChar === ']' ||
        nextChar === ':';

      if (isClosingQuote) {
        inString = false;
        result += char;
      } else {
        result += '\\"';
      }
      continue;
    }

    result += char;
  }

  return result;
}

function quoteBareJsonPropertyNames(value) {
  const text = String(value || '');
  let result = '';
  let inString = false;
  let isEscaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      result += char;
      if (isEscaped) {
        isEscaped = false;
      } else if (char === '\\') {
        isEscaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
      continue;
    }

    if (char === '{' || char === ',') {
      result += char;

      let lookahead = index + 1;
      let whitespace = '';
      while (lookahead < text.length && /\s/.test(text[lookahead])) {
        whitespace += text[lookahead];
        lookahead += 1;
      }
      result += whitespace;

      const propertyMatch = text.slice(lookahead).match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:/);
      if (propertyMatch) {
        result += `"${propertyMatch[1]}"`;
        index = lookahead + propertyMatch[1].length - 1;
      }
      continue;
    }

    result += char;
  }

  return result;
}

function removeTrailingJsonCommas(value) {
  return String(value || '').replace(/,\s*([}\]])/g, '$1');
}

function parseModelJsonOutput(rawText, errorCode = 'invalid_json_output') {
  const baseText = normalizeString(rawText);
  const extractedText = extractBalancedJsonPayload(baseText);
  const repairedText = removeTrailingJsonCommas(quoteBareJsonPropertyNames(escapeLikelyInnerQuotes(extractedText)));
  const candidates = Array.from(
    new Set([
      baseText,
      stripMarkdownCodeFences(baseText),
      extractedText,
      removeTrailingJsonCommas(extractedText),
      repairedText,
    ].filter(Boolean))
  );

  let lastError = null;
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch (error) {
      lastError = error;
    }
  }

  const suffix = typeof lastError?.message === 'string' && lastError.message.trim() ? `: ${lastError.message}` : '';
  throw new Error(`${errorCode}${suffix}`);
}

async function parseGeminiJsonOutput(response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      normalizeString(payload?.error?.message) ||
      normalizeString(payload?.message) ||
      normalizeString(payload?.error?.status) ||
      'gemini_request_failed';
    throw new Error(message);
  }

  const rawText = Array.isArray(payload?.candidates?.[0]?.content?.parts)
    ? payload.candidates[0].content.parts
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('\n')
        .trim()
    : '';

  if (!rawText) {
    throw new Error('gemini_empty_response');
  }

  return parseModelJsonOutput(rawText, 'gemini_invalid_json');
}

async function parseOpenAiStructuredOutput(response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      normalizeString(payload?.error?.message) || normalizeString(payload?.message) || 'openai_request_failed';
    throw new Error(message);
  }

  const rawText =
    typeof payload?.output_text === 'string'
      ? payload.output_text
      : normalizeString(payload?.output?.[0]?.content?.[0]?.text);
  if (!rawText) {
    throw new Error('openai_empty_response');
  }

  return parseModelJsonOutput(rawText, 'openai_invalid_json');
}

export function createQuestionnaireGenerationService(deps) {
  const {
    pool,
    loadGlobalAdminTemplates,
    queueOutboundMailJob,
    triggerOutboundMailProcessing,
    appendActivityLog,
    normalizeLogin,
    formatLongDateLabel,
  } = deps;

  async function loadScenarioSourceMaterial(queryable, source) {
    const sourceFile = source?.sourceFile;
    const assetId = normalizeString(sourceFile?.assetId);
    let extractedText = '';

    if (assetId && isTextLikeSource(sourceFile?.mimeType, sourceFile?.fileName)) {
      const result = await queryable.query(
        `
          select binary_data
          from uploaded_assets
          where id = $1
          limit 1
        `,
        [assetId]
      );

      if (result.rowCount > 0) {
        extractedText = shortenText(
          extractUploadedAssetTextByType(result.rows[0].binary_data, sourceFile?.mimeType, sourceFile?.fileName),
          7000
        );
      }
    }

    return {
      id: normalizeString(source?.id),
      title: normalizeString(source?.title) || normalizeString(sourceFile?.fileName) || 'Scénario',
      summary: shortenText(source?.summary, 2500),
      extractedText,
      fileName: normalizeString(sourceFile?.fileName),
      mimeType: normalizeString(sourceFile?.mimeType),
    };
  }

  async function buildScenarioCorpus(queryable, scenarioSources) {
    const materials = [];
    for (const source of Array.isArray(scenarioSources) ? scenarioSources : []) {
      materials.push(await loadScenarioSourceMaterial(queryable, source));
    }

    return materials
      .map((item, index) => {
        const parts = [
          `Source clinique ${index + 1} — titre : ${item.title}`,
          item.summary ? `Résumé pédagogique à interpréter : ${item.summary}` : '',
          item.extractedText ? `Contenu source à synthétiser (ne pas recopier mot à mot) : ${item.extractedText}` : '',
          !item.summary && !item.extractedText
            ? `Aucun texte exploitable n'a été extrait automatiquement du fichier ${item.fileName || 'source'}.`
            : '',
        ].filter(Boolean);

        return parts.join('\n');
      })
      .join('\n\n');
  }

  async function callOpenAiQuestionnaireGeneration(input) {
    const apiKey = normalizeString(process.env.OPENAI_API_KEY);
    if (!apiKey) {
      return null;
    }

    const model = normalizeString(process.env.OPENAI_QUESTIONNAIRE_MODEL) || 'gpt-4o-mini';
    const {
      composition,
      knowledgeDistribution,
      generatedQuestionCount,
    } = computeQuestionnaireGenerationPlan(
      input.stage,
      input.questionCount,
      input.composition,
      input.knowledgeAudiences
    );
    const schema = buildOpenAiQuestionnaireSchema(generatedQuestionCount);
    const audienceSpecificInstructions =
      knowledgeDistribution.audiences.length === 1
        ? `- produire exactement ${knowledgeDistribution.perAudienceKnowledgeCount} questions corrigées audience = ${knowledgeDistribution.audiences[0]}`
        : `- produire exactement ${knowledgeDistribution.perAudienceKnowledgeCount} questions corrigées audience = medical
- produire exactement ${knowledgeDistribution.perAudienceKnowledgeCount} questions corrigées audience = paramedical`;
    const systemPrompt =
      "Tu conçois des questionnaires pédagogiques pour des formations de simulation en santé. Génère un questionnaire hybride en français, exploitable tel quel dans une application de parcours Jour J. Respecte strictement le schéma demandé, n'ajoute aucun commentaire hors JSON, et écris des distracteurs crédibles mais pédagogiquement sûrs.";
    const userPrompt = [
      `Formation : ${input.programTitle}`,
      `Étape : ${input.stage === 'pre_test' ? 'pré-test' : input.stage === 'post_test' ? 'post-test' : 'questionnaire J+90'}`,
      `Nombre de questions visibles attendu par profil : ${input.questionCount}`,
      `Répartition visible attendue par profil : ${composition.selfAssessmentCount} questions d'auto-positionnement, ${composition.knowledgeQuestionCount} questions corrigées, ${composition.freeTextCount} question libre finale.`,
      `Nombre total de questions à produire dans le JSON : ${generatedQuestionCount}`,
      `Public cible : ${input.publicTarget || 'Non précisé'}`,
      `Destinataires des questions de connaissance : ${describeKnowledgeAudiences(input.knowledgeAudiences)}`,
      `Objectifs pédagogiques :\n${input.objectives || 'Non précisés'}`,
      `Scénarios source :\n${input.scenarioCorpus || 'Aucun scénario textuel exploitable fourni.'}`,
      `Contraintes impératives :
- produire exactement ${generatedQuestionCount} questions dans le JSON, ni plus ni moins
- questionnaire hybride
- produire exactement ${composition.selfAssessmentCount} questions d'auto-positionnement à choix unique, communes à tous
- produire exactement ${composition.freeTextCount} question libre facultative, commune à tous
- produire exactement ${knowledgeDistribution.commonKnowledgeCount} questions corrigées communes (audience = all), applicables aussi bien au public médical qu'au public paramédical
${audienceSpecificInstructions}
- terminer par exactement ${composition.freeTextCount} question libre facultative
- le champ kind peut valoir single_choice, multiple_choice ou text
- le champ audience doit valoir all, medical ou paramedical
- toutes les questions d'auto-positionnement et les questions libres doivent avoir audience = all
- les questions corrigées communes peuvent relever du repérage, de la priorisation, de la surveillance, de l'alerte, de la transmission, de la coordination ou d'une conduite initiale partagée
- réserve les questions audience = medical à ce qui est réellement spécifique à une décision, une stratégie ou un arbitrage médical
- réserve les questions audience = paramedical à ce qui est réellement spécifique à la surveillance, aux gestes de soutien, à la préparation, à l'alerte ou à l'organisation paramédicale
- si un seul public est ciblé, tu peux produire un mélange de questions communes et de questions spécifiques à ce public
- si les publics ciblés sont médical et paramédical, la somme visible doit rester ${composition.knowledgeQuestionCount} questions corrigées par profil : la majorité doit rester commune aux deux profils, puis tu complètes avec seulement quelques questions spécifiques si c'est utile
- les questions corrigées doivent avoir une bonne réponse et une explication succincte, directement exploitable dans un mail de corrigé candidat
- n'hésite pas à utiliser plusieurs questions à choix multiples quand plusieurs actions complémentaires sont attendues ensemble
- le pré-test doit plutôt sonder le niveau initial
- le post-test doit plutôt valider le raisonnement et le transfert
- le questionnaire J+90 doit plutôt mesurer le transfert dans la pratique avec du recul
- chaque question doit être brève et directement exploitable sur tablette
- prompt de question : une phrase courte, idéalement moins de 160 caractères
- description éventuelle : une phrase brève, idéalement moins de 180 caractères
- libellé d'option : formule concise, jamais de paragraphe, idéalement moins de 90 caractères
- n'insère jamais dans les questions des labels de source ou du texte documentaire brut comme « Scénario 1 », « Texte extrait », des noms de fichier, des dates, des e-mails, des noms de rédacteur ou des blocs copiés-collés
- ignore complètement les métadonnées documentaires et n'en retiens que les thèmes cliniques et pédagogiques
- pour les auto-positionnements, utilise des verbes d'action concrets et cliniques comme identifier, prioriser, alerter, coordonner, réévaluer, transmettre, adapter ou décider
- pour les auto-positionnements, varie aussi les compétences non techniques : leadership, coordination, répartition des rôles, anticipation, appel à l'aide, boucle fermée, gestion de charge, expression d'un doute ou d'une alerte
- pour les auto-positionnements, la fin de phrase doit s'enchaîner grammaticalement avec « je me sens capable de / d'… »
- pour les auto-positionnements, ne recopie jamais textuellement un objectif pédagogique ; reformule-le dans un langage plus naturel, concret et contextualisé
- évite de reprendre plus de 2 ou 3 mots consécutifs d'un objectif pédagogique dans une question d'auto-positionnement
- transforme les objectifs en situations concrètes, capacités observables ou comportements d'équipe, plutôt qu'en intitulés scolaires
- privilégie des formulations naturelles centrées sur le patient, l'équipe, la décision initiale, la surveillance ou la transmission, plutôt que des périphrases abstraites
- évite les formulations vagues comme « utiliser ce repère », « traduire ce point », « mobiliser cet apprentissage », « savoir quoi faire » ou « situation clinique réelle »
- n'utilise pas de formulations vagues ou maladroites comme « trouver son positionnement »
- n'écris pas plusieurs questions quasi identiques en ajoutant seulement un suffixe comme « dans un contexte instable » ou « avec une coordination d'équipe explicite »
- chaque question doit viser un angle réellement distinct : reconnaissance, priorisation, appel à l'aide, coordination, transmission, surveillance, décision ou application d'un algorithme
- pour les questions corrigées, formule de vraies questions naturelles de raisonnement ou de décision clinique ; évite les tournures mécaniques du type « quelle proposition est la plus adaptée pour ... » si elles sonnent artificielles
- varie réellement les amorces des questions corrigées : signe de gravité, priorité d'action, appel à l'aide, transmission, surveillance, ordre des étapes, décision initiale
- n'utilise pas les mêmes distracteurs textuels d'une question à l'autre ; les distracteurs doivent rester plausibles, nuancés et spécifiques au thème clinique
- n'écris jamais de question demandant de classer, ordonner ou remettre des actions « dans l'ordre », car l'interface ne gère pas le classement
- si plusieurs actions sont attendues ensemble, formule plutôt une vraie question à choix multiples compatible avec plusieurs bonnes réponses`,
    ].join('\n\n');

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'candidate_questionnaire',
            strict: true,
            schema,
          },
        },
      }),
    });

    return {
      model,
      output: await parseOpenAiStructuredOutput(response),
    };
  }

  async function callGeminiQuestionnaireGeneration(input) {
    const apiKey = normalizeString(process.env.GEMINI_API_KEY);
    if (!apiKey) {
      return null;
    }

    const model = normalizeString(process.env.GEMINI_QUESTIONNAIRE_MODEL) || 'gemini-2.5-flash-lite';
    const {
      composition,
      knowledgeDistribution,
      generatedQuestionCount,
    } = computeQuestionnaireGenerationPlan(
      input.stage,
      input.questionCount,
      input.composition,
      input.knowledgeAudiences
    );
    const audienceSpecificInstructions =
      knowledgeDistribution.audiences.length === 1
        ? `- produire exactement ${knowledgeDistribution.perAudienceKnowledgeCount} questions corrigées audience = ${knowledgeDistribution.audiences[0]}`
        : `- produire exactement ${knowledgeDistribution.perAudienceKnowledgeCount} questions corrigées audience = medical
- produire exactement ${knowledgeDistribution.perAudienceKnowledgeCount} questions corrigées audience = paramedical`;
    const systemPrompt =
      "Tu conçois des questionnaires pédagogiques pour des formations de simulation en santé. Génère un questionnaire hybride en français, exploitable tel quel dans une application de parcours Jour J. Réponds exclusivement en JSON valide, sans markdown ni commentaire, et écris des distracteurs crédibles mais pédagogiquement sûrs.";
    const userPrompt = [
      `Formation : ${input.programTitle}`,
      `Étape : ${input.stage === 'pre_test' ? 'pré-test' : input.stage === 'post_test' ? 'post-test' : 'questionnaire J+90'}`,
      `Nombre de questions visibles attendu par profil : ${input.questionCount}`,
      `Répartition visible attendue par profil : ${composition.selfAssessmentCount} questions d'auto-positionnement, ${composition.knowledgeQuestionCount} questions corrigées, ${composition.freeTextCount} question libre finale.`,
      `Nombre total de questions à produire dans le JSON : ${generatedQuestionCount}`,
      `Public cible : ${input.publicTarget || 'Non précisé'}`,
      `Destinataires des questions de connaissance : ${describeKnowledgeAudiences(input.knowledgeAudiences)}`,
      `Objectifs pédagogiques :\n${input.objectives || 'Non précisés'}`,
      `Scénarios source :\n${input.scenarioCorpus || 'Aucun scénario textuel exploitable fourni.'}`,
      `Format de sortie JSON attendu :
{
  "title": "string",
  "description": "string",
  "scoringMode": "sum",
  "questions": [
    {
      "id": "string",
      "prompt": "string",
      "description": "string",
      "kind": "single_choice|multiple_choice|text",
      "evaluationMode": "self_assessment|knowledge_check",
      "audience": "all|medical|paramedical",
      "required": true,
      "placeholder": "string",
      "options": [{"id":"string","label":"string","value":"string","score":0}],
      "correctOptionValue": "string",
      "correctOptionValues": ["string"],
      "correctionExplanation": "string"
    }
  ]
}`,
      `Contraintes impératives :
- produire exactement ${generatedQuestionCount} questions, ni plus ni moins
- questionnaire hybride
- produire exactement ${composition.selfAssessmentCount} questions d'auto-positionnement à choix unique, communes à tous
- produire exactement ${knowledgeDistribution.commonKnowledgeCount} questions corrigées communes (audience = all), applicables aussi bien au public médical qu'au public paramédical
${audienceSpecificInstructions}
- terminer par exactement ${composition.freeTextCount} question libre facultative
- le champ kind peut valoir single_choice, multiple_choice ou text
- le champ audience doit valoir all, medical ou paramedical
- toutes les questions d'auto-positionnement et les questions libres doivent avoir audience = all
- les questions corrigées communes peuvent relever du repérage, de la priorisation, de la surveillance, de l'alerte, de la transmission, de la coordination ou d'une conduite initiale partagée
- réserve les questions audience = medical à ce qui est réellement spécifique à une décision, une stratégie ou un arbitrage médical
- réserve les questions audience = paramedical à ce qui est réellement spécifique à la surveillance, aux gestes de soutien, à la préparation, à l'alerte ou à l'organisation paramédicale
- si un seul public est ciblé, tu peux produire un mélange de questions communes et de questions spécifiques à ce public
- si les publics ciblés sont médical et paramédical, la somme visible doit rester ${composition.knowledgeQuestionCount} questions corrigées par profil : la majorité doit rester commune aux deux profils, puis tu complètes avec seulement quelques questions spécifiques si c'est utile
- les questions corrigées doivent avoir une bonne réponse et une explication succincte, directement exploitable dans un mail de corrigé candidat
- n'hésite pas à utiliser plusieurs questions à choix multiples quand plusieurs actions complémentaires sont attendues ensemble
- le pré-test doit surtout sonder le niveau initial
- le post-test doit surtout valider le raisonnement et le transfert
- le questionnaire J+90 doit surtout mesurer le transfert dans la pratique avec du recul
- chaque question doit être brève et directement exploitable sur tablette
- prompt de question : une phrase courte, idéalement moins de 160 caractères
- description éventuelle : une phrase brève, idéalement moins de 180 caractères
- libellé d'option : formule concise, jamais de paragraphe, idéalement moins de 90 caractères
- n'insère jamais dans les questions des labels de source ou du texte documentaire brut comme « Scénario 1 », « Texte extrait », des noms de fichier, des dates, des e-mails, des noms de rédacteur ou des blocs copiés-collés
- ignore complètement les métadonnées documentaires et n'en retiens que les thèmes cliniques et pédagogiques
- pour les auto-positionnements, utilise des verbes d'action concrets et cliniques comme identifier, prioriser, alerter, coordonner, réévaluer, transmettre, adapter ou décider
- pour les auto-positionnements, varie aussi les compétences non techniques : leadership, coordination, répartition des rôles, anticipation, appel à l'aide, boucle fermée, gestion de charge, expression d'un doute ou d'une alerte
- pour les auto-positionnements, la fin de phrase doit s'enchaîner grammaticalement avec « je me sens capable de / d'… »
- pour les auto-positionnements, ne recopie jamais textuellement un objectif pédagogique ; reformule-le dans un langage plus naturel, concret et contextualisé
- évite de reprendre plus de 2 ou 3 mots consécutifs d'un objectif pédagogique dans une question d'auto-positionnement
- transforme les objectifs en situations concrètes, capacités observables ou comportements d'équipe, plutôt qu'en intitulés scolaires
- privilégie des formulations naturelles centrées sur le patient, l'équipe, la décision initiale, la surveillance ou la transmission, plutôt que des périphrases abstraites
- évite les formulations vagues comme « utiliser ce repère », « traduire ce point », « mobiliser cet apprentissage », « savoir quoi faire » ou « situation clinique réelle »
- n'utilise pas de formulations vagues ou maladroites comme « trouver son positionnement »
- n'écris pas plusieurs questions quasi identiques en ajoutant seulement un suffixe comme « dans un contexte instable » ou « avec une coordination d'équipe explicite »
- chaque question doit viser un angle réellement distinct : reconnaissance, priorisation, appel à l'aide, coordination, transmission, surveillance, décision ou application d'un algorithme
- pour les questions corrigées, formule de vraies questions naturelles de raisonnement ou de décision clinique ; évite les tournures mécaniques du type « quelle proposition est la plus adaptée pour ... » si elles sonnent artificielles
- varie réellement les amorces des questions corrigées : signe de gravité, priorité d'action, appel à l'aide, transmission, surveillance, ordre des étapes, décision initiale
- n'utilise pas les mêmes distracteurs textuels d'une question à l'autre ; les distracteurs doivent rester plausibles, nuancés et spécifiques au thème clinique
- n'écris jamais de question demandant de classer, ordonner ou remettre des actions « dans l'ordre », car l'interface ne gère pas le classement
- si plusieurs actions sont attendues ensemble, formule plutôt une vraie question à choix multiples compatible avec plusieurs bonnes réponses`,
    ].join('\n\n');

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        }),
      }
    );

    return {
      model,
      output: await parseGeminiJsonOutput(response),
    };
  }

  function resolveQuestionnaireProviderOrder() {
    const provider = normalizeString(process.env.QUESTIONNAIRE_AI_PROVIDER).toLowerCase();
    if (provider === 'openai') {
      return ['openai', 'gemini'];
    }

    if (provider === 'gemini') {
      return ['gemini', 'openai'];
    }

    return ['gemini', 'openai'];
  }

  async function generateProgramQuestionnaire(
    queryable,
    { program, stage, questionCount = 5, composition = null, knowledgeAudiences = null }
  ) {
    const normalizedStage =
      stage === 'post_test' ? 'post_test' : stage === 'follow_up' ? 'follow_up' : 'pre_test';
    const normalizedQuestionCount = clampGeneratedQuestionCount(questionCount, 6);
    const normalizedKnowledgeAudiences = normalizeKnowledgeAudiences(knowledgeAudiences);
    const selectedScenarioSources = Array.isArray(program?.scenarioSources)
      ? program.scenarioSources.filter((source) => source?.useForQuestionnaireGeneration !== false)
      : [];
    const scenarioCorpus = await buildScenarioCorpus(queryable, selectedScenarioSources);
    const fallbackTitle =
      normalizedStage === 'pre_test'
        ? 'Pré-test spécifique'
        : normalizedStage === 'post_test'
          ? 'Post-test spécifique'
          : 'Questionnaire J+90 spécifique';

    const fallbackQuestionnaire = buildHybridQuestionnaireFallback({
      stage: normalizedStage,
      title: fallbackTitle,
      objectives: Array.isArray(program?.objectives) ? program.objectives.join('\n') : '',
      scenario: scenarioCorpus,
      publicTarget: Array.isArray(program?.publicTarget) ? program.publicTarget.join(', ') : '',
      questionCount: normalizedQuestionCount,
      composition,
      knowledgeAudiences: normalizedKnowledgeAudiences,
    });

    const generationInput = {
      stage: normalizedStage,
      questionCount: normalizedQuestionCount,
      composition,
      knowledgeAudiences: normalizedKnowledgeAudiences,
      programTitle: normalizeString(program?.title) || 'Formation',
      publicTarget: Array.isArray(program?.publicTarget) ? program.publicTarget.join(', ') : '',
      objectives: Array.isArray(program?.objectives) ? program.objectives.join('\n') : '',
      scenarioCorpus,
    };
    const objectiveReferences = extractObjectiveReferencePhrases(generationInput.objectives);

    const providerErrors = [];
    for (const provider of resolveQuestionnaireProviderOrder()) {
      try {
        const aiResult =
          provider === 'gemini'
            ? await callGeminiQuestionnaireGeneration(generationInput)
            : await callOpenAiQuestionnaireGeneration(generationInput);

        if (!aiResult) {
          continue;
        }

        return {
          questionnaire: reconcileGeneratedQuestionnaire(
            normalizeGeneratedQuestionnaireDefinition(normalizedStage, aiResult.output, fallbackTitle),
            fallbackQuestionnaire,
            normalizedQuestionCount,
            composition,
            objectiveReferences,
            normalizedKnowledgeAudiences
          ),
          generator: provider,
          model: aiResult.model,
          message: `Questionnaire généré par ${provider === 'gemini' ? 'Gemini' : 'OpenAI'} pour le ${
            normalizedStage === 'pre_test'
              ? 'pré-test'
              : normalizedStage === 'post_test'
                ? 'post-test'
                : 'questionnaire J+90'
          }.`,
        };
      } catch (error) {
        if (typeof error?.message === 'string' && error.message.trim()) {
          providerErrors.push(`${provider}: ${error.message.trim()}`);
        } else {
          providerErrors.push(`${provider}: erreur inconnue`);
        }
      }
    }

    if (providerErrors.length === 0) {
      return {
        questionnaire: fallbackQuestionnaire,
        generator: 'fallback',
        model: null,
        message:
          "Aucune clé Gemini ou OpenAI n'est configurée sur le serveur : brouillon local généré, sans appel IA distant.",
      };
    }

    return {
      questionnaire: fallbackQuestionnaire,
      generator: 'fallback',
      model: null,
      message: `Échec de génération IA (${providerErrors.join(' ; ')}). Brouillon local proposé à la place.`,
    };
  }

  function resolveProgramPostTestQuestionnaire(program, templates) {
    const override = program?.questionnaireOverrides?.post_test;
    if (
      override?.sourceMode !== 'url' &&
      override?.definition &&
      Array.isArray(override.definition.questions) &&
      override.definition.questions.length > 0
    ) {
      return override.definition;
    }

    return templates?.candidateQuestionnaires?.post_test || null;
  }

  function resolveProgramPreTestQuestionnaire(program, templates) {
    const override = program?.questionnaireOverrides?.pre_test;
    if (
      override?.sourceMode !== 'url' &&
      override?.definition &&
      Array.isArray(override.definition.questions) &&
      override.definition.questions.length > 0
    ) {
      return override.definition;
    }

    return templates?.candidateQuestionnaires?.pre_test || null;
  }

  function isQuestionVisibleForDiscipline(question, discipline) {
    const audience =
      question?.kind !== 'text' &&
      question?.evaluationMode === 'knowledge_check' &&
      (question?.audience === 'medical' || question?.audience === 'paramedical')
        ? question.audience
        : 'all';

    if (audience === 'all' || !discipline) {
      return true;
    }

    return audience === discipline;
  }

  function filterQuestionnaireForDiscipline(questionnaire, discipline) {
    if (!questionnaire || !Array.isArray(questionnaire.questions)) {
      return questionnaire;
    }

    return {
      ...questionnaire,
      questions: questionnaire.questions.filter((question) => isQuestionVisibleForDiscipline(question, discipline)),
    };
  }

  function normalizeQuestionnaireMailSettings(settings) {
    const candidate = settings && typeof settings === 'object' ? settings : {};
    return {
      sendPreTestCorrectionEmail: candidate.sendPreTestCorrectionEmail === true,
      preTestCorrectionDeliveryTiming:
        candidate.preTestCorrectionDeliveryTiming === 'after_pre_test' ? 'after_pre_test' : 'after_completion',
      sendPostTestCorrectionEmail: candidate.sendPostTestCorrectionEmail === true,
      postTestCorrectionDeliveryTiming:
        candidate.postTestCorrectionDeliveryTiming === 'after_post_test' ||
        candidate.correctionDeliveryTiming === 'after_post_test'
          ? 'after_post_test'
          : 'after_completion',
    };
  }

  function buildPreTestCorrectionMailBody({ program, session, checkIn, questionnaire, timing }) {
    const knowledgeQuestions = questionnaire.questions.filter(
      (question) =>
        (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
        question.evaluationMode === 'knowledge_check'
    );
    const headerLines = [
      `Bonjour ${normalizeString(checkIn.firstName) || 'à vous'},`,
      '',
      `Vous avez participé à la session "${normalizeString(program.title) || 'Formation'}"${
        session?.date ? ` du ${formatLongDateLabel(session.date)}` : ''
      }.`,
      timing === 'after_pre_test'
        ? 'Voici le corrigé synthétique de votre pré-test, avec les réponses attendues et un rappel pédagogique rapide.'
        : 'Voici le corrigé synthétique de votre pré-test, envoyé à l’issue de votre parcours Jour J, avec les réponses attendues et un rappel pédagogique rapide.',
      '',
    ];

    const questionLines = knowledgeQuestions.flatMap((question, index) => {
      const selectedValues =
        question.kind === 'multiple_choice'
          ? parseMultipleChoiceAnswer(checkIn.preTestAnswers?.[question.id])
          : [normalizeString(checkIn.preTestAnswers?.[question.id])].filter(Boolean);
      const selectedLabel =
        selectedValues.length > 0
          ? question.options
              .filter((option) => selectedValues.includes(option.value))
              .map((option) => option.label)
              .join(', ') || 'Réponse non reconnue'
          : 'Aucune réponse enregistrée';
      const correctValues = getKnowledgeCorrectValues(question);
      const correctLabel =
        correctValues.length > 0
          ? question.options
              .filter((option) => correctValues.includes(option.value))
              .map((option) => option.label)
              .join(', ') || 'Réponse attendue non définie'
          : 'Réponse attendue non définie';

      return [
        `${index + 1}. ${question.prompt}`,
        `Votre réponse : ${selectedLabel}`,
        `Réponse attendue : ${correctLabel}`,
        question.correctionExplanation ? `Pourquoi : ${question.correctionExplanation}` : '',
        '',
      ].filter(Boolean);
    });

    const footerLines = [
      'Merci pour votre participation à cette session.',
      'L’équipe SIMGHEF',
    ];

    return [...headerLines, ...questionLines, ...footerLines].join('\n');
  }

  function buildPostTestCorrectionMailBody({ program, session, checkIn, questionnaire, timing }) {
    const knowledgeQuestions = questionnaire.questions.filter(
      (question) =>
        (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
        question.evaluationMode === 'knowledge_check'
    );
    const headerLines = [
      `Bonjour ${normalizeString(checkIn.firstName) || 'à vous'},`,
      '',
      `Vous avez participé à la session "${normalizeString(program.title) || 'Formation'}"${
        session?.date ? ` du ${formatLongDateLabel(session.date)}` : ''
      }.`,
      timing === 'after_post_test'
        ? 'Voici le corrigé synthétique de votre post-test, avec les réponses attendues et un rappel pédagogique rapide.'
        : 'Voici le corrigé synthétique de votre post-test, envoyé à l’issue de votre parcours Jour J, avec les réponses attendues et un rappel pédagogique rapide.',
      '',
    ];

    const questionLines = knowledgeQuestions.flatMap((question, index) => {
      const selectedValues =
        question.kind === 'multiple_choice'
          ? parseMultipleChoiceAnswer(checkIn.postTestAnswers?.[question.id])
          : [normalizeString(checkIn.postTestAnswers?.[question.id])].filter(Boolean);
      const selectedLabel =
        selectedValues.length > 0
          ? question.options
              .filter((option) => selectedValues.includes(option.value))
              .map((option) => option.label)
              .join(', ') || 'Réponse non reconnue'
          : 'Aucune réponse enregistrée';
      const correctValues = getKnowledgeCorrectValues(question);
      const correctLabel =
        correctValues.length > 0
          ? question.options
              .filter((option) => correctValues.includes(option.value))
              .map((option) => option.label)
              .join(', ') || 'Réponse attendue non définie'
          : 'Réponse attendue non définie';

      return [
        `${index + 1}. ${question.prompt}`,
        `Votre réponse : ${selectedLabel}`,
        `Réponse attendue : ${correctLabel}`,
        question.correctionExplanation ? `Pourquoi : ${question.correctionExplanation}` : '',
        '',
      ].filter(Boolean);
    });

    const footerLines = [
      'Merci pour votre participation à cette session.',
      'L’équipe SIMGHEF',
    ];

    return [...headerLines, ...questionLines, ...footerLines].join('\n');
  }

  async function queuePreTestCorrectionMailIfNeeded(queryable, { program, checkIn, trigger }) {
    const settings = normalizeQuestionnaireMailSettings(program?.questionnaireMailSettings);
    if (settings.sendPreTestCorrectionEmail !== true) {
      return { queued: false, reason: 'disabled' };
    }

    const recipientEmail = normalizeLogin(checkIn?.email);
    if (!recipientEmail) {
      return { queued: false, reason: 'missing_email' };
    }

    if (normalizeString(checkIn?.preTestAnswers?.completed).toLowerCase() !== 'yes') {
      return { queued: false, reason: 'pre_test_incomplete' };
    }

    const isCompletionTrigger = trigger === 'after_completion';
    if (settings.preTestCorrectionDeliveryTiming === 'after_completion' && !isCompletionTrigger) {
      return { queued: false, reason: 'waiting_completion' };
    }

    const templates = await loadGlobalAdminTemplates(queryable);
    const questionnaire = filterQuestionnaireForDiscipline(
      resolveProgramPreTestQuestionnaire(program, templates),
      checkIn?.discipline === 'medical' ? 'medical' : checkIn?.discipline === 'paramedical' ? 'paramedical' : undefined
    );
    if (!questionnaire || !Array.isArray(questionnaire.questions)) {
      return { queued: false, reason: 'missing_questionnaire' };
    }

    const knowledgeQuestions = questionnaire.questions.filter(
      (question) =>
        (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
        question.evaluationMode === 'knowledge_check'
    );
    if (knowledgeQuestions.length === 0) {
      return { queued: false, reason: 'no_knowledge_questions' };
    }

    const existingMailResult = await queryable.query(
      `
        select id
        from outbound_mail_jobs
        where job_kind = 'pre_test_correction'
          and related_program_id = $1
          and related_session_id = $2
          and lower(recipient_email) = lower($3)
          and coalesce(metadata->>'checkInId', '') = $4
          and status in ('queued', 'sent')
        limit 1
      `,
      [program.id, checkIn.sessionId, recipientEmail, checkIn.id]
    );

    if (existingMailResult.rowCount > 0) {
      return { queued: false, reason: 'already_queued' };
    }

    const session =
      Array.isArray(program.sessions) && program.sessions.find((candidateSession) => candidateSession.id === checkIn.sessionId);
    const subject = `Corrigé pré-test - ${normalizeString(program.title) || 'Formation SIMGHEF'}`;
    const bodyText = buildPreTestCorrectionMailBody({
      program,
      session,
      checkIn,
      questionnaire,
      timing: settings.preTestCorrectionDeliveryTiming,
    });

    const queuedMail = await queueOutboundMailJob(queryable, {
      jobKind: 'pre_test_correction',
      recipientEmail,
      recipientName: `${normalizeString(checkIn.firstName)} ${normalizeString(checkIn.lastName)}`.trim() || undefined,
      subject,
      bodyText,
      relatedProgramId: program.id,
      relatedSessionId: checkIn.sessionId,
      status: 'queued',
      idempotencyKey: `pre_test_correction:${checkIn.id}:${recipientEmail}`,
      metadata: {
        checkInId: checkIn.id,
        questionnaireStage: 'pre_test',
        deliveryTiming: settings.preTestCorrectionDeliveryTiming,
      },
    });

    triggerOutboundMailProcessing?.();

    void appendActivityLog(queryable, {
      actorRole: 'system',
      actorLabel: 'Automatisation questionnaires',
      actionKey: 'pre_test_correction_mail_queued',
      targetType: 'check_in',
      targetId: checkIn.id,
      targetLabel: `${normalizeString(checkIn.firstName)} ${normalizeString(checkIn.lastName)}`.trim() || recipientEmail,
      details: {
        sessionId: checkIn.sessionId,
        mailJobId: queuedMail.id,
        deliveryTiming: settings.preTestCorrectionDeliveryTiming,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    return { queued: true, jobId: queuedMail.id };
  }

  async function queuePostTestCorrectionMailIfNeeded(queryable, { program, checkIn, trigger }) {
    const settings = normalizeQuestionnaireMailSettings(program?.questionnaireMailSettings);
    if (settings.sendPostTestCorrectionEmail !== true) {
      return { queued: false, reason: 'disabled' };
    }

    const recipientEmail = normalizeLogin(checkIn?.email);
    if (!recipientEmail) {
      return { queued: false, reason: 'missing_email' };
    }

    if (normalizeString(checkIn?.postTestAnswers?.completed).toLowerCase() !== 'yes') {
      return { queued: false, reason: 'post_test_incomplete' };
    }

    const isCompletionTrigger = trigger === 'after_completion';
    if (settings.postTestCorrectionDeliveryTiming === 'after_completion' && !isCompletionTrigger) {
      return { queued: false, reason: 'waiting_completion' };
    }

    const templates = await loadGlobalAdminTemplates(queryable);
    const questionnaire = filterQuestionnaireForDiscipline(
      resolveProgramPostTestQuestionnaire(program, templates),
      checkIn?.discipline === 'medical' ? 'medical' : checkIn?.discipline === 'paramedical' ? 'paramedical' : undefined
    );
    if (!questionnaire || !Array.isArray(questionnaire.questions)) {
      return { queued: false, reason: 'missing_questionnaire' };
    }

    const knowledgeQuestions = questionnaire.questions.filter(
      (question) =>
        (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
        question.evaluationMode === 'knowledge_check'
    );
    if (knowledgeQuestions.length === 0) {
      return { queued: false, reason: 'no_knowledge_questions' };
    }

    const existingMailResult = await queryable.query(
      `
        select id
        from outbound_mail_jobs
        where job_kind = 'post_test_correction'
          and related_program_id = $1
          and related_session_id = $2
          and lower(recipient_email) = lower($3)
          and coalesce(metadata->>'checkInId', '') = $4
          and status in ('queued', 'sent')
        limit 1
      `,
      [program.id, checkIn.sessionId, recipientEmail, checkIn.id]
    );

    if (existingMailResult.rowCount > 0) {
      return { queued: false, reason: 'already_queued' };
    }

    const session =
      Array.isArray(program.sessions) && program.sessions.find((candidateSession) => candidateSession.id === checkIn.sessionId);
    const subject = `Corrigé post-test - ${normalizeString(program.title) || 'Formation SIMGHEF'}`;
    const bodyText = buildPostTestCorrectionMailBody({
      program,
      session,
      checkIn,
      questionnaire,
      timing: settings.postTestCorrectionDeliveryTiming,
    });

    const queuedMail = await queueOutboundMailJob(queryable, {
      jobKind: 'post_test_correction',
      recipientEmail,
      recipientName: `${normalizeString(checkIn.firstName)} ${normalizeString(checkIn.lastName)}`.trim() || undefined,
      subject,
      bodyText,
      relatedProgramId: program.id,
      relatedSessionId: checkIn.sessionId,
      status: 'queued',
      idempotencyKey: `post_test_correction:${checkIn.id}:${recipientEmail}`,
      metadata: {
        checkInId: checkIn.id,
        questionnaireStage: 'post_test',
        deliveryTiming: settings.postTestCorrectionDeliveryTiming,
      },
    });

    triggerOutboundMailProcessing?.();

    void appendActivityLog(queryable, {
      actorRole: 'system',
      actorLabel: 'Automatisation questionnaires',
      actionKey: 'post_test_correction_mail_queued',
      targetType: 'check_in',
      targetId: checkIn.id,
      targetLabel: `${normalizeString(checkIn.firstName)} ${normalizeString(checkIn.lastName)}`.trim() || recipientEmail,
      details: {
        sessionId: checkIn.sessionId,
        mailJobId: queuedMail.id,
        deliveryTiming: settings.postTestCorrectionDeliveryTiming,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    return { queued: true, jobId: queuedMail.id };
  }

  return {
    generateProgramQuestionnaire,
    queuePreTestCorrectionMailIfNeeded,
    queuePostTestCorrectionMailIfNeeded,
  };
}
