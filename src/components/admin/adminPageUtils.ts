import { addDays, format, isValid, parseISO, subDays, subMonths } from 'date-fns';
import { fr } from 'date-fns/locale';
import { defaultCheckInNonTechnicalCompetencies } from '../../data/formations';
import {
  DEFAULT_FLYER_HEADER,
  parseFlyerCanvasContent,
} from '../../lib/flyerCanvas';
import { escapeHtml, renderTemplateBlocksToHtml } from '../../lib/printDocuments';
import { getSiteVariantConfig, normalizeCatalogSiteVariant } from '../../lib/siteVariant';
import {
  ActivityLog,
  AdminTemplates,
  CheckInNonTechnicalCompetency,
  CheckInJourneyFixedStep,
  CheckInRecord,
  DocumentCategory,
  DocumentDeliveryTiming,
  DocumentFamily,
  DocumentLifecycleStage,
  DocumentOutputAction,
  DocumentSourceKind,
  DocumentSubcategory,
  DocumentTemplate,
  DOCUMENT_DELIVERY_LABELS,
  DOCUMENT_FAMILY_LABELS,
  DOCUMENT_OUTPUT_ACTION_LABELS,
  DOCUMENT_STAGE_LABELS,
  DOCUMENT_SUBCATEGORY_LABELS,
  MailJobRecord,
  ProgramDocumentAssignment,
  ProgramQuestionnaireConfigStage,
  ProgramQuestionnaireOverrides,
  QUALIOPI_EVIDENCE_STATUS_LABELS,
  QualiopiEvidenceStatus,
  QualiopiEvidenceSuggestion,
  QualiopiSuggestionPriority,
  QuestionnaireStage,
  RegistrationRecord,
  TrainingProgram,
  TrainingDetailSectionKey,
  DEFAULT_TRAINING_DETAIL_SECTION_ORDER,
  TrainingProgramJourneyStep,
  TrainingSession,
  TrainerAttendanceRecord,
  VisitorCategory,
  VisitorProfile,
} from '../../types';
import { countActiveRegistrationParticipants, getActiveRegistrationParticipants } from '../../lib/registrationParticipants';
import {
  DocumentFormState,
  ProgramFormState,
  RegisteredPeopleSortKey,
  RegisteredPersonRow,
  SessionFormState,
} from './adminTypes';

export const DOCUMENT_FAMILY_OPTIONS: Array<{ value: DocumentFamily; label: string }> = [
  { value: 'pedagogical', label: DOCUMENT_FAMILY_LABELS.pedagogical },
  { value: 'administrative', label: DOCUMENT_FAMILY_LABELS.administrative },
];

export function normalizeDetailSectionOrder(value: readonly TrainingDetailSectionKey[] | undefined): TrainingDetailSectionKey[] {
  const selected = new Set(value ?? []);
  return [
    ...DEFAULT_TRAINING_DETAIL_SECTION_ORDER.filter((key) => selected.has(key)),
    ...DEFAULT_TRAINING_DETAIL_SECTION_ORDER.filter((key) => !selected.has(key)),
  ];
}

export const DOCUMENT_SUBCATEGORY_OPTIONS: Record<
  DocumentFamily,
  Array<{ value: DocumentSubcategory; label: string }>
> = {
  pedagogical: [
    { value: 'teaching_booklet', label: DOCUMENT_SUBCATEGORY_LABELS.teaching_booklet },
    { value: 'take_home_messages', label: DOCUMENT_SUBCATEGORY_LABELS.take_home_messages },
    {
      value: 'additional_pedagogical_support',
      label: DOCUMENT_SUBCATEGORY_LABELS.additional_pedagogical_support,
    },
    { value: 'pre_test', label: DOCUMENT_SUBCATEGORY_LABELS.pre_test },
    { value: 'post_test', label: DOCUMENT_SUBCATEGORY_LABELS.post_test },
    { value: 'satisfaction', label: DOCUMENT_SUBCATEGORY_LABELS.satisfaction },
    { value: 'remote_evaluation', label: DOCUMENT_SUBCATEGORY_LABELS.remote_evaluation },
  ],
  administrative: [
    { value: 'participant_convocation', label: DOCUMENT_SUBCATEGORY_LABELS.participant_convocation },
    { value: 'flyer', label: DOCUMENT_SUBCATEGORY_LABELS.flyer },
    { value: 'certificates', label: DOCUMENT_SUBCATEGORY_LABELS.certificates },
    { value: 'day_of_candidate_forms', label: DOCUMENT_SUBCATEGORY_LABELS.day_of_candidate_forms },
    {
      value: 'additional_administrative_support',
      label: DOCUMENT_SUBCATEGORY_LABELS.additional_administrative_support,
    },
  ],
};

export const DEFAULT_CHECK_IN_JOURNEY_FIXED_STEPS: CheckInJourneyFixedStep[] = [
  'emargement',
  'fiap-debut',
  'pre-test',
  'post-test',
  'fiap-fin',
  'competences-non-tech',
  'satisfaction',
];

export const QUESTIONNAIRE_DOCUMENT_SUBCATEGORIES: DocumentSubcategory[] = [
  'pre_test',
  'post_test',
  'satisfaction',
  'remote_evaluation',
];

export const DELIVERY_TIMING_ORDER: DocumentDeliveryTiming[] = [
  'on_registration',
  'one_month_before',
  'j_minus_15',
  'j_minus_7',
  'j_minus_3',
  'j_plus_30',
  'j_plus_90',
];

export const DOCUMENT_STAGE_ORDER: DocumentLifecycleStage[] = [
  'before_training',
  'day_of_training',
  'after_training',
];

const PROGRAM_QUESTIONNAIRE_CONFIG_STAGES: ProgramQuestionnaireConfigStage[] = [
  'pre_test',
  'post_test',
  'follow_up',
];

export const VISITOR_CATEGORY_ORDER: VisitorCategory[] = [
  'ghef_medical',
  'ghef_paramedical',
  'external_medical',
  'external_paramedical',
];

export const DOCUMENT_SOURCE_KIND_OPTIONS: Array<{ value: DocumentSourceKind; label: string }> = [
  { value: 'static_pdf', label: 'Document ou visuel statique' },
  { value: 'fillable_pdf', label: 'PDF avec champs de fusion' },
  { value: 'tablet_candidate_pdf', label: 'Formulaire candidat du parcours formation' },
];

export const DOCUMENT_OUTPUT_ACTION_OPTIONS: Array<{ value: DocumentOutputAction; label: string }> = [
  { value: 'generate_pdf', label: DOCUMENT_OUTPUT_ACTION_LABELS.generate_pdf },
  { value: 'export_pdf', label: DOCUMENT_OUTPUT_ACTION_LABELS.export_pdf },
  { value: 'send_email', label: DOCUMENT_OUTPUT_ACTION_LABELS.send_email },
  { value: 'archive', label: DOCUMENT_OUTPUT_ACTION_LABELS.archive },
];

export const QUALIOPI_STATUS_OPTIONS: Array<{ value: QualiopiEvidenceStatus; label: string }> = [
  { value: 'missing', label: QUALIOPI_EVIDENCE_STATUS_LABELS.missing },
  { value: 'in_progress', label: QUALIOPI_EVIDENCE_STATUS_LABELS.in_progress },
  { value: 'ready', label: QUALIOPI_EVIDENCE_STATUS_LABELS.ready },
  { value: 'to_review', label: QUALIOPI_EVIDENCE_STATUS_LABELS.to_review },
];

export const QUALIOPI_SUGGESTION_CONFIDENCE_LABELS: Record<
  QualiopiEvidenceSuggestion['confidence'],
  string
> = {
  high: 'Base solide',
  medium: 'A consolider',
};

export const QUALIOPI_ACTION_PRIORITY_LABELS: Record<QualiopiSuggestionPriority, string> = {
  critical: 'Priorité critique',
  high: 'Priorite haute',
  medium: 'Priorité de fond',
  low: 'Priorité basse',
};

export const DOCUMENT_UPLOAD_MAX_SIZE = 8_000_000;
export const PROGRAM_IMAGE_UPLOAD_MAX_SIZE = 1_500_000;

export const TEMPLATE_TOKENS = [
  '{{formation_title}}',
  '{{session_date}}',
  '{{session_site}}',
  '{{session_room}}',
  '{{session_start}}',
  '{{session_end}}',
  '{{today_date}}',
  '{{signature_date}}',
  '{{signature_place}}',
  '{{certificate_date}}',
  '{{certificate_reference}}',
  '{{signatory_name}}',
  '{{signatory_title}}',
  '{{candidate_first_name}}',
  '{{candidate_last_name}}',
  '{{candidate_full_name}}',
  '{{candidate_email}}',
  '{{candidate_role}}',
  '{{candidate_site}}',
  '{{candidate_service}}',
  '{{image_consent_label}}',
  '{{image_consent_sentence}}',
  '{{signature_status}}',
  '{{participant_signature}}',
  '{{center_signature}}',
  '{{center_stamp}}',
  '{{attendance_rows}}',
];

