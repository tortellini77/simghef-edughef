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

function ensureStringArray(value, maxItems = 8, maxLength = 260) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => truncateText(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function buildFallbackNarrative(input, reasonMessage) {
  const sections = Array.isArray(input.promptData?.sections)
    ? input.promptData.sections
        .filter((section) => typeof section?.id === 'string')
        .map((section) => ({
          id: section.id,
          title:
            normalizeString(section.title) ||
            (section.id === 'global'
              ? 'Vue globale'
              : section.id === 'overview'
                ? "Vue d'ensemble"
                : section.id),
          summary:
            normalizeString(section.existingSummary) ||
            normalizeString(section.summary) ||
            "L'analyse IA n'a pas pu être enrichie sur cette section.",
          keyFindings: [],
          textInsights: reasonMessage ? [reasonMessage] : [],
          suggestions: [],
        }))
    : [];

  return {
    title:
      input.kind === 'qualiopi_suggestions'
        ? 'Analyse IA des pistes Qualiopi'
        : 'Analyse IA des évaluations Qualiopi',
    subtitle:
      input.kind === 'qualiopi_suggestions'
        ? 'Mode secours sans enrichissement IA distant'
        : 'Mode secours sans enrichissement IA distant',
    summary:
      reasonMessage ||
      "L'analyse détaillée n'a pas pu être produite par le moteur IA. Le rapport local reste disponible.",
    keyFindings: reasonMessage ? [reasonMessage] : [],
    recommendations: [
      "Vérifier la configuration de l'IA distante si vous souhaitez une synthèse narrative enrichie.",
      'Conserver le rapport local comme base de lecture et de pilotage.',
    ],
    sections,
  };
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

function getSectionIds(promptData) {
  return Array.isArray(promptData?.sections)
    ? promptData.sections
        .map((section) => normalizeString(section?.id))
        .filter(Boolean)
    : [];
}

function getResultsSchema(sectionIds) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      summary: { type: 'string' },
      keyFindings: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 8,
      },
      recommendations: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 8,
      },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', enum: sectionIds },
            title: { type: 'string' },
            summary: { type: 'string' },
            keyFindings: {
              type: 'array',
              items: { type: 'string' },
              maxItems: 6,
            },
            textInsights: {
              type: 'array',
              items: { type: 'string' },
              maxItems: 8,
            },
          },
          required: ['id', 'title', 'summary', 'keyFindings', 'textInsights'],
        },
      },
    },
    required: ['title', 'subtitle', 'summary', 'keyFindings', 'recommendations', 'sections'],
  };
}

function getSuggestionsSchema(sectionIds) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      summary: { type: 'string' },
      keyFindings: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 8,
      },
      recommendations: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 8,
      },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', enum: sectionIds },
            title: { type: 'string' },
            summary: { type: 'string' },
            keyFindings: {
              type: 'array',
              items: { type: 'string' },
              maxItems: 6,
            },
            textInsights: {
              type: 'array',
              items: { type: 'string' },
              maxItems: 8,
            },
            suggestions: {
              type: 'array',
              maxItems: 18,
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  criterionId: { type: 'string' },
                  indicatorId: { type: 'string' },
                  title: { type: 'string' },
                  expectedEvidence: { type: 'string' },
                  owner: { type: 'string' },
                  dueDate: { type: 'string' },
                  reminderNote: { type: 'string' },
                  relatedProgramId: { type: 'string' },
                  relatedDocumentTitle: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium'] },
                  rationale: { type: 'string' },
                  sourceLabels: {
                    type: 'array',
                    items: { type: 'string' },
                    maxItems: 8,
                  },
                },
                required: [
                  'criterionId',
                  'indicatorId',
                  'title',
                  'expectedEvidence',
                  'owner',
                  'dueDate',
                  'reminderNote',
                  'confidence',
                  'rationale',
                  'sourceLabels',
                ],
              },
            },
          },
          required: ['id', 'title', 'summary', 'keyFindings', 'textInsights', 'suggestions'],
        },
      },
    },
    required: ['title', 'subtitle', 'summary', 'keyFindings', 'recommendations', 'sections'],
  };
}

function buildSystemPrompt(kind) {
  if (kind === 'qualiopi_suggestions') {
    return "Tu es un consultant qualité Qualiopi spécialisé dans la formation en santé. Tu analyses les données fournies pour proposer des pistes de justificatifs réalistes, auditables et directement exploitables par un centre de simulation. Tu n'inventes jamais de documents absents ; tu proposes seulement des preuves plausibles à partir des éléments effectivement décrits.";
  }

  return "Tu es un analyste qualité et pédagogique pour un centre de simulation en santé. Tu analyses des résultats de questionnaires (pré-test, post-test, CNT, satisfaction, J+90) et tu rédiges en français une synthèse claire, exploitable pour le pilotage qualité, les bilans annuels et les preuves Qualiopi.";
}

