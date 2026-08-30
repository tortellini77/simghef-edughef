function normalizeString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function truncateText(value, maxLength = 320) {
  const compact = normalizeString(value).replace(/\s+/g, ' ');
  if (!compact) {
    return '';
  }

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function ensureStringArray(value, maxItems = 8, maxLength = 180) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => truncateText(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

async function parseJsonResponse(response) {
  const bodyText = await response.text();
  if (!response.ok) {
    const error = new Error(`ai_http_${response.status}`);
    error.status = response.status;
    error.body = bodyText;
    throw error;
  }

  try {
    return JSON.parse(bodyText);
  } catch (error) {
    const parseError = new Error('ai_invalid_json');
    parseError.cause = error;
    parseError.body = bodyText;
    throw parseError;
  }
}

async function parseOpenAiStructuredOutput(response) {
  const payload = await parseJsonResponse(response);
  const outputText = Array.isArray(payload?.output)
    ? payload.output
        .flatMap((item) => (Array.isArray(item?.content) ? item.content : []))
        .find((contentItem) => typeof contentItem?.text === 'string')?.text
    : '';

  if (!outputText) {
    throw new Error('openai_empty_output');
  }

  return JSON.parse(outputText);
}

async function parseGeminiJsonOutput(response) {
  const payload = await parseJsonResponse(response);
  const text = payload?.candidates?.[0]?.content?.parts?.find((part) => typeof part?.text === 'string')?.text;
  if (!text) {
    throw new Error('gemini_empty_output');
  }

  return JSON.parse(text);
}

function normalizeComparableText(value) {
  return normalizeString(value)
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeFeedbackEntry(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const id = normalizeString(value.id);
  const excerpt = truncateText(value.excerpt, 500);
  if (!id || !excerpt) {
    return null;
  }

  return {
    id,
    checkInId: normalizeString(value.checkInId),
    programId: normalizeString(value.programId),
    programTitle: truncateText(value.programTitle, 160),
    sessionId: normalizeString(value.sessionId),
    sessionDate: normalizeString(value.sessionDate),
    respondentLabel: truncateText(value.respondentLabel, 120),
    respondentRole: truncateText(value.respondentRole, 120) || undefined,
    submittedAt: normalizeString(value.submittedAt),
    overallScore:
      typeof value.overallScore === 'number' && Number.isFinite(value.overallScore) ? value.overallScore : null,
    excerpt,
  };
}

function buildCandidateActionSchema() {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      summary: { type: 'string' },
      keyThemes: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 8,
      },
      actions: {
        type: 'array',
        maxItems: 10,
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            title: { type: 'string' },
            summary: { type: 'string' },
            rationale: { type: 'string' },
            status: { type: 'string', enum: ['not_feasible', 'in_progress', 'done'] },
            sourceExcerptIds: {
              type: 'array',
              items: { type: 'string' },
              maxItems: 8,
            },
            relatedProgramIds: {
              type: 'array',
              items: { type: 'string' },
              maxItems: 6,
            },
          },
          required: ['title', 'summary', 'rationale', 'status', 'sourceExcerptIds', 'relatedProgramIds'],
        },
      },
    },
    required: ['summary', 'keyThemes', 'actions'],
  };
}

function buildCandidateActionsSystemPrompt() {
  return "Tu es un responsable qualité Qualiopi pour un centre de simulation en santé. À partir de verbatim de satisfaction candidats, tu regroupes les suggestions d'amélioration en une petite liste d'actions concrètes, réalistes et pilotables. Tu n'inventes jamais de verbatim ni de contexte absent.";
}

function buildCandidateActionsUserPrompt(promptData) {
  return [
    "Travail demandé : compiler des suggestions d'amélioration issues des verbatim candidats de satisfaction.",
    'Consignes impératives :',
    "- répondre uniquement en JSON valide, sans markdown ni commentaire",
    "- regrouper les verbatim proches pour éviter les doublons",
    "- produire des actions courtes, concrètes et actionnables par l'organisme",
    "- utiliser le statut 'in_progress' par défaut, sauf si le verbatim décrit clairement une piste non réalisable ou déjà réalisée",
    "- pour chaque action, citer des sourceExcerptIds présents dans les données",
    "- ne jamais inventer d'identifiants de verbatim",
    "- s'appuyer prioritairement sur le champ improvement_suggestions",
    '',
    'Données analysées :',
    JSON.stringify(promptData, null, 2),
  ].join('\n');
}

function normalizeGeneratedAction(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return {
    title: truncateText(value.title, 140),
    summary: truncateText(value.summary, 320),
    rationale: truncateText(value.rationale, 320),
    status:
      value.status === 'done'
        ? 'done'
        : value.status === 'not_feasible'
          ? 'not_feasible'
          : 'in_progress',
    sourceExcerptIds: ensureStringArray(value.sourceExcerptIds, 8, 80),
    relatedProgramIds: ensureStringArray(value.relatedProgramIds, 6, 80),
  };
}