export function isLegacyFiapSubcategory(subcategory: DocumentSubcategory) {
  return subcategory === 'fiap_start' || subcategory === 'fiap_end';
}

export function createDraftId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultCheckInJourneySteps(): TrainingProgramJourneyStep[] {
  return DEFAULT_CHECK_IN_JOURNEY_FIXED_STEPS.map((step) => ({
    id: `fixed-${step}`,
    kind: 'fixed',
    fixedStep: step,
  }));
}

export function createPlanningSessionKey(programId: string, sessionId: string) {
  return `${programId}::${sessionId}`;
}

export function getDefaultDocumentSubcategory(family: DocumentFamily): DocumentSubcategory {
  return DOCUMENT_SUBCATEGORY_OPTIONS[family][0].value;
}

export function isQuestionnaireDocumentSubcategory(subcategory: DocumentSubcategory) {
  return QUESTIONNAIRE_DOCUMENT_SUBCATEGORIES.includes(subcategory);
}

export function doesDocumentSubcategoryRequireLink(subcategory: DocumentSubcategory) {
  void subcategory;
  return false;
}

export function getDefaultQuestionnaireStage(subcategory: DocumentSubcategory): QuestionnaireStage | '' {
  if (subcategory === 'pre_test') {
    return 'pre_test';
  }

  if (subcategory === 'post_test') {
    return 'post_test';
  }

  if (subcategory === 'satisfaction') {
    return 'satisfaction';
  }

  if (subcategory === 'remote_evaluation') {
    return 'follow_up';
  }

  return '';
}

export function getDefaultUsageStagesForSubcategory(
  subcategory: DocumentSubcategory
): DocumentLifecycleStage[] {
  if (subcategory === 'remote_evaluation') {
    return ['after_training'];
  }

  if (
    subcategory === 'fiap_start' ||
    subcategory === 'fiap_end' ||
    subcategory === 'additional_pedagogical_support' ||
    subcategory === 'additional_administrative_support' ||
    subcategory === 'certificates' ||
    subcategory === 'day_of_candidate_forms' ||
    subcategory === 'post_test' ||
    subcategory === 'satisfaction'
  ) {
    return ['day_of_training'];
  }

  if (subcategory === 'flyer') {
    return ['before_training'];
  }

  return ['before_training'];
}

export function getSourceFileKindLabel(kind: DocumentSourceKind) {
  switch (kind) {
    case 'static_pdf':
      return 'Document ou visuel statique';
    case 'fillable_pdf':
      return 'PDF avec champs de fusion';
    case 'tablet_candidate_pdf':
      return 'Formulaire candidat du parcours formation';
    default:
      return 'Document source';
  }
}

export function isFiapDocumentTemplate(
  document: Pick<DocumentTemplate, 'title' | 'description' | 'content'>
) {
  if ('subcategory' in document && (document as DocumentTemplate).subcategory) {
    const subcategory = (document as DocumentTemplate).subcategory;
    if (isLegacyFiapSubcategory(subcategory)) {
      return true;
    }
  }

  return /fiap|fiche individuelle d['’]aide a la progression|fiche individuelle d['’]aide à la progression|fiche de progression|progression/i.test(
    `${document.title} ${document.description} ${document.content}`
  );
}

export function canConfigureAdditionalCheckInStep(
  document: DocumentTemplate,
  assignment: Pick<ProgramDocumentAssignment, 'stage' | 'displayOnTablet'>
) {
  if (assignment.stage !== 'day_of_training' || assignment.displayOnTablet !== true) {
    return false;
  }

  if (document.questionnaireStage || isFiapDocumentTemplate(document)) {
    return false;
  }

  return document.systemKind !== 'attendance_certificate' && document.systemKind !== 'attendance_sheet';
}

export function formatFileSize(size: number | undefined) {
  if (!size) {
    return '';
  }

  if (size < 1_000_000) {
    return `${Math.round(size / 1_000)} Ko`;
  }

  return `${(size / 1_000_000).toFixed(1)} Mo`;
}

export function orderUsageStages(stages: DocumentLifecycleStage[]) {
  return DOCUMENT_STAGE_ORDER.filter((stage) => stages.includes(stage));
}

export function orderOutputActions(actions: DocumentOutputAction[]) {
  return DOCUMENT_OUTPUT_ACTION_OPTIONS.map((option) => option.value).filter((action) =>
    actions.includes(action)
  );
}