function buildUserPrompt(kind, promptData) {
  const serializedData = JSON.stringify(promptData, null, 2);

  if (kind === 'qualiopi_suggestions') {
    return [
      "Travail demandé : analyser les éléments déjà présents dans l'application pour proposer des pistes de justificatifs Qualiopi supplémentaires.",
      'Consignes impératives :',
      "- répondre uniquement en JSON valide, sans markdown ni commentaire",
      '- conserver strictement les identifiants de section fournis',
      "- rester prudent : proposer des pièces ou preuves plausibles, jamais des documents inexistants avec un ton affirmatif",
      "- pour chaque proposition, cibler un critère et un indicateur existants",
      "- proposer des titres courts, un justificatif attendu concret, un rappel utile, une justification claire, et quelques sources détectées",
      "- éviter les doublons trop proches des suggestions automatiques déjà présentes",
      "- si les données sont insuffisantes sur un critère, le signaler dans le résumé de section plutôt que d'inventer",
      '',
      'Données analysées :',
      serializedData,
    ].join('\n');
  }

  return [
    "Travail demandé : analyser les résultats consolidés d'évaluations pédagogiques pour produire une synthèse de pilotage.",
    'Consignes impératives :',
    "- répondre uniquement en JSON valide, sans markdown ni commentaire",
    '- conserver strictement les identifiants de section fournis',
    "- produire une synthèse utile pour l'impression et l'archivage qualité",
    "- relever les points forts, les écarts, les signaux de transfert et les tendances de satisfaction",
    "- exploiter aussi les extraits textuels pour proposer des synthèses de verbatim quand ils existent",
    "- rester factuel : ne pas inventer de chiffres absents des données",
    '',
    'Données analysées :',
    serializedData,
  ].join('\n');
}

function normalizeSuggestion(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return {
    criterionId: normalizeString(value.criterionId),
    indicatorId: normalizeString(value.indicatorId),
    title: truncateText(value.title, 140),
    expectedEvidence: truncateText(value.expectedEvidence, 420),
    owner: truncateText(value.owner, 120),
    dueDate: normalizeString(value.dueDate),
    reminderNote: truncateText(value.reminderNote, 260),
    relatedProgramId: normalizeString(value.relatedProgramId) || undefined,
    relatedDocumentTitle: truncateText(value.relatedDocumentTitle, 160) || undefined,
    confidence: value.confidence === 'high' ? 'high' : 'medium',
    rationale: truncateText(value.rationale, 320),
    sourceLabels: ensureStringArray(value.sourceLabels, 8, 120),
  };
}

function normalizeSections(rawSections, kind) {
  if (!Array.isArray(rawSections)) {
    return [];
  }

  return rawSections
    .map((section) => {
      if (!section || typeof section !== 'object') {
        return null;
      }

      return {
        id: normalizeString(section.id),
        title: truncateText(section.title, 120),
        summary: truncateText(section.summary, 420),
        keyFindings: ensureStringArray(section.keyFindings, 6, 220),
        textInsights: ensureStringArray(section.textInsights, 8, 280),
        suggestions:
          kind === 'qualiopi_suggestions' && Array.isArray(section.suggestions)
            ? section.suggestions
                .map(normalizeSuggestion)
                .filter((item) => item && item.criterionId && item.indicatorId && item.title && item.expectedEvidence)
            : [],
      };
    })
    .filter((section) => section && section.id);
}

function normalizeNarrativeReport(kind, rawReport) {
  if (!rawReport || typeof rawReport !== 'object') {
    return null;
  }

  return {
    title: truncateText(rawReport.title, 120),
    subtitle: truncateText(rawReport.subtitle, 180),
    summary: truncateText(rawReport.summary, 520),
    keyFindings: ensureStringArray(rawReport.keyFindings, 8, 220),
    recommendations: ensureStringArray(rawReport.recommendations, 8, 220),
    sections: normalizeSections(rawReport.sections, kind),
  };
}

async function callOpenAiReport({ kind, promptData }) {
  const apiKey = normalizeString(process.env.OPENAI_API_KEY);
  if (!apiKey) {
    return null;
  }

  const model = normalizeString(process.env.OPENAI_QUALIOPI_MODEL) || normalizeString(process.env.OPENAI_QUESTIONNAIRE_MODEL) || 'gpt-4o-mini';
  const schema = kind === 'qualiopi_suggestions' ? getSuggestionsSchema(getSectionIds(promptData)) : getResultsSchema(getSectionIds(promptData));
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: buildSystemPrompt(kind) },
        { role: 'user', content: buildUserPrompt(kind, promptData) },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: kind,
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

async function callGeminiReport({ kind, promptData }) {
  const apiKey = normalizeString(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    return null;
  }

  const model = normalizeString(process.env.GEMINI_QUALIOPI_MODEL) || normalizeString(process.env.GEMINI_QUESTIONNAIRE_MODEL) || 'gemini-2.5-flash-lite';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt(kind) }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: buildUserPrompt(kind, promptData) }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.25,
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

export function createAiInsightsService() {
  return {
    async generateInsights(input) {
      const sectionIds = getSectionIds(input.promptData);
      if (sectionIds.length === 0) {
        return {
          generator: 'fallback',
          model: null,
          message: "Aucune section analysable n'a été fournie à l'agent IA.",
          report: buildFallbackNarrative(input, "Aucune section analysable n'a été fournie à l'agent IA."),
        };
      }

      for (const provider of resolveProviderOrder()) {
        try {
          const generated =
            provider === 'openai'
              ? await callOpenAiReport(input)
              : await callGeminiReport(input);

          if (!generated?.output) {
            continue;
          }

          const normalized = normalizeNarrativeReport(input.kind, generated.output);
          if (!normalized) {
            continue;
          }

          return {
            generator: provider,
            model: generated.model,
            message:
              provider === 'gemini'
                ? 'Analyse IA générée avec Gemini.'
                : 'Analyse IA générée avec OpenAI.',
            report: normalized,
          };
        } catch (error) {
          console.error('ai_insights_generation_error', provider, error);
        }
      }

      return {
        generator: 'fallback',
        model: null,
        message: "L'analyse IA distante n'a pas pu aboutir. Le rapport local de secours reste disponible.",
        report: buildFallbackNarrative(
          input,
          "L'analyse IA distante n'a pas pu aboutir. Le rapport local de secours reste disponible."
        ),
      };
    },
  };
}