function normalizeGeneratedBundle(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return {
    summary: truncateText(value.summary, 520),
    keyThemes: ensureStringArray(value.keyThemes, 8, 120),
    actions: Array.isArray(value.actions)
      ? value.actions
          .map(normalizeGeneratedAction)
          .filter((item) => item && item.title && item.summary)
      : [],
  };
}

const FALLBACK_THEMES = [
  {
    key: 'pace',
    title: 'Ajuster le rythme et le séquençage de la journée',
    summary:
      'Revoir le tempo de la session, l’équilibre entre apports, scénarios et débriefing pour réduire la sensation de précipitation ou de longueur.',
    rationale: 'Plusieurs candidats évoquent implicitement ou explicitement le rythme, la densité ou la durée de la journée.',
    keywords: ['rythme', 'cadence', 'tempo', 'rapide', 'lent', 'dense', 'charge', 'duree', 'trop long', 'trop court'],
  },
  {
    key: 'scenarios',
    title: 'Recalibrer le volume ou la variété des scénarios',
    summary:
      'Arbitrer le nombre de scénarios et leur variété pour mieux couvrir les attentes des participants sur le temps disponible.',
    rationale: 'Les verbatim remontent souvent un besoin d’ajustement sur le nombre de cas, leur diversité ou leur profondeur.',
    keywords: ['scenario', 'cas', 'mises en situation', 'mise en situation', 'simulation', 'atelier'],
  },
  {
    key: 'debrief',
    title: 'Renforcer le temps de débriefing et d’explicitation',
    summary:
      'Sécuriser un temps de retour sur expérience plus lisible pour ancrer les apprentissages et faciliter le transfert.',
    rationale: 'Les demandes portant sur le débriefing ou sur des explications complémentaires doivent être traitées comme un axe pédagogique prioritaire.',
    keywords: ['debrief', 'debriefing', 'retour', 'explication', 'explications', 'feedback', 'analyse'],
  },
  {
    key: 'supports',
    title: 'Clarifier ou enrichir les supports remis aux candidats',
    summary:
      'Vérifier les supports, synthèses ou documents remis afin de prolonger l’apprentissage après la session.',
    rationale: 'Les verbatim mentionnent des attentes sur les supports, synthèses, fiches mémo ou documents de révision.',
    keywords: ['support', 'document', 'fiche', 'memo', 'mémo', 'pdf', 'slides', 'diaporama', 'contenu'],
  },
  {
    key: 'logistics',
    title: 'Corriger un point logistique ou organisationnel récurrent',
    summary:
      'Traiter les irritants liés à la salle, au matériel, aux pauses, aux horaires ou au déroulé opérationnel de la journée.',
    rationale: 'Les irritants logistiques reviennent souvent dans les suggestions libres et peuvent dégrader la perception globale de la formation.',
    keywords: ['salle', 'materiel', 'matériel', 'logistique', 'pause', 'horaire', 'horaires', 'accueil', 'organisation'],
  },
  {
    key: 'animation',
    title: 'Ajuster l’animation et l’interactivité perçues',
    summary:
      'Identifier ce qui peut améliorer l’engagement candidat pendant la journée : interactions, échanges, disponibilité ou posture d’animation.',
    rationale: 'Les remarques sur l’animation, les interactions ou la participation méritent un traitement explicite côté qualité.',
    keywords: ['animation', 'interactif', 'interaction', 'echanges', 'échanges', 'participation', 'animateur', 'formateur'],
  },
];