export function getTechnicalDocumentFields(
  form: DocumentFormState,
  previousDocument?: DocumentTemplate
): {
  category: DocumentCategory;
  externalUrl?: string;
  questionnaireStage?: QuestionnaireStage;
  systemKind?: DocumentTemplate['systemKind'];
} {
  const trimmedExternalUrl = form.externalUrl.trim();

  if (form.subcategory === 'pre_test') {
    return {
      category: 'questionnaire_link',
      externalUrl: trimmedExternalUrl,
      questionnaireStage: 'pre_test',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'post_test') {
    return {
      category: 'questionnaire_link',
      externalUrl: trimmedExternalUrl,
      questionnaireStage: 'post_test',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'satisfaction') {
    return {
      category: 'questionnaire_link',
      externalUrl: trimmedExternalUrl,
      questionnaireStage: 'satisfaction',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'remote_evaluation') {
    return trimmedExternalUrl
      ? {
          category: 'questionnaire_link',
          externalUrl: trimmedExternalUrl,
          questionnaireStage: 'follow_up',
          systemKind: previousDocument?.systemKind,
        }
      : {
          category: 'remote_evaluation',
          systemKind: previousDocument?.systemKind,
        };
  }

  if (form.subcategory === 'participant_convocation') {
    return {
      category: 'participant_information',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'flyer') {
    return {
      category: 'participant_information',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'certificates') {
    return {
      category:
        previousDocument?.category === 'image_rights' || previousDocument?.systemKind
          ? previousDocument.category
          : 'participant_information',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'day_of_candidate_forms') {
    return {
      category: 'participant_information',
      systemKind: previousDocument?.systemKind,
    };
  }

  if (form.subcategory === 'additional_administrative_support') {
    return {
      category: 'participant_information',
      systemKind: previousDocument?.systemKind,
    };
  }

  return {
    category: 'pedagogical_support',
    systemKind: previousDocument?.systemKind,
  };
}

export function createInitialSessionForm(): SessionFormState {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';

  return {
    id: createDraftId('session'),
    date: '',
    startTime: isSoireesSite ? '19:00' : '09:00',
    endTime: isSoireesSite ? '21:30' : '17:00',
    site: isSoireesSite ? 'EduGHEF · Grand Hôpital de l’Est Francilien' : 'Centre de simulation SIMGHEF',
    room: '',
    mealIncluded: null,
    capacityMode: isSoireesSite ? 'by_profile' : 'standard_13_split',
    ghefMedicalTotal: isSoireesSite ? '18' : '4',
    ghefMedicalAvailable: isSoireesSite ? '18' : '4',
    ghefParamedicalTotal: isSoireesSite ? '18' : '9',
    ghefParamedicalAvailable: isSoireesSite ? '18' : '9',
    externalMedicalTotal: isSoireesSite ? '6' : '4',
    externalMedicalAvailable: isSoireesSite ? '6' : '4',
    externalParamedicalTotal: isSoireesSite ? '6' : '9',
    externalParamedicalAvailable: isSoireesSite ? '6' : '9',
    trainerIds: [],
  };
}

export function createInitialProgramForm(): ProgramFormState {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';

  return {
    id: null,
    siteVariant: isSoireesSite ? 'conferences' : 'simghef',
    title: '',
    isActive: true,
    shortDescription: isSoireesSite
      ? "Conférence destinée aux praticiens, articulée autour d'une problématique métier concrète et pensée pour contribuer à la certification périodique."
      : '',
    heroImageUrl: '',
    reference: '',
    duration: isSoireesSite ? '2h30' : '1 jour',
    price: 'À préciser',
    inSituPricing: 'À préciser',
    location: isSoireesSite ? 'EduGHEF · Grand Hôpital de l’Est Francilien' : 'SIMGHEF (IFSI), 77700 Magny-le-Hongre',
    contactPhone: isSoireesSite ? '0164184980' : '0164184980',
    contactEmail: isSoireesSite ? 'edughef@ghef.fr' : 'simghef@ghef.fr',
    participantMin: isSoireesSite ? '15' : '6',
    participantMax: isSoireesSite ? '48' : '13',
    registrationDeadline: isSoireesSite ? 'Clôture 72 heures avant la conférence' : 'Maximum 8 jours avant la date de formation',
    registrationInstructions: isSoireesSite
      ? "Inscription individuelle en ligne depuis le site EduGHEF Conférences.\nValidation par l'équipe organisatrice selon les places disponibles.\nConfirmation et rappel envoyés automatiquement avant la conférence."
      : 'Paramédicaux et non soignants : auprès du service de la formation continue et de l’encadrement.\nMédicaux : auprès des affaires médicales et du chef de pôle.',
    trainers: isSoireesSite ? 'Intervenant référent à préciser\nDiscutant / modérateur à préciser' : 'Equipe de formateurs SIMGHEF',
    pedagogicalManagers: isSoireesSite ? 'Coordination EduGHEF\nRéférent médical à préciser' : 'Dr Ly Van Phach VONG\nDamien GOUILLON',
    accessibility:
      isSoireesSite
        ? "Accueil accessible selon les besoins identifiés ; signaler en amont toute situation nécessitant un aménagement d'accès ou de participation."
        : 'Nos locaux sont accessibles aux personnes à mobilité réduite ; contactez le référent handicap pour une analyse de vos besoins.',
    handicapContact: isSoireesSite
      ? 'Contact accessibilité EduGHEF · 01 64 18 49 80 · edughef@ghef.fr'
      : 'Contact accessibilité SIMGHEF · 01 64 18 49 80 · simghef@ghef.fr',
    qualiopiScope: 'continuous_training',
    category: isSoireesSite ? 'regulatory' : 'crisis',
    subcategories: [],
    publicTarget: isSoireesSite
      ? "Praticiens médicaux\nProfessionnels paramédicaux\nCadres et référents métier concernés par la thématique"
      : '',
    objectives: isSoireesSite
      ? "Actualiser les connaissances sur la thématique retenue\nIdentifier des repères transférables à la pratique\nContribuer à la certification périodique par une conférence ciblée"
      : '',
    content: isSoireesSite
      ? "Ouverture et cadrage de la problématique\nApport expert ou retour d’expérience structuré\nDiscussion pluriprofessionnelle\nMessages clés et pistes d’appropriation"
      : '',
    methodsAndTools: isSoireesSite
      ? "Exposé ciblé\nIllustrations de cas\nDébriefing collectif\nQuestions-réponses avec les participants"
      : '',
    evaluationMethods: isSoireesSite
      ? "Auto-positionnement rapide en ouverture ou clôture\nQuestionnaire de satisfaction\nRepérage des messages clés transférables dans la pratique"
      : '',
    prerequisites: isSoireesSite ? "Exercice professionnel en lien avec la thématique\nAucun prérequis technique spécifique sauf mention contraire" : '',
    detailSectionOrder: [...DEFAULT_TRAINING_DETAIL_SECTION_ORDER],
    pricingNote: isSoireesSite
      ? 'Conférence pouvant être proposée à titre gracieux ou selon modalités précisées par l’organisateur.'
      : 'Tarif et modalités de prise en charge à préciser lors de la création de la fiche.',
    documentAssignments: [],
    checkInJourneySteps: createDefaultCheckInJourneySteps(),
    scenarioSources: [],
    questionnaireOverrides: {},
    questionnaireMailSettings: {
      sendPreTestCorrectionEmail: false,
      preTestCorrectionDeliveryTiming: 'after_completion',
      sendPostTestCorrectionEmail: false,
      postTestCorrectionDeliveryTiming: 'after_completion',
    },
    sessions: [],
  };
}

export function createInitialDocumentForm(): DocumentFormState {
  return {
    id: null,
    title: '',
    category: 'pedagogical_support',
    family: 'pedagogical',
    subcategory: 'teaching_booklet',
    description: '',
    content: '',
    flyerHeader: DEFAULT_FLYER_HEADER,
    flyerMode: 'canvas',
    flyerTheme: 'aurora',
    flyerHeadline: '',
    flyerSpeakers: '',
    flyerBody: '',
    flyerDateLabel: '',
    flyerLocation: '',
    flyerTopics: '',
    linkedFlyerProgramId: '',
    externalUrl: '',
    questionnaireStage: '',
    sourceFileKind: '',
    sourceFileUrl: '',
    sourceFileName: '',
    sourceFileMimeType: '',
    sourceFileSize: 0,
    sourceMergeFields: '',
    sourceCandidateInputFields: '',
    sourceCandidateInputNote: '',
    usageStages: ['before_training'],
    outputActions: [],
  };
}

export function buildSessionForm(session: TrainingSession): SessionFormState {
  return {
    id: session.id,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    ...(session.endDate !== undefined ? { endDate:session.endDate } : {}),
    site: session.site,
    room: session.room,
    mealIncluded: session.mealIncluded ?? null,
    capacityMode: session.seats.capacityMode ?? 'by_profile',
    ghefMedicalTotal: String(session.seats.ghef_medical.total),
    ghefMedicalAvailable: String(session.seats.ghef_medical.available),
    ghefParamedicalTotal: String(session.seats.ghef_paramedical.total),
    ghefParamedicalAvailable: String(session.seats.ghef_paramedical.available),
    externalMedicalTotal: String(session.seats.external_medical.total),
    externalMedicalAvailable: String(session.seats.external_medical.available),
    externalParamedicalTotal: String(session.seats.external_paramedical.total),
    externalParamedicalAvailable: String(session.seats.external_paramedical.available),
    trainerIds: session.trainerIds ?? [],
  };
}

export function buildProgramForm(program: TrainingProgram): ProgramFormState {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';

  return {
    id: program.id,
    siteVariant: program.siteVariant ?? (isSoireesSite ? 'conferences' : 'simghef'),
    title: program.title,
    isActive: program.isActive !== false,
    shortDescription: program.shortDescription,
    heroImageUrl: program.heroImageUrl ?? '',
    reference: program.reference ?? '',
    duration: program.duration,
    price: program.price ?? '',
    inSituPricing: program.inSituPricing ?? '',
    location: program.location ?? '',
    contactPhone: program.contactPhone ?? '',
    contactEmail: program.contactEmail ?? '',
    participantMin: program.participantMin === undefined ? '' : String(program.participantMin),
    participantMax: program.participantMax === undefined ? '' : String(program.participantMax),
    registrationDeadline: program.registrationDeadline ?? '',
    registrationInstructions: joinNormalizedLines(program.registrationInstructions),
    trainers: joinNormalizedLines(program.trainers),
    pedagogicalManagers: joinNormalizedLines(program.pedagogicalManagers),
    accessibility: program.accessibility ?? '',
    handicapContact: program.handicapContact ?? '',
    qualiopiScope: program.qualiopiScope,
    category: program.category,
    subcategories: [...program.subcategories],
    publicTarget: joinNormalizedList(program.publicTarget),
    objectives: joinNormalizedLines(program.objectives),
    content: joinNormalizedLines(program.content),
    methodsAndTools: joinNormalizedLines(program.methodsAndTools),
    evaluationMethods: joinNormalizedLines(program.evaluationMethods),
    prerequisites: joinNormalizedLines(program.prerequisites),
    detailSectionOrder: normalizeDetailSectionOrder(program.detailSectionOrder),
    pricingNote: program.pricingNote,
    documentAssignments: program.documentAssignments.map((assignment) => ({
      documentId: assignment.documentId,
      stage: assignment.stage,
      deliveryTimings: [...assignment.deliveryTimings],
      generatePdf: assignment.generatePdf,
      sendByEmail: assignment.sendByEmail,
      displayOnTablet: assignment.displayOnTablet,
      tabletStepOrder: assignment.tabletStepOrder,
    })),
    checkInJourneySteps:
      program.checkInJourneySteps && program.checkInJourneySteps.length > 0
        ? program.checkInJourneySteps.map((step) => ({ ...step }))
        : createDefaultCheckInJourneySteps(),
    scenarioSources: (program.scenarioSources ?? []).map((source) => ({
      id: source.id,
      title: source.title,
      summary: source.summary,
      useForQuestionnaireGeneration: source.useForQuestionnaireGeneration !== false,
      sourceFile: {
        ...source.sourceFile,
      },
    })),
    questionnaireOverrides: {
      ...(program.questionnaireOverrides?.pre_test
        ? {
            pre_test: {
              ...program.questionnaireOverrides.pre_test,
              definition: program.questionnaireOverrides.pre_test.definition
                ? {
                    ...program.questionnaireOverrides.pre_test.definition,
                    questions: program.questionnaireOverrides.pre_test.definition.questions.map((question) => ({
                      ...question,
                      options: question.options.map((option) => ({ ...option })),
                    })),
                  }
                : undefined,
            },
          }
        : {}),
      ...(program.questionnaireOverrides?.post_test
        ? {
            post_test: {
              ...program.questionnaireOverrides.post_test,
              definition: program.questionnaireOverrides.post_test.definition
                ? {
                    ...program.questionnaireOverrides.post_test.definition,
                    questions: program.questionnaireOverrides.post_test.definition.questions.map((question) => ({
                      ...question,
                      options: question.options.map((option) => ({ ...option })),
                    })),
                  }
                : undefined,
            },
          }
        : {}),
      ...(program.questionnaireOverrides?.follow_up
        ? {
            follow_up: {
              ...program.questionnaireOverrides.follow_up,
              definition: program.questionnaireOverrides.follow_up.definition
                ? {
                    ...program.questionnaireOverrides.follow_up.definition,
                    questions: program.questionnaireOverrides.follow_up.definition.questions.map((question) => ({
                      ...question,
                      options: question.options.map((option) => ({ ...option })),
                    })),
                  }
                : undefined,
            },
          }
        : {}),
    },
    questionnaireMailSettings: {
      sendPreTestCorrectionEmail: program.questionnaireMailSettings?.sendPreTestCorrectionEmail === true,
      preTestCorrectionDeliveryTiming:
        program.questionnaireMailSettings?.preTestCorrectionDeliveryTiming === 'after_pre_test'
          ? 'after_pre_test'
          : 'after_completion',
      sendPostTestCorrectionEmail: program.questionnaireMailSettings?.sendPostTestCorrectionEmail === true,
      postTestCorrectionDeliveryTiming:
        program.questionnaireMailSettings?.postTestCorrectionDeliveryTiming === 'after_post_test' ||
        program.questionnaireMailSettings?.correctionDeliveryTiming === 'after_post_test'
          ? 'after_post_test'
          : 'after_completion',
    },
    sessions: program.sessions.map(buildSessionForm),
  };
}

export function buildDocumentForm(document: DocumentTemplate): DocumentFormState {
  const flyerCanvas = document.subcategory === 'flyer' ? parseFlyerCanvasContent(document.content) : null;

  return {
    id: document.id,
    title: document.title,
    category: document.category,
    family: document.family,
    subcategory: document.subcategory,
    description: document.description,
    content: flyerCanvas ? '' : document.content,
    flyerHeader: flyerCanvas?.header ?? DEFAULT_FLYER_HEADER,
    flyerMode: flyerCanvas?.mode ?? 'canvas',
    flyerTheme: flyerCanvas?.theme ?? 'aurora',
    flyerHeadline: flyerCanvas?.headline ?? document.title,
    flyerSpeakers: flyerCanvas?.speakers ?? '',
    flyerBody: flyerCanvas?.body ?? document.description,
    flyerDateLabel: flyerCanvas?.dateLabel ?? '',
    flyerLocation: flyerCanvas?.location ?? '',
    flyerTopics: flyerCanvas?.topics.join('\n') ?? '',
    linkedFlyerProgramId: '',
    externalUrl: document.externalUrl ?? '',
    questionnaireStage: document.questionnaireStage ?? '',
    sourceFileKind: document.sourceFile?.kind ?? '',
    sourceFileUrl: document.sourceFile?.url ?? '',
    sourceFileName: document.sourceFile?.fileName ?? '',
    sourceFileMimeType: document.sourceFile?.mimeType ?? '',
    sourceFileSize: document.sourceFile?.size ?? 0,
    sourceMergeFields: document.sourceFile?.mergeFields?.join('\n') ?? '',
    sourceCandidateInputFields: document.sourceFile?.candidateInputFields?.join('\n') ?? '',
    sourceCandidateInputNote: document.sourceFile?.candidateInputNote ?? '',
    usageStages: [...(document.usageStages ?? getDefaultUsageStagesForSubcategory(document.subcategory))],
    outputActions: [...(document.outputActions ?? [])],
  };
}

function buildProgramQuestionnaireOverrides(
  questionnaireOverrides: ProgramFormState['questionnaireOverrides']
): ProgramQuestionnaireOverrides {
  const serializedOverrides: ProgramQuestionnaireOverrides = {};

  PROGRAM_QUESTIONNAIRE_CONFIG_STAGES.forEach((stage) => {
    const questionnaire = questionnaireOverrides[stage];
    if (!questionnaire) {
      return;
    }

    const commonConfiguration = {
      stage,
      isActive: questionnaire.isActive !== false,
      knowledgeAudiences: Array.isArray(questionnaire.knowledgeAudiences)
        ? [...questionnaire.knowledgeAudiences]
        : undefined,
    };
    const normalizedExternalUrl = questionnaire.externalUrl?.trim() || undefined;

    if (questionnaire.sourceMode === 'url') {
      if (normalizedExternalUrl) {
        serializedOverrides[stage] = {
          ...commonConfiguration,
          sourceMode: 'url',
          externalUrl: normalizedExternalUrl,
        };
      }
      return;
    }

    if (!questionnaire.definition || questionnaire.definition.questions.length === 0) {
      return;
    }

    serializedOverrides[stage] = {
      ...commonConfiguration,
      sourceMode: questionnaire.sourceMode,
      definition: {
        ...questionnaire.definition,
        title:
          questionnaire.definition.title.trim() ||
          (stage === 'pre_test'
            ? 'Pré-test spécifique'
            : stage === 'post_test'
              ? 'Post-test spécifique'
              : 'Questionnaire J+90 spécifique'),
        description: questionnaire.definition.description.trim(),
        questions: questionnaire.definition.questions.map((question, questionIndex) => ({
          ...question,
          id: question.id || `${stage}-question-${questionIndex + 1}`,
          prompt: question.prompt.trim(),
          description: question.description?.trim() || '',
          placeholder: question.placeholder?.trim() || '',
          correctOptionValue: question.correctOptionValue?.trim() || undefined,
          correctOptionValues: Array.isArray(question.correctOptionValues)
            ? Array.from(
                new Set(
                  question.correctOptionValues
                    .map((value) => value.trim())
                    .filter((value) => value.length > 0)
                )
              )
            : [],
          correctionExplanation: question.correctionExplanation?.trim() || '',
          options: question.options.map((option, optionIndex) => ({
            ...option,
            id: option.id || `${stage}-option-${questionIndex + 1}-${optionIndex + 1}`,
            label: option.label.trim(),
            value: option.value.trim() || option.id,
          })),
        })),
      },
    };
  });

  return serializedOverrides;
}

export function getResolvedDocumentOutputActions(form: DocumentFormState) {
  const mergeFields = splitListValues(form.sourceMergeFields);
  const shouldGeneratePdf =
    form.sourceFileKind === 'fillable_pdf' ||
    mergeFields.length > 0 ||
    form.outputActions.includes('generate_pdf');
  const actions = shouldGeneratePdf ? [...form.outputActions, 'generate_pdf' as const] : form.outputActions;

  return orderOutputActions(Array.from(new Set(actions)));
}

export function buildDocumentSourceFileFromForm(form: DocumentFormState): DocumentTemplate['sourceFile'] {
  const sourceFileUrl = form.sourceFileUrl.trim();
  const sourceFileName = form.sourceFileName.trim();

  if (!sourceFileUrl || !sourceFileName) {
    return undefined;
  }

  const mergeFields = splitListValues(form.sourceMergeFields);
  const candidateInputFields = splitListValues(form.sourceCandidateInputFields);
  const candidateInputNote = form.sourceCandidateInputNote.trim();
  const inferredKind: DocumentSourceKind =
    form.sourceFileKind || (mergeFields.length > 0 ? 'fillable_pdf' : 'static_pdf');

  return {
    kind: inferredKind,
    url: sourceFileUrl,
    fileName: sourceFileName,
    mimeType: form.sourceFileMimeType || undefined,
    size: form.sourceFileSize || undefined,
    mergeFields: mergeFields.length > 0 ? mergeFields : undefined,
    candidateInputFields: candidateInputFields.length > 0 ? candidateInputFields : undefined,
    candidateInputNote: candidateInputNote || undefined,
  };
}

export function buildProgramFromForm(programForm: ProgramFormState): TrainingProgram {
  const slug = slugify(programForm.title);
  const programId = programForm.id ?? `${slug}-${Date.now()}`;

  return {
    id: programId,
    slug,
    siteVariant: programForm.siteVariant,
    title: programForm.title,
    isActive: programForm.isActive !== false,
    shortDescription: programForm.shortDescription,
    heroImageUrl: programForm.heroImageUrl.trim(),
    reference: programForm.reference.trim() || undefined,
    duration: programForm.duration,
    price: programForm.price.trim() || undefined,
    inSituPricing: programForm.inSituPricing.trim() || undefined,
    location: programForm.location.trim() || undefined,
    contactPhone: programForm.contactPhone.trim() || undefined,
    contactEmail: programForm.contactEmail.trim() || undefined,
    participantMin: parseOptionalNumber(programForm.participantMin),
    participantMax: parseOptionalNumber(programForm.participantMax),
    registrationDeadline: programForm.registrationDeadline.trim() || undefined,
    registrationInstructions: splitLines(programForm.registrationInstructions),
    trainers: splitLines(programForm.trainers),
    pedagogicalManagers: splitLines(programForm.pedagogicalManagers),
    accessibility: programForm.accessibility.trim() || undefined,
    handicapContact: programForm.handicapContact.trim() || undefined,
    qualiopiScope: programForm.qualiopiScope,
    category: programForm.category,
    subcategories: [...programForm.subcategories],
    publicTarget: splitLines(programForm.publicTarget),
    objectives: splitLines(programForm.objectives),
    content: splitLines(programForm.content),
    methodsAndTools: splitLines(programForm.methodsAndTools),
    evaluationMethods: splitLines(programForm.evaluationMethods),
    prerequisites: splitLines(programForm.prerequisites),
    detailSectionOrder: normalizeDetailSectionOrder(programForm.detailSectionOrder),
    pricingNote: programForm.pricingNote,
    documentAssignments: programForm.documentAssignments.map((assignment) => ({
      documentId: assignment.documentId,
      stage: assignment.stage,
      deliveryTimings: orderDeliveryTimings(assignment.deliveryTimings),
      generatePdf: assignment.generatePdf,
      sendByEmail: assignment.sendByEmail,
      displayOnTablet: assignment.displayOnTablet,
      tabletStepOrder:
        typeof assignment.tabletStepOrder === 'number' && Number.isFinite(assignment.tabletStepOrder)
          ? Math.max(1, Math.round(assignment.tabletStepOrder))
          : undefined,
    })),
    checkInJourneySteps:
      programForm.checkInJourneySteps.length > 0
        ? programForm.checkInJourneySteps.map((step) => ({
            id: step.id,
            kind: step.kind,
            fixedStep: step.kind === 'fixed' ? step.fixedStep : undefined,
            documentId: step.kind === 'custom' ? step.documentId : undefined,
            adminFunction: step.adminFunction?.trim() || undefined,
          }))
        : createDefaultCheckInJourneySteps(),
    scenarioSources: programForm.scenarioSources
      .filter((source) => source.sourceFile.url && source.sourceFile.fileName)
      .map((source, index) => ({
        id: source.id || `${programId}-scenario-${index + 1}`,
        title: source.title.trim() || `Scénario ${index + 1}`,
        summary: source.summary.trim(),
        useForQuestionnaireGeneration: source.useForQuestionnaireGeneration !== false,
        sourceFile: {
          ...source.sourceFile,
          assetId: source.sourceFile.assetId,
          url: source.sourceFile.url.trim(),
          fileName: source.sourceFile.fileName.trim(),
          mimeType: source.sourceFile.mimeType?.trim() || undefined,
          size: source.sourceFile.size,
        },
      })),
    questionnaireOverrides: buildProgramQuestionnaireOverrides(programForm.questionnaireOverrides),
    questionnaireMailSettings: {
      sendPreTestCorrectionEmail: programForm.questionnaireMailSettings.sendPreTestCorrectionEmail === true,
      preTestCorrectionDeliveryTiming:
        programForm.questionnaireMailSettings.preTestCorrectionDeliveryTiming === 'after_pre_test'
          ? 'after_pre_test'
          : 'after_completion',
      sendPostTestCorrectionEmail: programForm.questionnaireMailSettings.sendPostTestCorrectionEmail === true,
      postTestCorrectionDeliveryTiming:
        programForm.questionnaireMailSettings.postTestCorrectionDeliveryTiming === 'after_post_test'
          ? 'after_post_test'
          : 'after_completion',
    },
    sessions: programForm.sessions.map((session, index) => ({
      id:
        session.id.startsWith('session-') || session.id.startsWith('draft-')
          ? `${programId}-session-${index + 1}`
          : session.id,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
    ...(session.endDate !== undefined ? { endDate:session.endDate } : {}),
      site: session.site,
      room: session.room,
      mealIncluded: session.mealIncluded,
      seats: {
        capacityMode: session.capacityMode,
        ghef_medical: buildSeat(session.ghefMedicalTotal, session.ghefMedicalAvailable),
        ghef_paramedical: buildSeat(session.ghefParamedicalTotal, session.ghefParamedicalAvailable),
        external_medical: buildSeat(session.externalMedicalTotal, session.externalMedicalAvailable),
        external_paramedical: buildSeat(
          session.externalParamedicalTotal,
          session.externalParamedicalAvailable
        ),
      },
    })),
  };
}

function buildSeat(total: string, available: string) {
  const totalValue = Number(total);
  const availableValue = Number(available);
  return {
    total: Number.isNaN(totalValue) ? 0 : totalValue,
    available: Number.isNaN(availableValue) ? 0 : Math.min(totalValue, availableValue),
  };
}

function parseOptionalNumber(value: string) {
  const numericValue = Number(value);
  return value.trim() && !Number.isNaN(numericValue) ? numericValue : undefined;
}

function splitLines(value: string) {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitListValues(value: string) {
  return value
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function normalizeLineValues(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    return splitLines(value);
  }

  return [];
}

function normalizeListValues(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    return splitListValues(value);
  }

  return [];
}

function joinNormalizedLines(value: unknown) {
  return normalizeLineValues(value).join('\n');
}

function joinNormalizedList(value: unknown) {
  return normalizeListValues(value).join('\n');
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function orderDeliveryTimings(deliveryTimings: DocumentDeliveryTiming[]) {
  return DELIVERY_TIMING_ORDER.filter((timing) => deliveryTimings.includes(timing));
}

export function allowedTimingsForStage(stage: DocumentLifecycleStage) {
  if (stage === 'before_training') {
    return DELIVERY_TIMING_ORDER.filter((timing) =>
      ['on_registration', 'one_month_before', 'j_minus_15', 'j_minus_7', 'j_minus_3'].includes(
        timing
      )
    );
  }

  if (stage === 'after_training') {
    return DELIVERY_TIMING_ORDER.filter((timing) => ['j_plus_30', 'j_plus_90'].includes(timing));
  }

  return [] as DocumentDeliveryTiming[];
}

export function filterDeliveryTimingsForStage(
  stage: DocumentLifecycleStage,
  deliveryTimings: DocumentDeliveryTiming[]
) {
  const allowedTimings = new Set(allowedTimingsForStage(stage));
  return orderDeliveryTimings(deliveryTimings.filter((timing) => allowedTimings.has(timing)));
}

export function getMailJobTimingLabel(job: MailJobRecord) {
  const timing = typeof job.metadata.timing === 'string' ? job.metadata.timing : '';
  if (timing && timing in DOCUMENT_DELIVERY_LABELS) {
    return DOCUMENT_DELIVERY_LABELS[timing as keyof typeof DOCUMENT_DELIVERY_LABELS];
  }

  const stage = typeof job.metadata.stage === 'string' ? job.metadata.stage : '';
  if (stage && stage in DOCUMENT_STAGE_LABELS) {
    return DOCUMENT_STAGE_LABELS[stage as keyof typeof DOCUMENT_STAGE_LABELS];
  }

  return '';
}

export function activityRoleTone(role: ActivityLog['actorRole']) {
  if (role === 'admin') {
    return 'bg-[var(--bg-raised)] text-[var(--tx-1)]';
  }
  if (role === 'secretary') {
    return 'bg-[var(--accent-subtle)] text-[var(--accent)]';
  }
  if (role === 'user') {
    return 'badge-ok';
  }
  return 'badge-warn';
}

export function mailJobStatusTone(status: MailJobRecord['status']) {
  if (status === 'sent') {
    return 'border-emerald-400/20 bg-[var(--badge-ok-bg)] text-emerald-100';
  }
  if (status === 'failed') {
    return 'border-rose-400/20 bg-rose-500/12 text-rose-100';
  }
  if (status === 'previewed') {
    return 'border-cyan-400/20 bg-cyan-500/12 text-cyan-100';
  }
  if (status === 'archived') {
    return 'border-white/10 bg-white/[0.06] text-white/72';
  }
  return 'border-amber-400/20 bg-[var(--badge-warn-bg)] text-amber-100';
}

export function formatDateLabel(date: string | Date) {
  if (typeof date === 'string' && !date) {
    return 'Date a renseigner';
  }

  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) {
    return 'Date a renseigner';
  }

  return format(parsedDate, 'd MMMM yyyy', { locale: fr });
}

export function formatDateTimeLabel(date: string | Date) {
  if (typeof date === 'string' && !date) {
    return 'Date inconnue';
  }

  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) {
    return 'Date inconnue';
  }

  return format(parsedDate, 'd MMMM yyyy HH:mm', { locale: fr });
}

export function formatDateInput(date: Date | string) {
  if (typeof date === 'string' && !date) {
    return 'Date a renseigner';
  }

  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) {
    return 'Date a renseigner';
  }

  return format(parsedDate, 'dd/MM/yyyy', { locale: fr });
}

export function countRegistrationParticipants(registration: RegistrationRecord) {
  return countActiveRegistrationParticipants(registration);
}

export function getDeliveryDate(timing: DocumentDeliveryTiming, sessionDate: string) {
  const parsedDate = parseISO(sessionDate);

  switch (timing) {
    case 'on_registration':
      return null;
    case 'one_month_before':
      return subMonths(parsedDate, 1);
    case 'j_minus_15':
      return subDays(parsedDate, 15);
    case 'j_minus_7':
      return subDays(parsedDate, 7);
    case 'j_minus_3':
      return subDays(parsedDate, 3);
    case 'j_plus_30':
      return addDays(parsedDate, 30);
    case 'j_plus_90':
      return addDays(parsedDate, 90);
    default:
      return null;
  }
}

function applyTemplateTokens(template: string, replacements: Record<string, string>) {
  return template.replace(/\{\{([^}]+)\}\}/g, (_, rawKey: string) => {
    const key = rawKey.trim();
    return replacements[key] ?? `{{${key}}}`;
  });
}

function buildSessionReplacements(
  program: TrainingProgram,
  session: TrainingSession,
  templates?: AdminTemplates
) {
  const sessionDateLabel = formatDateLabel(session.date);

  return {
    formation_title: program.title,
    session_date: sessionDateLabel,
    session_site: session.site,
    session_room: session.room,
    session_start: session.startTime,
    session_end: session.endTime,
    today_date: formatDateInput(new Date()),
    signature_date: sessionDateLabel,
    signature_place: session.site,
    certificate_date: formatDateLabel(new Date()),
    certificate_reference: templates?.certificateReference ?? '[reference attestation]',
    signatory_name: templates?.signatoryName ?? '[signataire]',
    signatory_title: templates?.signatoryTitle ?? '[fonction du signataire]',
    candidate_first_name: '[a renseigner le jour J]',
    candidate_last_name: '[a renseigner le jour J]',
    candidate_full_name: '[a renseigner le jour J]',
    candidate_email: '[a renseigner le jour J]',
    candidate_role: '[a renseigner le jour J]',
    candidate_site: '[a renseigner le jour J]',
    candidate_service: '[a renseigner le jour J]',
    image_consent_label: '[a renseigner le jour J]',
    image_consent_sentence: '[a renseigner le jour J]',
    signature_status: '[a renseigner le jour J]',
    participant_signature: '[signature du participant]',
    center_signature: '[en-tête du centre]',
    center_stamp: '[tampon du centre]',
    attendance_rows: '[a renseigner le jour J]',
  };
}

function buildCandidateReplacements(
  record: CheckInRecord,
  program: TrainingProgram,
  session: TrainingSession,
  templates?: AdminTemplates
) {
  const base = buildSessionReplacements(program, session, templates);
  const imageConsentLabel = record.imageConsent === 'accepted' ? 'Accepte' : 'Refuse';
  const imageConsentSentence =
    record.imageConsent === 'accepted'
      ? "Autorise, a titre gratuit, SIMGHEF a me filmer et/ou m enregistrer lors des seances de simulation, a effectuer un montage, reproduire et diffuser ces images a but pedagogique non lucratif sur les supports prevus par le centre."
      : "N autorise pas SIMGHEF a exploiter mon image ou ma voix au-dela des besoins strictement techniques lies a la seance du jour.";
  const signatureDate = record.submittedAt
    ? formatDateLabel(new Date(record.submittedAt))
    : base.signature_date;

  return {
    ...base,
    candidate_first_name: record.firstName,
    candidate_last_name: record.lastName,
    candidate_full_name: `${record.firstName} ${record.lastName}`.trim(),
    candidate_email: record.email,
    candidate_role: record.role,
    candidate_site: record.site,
    candidate_service: record.service,
    image_consent_label: imageConsentLabel,
    image_consent_sentence: imageConsentSentence,
    signature_date: signatureDate,
    signature_place: session.site,
    signature_status: record.signatureDataUrl ? 'Oui' : 'Non',
    participant_signature: record.signatureDataUrl
      ? '[signature du participant recueillie]'
      : '[signature non recueillie]',
  };
}

export function replaceTemplateTokens(
  document: DocumentTemplate,
  program: TrainingProgram,
  session: TrainingSession,
  templates?: AdminTemplates
) {
  return applyTemplateTokens(document.content, buildSessionReplacements(program, session, templates));
}

function buildDocumentImageHtml(
  dataUrl: string,
  alt: string,
  className: string,
  placeholderLabel: string,
  placeholderClassName: string
) {
  if (!dataUrl) {
    return `<div class="${placeholderClassName}">${escapeHtml(placeholderLabel)}</div>`;
  }

  return `<img src="${escapeHtml(dataUrl)}" alt="${escapeHtml(alt)}" class="${className}" />`;
}

function normalizeAttendancePreviewValue(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function buildAttendancePreviewRows(records: CheckInRecord[], registrations: RegistrationRecord[]) {
  const seen = new Set<string>();
  const registeredParticipants = registrations
    .filter((registration) => registration.cancellationStatus !== 'approved')
    .flatMap((registration) =>
      getActiveRegistrationParticipants(registration).map((participant) => ({
        firstName: participant.firstName.trim(),
        lastName: participant.lastName.trim(),
        email: participant.email.trim(),
        role: participant.role.trim(),
      }))
    )
    .filter((participant) => participant.firstName || participant.lastName)
    .filter((participant) => {
      const dedupeKey = [
        normalizeAttendancePreviewValue(participant.lastName),
        normalizeAttendancePreviewValue(participant.firstName),
        normalizeAttendancePreviewValue(participant.email),
        normalizeAttendancePreviewValue(participant.role),
      ].join('|');

      if (seen.has(dedupeKey)) {
        return false;
      }

      seen.add(dedupeKey);
      return true;
    })
    .sort((left, right) => {
      const byLastName = left.lastName.localeCompare(right.lastName, 'fr', { sensitivity: 'base' });
      if (byLastName !== 0) {
        return byLastName;
      }

      return left.firstName.localeCompare(right.firstName, 'fr', { sensitivity: 'base' });
    });

  const remainingRecords = [...records];
  const rows: Array<{ lastName: string; firstName: string; role: string; signatureDataUrl: string; signatureText: string }> = [];

  for (const participant of registeredParticipants) {
    const matchedIndex = remainingRecords.findIndex((record) => {
      const participantEmail = normalizeAttendancePreviewValue(participant.email);
      const recordEmail = normalizeAttendancePreviewValue(record.email);

      if (participantEmail && recordEmail && participantEmail === recordEmail) {
        return true;
      }

      const sameIdentity =
        normalizeAttendancePreviewValue(participant.firstName) === normalizeAttendancePreviewValue(record.firstName) &&
        normalizeAttendancePreviewValue(participant.lastName) === normalizeAttendancePreviewValue(record.lastName);

      if (!sameIdentity) {
        return false;
      }

      const participantRole = normalizeAttendancePreviewValue(participant.role);
      const recordRole = normalizeAttendancePreviewValue(record.role);
      if (participantRole && recordRole) {
        return participantRole === recordRole;
      }

      return true;
    });

    if (matchedIndex >= 0) {
      const matchedRecord = remainingRecords.splice(matchedIndex, 1)[0];
      rows.push({
        lastName: matchedRecord.lastName || participant.lastName || '-',
        firstName: matchedRecord.firstName || participant.firstName || '-',
        role: matchedRecord.role || participant.role || '-',
        signatureDataUrl: matchedRecord.signatureDataUrl || '',
        signatureText: '',
      });
      continue;
    }

    rows.push({
      lastName: participant.lastName || '-',
      firstName: participant.firstName || '-',
      role: participant.role || '-',
      signatureDataUrl: '',
      signatureText: 'Absent',
    });
  }

  for (const record of remainingRecords) {
    rows.push({
      lastName: record.lastName || '-',
      firstName: record.firstName || '-',
      role: record.role || '-',
      signatureDataUrl: record.signatureDataUrl || '',
      signatureText: record.signatureDataUrl ? '' : 'Signature non recueillie',
    });
  }

  return rows.sort((left, right) => {
    const byLastName = left.lastName.localeCompare(right.lastName, 'fr', { sensitivity: 'base' });
    if (byLastName !== 0) {
      return byLastName;
    }

    return left.firstName.localeCompare(right.firstName, 'fr', { sensitivity: 'base' });
  });
}

function buildAttendanceTableHtml(records: CheckInRecord[], registrations: RegistrationRecord[]) {
  const attendanceRows = buildAttendancePreviewRows(records, registrations);

  if (attendanceRows.length === 0) {
    return '<div class="template-block">Aucun participant emarge pour le moment.</div>';
  }

  const rows = attendanceRows
    .map((record) => {
      const signatureHtml = record.signatureText
        ? `<div class="signature-slot signature-slot--compact">${escapeHtml(record.signatureText)}</div>`
        : buildDocumentImageHtml(
            record.signatureDataUrl,
            `Signature de ${record.firstName} ${record.lastName}`,
            'signature-image',
            'Signature recueillie sur tablette',
            'signature-slot signature-slot--compact'
          );

      return `<tr>
        <td>${escapeHtml(record.lastName)}</td>
        <td>${escapeHtml(record.firstName)}</td>
        <td>${escapeHtml(record.role)}</td>
        <td>${signatureHtml}</td>
      </tr>`;
    })
    .join('');

  return `<table class="attendance-table">
    <thead>
      <tr>
        <th>Nom</th>
        <th>Prenom</th>
        <th>Fonction</th>
        <th class="attendance-table__signature">Emargement</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="attendance-note">Signature unique de la journee, recueillie sur tablette pour chaque participant.</div>`;
}

function buildTrainerAttendanceTableHtml(records: TrainerAttendanceRecord[]) {
  if (records.length === 0) {
    return '<div class="template-block">Aucun formateur émargé pour le moment.</div>';
  }

  const rows = records
    .map((record) => {
      const signatureHtml = buildDocumentImageHtml(
        record.signatureDataUrl,
        `Signature de ${record.firstName} ${record.lastName}`,
        'signature-image',
        'Signature recueillie sur tablette',
        'signature-slot signature-slot--compact'
      );

      return `<tr>
        <td>${escapeHtml(record.lastName)}</td>
        <td>${escapeHtml(record.firstName)}</td>
        <td>${signatureHtml}</td>
      </tr>`;
    })
    .join('');

  return `<table class="attendance-table">
    <thead>
      <tr>
        <th>Nom</th>
        <th>Prenom</th>
        <th class="attendance-table__signature">Emargement</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="attendance-note">Signature recueillie sur tablette pour chaque formateur.</div>`;
}

function buildPdfPageHtml(bodyHtml: string, className = '') {
  const pageClassName = ['doc-page', className].filter(Boolean).join(' ');
  return `<section class="${pageClassName}">${bodyHtml}</section>`;
}

function buildAttendancePageHtml(
  template: string,
  replacements: Record<string, string>,
  attendanceRowsHtml: string
) {
  const blocks = renderTemplateBlocksToHtml(template, replacements, {
    attendance_rows: attendanceRowsHtml,
  });

  const title = blocks[0] ?? 'FEUILLE DE PRESENCE';
  const metaBlocks = blocks.slice(1).filter((block) => !block.includes('attendance-table'));
  const metaLines = metaBlocks.flatMap((block) =>
    block
      .split('<br />')
      .map((line) => line.trim())
      .filter(Boolean)
  );
  const rowsBlock = blocks.find((block) => block.includes('attendance-table')) ?? attendanceRowsHtml;
  const formationLine =
    metaLines.find((line) => line.toLowerCase().includes('intitule')) ??
    `INTITULE DE LA FORMATION : ${replacements.formation_title}`;
  const formationLabel = formationLine.includes(':') ? formationLine.split(':')[0] : formationLine;
  const extraMetaLines = metaLines.filter((line) => line !== formationLine);

  return buildPdfPageHtml(
    `<div class="attendance-header">
      <div class="attendance-header__left">${title}</div>
      <div class="attendance-header__center">${title}</div>
    </div>
    <div class="attendance-meta">
      <div class="attendance-meta__row">
        <div class="attendance-meta__label">${escapeHtml(formationLabel)} :</div>
        <div class="attendance-meta__value">${escapeHtml(replacements.formation_title)}</div>
      </div>
      ${extraMetaLines
        .map((line) => {
          const [label, ...rest] = line.split(':');
          return `<div class="attendance-meta__row">
            <div class="attendance-meta__label">${escapeHtml(label)}${rest.length > 0 ? ' :' : ''}</div>
            <div class="attendance-meta__value">${escapeHtml(
              rest.length > 0 ? rest.join(':').trim() : ''
            )}</div>
          </div>`;
        })
        .join('')}
    </div>
    ${rowsBlock}`,
    'doc-page--attendance'
  );
}

function buildCertificatePageHtml(
  template: string,
  replacements: Record<string, string>,
  rawReplacements: Record<string, string>
) {
  const blocks = renderTemplateBlocksToHtml(template, replacements, rawReplacements);
  const metaRight = blocks[0] ?? '';
  const reference = blocks[1] ?? '';
  const centerTitle = blocks[2] ?? 'FORMATION PAR SIMULATION SIMGHEF';
  const boxedTitle = blocks[3] ?? 'ATTESTATION DE PRESENCE';
  const certificationLine = blocks[4] ?? '';
  const candidateLine = blocks[5] ?? '';
  const presenceLine = blocks[6] ?? '';
  const formationLine = blocks[7] ?? '';
  const siteLine = blocks[8] ?? '';
  const closingLine = blocks[9] ?? '';
  const centerSignature = rawReplacements.center_signature ?? blocks[10] ?? '';
  const centerStamp = rawReplacements.center_stamp ?? blocks[11] ?? '';

  return buildPdfPageHtml(
    `<div class="doc-meta-right template-block">${metaRight}</div>
    <div class="doc-reference template-block">${reference}</div>
    <div class="doc-center-title">${centerTitle}</div>
    <div class="doc-boxed-title">${boxedTitle}</div>
    <div class="doc-body">
      <div class="template-block">${certificationLine}</div>
      <div class="doc-highlight-line">${candidateLine}</div>
      <div class="template-block">${presenceLine}</div>
      <div class="doc-focus-line">${formationLine}</div>
      <div class="template-block">${siteLine}</div>
      <div class="template-block doc-closing">${closingLine}</div>
    </div>
    <div class="doc-assets">
      <div class="doc-asset">
        <div class="doc-asset-label">En-tête du centre</div>
        ${centerSignature}
      </div>
      <div class="doc-asset doc-asset--stamp">
        <div class="doc-asset-label">Tampon du centre</div>
        ${centerStamp}
      </div>
    </div>`,
    'doc-page--certificate'
  );
}

function buildImageRightsPageHtml(
  template: string,
  replacements: Record<string, string>,
  rawReplacements: Record<string, string>
) {
  const blocks = renderTemplateBlocksToHtml(template, replacements, rawReplacements);
  const title = blocks[0] ?? "Autorisation de droit a l'image et/ou de la voix";
  const identityLine = blocks[1] ?? '';
  const consentLine = blocks[2] ?? '';
  const legalBlocks = blocks.slice(3).filter((block) => !block.includes('participant_signature'));
  const signatureLabel = legalBlocks.pop() ?? 'Signature du participant :';
  const signoffLine = legalBlocks.pop() ?? '';
  const signatureHtml = rawReplacements.participant_signature ?? '';

  return buildPdfPageHtml(
    `<div class="doc-title-plain">${title}</div>
    <div class="doc-subhead">${identityLine}</div>
    <div class="doc-legal-body">
      <div class="template-block">${consentLine}</div>
      ${legalBlocks.map((block) => `<div class="template-block">${block}</div>`).join('')}
    </div>
    <div class="doc-signoff">
      <div class="template-block">${signoffLine}</div>
      <div class="doc-assets doc-assets--single">
        <div class="doc-asset">
          <div class="doc-asset-label">${signatureLabel}</div>
          ${signatureHtml}
        </div>
      </div>
    </div>`,
    'doc-page--image-rights'
  );
}

export function buildAttendanceSheetPdf(
  template: string,
  program: TrainingProgram,
  session: TrainingSession,
  records: CheckInRecord[],
  registrations: RegistrationRecord[],
  trainerAttendanceRecords: TrainerAttendanceRecord[],
  templates: AdminTemplates
) {
  const replacements = buildSessionReplacements(program, session, templates);
  const attendanceTablesHtml = [
    '<div class="doc-subhead">Candidats</div>',
    buildAttendanceTableHtml(records, registrations),
    '<div class="doc-subhead">Formateurs</div>',
    buildTrainerAttendanceTableHtml(trainerAttendanceRecords),
  ].join('');
  return buildAttendancePageHtml(
    template,
    replacements,
    attendanceTablesHtml
  );
}

export function buildDocumentPdfPages(
  template: string,
  program: TrainingProgram,
  session: TrainingSession,
  records: CheckInRecord[],
  templates: AdminTemplates,
  documentKind: 'certificate' | 'image_rights'
) {
  return records
    .map((record) => {
      const replacements = buildCandidateReplacements(record, program, session, templates);
      const rawReplacements = {
        participant_signature: buildDocumentImageHtml(
          record.signatureDataUrl,
          `Signature de ${record.firstName} ${record.lastName}`,
          'signature-image',
          'Signature du participant',
          'signature-slot'
        ),
        center_signature: buildDocumentImageHtml(
          templates.centerSignatureDataUrl,
          'En-tête du centre',
          'signature-image',
          'En-tête du centre a importer',
          'signature-slot'
        ),
        center_stamp: buildDocumentImageHtml(
          templates.centerStampDataUrl,
          'Tampon du centre',
          'stamp-image',
          'Tampon du centre a importer',
          'stamp-slot'
        ),
      };

      return documentKind === 'certificate'
        ? buildCertificatePageHtml(template, replacements, rawReplacements)
        : buildImageRightsPageHtml(template, replacements, rawReplacements);
    })
    .join('');
}

export function buildGenericDocumentPdf(
  document: DocumentTemplate,
  program: TrainingProgram,
  session: TrainingSession,
  templates: AdminTemplates
) {
  const replacements = buildSessionReplacements(program, session, templates);
  const mergedContent = replaceTemplateTokens(document, program, session, templates);
  const extraLinkHtml = document.externalUrl
    ? `<div class="template-block"><strong>Lien :</strong> <a href="${escapeHtml(
        document.externalUrl
      )}">${escapeHtml(document.externalUrl)}</a></div>`
    : '';

  return buildPdfPageHtml(
    `<div class="doc-center-title">${escapeHtml(document.title)}</div>
    <div class="template-block">${escapeHtml(document.description)}</div>
    <div class="template-block">${mergedContent.replace(/\n/g, '<br />')}</div>
    ${extraLinkHtml}
    <div class="template-block">Session : ${escapeHtml(replacements.formation_title)} · ${escapeHtml(
      replacements.session_date
    )} · ${escapeHtml(replacements.session_site)}</div>`,
    'doc-page--generic'
  );
}

export function buildMailtoLink(
  document: DocumentTemplate,
  program: TrainingProgram,
  session: TrainingSession,
  recipients: string[],
  templates?: AdminTemplates
) {
  const { subject, body } = buildMailDraft(document, program, session, templates);

  return `mailto:?bcc=${encodeURIComponent(recipients.join(','))}&subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export function buildMailDraft(
  document: DocumentTemplate,
  program: TrainingProgram,
  session: TrainingSession,
  templates?: AdminTemplates
) {
  const subject = `[SIMGHEF] ${document.title} - ${program.title} - ${formatDateLabel(session.date)}`;
  const bodyLines = [applyTemplateTokens(document.content, buildSessionReplacements(program, session, templates))];

  if (document.externalUrl) {
    bodyLines.push(`Lien : ${document.externalUrl}`);
  }

  const body = bodyLines.filter(Boolean).join('\n\n');
  return { subject, body };
}

export async function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}

export function normalizeAssignmentTimingsForForm(
  assignment: ProgramDocumentAssignment,
  documentCategoryById: Map<string, DocumentCategory>
) {
  if (
    documentCategoryById.get(assignment.documentId) === 'image_rights' ||
    !assignment.sendByEmail ||
    assignment.stage === 'day_of_training'
  ) {
    return [];
  }

  return filterDeliveryTimingsForStage(assignment.stage, assignment.deliveryTimings);
}

type HistoricalProgramFormState =
  | ProgramFormState
  | (Omit<ProgramFormState, 'siteVariant'> & { siteVariant: 'soirees' });

export function sanitizeProgramFormState(
  form: HistoricalProgramFormState,
  documentCategoryById: Map<string, DocumentCategory>
): ProgramFormState {
  return {
    ...form,
    siteVariant: normalizeCatalogSiteVariant(form.siteVariant),
    checkInJourneySteps:
      form.checkInJourneySteps.length > 0
        ? form.checkInJourneySteps.map((step) => ({ ...step }))
        : createDefaultCheckInJourneySteps(),
    documentAssignments: form.documentAssignments.map((assignment) => ({
      ...assignment,
      deliveryTimings: normalizeAssignmentTimingsForForm(assignment, documentCategoryById),
    })),
    scenarioSources: form.scenarioSources.map((source) => ({
      ...source,
      sourceFile: {
        ...source.sourceFile,
      },
    })),
    questionnaireOverrides: Object.fromEntries(
      Object.entries(form.questionnaireOverrides).map(([stage, questionnaire]) => [
        stage,
        questionnaire
          ? {
              ...questionnaire,
              definition: questionnaire.definition
                ? {
                    ...questionnaire.definition,
                    questions: questionnaire.definition.questions.map((question) => ({
                      ...question,
                      options: question.options.map((option) => ({ ...option })),
                    })),
                  }
                : undefined,
            }
          : questionnaire,
      ])
    ) as ProgramFormState['questionnaireOverrides'],
  };
}

function normalizeTableSortValue(value: string) {
  return value.trim().toLocaleLowerCase('fr-FR');
}

export function getRegisteredPersonKey(params: {
  email?: string;
  fullName: string;
  role: string;
  discipline: VisitorProfile['discipline'];
  organization: VisitorProfile['organization'];
}) {
  const email = params.email?.trim().toLocaleLowerCase('fr-FR');
  if (email) {
    return `email:${email}`;
  }

  return `identity:${normalizeTableSortValue(params.fullName)}|${normalizeTableSortValue(
    params.role
  )}|${params.discipline}|${params.organization}`;
}

export function getRegisteredPeopleSortValue(row: RegisteredPersonRow, key: RegisteredPeopleSortKey) {
  switch (key) {
    case 'fullName':
      return normalizeTableSortValue(row.fullName);
    case 'email':
      return normalizeTableSortValue(row.email);
    case 'role':
      return normalizeTableSortValue(row.role);
    case 'discipline':
      return row.profile.discipline;
    case 'organization':
      return row.profile.organization;
    case 'site':
      return normalizeTableSortValue(row.site);
    case 'service':
      return normalizeTableSortValue(row.service);
    case 'trainingTitles':
      return row.trainings.map((training) => normalizeTableSortValue(training.programTitle)).join(' | ');
    case 'trainingDates':
      return `${row.latestSessionDate}|${row.trainings.map((training) => training.sessionDate).join(' | ')}`;
    default:
      return '';
  }
}

export function inferProfileFromCheckIn(record: CheckInRecord): VisitorProfile {
  const ghefSites = new Set(['Coulommiers', 'Meaux', 'Marne-la-Vallee', 'Jouarre']);

  return {
    organization: ghefSites.has(record.site) ? 'ghef' : 'external',
    discipline: record.discipline,
    isManager: false,
    isIntern: false,
  };
}

function hasNonEmptyCheckInAnswer(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function hasRequiredCheckInAnswers(
  answers: object,
  requiredKeys: string[]
) {
  return requiredKeys.every((key) => hasNonEmptyCheckInAnswer(Object.getOwnPropertyDescriptor(answers, key)?.value));
}

export function isNonTechnicalCompetencyGridComplete(
  record: CheckInRecord,
  competencies: CheckInNonTechnicalCompetency[] = defaultCheckInNonTechnicalCompetencies
) {
  return hasRequiredCheckInAnswers(
    record.nonTechnicalCompetencyAnswers,
    competencies.map((competency) => competency.id)
  );
}