function buildFallbackBundle(promptData, reasonMessage = '') {
  const entries = Array.isArray(promptData?.entries)
    ? promptData.entries.map(normalizeFeedbackEntry).filter(Boolean)
    : [];
  const normalizedEntries = entries.map((entry) => ({
    ...entry,
    comparableExcerpt: normalizeComparableText(entry.excerpt),
  }));

  const themedMatches = FALLBACK_THEMES.map((theme) => ({
    theme,
    entries: normalizedEntries.filter((entry) =>
      theme.keywords.some((keyword) => entry.comparableExcerpt.includes(normalizeComparableText(keyword)))
    ),
  }))
    .filter((row) => row.entries.length > 0)
    .sort((left, right) => right.entries.length - left.entries.length)
    .slice(0, 6);

  const usedExcerptIds = new Set();
  const actions = themedMatches.map(({ theme, entries: matchedEntries }) => {
    matchedEntries.forEach((entry) => usedExcerptIds.add(entry.id));
    return {
      title: theme.title,
      summary: theme.summary,
      rationale: theme.rationale,
      status: 'in_progress',
      sourceExcerptIds: matchedEntries.slice(0, 5).map((entry) => entry.id),
      relatedProgramIds: Array.from(
        new Set(matchedEntries.map((entry) => entry.programId).filter(Boolean))
      ).slice(0, 5),
    };
  });

  if (actions.length === 0) {
    normalizedEntries.slice(0, 4).forEach((entry, index) => {
      actions.push({
        title: `Traiter un axe candidat remonté en satisfaction ${index + 1}`,
        summary: 'Formaliser une réponse opérationnelle à un verbatim candidat significatif et tracer la décision qualité associée.',
        rationale: 'En mode secours, chaque verbatim distinct peut être transformé en action simple à arbitrer.',
        status: 'in_progress',
        sourceExcerptIds: [entry.id],
        relatedProgramIds: entry.programId ? [entry.programId] : [],
      });
    });
  } else {
    normalizedEntries
      .filter((entry) => !usedExcerptIds.has(entry.id))
      .slice(0, Math.max(0, 4 - actions.length))
      .forEach((entry) => {
        actions.push({
          title: 'Analyser un verbatim complémentaire hors regroupement automatique',
          summary: 'Vérifier si ce retour candidat doit être intégré à une action existante ou traité à part.',
          rationale: 'Certaines suggestions isolées méritent un arbitrage humain même si elles ne rentrent pas dans un thème récurrent.',
          status: 'in_progress',
          sourceExcerptIds: [entry.id],
          relatedProgramIds: entry.programId ? [entry.programId] : [],
        });
      });
  }

  const keyThemes = themedMatches.map(({ theme, entries: matchedEntries }) => `${theme.title} (${matchedEntries.length})`);
  const summaryParts = [
    `${actions.length} action(s) de suivi proposées à partir de ${entries.length} verbatim(s) candidat.`,
    keyThemes.length > 0 ? `Thèmes principaux : ${keyThemes.join(', ')}.` : 'Aucun thème récurrent clairement détecté automatiquement.',
  ];
  if (reasonMessage) {
    summaryParts.push(reasonMessage);
  }

  return {
    summary: summaryParts.join(' '),
    keyThemes,
    actions,
  };
}

async function callOpenAiCandidateActions(promptData) {
  const apiKey = normalizeString(process.env.OPENAI_API_KEY);
  if (!apiKey) {
    return null;
  }

  const model =
    normalizeString(process.env.OPENAI_QUALIOPI_MODEL) ||
    normalizeString(process.env.OPENAI_QUESTIONNAIRE_MODEL) ||
    'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: buildCandidateActionsSystemPrompt() },
        { role: 'user', content: buildCandidateActionsUserPrompt(promptData) },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'candidate_improvement_actions',
          strict: true,
          schema: buildCandidateActionSchema(),
        },
      },
    }),
  });

  return {
    model,
    output: await parseOpenAiStructuredOutput(response),
  };
}

async function callGeminiCandidateActions(promptData) {
  const apiKey = normalizeString(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    return null;
  }

  const model =
    normalizeString(process.env.GEMINI_QUALIOPI_MODEL) ||
    normalizeString(process.env.GEMINI_QUESTIONNAIRE_MODEL) ||
    'gemini-2.5-flash-lite';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildCandidateActionsSystemPrompt() }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: buildCandidateActionsUserPrompt(promptData) }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    }
  );

  return {
    model,
    output: await parseGeminiJsonOutput(response),
  };
}

function resolveProviderOrder() {
  const provider = normalizeString(process.env.QUALIOPI_AI_PROVIDER || process.env.QUESTIONNAIRE_AI_PROVIDER).toLowerCase();
  if (provider === 'openai') {
    return ['openai', 'gemini'];
  }

  if (provider === 'gemini') {
    return ['gemini', 'openai'];
  }

  return ['gemini', 'openai'];
}

export function createCandidateImprovementActionsService() {
  return {
    async generateActions(input) {
      const promptData = input?.promptData && typeof input.promptData === 'object' ? input.promptData : {};
      const entries = Array.isArray(promptData.entries)
        ? promptData.entries.map(normalizeFeedbackEntry).filter(Boolean)
        : [];

      if (entries.length === 0) {
        return {
          generator: 'fallback',
          model: null,
          message: "Aucun verbatim candidat exploitable n'a été transmis pour l'analyse.",
          ...buildFallbackBundle(promptData, "Aucun verbatim candidat exploitable n'a été transmis pour l'analyse."),
        };
      }

      for (const provider of resolveProviderOrder()) {
        try {
          const generated =
            provider === 'openai'
              ? await callOpenAiCandidateActions(promptData)
              : await callGeminiCandidateActions(promptData);

          if (!generated?.output) {
            continue;
          }

          const normalized = normalizeGeneratedBundle(generated.output);
          if (!normalized) {
            continue;
          }

          return {
            generator: provider,
            model: generated.model,
            message:
              provider === 'gemini'
                ? 'Suggestions candidats générées avec Gemini.'
                : 'Suggestions candidats générées avec OpenAI.',
            ...normalized,
          };
        } catch (error) {
          console.error('candidate_improvement_actions_generation_error', provider, error);
        }
      }

      return {
        generator: 'fallback',
        model: null,
        message: "L'analyse IA distante des suggestions candidats n'a pas pu aboutir. Une compilation locale a été préparée.",
        ...buildFallbackBundle(
          promptData,
          "L'analyse IA distante des suggestions candidats n'a pas pu aboutir. Une compilation locale a été préparée."
        ),
      };
    },
  };
}
