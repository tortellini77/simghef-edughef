import { defaultAdminTemplates, seedPrograms } from '../data/formations';
import { defaultQualiopiEvidenceItems, getDefaultQualiopiIndicatorId } from '../data/qualiopi';
import { createClientId } from './id';
import { normalizeFiapEndAnswers, normalizeFiapStartAnswers } from './fiapUtils';
import { countActiveRegistrationParticipants } from './registrationParticipants';
import {
  AdminSession,
  AdminTemplates,
  CandidateQuestionnaireDefinition,
  CandidateQuestionnaireQuestion,
  CandidateQuestionnaireStage,
  CancellationStatus,
  CheckInDraft,
  CheckInRecord,
  DocumentDeliveryLog,
  DocumentCategory,
  DocumentDeliveryTiming,
  DocumentFamily,
  DocumentSubcategory,
  DocumentTemplate,
  GeneratedDocumentAppearanceKind,
  ProgramDocumentAssignment,
  ProgramQuestionnaireConfiguration,
  ProgramQuestionnaireConfigStage,
  ProgramScenarioSource,
  QualiopiEvidenceItem,
  QualiopiAuditWorkflowStatus,
  QualiopiEvidenceStatus,
  QualiopiScope,
  RegistrationRecord,
  RegistrationParticipant,
  SeatAvailability,
  TrainingCategory,
  TrainingProgram,
  TrainingSession,
  TrainingSubcategory,
  UserAccount,
  UserSession,
  VisitorCategory,
  VisitorDiscipline,
  VisitorProfile,
  WorkflowStatus,
} from '../types';

const STORAGE_KEYS = {
  dataVersion: 'simuweb_data_version',
  profile: 'simuweb_profile',
  profileConfirmed: 'simuweb_profile_confirmed',
  profileGateVersion: 'simuweb_profile_gate_version',
  programs: 'simuweb_programs',
  registrations: 'simuweb_registrations',
  checkIns: 'simuweb_checkins',
  checkInDraft: 'simuweb_checkin_draft',
  documentDeliveryLogs: 'simuweb_document_delivery_logs',
  templates: 'simuweb_templates',
  adminSession: 'simuweb_admin_session',
  userAccounts: 'simuweb_user_accounts',
  userSession: 'simuweb_user_session',
  qualiopiEvidence: 'simuweb_qualiopi_evidence',
};

const CURRENT_DATA_VERSION = 'server-only-business-state-2026-04-30';
const CURRENT_PROFILE_GATE_VERSION = 'visitor-gate-2026-04-23';
const memoryStorage = new Map<string, string>();

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getStorageItem(key: string): string | null {
  if (typeof window === 'undefined') {
    return memoryStorage.get(key) ?? null;
  }

  try {
    return window.localStorage.getItem(key) ?? memoryStorage.get(key) ?? null;
  } catch {
    return memoryStorage.get(key) ?? null;
  }
}

function setStorageItem(key: string, value: string) {
  memoryStorage.set(key, value);

  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Le repli mémoire permet de garder l'application utilisable si localStorage est bloqué ou saturé.
  }
}

function removeStorageItem(key: string) {
  memoryStorage.delete(key);

  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Rien à faire : la clé est déjà supprimée du repli mémoire.
  }
}

function getLegacyStorageItem(key: string) {
  return getStorageItem(key);
}

function normalizeStringList(value: unknown, fallback?: string[]): string[] | undefined {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }

  if (typeof value === 'string') {
    return value
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return fallback;
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') {
    return fallback;
  }

  const rawValue = getStorageItem(key);
  if (!rawValue) {
    return fallback;
  }

  try {
    return JSON.parse(rawValue) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  if (typeof window === 'undefined') {
    return;
  }

  setStorageItem(key, JSON.stringify(value));
}

export function readLocalJsonValue<T>(key: string, fallback: T): T {
  return readStorage<T>(key, fallback);
}

export function writeLocalJsonValue<T>(key: string, value: T) {
  writeStorage<T>(key, value);
}

export function removeLocalValue(key: string) {
  removeStorageItem(key);
}

function ensureCleanDataBaseline() {
  if (typeof window === 'undefined') {
    return;
  }

  if (getStorageItem(STORAGE_KEYS.dataVersion) === CURRENT_DATA_VERSION) {
    return;
  }

  removeStorageItem(STORAGE_KEYS.programs);
  removeStorageItem(STORAGE_KEYS.registrations);
  removeStorageItem(STORAGE_KEYS.checkIns);
  removeStorageItem(STORAGE_KEYS.documentDeliveryLogs);
  removeStorageItem(STORAGE_KEYS.templates);
  removeStorageItem(STORAGE_KEYS.userAccounts);
  removeStorageItem(STORAGE_KEYS.qualiopiEvidence);
  removeStorageItem(STORAGE_KEYS.checkInDraft);
  setStorageItem(STORAGE_KEYS.dataVersion, CURRENT_DATA_VERSION);
}

function hashPassword(value: string) {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33) ^ value.charCodeAt(index);
  }
  return `demo-${(hash >>> 0).toString(16)}`;
}

function normalizeLogin(value: string) {
  return value.trim().toLowerCase();
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

type LegacySessionQuestionnaireLinks = {
  preTestDocumentId?: string;
  postTestDocumentId?: string;
  satisfactionDocumentId?: string;
  followUpDocumentId?: string;
};

type PersistedTrainingProgram = Omit<TrainingProgram, 'category' | 'subcategories' | 'sessions' | 'qualiopiScope'> & {
  category?: TrainingCategory;
  subcategories?: TrainingSubcategory[];
  qualiopiScope?: QualiopiScope;
  documentAssignments?: ProgramDocumentAssignment[];
  questionnaires?: unknown;
  sessions: Array<
    TrainingSession & {
      customDocumentAssignments?: ProgramDocumentAssignment[];
      disabledProgramDocumentIds?: string[];
      questionnaireLinks?: LegacySessionQuestionnaireLinks;
    }
  >;
  theme?: string;
};

function inferAssignmentStage(
  assignment: Partial<ProgramDocumentAssignment> & Pick<ProgramDocumentAssignment, 'documentId' | 'deliveryTimings'>,
  documentCategoryById: Map<string, DocumentCategory>
): ProgramDocumentAssignment['stage'] {
  const timings = Array.isArray(assignment.deliveryTimings) ? assignment.deliveryTimings : [];

  if (assignment.stage) {
    return assignment.stage;
  }

  if (
    assignment.documentId === 'system-attestation-formation' ||
    assignment.documentId === 'system-feuille-emargement' ||
    documentCategoryById.get(assignment.documentId) === 'image_rights'
  ) {
    return 'day_of_training';
  }

  if (timings.includes('j_plus_30') || timings.includes('j_plus_90')) {
    return 'after_training';
  }

  return 'before_training';
}

function normalizeDocumentAssignment(
  assignment: Partial<ProgramDocumentAssignment> & Pick<ProgramDocumentAssignment, 'documentId' | 'deliveryTimings'>,
  documentCategoryById: Map<string, DocumentCategory>,
  documentMap: Map<string, DocumentTemplate>
): ProgramDocumentAssignment {
  const stage = inferAssignmentStage(assignment, documentCategoryById);
  const document = documentMap.get(assignment.documentId);
  const timings = Array.isArray(assignment.deliveryTimings) ? assignment.deliveryTimings : [];
  const defaultGeneratePdf =
    assignment.documentId === 'system-attestation-formation' ||
    assignment.documentId === 'system-feuille-emargement' ||
    documentCategoryById.get(assignment.documentId) === 'image_rights';

  return {
    documentId: assignment.documentId,
    audience: assignment.audience,
    stage,
    deliveryTimings: timings,
    generatePdf: typeof assignment.generatePdf === 'boolean' ? assignment.generatePdf : defaultGeneratePdf,
    sendByEmail:
      typeof assignment.sendByEmail === 'boolean'
        ? assignment.sendByEmail
        : timings.length > 0 || assignment.documentId === 'system-attestation-formation',
    displayOnTablet:
      typeof assignment.displayOnTablet === 'boolean'
        ? assignment.displayOnTablet
        : Boolean(
            document?.questionnaireStage &&
              (document.questionnaireStage === 'pre_test' ||
                document.questionnaireStage === 'post_test' ||
                document.questionnaireStage === 'satisfaction')
          ),
    tabletStepOrder:
      typeof assignment.tabletStepOrder === 'number' && Number.isFinite(assignment.tabletStepOrder)
        ? Math.max(1, Math.round(assignment.tabletStepOrder))
        : undefined,
  };
}

type PersistedAdminTemplates = Partial<AdminTemplates> & {
  documents?: Array<Partial<DocumentTemplate> & Pick<DocumentTemplate, 'id' | 'title' | 'category' | 'description' | 'content'>>;
};

const LEGACY_THEME_TAXONOMY: Record<string, { category: TrainingCategory; subcategories: TrainingSubcategory[] }> = {
  crise: {
    category: 'crisis',
    subcategories: [],
  },
  obstetrique: {
    category: 'crisis',
    subcategories: ['obstetrics'],
  },
  communication: {
    category: 'human_factors',
    subcategories: ['care_units'],
  },
  neo: {
    category: 'crisis',
    subcategories: ['pediatrics_neonatology'],
  },
  debriefing: {
    category: 'human_factors',
    subcategories: [],
  },
  admin: {
    category: 'procedures',
    subcategories: [],
  },
};

function isTrainingCategory(value: unknown): value is TrainingCategory {
  return value === 'crisis' || value === 'human_factors' || value === 'procedures' || value === 'regulatory';
}

function isTrainingSubcategory(value: unknown): value is TrainingSubcategory {
  return (
    value === 'obstetrics' ||
    value === 'pediatrics_neonatology' ||
    value === 'critical_care' ||
    value === 'psychiatry' ||
    value === 'care_units'
  );
}

function isQualiopiScope(value: unknown): value is QualiopiScope {
  return (
    value === 'out_of_scope' ||
    value === 'continuous_training' ||
    value === 'initial_training_internal' ||
    value === 'certifying_training' ||
    value === 'apprenticeship_cfa'
  );
}

function isQualiopiEvidenceStatus(value: unknown): value is QualiopiEvidenceStatus {
  return value === 'missing' || value === 'in_progress' || value === 'ready' || value === 'to_review';
}

function isQualiopiAuditWorkflowStatus(value: unknown): value is QualiopiAuditWorkflowStatus {
  return value === 'draft' || value === 'to_verify' || value === 'validated' || value === 'archived';
}

function normalizeVisitorProfile(value: unknown): VisitorProfile {
  const profile = isObjectRecord(value) ? value : {};
  const organization = profile.organization === 'external' ? 'external' : 'ghef';
  const discipline = profile.discipline === 'medical' ? 'medical' : 'paramedical';

  return {
    organization,
    discipline,
    isManager: profile.isManager === true,
    isIntern: profile.isIntern === true,
  };
}

function normalizeOptionalVisitorProfile(value: unknown): VisitorProfile | null {
  if (!isObjectRecord(value)) {
    return null;
  }

  const hasOrganization = value.organization === 'ghef' || value.organization === 'external';
  const hasDiscipline = value.discipline === 'medical' || value.discipline === 'paramedical';

  if (!hasOrganization || !hasDiscipline) {
    return null;
  }

  return normalizeVisitorProfile(value);
}

function normalizeCancellationStatus(value: unknown): CancellationStatus | undefined {
  return value === 'requested' || value === 'approved' || value === 'refused' ? value : undefined;
}

function normalizeWorkflowStatus(value: unknown): WorkflowStatus {
  return value === 'pending_manager_approval' || value === 'pending_head_validation' ? value : 'confirmed';
}

function normalizeRegistrationParticipant(value: Record<string, unknown>): RegistrationParticipant {
  return {
    firstName: asString(value.firstName),
    lastName: asString(value.lastName),
    email: asString(value.email),
    role: asString(value.role),
    site: asString(value.site),
    service: asString(value.service),
    cancellationStatus: normalizeCancellationStatus(value.cancellationStatus),
    cancellationRequestedAt: asString(value.cancellationRequestedAt) || undefined,
    cancellationReason: asString(value.cancellationReason) || undefined,
  };
}

function normalizeRegistrationRecord(value: unknown): RegistrationRecord | null {
  if (!isObjectRecord(value) || typeof value.id !== 'string') {
    return null;
  }

  const participants = Array.isArray(value.participants)
    ? value.participants.filter(isObjectRecord).map(normalizeRegistrationParticipant)
    : [];
  const workflowStatus = normalizeWorkflowStatus(value.workflowStatus);

  return {
    id: value.id,
    programId: asString(value.programId),
    sessionId: asString(value.sessionId),
    submittedAt: asString(value.submittedAt, new Date().toISOString()),
    requesterUserId: asString(value.requesterUserId) || undefined,
    profile: normalizeVisitorProfile(value.profile),
    requesterName: asString(value.requesterName),
    requesterEmail: asString(value.requesterEmail),
    requesterPhone: asString(value.requesterPhone),
    requesterService: asString(value.requesterService),
    requesterSite: asString(value.requesterSite),
    managerEmail: asString(value.managerEmail) || undefined,
    managerName: asString(value.managerName) || undefined,
    serviceHeadEmail: asString(value.serviceHeadEmail) || undefined,
    poleHeadEmail: asString(value.poleHeadEmail) || undefined,
    headValidationConfirmed: value.headValidationConfirmed === true,
    participants,
    workflowStatus,
    cancellationStatus: normalizeCancellationStatus(value.cancellationStatus),
    cancellationRequestedAt: asString(value.cancellationRequestedAt) || undefined,
    cancellationReason: asString(value.cancellationReason) || undefined,
  };
}

function normalizeCheckInRecord(value: unknown): CheckInRecord | null {
  if (!isObjectRecord(value) || typeof value.id !== 'string') {
    return null;
  }

  const discipline: VisitorDiscipline = value.discipline === 'medical' ? 'medical' : 'paramedical';

  return {
    id: value.id,
    programId: asString(value.programId),
    sessionId: asString(value.sessionId),
    submittedAt: asString(value.submittedAt, new Date().toISOString()),
    discipline,
    firstName: asString(value.firstName),
    lastName: asString(value.lastName),
    role: asString(value.role),
    site: asString(value.site),
    service: asString(value.service),
    email: asString(value.email),
    signatureDataUrl: asString(value.signatureDataUrl),
    imageConsent: value.imageConsent === 'refused' ? 'refused' : 'accepted',
    fiapStartAnswers: normalizeFiapStartAnswers(value.fiapStartAnswers),
    preTestAnswers: isObjectRecord(value.preTestAnswers) ? (value.preTestAnswers as Record<string, string>) : {},
    postTestAnswers: isObjectRecord(value.postTestAnswers) ? (value.postTestAnswers as Record<string, string>) : {},
    fiapEndAnswers: normalizeFiapEndAnswers(value.fiapEndAnswers),
    nonTechnicalCompetencyAnswers: isObjectRecord(value.nonTechnicalCompetencyAnswers)
      ? (value.nonTechnicalCompetencyAnswers as Record<string, string>)
      : {},
    satisfactionAnswers: isObjectRecord(value.satisfactionAnswers)
      ? (value.satisfactionAnswers as Record<string, string>)
      : {},
    completionConfirmed: value.completionConfirmed === true,
    checkedOutAt: asString(value.checkedOutAt) || undefined,
    checkedOutByRole:
      value.checkedOutByRole === 'admin' ||
      value.checkedOutByRole === 'secretary' ||
      value.checkedOutByRole === 'user' ||
      value.checkedOutByRole === 'system'
        ? value.checkedOutByRole
        : undefined,
    checkedOutByLabel: asString(value.checkedOutByLabel) || undefined,
  };
}

function normalizeSeatAvailability(value: unknown, fallback: SeatAvailability): SeatAvailability {
  if (!isObjectRecord(value)) {
    return fallback;
  }

  const total = Number(value.total);
  const available = Number(value.available);
  const resolvedTotal = Number.isFinite(total) ? total : fallback.total;
  const resolvedAvailable = Number.isFinite(available) ? available : fallback.available;

  return {
    total: resolvedTotal,
    available: Math.max(0, Math.min(resolvedTotal, resolvedAvailable)),
  };
}

function normalizeSeatMatrix(value: unknown, fallback: TrainingSession['seats']): TrainingSession['seats'] {
  const seats = isObjectRecord(value) ? value : {};

  return {
    capacityMode:
      seats.capacityMode === 'standard_13_split' || seats.capacityMode === 'top_13_shared'
        ? seats.capacityMode
        : 'by_profile',
    ghef_medical: normalizeSeatAvailability(seats.ghef_medical, fallback.ghef_medical),
    ghef_paramedical: normalizeSeatAvailability(seats.ghef_paramedical, fallback.ghef_paramedical),
    external_medical: normalizeSeatAvailability(seats.external_medical, fallback.external_medical),
    external_paramedical: normalizeSeatAvailability(seats.external_paramedical, fallback.external_paramedical),
  };
}

function inferDocumentClassification(document: Partial<DocumentTemplate>): {
  family: DocumentFamily;
  subcategory: DocumentSubcategory;
} {
  if (document.family && document.subcategory) {
    return {
      family: document.family,
      subcategory: document.subcategory,
    };
  }

  if (
    document.systemKind === 'attendance_certificate' ||
    document.systemKind === 'attendance_sheet' ||
    document.category === 'image_rights'
  ) {
    return { family: 'administrative', subcategory: 'certificates' };
  }

  if (document.category === 'participant_information') {
    return { family: 'administrative', subcategory: 'participant_convocation' };
  }

  if (document.questionnaireStage === 'pre_test') {
    return { family: 'pedagogical', subcategory: 'pre_test' };
  }

  if (document.questionnaireStage === 'post_test') {
    return { family: 'pedagogical', subcategory: 'post_test' };
  }

  if (document.questionnaireStage === 'satisfaction') {
    return { family: 'pedagogical', subcategory: 'satisfaction' };
  }

  if (document.category === 'remote_evaluation' || document.questionnaireStage === 'follow_up') {
    return { family: 'pedagogical', subcategory: 'remote_evaluation' };
  }

  return { family: 'pedagogical', subcategory: 'teaching_booklet' };
}

function normalizeDocumentTemplate(document: Partial<DocumentTemplate> & Pick<DocumentTemplate, 'id' | 'title' | 'category' | 'description' | 'content'>): DocumentTemplate {
  const classification = inferDocumentClassification(document);

  return {
    id: document.id,
    title: document.title,
    category: document.category,
    family: classification.family,
    subcategory: classification.subcategory,
    description: document.description,
    content: document.content,
    externalUrl: document.externalUrl,
    questionnaireStage: document.questionnaireStage,
    systemKind: document.systemKind,
    sourceFile: document.sourceFile,
    usageStages: document.usageStages,
    outputActions: document.outputActions,
  };
}

function mergeDocumentTemplateWithDefault(
  document: DocumentTemplate,
  defaultDocument?: DocumentTemplate
): DocumentTemplate {
  if (!defaultDocument) {
    return document;
  }

  const sourceFile = document.sourceFile ?? defaultDocument.sourceFile;

  return {
    ...document,
    sourceFile: sourceFile
      ? {
          ...sourceFile,
          ...document.sourceFile,
          mergeFields: document.sourceFile?.mergeFields ?? defaultDocument.sourceFile?.mergeFields,
          candidateInputFields:
            document.sourceFile?.candidateInputFields ?? defaultDocument.sourceFile?.candidateInputFields,
          candidateInputNote: document.sourceFile?.candidateInputNote ?? defaultDocument.sourceFile?.candidateInputNote,
        }
      : undefined,
    systemKind: document.systemKind ?? defaultDocument.systemKind,
    usageStages: document.usageStages ?? defaultDocument.usageStages,
    outputActions: document.outputActions ?? defaultDocument.outputActions,
  };
}

function extractLegacyQuestionnaireAssignments(
  questionnaireLinks: LegacySessionQuestionnaireLinks | undefined
): ProgramDocumentAssignment[] {
  if (!questionnaireLinks) {
    return [];
  }

  const mappings: Array<{
    documentId?: string;
    stage: ProgramDocumentAssignment['stage'];
    sendByEmail: boolean;
    displayOnTablet: boolean;
  }> = [
    {
      documentId: questionnaireLinks.preTestDocumentId,
      stage: 'before_training',
      sendByEmail: false,
      displayOnTablet: true,
    },
    {
      documentId: questionnaireLinks.postTestDocumentId,
      stage: 'day_of_training',
      sendByEmail: false,
      displayOnTablet: true,
    },
    {
      documentId: questionnaireLinks.satisfactionDocumentId,
      stage: 'day_of_training',
      sendByEmail: false,
      displayOnTablet: true,
    },
    {
      documentId: questionnaireLinks.followUpDocumentId,
      stage: 'after_training',
      sendByEmail: true,
      displayOnTablet: false,
    },
  ];

  return mappings
    .filter((item): item is typeof item & { documentId: string } => Boolean(item.documentId))
    .map((item) => ({
      documentId: item.documentId,
      stage: item.stage,
      deliveryTimings: [],
      generatePdf: false,
      sendByEmail: item.sendByEmail,
      displayOnTablet: item.displayOnTablet,
      tabletStepOrder: undefined,
    }));
}

function mergeDocumentAssignments(
  ...assignmentGroups: ProgramDocumentAssignment[][]
): ProgramDocumentAssignment[] {
  const merged = new Map<string, ProgramDocumentAssignment>();

  assignmentGroups.flat().forEach((assignment) => {
    if (!merged.has(assignment.documentId)) {
      merged.set(assignment.documentId, assignment);
      return;
    }

    const existing = merged.get(assignment.documentId)!;
    merged.set(assignment.documentId, {
      ...existing,
      stage: existing.stage,
      deliveryTimings: Array.from(new Set([...existing.deliveryTimings, ...assignment.deliveryTimings])),
      generatePdf: existing.generatePdf || assignment.generatePdf,
      sendByEmail: existing.sendByEmail || assignment.sendByEmail,
      displayOnTablet: existing.displayOnTablet || assignment.displayOnTablet,
      tabletStepOrder: existing.tabletStepOrder ?? assignment.tabletStepOrder,
    });
  });

  return Array.from(merged.values());
}

function normalizeProgramScenarioSources(value: unknown): ProgramScenarioSource[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index): ProgramScenarioSource | null => {
      if (typeof item !== 'object' || item === null) {
        return null;
      }

      const candidate = item as Record<string, unknown>;
      const sourceFileCandidate =
        typeof candidate.sourceFile === 'object' && candidate.sourceFile !== null
          ? (candidate.sourceFile as Record<string, unknown>)
          : null;
      const url = asString(sourceFileCandidate?.url);
      const fileName = asString(sourceFileCandidate?.fileName);
      if (!url || !fileName) {
        return null;
      }

      return {
        id: asString(candidate.id, `scenario-${index + 1}`),
        title: asString(candidate.title, `Scénario ${index + 1}`),
        summary: asString(candidate.summary),
        useForQuestionnaireGeneration: candidate.useForQuestionnaireGeneration !== false,
        sourceFile: {
          assetId: asString(sourceFileCandidate?.assetId) || undefined,
          kind:
            sourceFileCandidate?.kind === 'fillable_pdf' || sourceFileCandidate?.kind === 'tablet_candidate_pdf'
              ? sourceFileCandidate.kind
              : 'static_pdf',
          url,
          fileName,
          mimeType: asString(sourceFileCandidate?.mimeType) || undefined,
          size: typeof sourceFileCandidate?.size === 'number' ? sourceFileCandidate.size : undefined,
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

function normalizeProgramQuestionnaireOptions(
  value: unknown,
  fallbackOptions: AdminTemplates['candidateQuestionnaires']['pre_test']['questions'][number]['options']
) {
  if (!Array.isArray(value)) {
    return fallbackOptions;
  }

  const normalizedOptions = value
    .map((item, index) => {
      if (typeof item !== 'object' || item === null) {
        return null;
      }

      const candidate = item as Record<string, unknown>;
      const fallback = fallbackOptions[index];
      const id =
        typeof candidate.id === 'string' && candidate.id.trim()
          ? candidate.id.trim()
          : fallback?.id ?? `option-${index + 1}`;
      const label =
        typeof candidate.label === 'string' && candidate.label.trim()
          ? candidate.label.trim()
          : fallback?.label ?? '';
      const stringValue =
        typeof candidate.value === 'string' && candidate.value.trim()
          ? candidate.value.trim()
          : fallback?.value ?? id;
      const score =
        typeof candidate.score === 'number' && Number.isFinite(candidate.score)
          ? candidate.score
          : fallback?.score ?? 0;

      if (!label) {
        return null;
      }

      return {
        id,
        label,
        value: stringValue,
        score,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return normalizedOptions.length > 0 ? normalizedOptions : fallbackOptions;
}

function normalizeProgramQuestionnaireDefinition(
  stage: ProgramQuestionnaireConfigStage,
  value: unknown
): CandidateQuestionnaireDefinition {
  const fallback = defaultAdminTemplates.candidateQuestionnaires[stage];
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const questionsCandidate = Array.isArray(candidate.questions) ? candidate.questions : [];

  return {
    stage: fallback.stage,
    enabled: candidate.enabled !== false,
    title:
      typeof candidate.title === 'string' && candidate.title.trim() ? candidate.title : fallback.title,
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description
        : fallback.description,
    scoringMode: candidate.scoringMode === 'sum' ? 'sum' : fallback.scoringMode,
    questions: questionsCandidate
      .map((item, index): CandidateQuestionnaireQuestion | null => {
        if (typeof item !== 'object' || item === null) {
          return null;
        }

        const question = item as Record<string, unknown>;
        const fallbackQuestion = fallback.questions[index];
        const id =
          typeof question.id === 'string' && question.id.trim()
            ? question.id.trim()
            : fallbackQuestion?.id ?? `${stage}-question-${index + 1}`;
        const prompt =
          typeof question.prompt === 'string' && question.prompt.trim()
            ? question.prompt.trim()
            : fallbackQuestion?.prompt ?? '';
        const kind =
          question.kind === 'text'
            ? 'text'
            : question.kind === 'multiple_choice'
              ? 'multiple_choice'
              : 'single_choice';
        const evaluationMode =
          kind !== 'text' && question.evaluationMode === 'knowledge_check'
            ? 'knowledge_check'
            : fallbackQuestion?.evaluationMode === 'knowledge_check' && kind !== 'text'
              ? 'knowledge_check'
              : 'self_assessment';
        const audience =
          kind !== 'text' && evaluationMode === 'knowledge_check'
            ? question.audience === 'medical' || question.audience === 'paramedical'
              ? question.audience
              : fallbackQuestion?.audience === 'medical' || fallbackQuestion?.audience === 'paramedical'
                ? fallbackQuestion.audience
                : 'all'
            : 'all';
        const options =
          kind !== 'text'
            ? normalizeProgramQuestionnaireOptions(question.options, fallbackQuestion?.options ?? [])
            : [];
        const normalizedCorrectOptionValue =
          evaluationMode === 'knowledge_check' && kind === 'single_choice'
            ? typeof question.correctOptionValue === 'string' && question.correctOptionValue.trim()
              ? question.correctOptionValue.trim()
              : fallbackQuestion?.correctOptionValue ?? options[0]?.value ?? ''
            : '';
        const correctOptionValue =
          evaluationMode === 'knowledge_check' &&
          kind === 'single_choice' &&
          options.some((option) => option.value === normalizedCorrectOptionValue)
            ? normalizedCorrectOptionValue
            : evaluationMode === 'knowledge_check' && kind === 'single_choice'
              ? options[0]?.value ?? ''
              : '';
        const correctOptionValues =
          evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
            ? Array.from(
                new Set(
                    (
                      Array.isArray(question.correctOptionValues)
                        ? question.correctOptionValues
                        : typeof question.correctOptionValue === 'string' && question.correctOptionValue.trim()
                          ? [question.correctOptionValue]
                      : Array.isArray(fallbackQuestion?.correctOptionValues)
                        ? fallbackQuestion.correctOptionValues
                        : typeof fallbackQuestion?.correctOptionValue === 'string' &&
                            fallbackQuestion.correctOptionValue.trim()
                          ? [fallbackQuestion.correctOptionValue]
                        : []
                    )
                    .map((item) => (typeof item === 'string' ? item.trim() : ''))
                    .filter((item) => item.length > 0 && options.some((option) => option.value === item))
                )
              )
            : [];

        if (!prompt) {
          return null;
        }

        return {
          id,
          prompt,
          description:
            typeof question.description === 'string' && question.description.trim()
              ? question.description.trim()
              : fallbackQuestion?.description ?? '',
          kind,
          evaluationMode,
          audience,
          required: question.required !== false,
          placeholder:
            typeof question.placeholder === 'string' && question.placeholder.trim()
              ? question.placeholder.trim()
              : fallbackQuestion?.placeholder ?? '',
          options,
          correctOptionValue,
          correctOptionValues,
          correctionExplanation:
            evaluationMode === 'knowledge_check'
              ? typeof question.correctionExplanation === 'string' && question.correctionExplanation.trim()
                ? question.correctionExplanation.trim()
                : fallbackQuestion?.correctionExplanation ?? ''
              : '',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null),
  };
}

export function normalizeProgramQuestionnaireConfig(
  stage: ProgramQuestionnaireConfigStage,
  value: unknown
): ProgramQuestionnaireConfiguration | undefined {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  if (!candidate) {
    return undefined;
  }

  const sourceMode =
    candidate.sourceMode === 'url'
      ? 'url'
      : candidate.sourceMode === 'ai_generated'
        ? 'ai_generated'
        : 'json_import';
  const externalUrl =
    typeof candidate.externalUrl === 'string' && candidate.externalUrl.trim() ? candidate.externalUrl.trim() : undefined;
  const knowledgeAudiences = Array.isArray(candidate.knowledgeAudiences)
    ? Array.from(
        new Set(
          candidate.knowledgeAudiences.filter(
            (value): value is 'medical' | 'paramedical' => value === 'medical' || value === 'paramedical'
          )
        )
      )
    : undefined;

  if (sourceMode === 'url') {
    return externalUrl
      ? {
          stage,
          isActive: candidate.isActive !== false,
          sourceMode,
          externalUrl,
          knowledgeAudiences,
        }
      : undefined;
  }

  return {
    stage,
    isActive: candidate.isActive !== false,
    sourceMode,
    knowledgeAudiences,
    definition: normalizeProgramQuestionnaireDefinition(stage, candidate.definition ?? candidate),
  };
}

function normalizeProgram(program: PersistedTrainingProgram): TrainingProgram {
  const seedMatch = seedPrograms.find((seedProgram) => seedProgram.id === program.id);
  const seedSessions = seedMatch?.sessions ?? seedPrograms[0]?.sessions ?? [];
  const rawSessions: PersistedTrainingProgram['sessions'] = Array.isArray(program.sessions)
    ? program.sessions
    : seedSessions;
  const defaultDocumentMap = new Map(defaultAdminTemplates.documents.map((document) => [document.id, document]));
  const documentCategoryById = new Map(
    defaultAdminTemplates.documents.map((document) => [document.id, document.category])
  );
  const legacyTaxonomy =
    (typeof program.theme === 'string' ? LEGACY_THEME_TAXONOMY[program.theme] : undefined) ?? {
      category: 'procedures' as TrainingCategory,
      subcategories: [] as TrainingSubcategory[],
    };

  const category = isTrainingCategory(program.category)
    ? program.category
    : seedMatch?.category ?? legacyTaxonomy.category;
  const subcategories = Array.isArray(program.subcategories)
    ? Array.from(new Set(program.subcategories.filter(isTrainingSubcategory)))
    : seedMatch?.subcategories ?? legacyTaxonomy.subcategories;
  const baseAssignments = Array.isArray(program.documentAssignments)
    ? program.documentAssignments
        .filter((assignment): assignment is ProgramDocumentAssignment => Boolean(assignment?.documentId))
        .map((assignment) => normalizeDocumentAssignment(assignment, documentCategoryById, defaultDocumentMap))
    : seedMatch?.documentAssignments ?? [];
  const legacySessionAssignments = rawSessions.flatMap((session) => {
    const customAssignments = Array.isArray(session.customDocumentAssignments)
      ? session.customDocumentAssignments
          .filter((assignment): assignment is ProgramDocumentAssignment => Boolean(assignment?.documentId))
          .map((assignment) => normalizeDocumentAssignment(assignment, documentCategoryById, defaultDocumentMap))
      : [];
    const questionnaireAssignments = extractLegacyQuestionnaireAssignments(session.questionnaireLinks).map(
      (assignment) => normalizeDocumentAssignment(assignment, documentCategoryById, defaultDocumentMap)
    );

    return [...customAssignments, ...questionnaireAssignments];
  });
  const documentAssignments = mergeDocumentAssignments(baseAssignments, legacySessionAssignments);
  const { theme: _theme, questionnaires: _questionnaires, ...rest } = program;
  void _theme;
  void _questionnaires;

  return {
    ...rest,
    isActive: program.isActive !== false,
    heroImageUrl: program.heroImageUrl ?? seedMatch?.heroImageUrl,
    reference: program.reference ?? seedMatch?.reference,
    price: program.price ?? seedMatch?.price,
    inSituPricing: program.inSituPricing ?? seedMatch?.inSituPricing,
    location: program.location ?? seedMatch?.location,
    contactPhone: program.contactPhone ?? seedMatch?.contactPhone,
    contactEmail: program.contactEmail ?? seedMatch?.contactEmail,
    participantMin: program.participantMin ?? seedMatch?.participantMin,
    participantMax: program.participantMax ?? seedMatch?.participantMax,
    registrationDeadline: program.registrationDeadline ?? seedMatch?.registrationDeadline,
    registrationInstructions: normalizeStringList(program.registrationInstructions, seedMatch?.registrationInstructions),
    trainers: normalizeStringList(program.trainers, seedMatch?.trainers),
    pedagogicalManagers: normalizeStringList(program.pedagogicalManagers, seedMatch?.pedagogicalManagers),
    accessibility: program.accessibility ?? seedMatch?.accessibility,
    handicapContact: program.handicapContact ?? seedMatch?.handicapContact,
    qualiopiScope: isQualiopiScope(program.qualiopiScope)
      ? program.qualiopiScope
      : seedMatch?.qualiopiScope ?? 'continuous_training',
    category,
    subcategories,
    documentAssignments,
    scenarioSources: normalizeProgramScenarioSources(program.scenarioSources),
    questionnaireOverrides:
      program.questionnaireOverrides && typeof program.questionnaireOverrides === 'object'
        ? {
            ...(normalizeProgramQuestionnaireConfig('pre_test', program.questionnaireOverrides.pre_test)
              ? { pre_test: normalizeProgramQuestionnaireConfig('pre_test', program.questionnaireOverrides.pre_test) }
              : {}),
            ...(normalizeProgramQuestionnaireConfig('post_test', program.questionnaireOverrides.post_test)
              ? { post_test: normalizeProgramQuestionnaireConfig('post_test', program.questionnaireOverrides.post_test) }
              : {}),
            ...(normalizeProgramQuestionnaireConfig('follow_up', program.questionnaireOverrides.follow_up)
              ? { follow_up: normalizeProgramQuestionnaireConfig('follow_up', program.questionnaireOverrides.follow_up) }
              : {}),
          }
        : {},
    questionnaireMailSettings:
      program.questionnaireMailSettings && typeof program.questionnaireMailSettings === 'object'
        ? {
            sendPreTestCorrectionEmail: program.questionnaireMailSettings.sendPreTestCorrectionEmail === true,
            preTestCorrectionDeliveryTiming:
              program.questionnaireMailSettings.preTestCorrectionDeliveryTiming === 'after_pre_test'
                ? 'after_pre_test'
                : 'after_completion',
            sendPostTestCorrectionEmail: program.questionnaireMailSettings.sendPostTestCorrectionEmail === true,
            postTestCorrectionDeliveryTiming:
              program.questionnaireMailSettings.postTestCorrectionDeliveryTiming === 'after_post_test' ||
              program.questionnaireMailSettings.correctionDeliveryTiming === 'after_post_test'
                ? 'after_post_test'
                : 'after_completion',
          }
        : {
            sendPreTestCorrectionEmail: false,
            preTestCorrectionDeliveryTiming: 'after_completion',
            sendPostTestCorrectionEmail: false,
            postTestCorrectionDeliveryTiming: 'after_completion',
          },
    sessions: rawSessions.map((session, index) => ({
      id: asString(session.id, `${program.id}-session-${index + 1}`),
      date: asString(session.date),
      startTime: asString(session.startTime, '09:00'),
      endTime: asString(session.endTime, '17:00'),
      ...(typeof session.endDate === 'string' ? { endDate:session.endDate } : {}),
      site: asString(session.site, 'Centre de simulation SIMGHEF'),
      room: asString(session.room),
      seats: normalizeSeatMatrix(session.seats, seedSessions[0]?.seats ?? seedPrograms[0].sessions[0].seats),
    })),
  };
}

function normalizeAdminTemplates(templates: PersistedAdminTemplates | null): AdminTemplates {
  const baseTemplates = cloneValue(defaultAdminTemplates);
  if (!templates) {
    return baseTemplates;
  }

  const legacyGenericSatisfactionQuestionIds = new Set([
    'topics_quality',
    'topics_relevance',
    'duration_quality',
    'breaks_quality',
    'trainers_expertise',
    'animation_quality',
    'learning_pace',
    'transferability',
    'overall',
    'most_appreciated',
    'improvements',
  ]);

  const isLegacyGenericSatisfactionQuestionnaire = (value: unknown) => {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const questions = Array.isArray((value as Record<string, unknown>).questions)
      ? ((value as Record<string, unknown>).questions as unknown[])
      : [];
    if (questions.length !== legacyGenericSatisfactionQuestionIds.size) {
      return false;
    }

    const ids = questions
      .map((question) =>
        typeof question === 'object' && question !== null && typeof (question as { id?: unknown }).id === 'string'
          ? (question as { id: string }).id.trim()
          : ''
      )
      .filter((id) => id.length > 0);

    return (
      ids.length === legacyGenericSatisfactionQuestionIds.size &&
      ids.every((id) => legacyGenericSatisfactionQuestionIds.has(id))
    );
  };

  const normalizeCandidateQuestionnaireOptions = (
    value: unknown,
    fallbackOptions: AdminTemplates['candidateQuestionnaires']['pre_test']['questions'][number]['options']
  ) => {
    if (!Array.isArray(value)) {
      return fallbackOptions;
    }

    const normalizedOptions = value
      .map((item, index) => {
        if (typeof item !== 'object' || item === null) {
          return null;
        }

        const candidate = item as Record<string, unknown>;
        const fallback = fallbackOptions[index];
        const id =
          typeof candidate.id === 'string' && candidate.id.trim()
            ? candidate.id.trim()
            : fallback?.id ?? `option-${index + 1}`;
        const label =
          typeof candidate.label === 'string' && candidate.label.trim()
            ? candidate.label.trim()
            : fallback?.label ?? '';
        const stringValue =
          typeof candidate.value === 'string' && candidate.value.trim()
            ? candidate.value.trim()
            : fallback?.value ?? id;
        const score =
          typeof candidate.score === 'number' && Number.isFinite(candidate.score)
            ? candidate.score
            : fallback?.score ?? 0;

        if (!label) {
          return null;
        }

        return {
          id,
          label,
          value: stringValue,
          score,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return normalizedOptions.length > 0 ? normalizedOptions : fallbackOptions;
  };

  const normalizeCandidateQuestionnaireDefinition = (
    stage: CandidateQuestionnaireStage,
    value: unknown
  ): CandidateQuestionnaireDefinition => {
    const fallback = baseTemplates.candidateQuestionnaires[stage];
    const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
    const useUpdatedGenericSatisfaction =
      stage === 'satisfaction' && isLegacyGenericSatisfactionQuestionnaire(candidate);
    const questionsCandidate = useUpdatedGenericSatisfaction
      ? fallback.questions
      : Array.isArray(candidate.questions)
        ? candidate.questions
        : [];
    const scaleStyle =
      candidate.scaleStyle === 'numbers' ||
      candidate.scaleStyle === 'hearts' ||
      candidate.scaleStyle === 'stars' ||
      candidate.scaleStyle === 'dots'
        ? candidate.scaleStyle
        : fallback.scaleStyle;

    return {
      stage: fallback.stage,
      enabled: candidate.enabled !== false,
      title:
        !useUpdatedGenericSatisfaction && typeof candidate.title === 'string' && candidate.title.trim()
          ? candidate.title
          : fallback.title,
      description:
        !useUpdatedGenericSatisfaction &&
        typeof candidate.description === 'string' &&
        candidate.description.trim()
          ? candidate.description
          : fallback.description,
      scaleStyle,
      scoringMode: candidate.scoringMode === 'sum' ? 'sum' : fallback.scoringMode,
      questions: questionsCandidate
        .map((item, index): CandidateQuestionnaireQuestion | null => {
          if (typeof item !== 'object' || item === null) {
            return null;
          }

          const question = item as Record<string, unknown>;
          const fallbackQuestion = fallback.questions[index];
          const id =
            typeof question.id === 'string' && question.id.trim()
              ? question.id.trim()
              : fallbackQuestion?.id ?? `${stage}-question-${index + 1}`;
          const prompt =
            typeof question.prompt === 'string' && question.prompt.trim()
              ? question.prompt.trim()
              : fallbackQuestion?.prompt ?? '';
          const kind =
            question.kind === 'text'
              ? 'text'
              : question.kind === 'multiple_choice'
                ? 'multiple_choice'
                : 'single_choice';
          const evaluationMode =
            kind !== 'text' && question.evaluationMode === 'knowledge_check'
              ? 'knowledge_check'
              : fallbackQuestion?.evaluationMode === 'knowledge_check' && kind !== 'text'
                ? 'knowledge_check'
                : 'self_assessment';
          const audience =
            kind !== 'text' && evaluationMode === 'knowledge_check'
              ? question.audience === 'medical' || question.audience === 'paramedical'
                ? question.audience
                : fallbackQuestion?.audience === 'medical' || fallbackQuestion?.audience === 'paramedical'
                  ? fallbackQuestion.audience
                  : 'all'
              : 'all';
          const options =
            kind !== 'text'
              ? normalizeCandidateQuestionnaireOptions(question.options, fallbackQuestion?.options ?? [])
              : [];
          const normalizedCorrectOptionValue =
            evaluationMode === 'knowledge_check' && kind === 'single_choice'
              ? typeof question.correctOptionValue === 'string' && question.correctOptionValue.trim()
                ? question.correctOptionValue.trim()
                : fallbackQuestion?.correctOptionValue ?? options[0]?.value ?? ''
              : '';
          const correctOptionValue =
            evaluationMode === 'knowledge_check' &&
            kind === 'single_choice' &&
            options.some((option) => option.value === normalizedCorrectOptionValue)
              ? normalizedCorrectOptionValue
              : evaluationMode === 'knowledge_check' && kind === 'single_choice'
                ? options[0]?.value ?? ''
                : '';
          const correctOptionValues =
            evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
              ? Array.from(
                  new Set(
                    (
                      Array.isArray(question.correctOptionValues)
                        ? question.correctOptionValues
                        : typeof question.correctOptionValue === 'string' && question.correctOptionValue.trim()
                          ? [question.correctOptionValue]
                      : Array.isArray(fallbackQuestion?.correctOptionValues)
                        ? fallbackQuestion.correctOptionValues
                        : typeof fallbackQuestion?.correctOptionValue === 'string' &&
                            fallbackQuestion.correctOptionValue.trim()
                          ? [fallbackQuestion.correctOptionValue]
                        : []
                    )
                      .map((item) => (typeof item === 'string' ? item.trim() : ''))
                      .filter((item) => item.length > 0 && options.some((option) => option.value === item))
                  )
                )
              : [];

          if (!prompt) {
            return null;
          }

          return {
            id,
            prompt,
            description:
              typeof question.description === 'string' && question.description.trim()
                ? question.description.trim()
                : fallbackQuestion?.description ?? '',
            kind,
            evaluationMode,
            audience,
            required: question.required !== false,
            placeholder:
              typeof question.placeholder === 'string' && question.placeholder.trim()
                ? question.placeholder.trim()
                : fallbackQuestion?.placeholder ?? '',
            options,
            correctOptionValue,
            correctOptionValues,
            correctionExplanation:
              evaluationMode === 'knowledge_check'
                ? typeof question.correctionExplanation === 'string' && question.correctionExplanation.trim()
                  ? question.correctionExplanation.trim()
                  : fallbackQuestion?.correctionExplanation ?? ''
                : '',
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    };
  };

  const defaultDocumentMap = new Map(baseTemplates.documents.map((document) => [document.id, document]));
  const existingDocuments = Array.isArray(templates.documents)
    ? templates.documents
        .map(normalizeDocumentTemplate)
        .map((document) => mergeDocumentTemplateWithDefault(document, defaultDocumentMap.get(document.id)))
    : [];
  const mergedDocuments = [
    ...existingDocuments,
    ...baseTemplates.documents.filter(
      (defaultDocument) => !existingDocuments.some((existingDocument) => existingDocument.id === defaultDocument.id)
    ),
  ];
  const generatedDocumentSettings = { ...baseTemplates.generatedDocumentSettings };
  const generatedDocumentKinds: GeneratedDocumentAppearanceKind[] = [
    'session_attendance_sheet',
    'attendance_certificate',
    'fiap_end',
    'image_rights',
    'non_technical_competencies',
  ];

  for (const documentKind of generatedDocumentKinds) {
    const defaults = baseTemplates.generatedDocumentSettings[documentKind];
    const candidate = templates.generatedDocumentSettings?.[documentKind];
    generatedDocumentSettings[documentKind] = {
      includeDocumentTitle:
        typeof candidate?.includeDocumentTitle === 'boolean'
          ? candidate.includeDocumentTitle
          : defaults.includeDocumentTitle,
      includeCenterHeader:
        typeof candidate?.includeCenterHeader === 'boolean' ? candidate.includeCenterHeader : defaults.includeCenterHeader,
      includeCenterLogo:
        typeof candidate?.includeCenterLogo === 'boolean' ? candidate.includeCenterLogo : defaults.includeCenterLogo,
      includeSignatory:
        typeof candidate?.includeSignatory === 'boolean' ? candidate.includeSignatory : defaults.includeSignatory,
      includeSignatorySignature:
        typeof candidate?.includeSignatorySignature === 'boolean'
          ? candidate.includeSignatorySignature
          : defaults.includeSignatorySignature,
      includeCenterStamp:
        typeof candidate?.includeCenterStamp === 'boolean' ? candidate.includeCenterStamp : defaults.includeCenterStamp,
    };
  }

  return {
    ...baseTemplates,
    attendanceCertificate: templates.attendanceCertificate ?? baseTemplates.attendanceCertificate,
    attendanceSheetTemplate: templates.attendanceSheetTemplate ?? baseTemplates.attendanceSheetTemplate,
    certificateReference: templates.certificateReference ?? baseTemplates.certificateReference,
    signatoryName: templates.signatoryName ?? baseTemplates.signatoryName,
    signatoryTitle: templates.signatoryTitle ?? baseTemplates.signatoryTitle,
    centerSignatureDataUrl: templates.centerSignatureDataUrl ?? baseTemplates.centerSignatureDataUrl,
    signatorySignatureDataUrl:
      templates.signatorySignatureDataUrl ?? baseTemplates.signatorySignatureDataUrl,
    centerStampDataUrl: templates.centerStampDataUrl ?? baseTemplates.centerStampDataUrl,
    generatedDocumentSettings,
    checkInNonTechnicalCompetencies: Array.isArray(templates.checkInNonTechnicalCompetencies)
      ? templates.checkInNonTechnicalCompetencies
          .filter(
            (item): item is NonNullable<typeof item> =>
              Boolean(item && typeof item.id === 'string' && item.id.trim() && typeof item.label === 'string' && item.label.trim())
          )
          .map((item) => ({
            id: item.id.trim(),
            label: item.label.trim(),
          }))
      : baseTemplates.checkInNonTechnicalCompetencies,
    candidateQuestionnaires: {
      pre_test: normalizeCandidateQuestionnaireDefinition(
        'pre_test',
        (templates as Partial<AdminTemplates>).candidateQuestionnaires?.pre_test
      ),
      post_test: normalizeCandidateQuestionnaireDefinition(
        'post_test',
        (templates as Partial<AdminTemplates>).candidateQuestionnaires?.post_test
      ),
      satisfaction: normalizeCandidateQuestionnaireDefinition(
        'satisfaction',
        (templates as Partial<AdminTemplates>).candidateQuestionnaires?.satisfaction
      ),
      follow_up: normalizeCandidateQuestionnaireDefinition(
        'follow_up',
        (templates as Partial<AdminTemplates>).candidateQuestionnaires?.follow_up
      ),
    },
    documents: mergedDocuments,
  };
}

function normalizeQualiopiEvidenceItem(item: Partial<QualiopiEvidenceItem>): QualiopiEvidenceItem | null {
  if (!item.id || !item.title || !item.criterionId) {
    return null;
  }

  const now = new Date().toISOString();

  const status = isQualiopiEvidenceStatus(item.status) ? item.status : 'missing';

  return {
    id: item.id,
    criterionId: item.criterionId,
    indicatorId:
      typeof item.indicatorId === 'string' && item.indicatorId.trim().length > 0
        ? item.indicatorId
        : getDefaultQualiopiIndicatorId(item.criterionId),
    title: item.title,
    expectedEvidence: item.expectedEvidence ?? '',
    owner: item.owner ?? '',
    dueDate: item.dueDate ?? '',
    status,
    auditWorkflowStatus: isQualiopiAuditWorkflowStatus(item.auditWorkflowStatus)
      ? item.auditWorkflowStatus
      : status === 'ready' || status === 'to_review'
        ? 'to_verify'
        : 'draft',
    relatedProgramId: item.relatedProgramId ?? '',
    ...(item.relatedTrainerUserId ? { relatedTrainerUserId:item.relatedTrainerUserId } : {}),
    relatedDocumentTitle: item.relatedDocumentTitle ?? '',
    reminderNote: item.reminderNote ?? '',
    sourceKind: item.sourceKind === 'automatic' ? 'automatic' : 'manual',
    proposalKey:
      typeof item.proposalKey === 'string' && item.proposalKey.trim().length > 0 ? item.proposalKey : undefined,
    createdAt: item.createdAt ?? now,
    updatedAt: item.updatedAt ?? now,
  };
}

function normalizeQualiopiEvidenceItems(
  items: Partial<QualiopiEvidenceItem>[],
  appendMissingDefaults: boolean
): QualiopiEvidenceItem[] {
  const normalizedItems = items
    .map(normalizeQualiopiEvidenceItem)
    .filter((item): item is QualiopiEvidenceItem => Boolean(item));

  if (!appendMissingDefaults) {
    return normalizedItems;
  }

  const missingDefaultItems = defaultQualiopiEvidenceItems.filter(
    (defaultItem) => !normalizedItems.some((item) => item.id === defaultItem.id)
  );

  return [...normalizedItems, ...cloneValue(missingDefaultItems)];
}

function readLegacyProfile(): VisitorProfile | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const organization = getLegacyStorageItem('userType');
  const discipline = getLegacyStorageItem('personnelType');

  if (!organization || !discipline) {
    return null;
  }

  return {
    organization: organization === 'ghef' ? 'ghef' : 'external',
    discipline: discipline === 'medical' ? 'medical' : 'paramedical',
    isManager: false,
    isIntern: getLegacyStorageItem('isInterne') === 'true',
  };
}

export function buildVisitorCategory(profile: VisitorProfile | null): VisitorCategory | null {
  if (!profile) {
    return null;
  }

  if (profile.organization === 'ghef' && profile.discipline === 'medical') {
    return 'ghef_medical';
  }
  if (profile.organization === 'ghef' && profile.discipline === 'paramedical') {
    return 'ghef_paramedical';
  }
  if (profile.organization === 'external' && profile.discipline === 'medical') {
    return 'external_medical';
  }
  return 'external_paramedical';
}

export function getProfileLabel(profile: VisitorProfile | null): string {
  if (!profile) {
    return 'Profil visiteur non défini';
  }

  const organizationLabel = profile.organization === 'ghef' ? 'GHEF' : 'Hors GHEF';
  const disciplineLabel = profile.discipline === 'medical' ? 'médical' : 'paramédical';
  const extras = [
    profile.isManager ? 'cadre de santé' : '',
    profile.isIntern ? 'interne' : '',
  ]
    .filter(Boolean)
    .join(', ');

  return extras ? `${organizationLabel} ${disciplineLabel} - ${extras}` : `${organizationLabel} ${disciplineLabel}`;
}

export function getVisitorProfile(): VisitorProfile | null {
  const profile = readStorage<VisitorProfile | null>(STORAGE_KEYS.profile, null);
  const normalizedProfile = normalizeOptionalVisitorProfile(profile);
  if (normalizedProfile) {
    if (JSON.stringify(profile) !== JSON.stringify(normalizedProfile)) {
      saveVisitorProfile(normalizedProfile);
    }
    return normalizedProfile;
  }

  if (profile !== null && typeof window !== 'undefined') {
    removeStorageItem(STORAGE_KEYS.profile);
  }

  const legacyProfile = readLegacyProfile();
  if (legacyProfile) {
    saveVisitorProfile(legacyProfile);
  }
  return legacyProfile;
}

export function saveVisitorProfile(profile: VisitorProfile | null) {
  if (typeof window === 'undefined') {
    return;
  }

  if (!profile) {
    removeStorageItem(STORAGE_KEYS.profile);
    return;
  }

  writeStorage(STORAGE_KEYS.profile, profile);
}

export function isVisitorProfileConfirmed() {
  return readStorage<boolean>(STORAGE_KEYS.profileConfirmed, false) === true;
}

export function isVisitorProfileGateUpToDate() {
  return getStorageItem(STORAGE_KEYS.profileGateVersion) === CURRENT_PROFILE_GATE_VERSION;
}

export function saveVisitorProfileConfirmed(confirmed: boolean) {
  if (!confirmed) {
    removeStorageItem(STORAGE_KEYS.profileConfirmed);
    removeStorageItem(STORAGE_KEYS.profileGateVersion);
    return;
  }

  writeStorage(STORAGE_KEYS.profileConfirmed, true);
  setStorageItem(STORAGE_KEYS.profileGateVersion, CURRENT_PROFILE_GATE_VERSION);
}

export function getPrograms(): TrainingProgram[] {
  ensureCleanDataBaseline();

  const rawPrograms = readStorage<unknown>(STORAGE_KEYS.programs, []);
  const storedPrograms = Array.isArray(rawPrograms) ? (rawPrograms as PersistedTrainingProgram[]) : [];
  if (storedPrograms.length > 0) {
    let programs: TrainingProgram[];
    try {
      programs = storedPrograms
        .filter((program): program is PersistedTrainingProgram => isObjectRecord(program) && typeof program.id === 'string')
        .map(normalizeProgram);
    } catch {
      const fallbackPrograms = cloneValue(seedPrograms);
      writeStorage(STORAGE_KEYS.programs, fallbackPrograms);
      return fallbackPrograms;
    }

    const missingSeedPrograms = seedPrograms.filter(
      (seedProgram) => !programs.some((storedProgram) => storedProgram.id === seedProgram.id)
    );
    const shouldPersist =
      missingSeedPrograms.length > 0 || JSON.stringify(storedPrograms) !== JSON.stringify(programs);

    if (!shouldPersist) {
      return programs;
    }

    const mergedPrograms = [...programs, ...cloneValue(missingSeedPrograms)];
    writeStorage(STORAGE_KEYS.programs, mergedPrograms);
    return mergedPrograms;
  }

  const initialPrograms = cloneValue(seedPrograms);
  writeStorage(STORAGE_KEYS.programs, initialPrograms);
  return initialPrograms;
}

export function savePrograms(programs: TrainingProgram[]) {
  writeStorage(STORAGE_KEYS.programs, programs);
}

export function getRegistrations(): RegistrationRecord[] {
  ensureCleanDataBaseline();
  const rawRegistrations = readStorage<unknown>(STORAGE_KEYS.registrations, []);
  if (!Array.isArray(rawRegistrations)) {
    writeStorage(STORAGE_KEYS.registrations, []);
    return [];
  }

  const registrations = rawRegistrations
    .map(normalizeRegistrationRecord)
    .filter((registration): registration is RegistrationRecord => Boolean(registration));

  if (JSON.stringify(rawRegistrations) !== JSON.stringify(registrations)) {
    writeStorage(STORAGE_KEYS.registrations, registrations);
  }

  return registrations;
}

export function saveRegistrations(registrations: RegistrationRecord[]) {
  writeStorage(STORAGE_KEYS.registrations, registrations);
}

export function getCheckIns(): CheckInRecord[] {
  ensureCleanDataBaseline();
  const rawCheckIns = readStorage<unknown>(STORAGE_KEYS.checkIns, []);
  if (!Array.isArray(rawCheckIns)) {
    writeStorage(STORAGE_KEYS.checkIns, []);
    return [];
  }

  const checkIns = rawCheckIns
    .map(normalizeCheckInRecord)
    .filter((checkIn): checkIn is CheckInRecord => Boolean(checkIn));

  if (JSON.stringify(rawCheckIns) !== JSON.stringify(checkIns)) {
    writeStorage(STORAGE_KEYS.checkIns, checkIns);
  }

  return checkIns;
}

export function saveCheckIns(checkIns: CheckInRecord[]) {
  writeStorage(STORAGE_KEYS.checkIns, checkIns);
}

function normalizeDocumentDeliveryTiming(value: unknown): DocumentDeliveryTiming | undefined {
  return value === 'on_registration' ||
    value === 'one_month_before' ||
    value === 'j_minus_15' ||
    value === 'j_minus_7' ||
    value === 'j_minus_3' ||
    value === 'j_plus_30' ||
    value === 'j_plus_90'
    ? value
    : undefined;
}

export function getDocumentDeliveryLogs(): DocumentDeliveryLog[] {
  ensureCleanDataBaseline();
  const rawLogs = readStorage<unknown>(STORAGE_KEYS.documentDeliveryLogs, []);
  if (!Array.isArray(rawLogs)) {
    writeStorage(STORAGE_KEYS.documentDeliveryLogs, []);
    return [];
  }

  const logs = rawLogs
    .filter(isObjectRecord)
    .map(
      (log): DocumentDeliveryLog => ({
        id: asString(log.id, createClientId()),
        programId: asString(log.programId),
        sessionId: asString(log.sessionId),
        documentId: asString(log.documentId),
        stage: (asString(log.stage) as DocumentDeliveryLog['stage']) || 'before_training',
        timing: normalizeDocumentDeliveryTiming(log.timing),
        channel: (asString(log.channel) as DocumentDeliveryLog['channel']) || 'email',
        status: (asString(log.status) as DocumentDeliveryLog['status']) || 'scheduled',
        updatedAt: asString(log.updatedAt, new Date().toISOString()),
        actorRole: (asString(log.actorRole) as DocumentDeliveryLog['actorRole']) || 'system',
        note: asString(log.note) || undefined,
        recipientCount: typeof log.recipientCount === 'number' ? log.recipientCount : undefined,
      })
    )
    .filter((log) => log.programId && log.sessionId && log.documentId);

  if (JSON.stringify(rawLogs) !== JSON.stringify(logs)) {
    writeStorage(STORAGE_KEYS.documentDeliveryLogs, logs);
  }

  return logs;
}

export function saveDocumentDeliveryLogs(logs: DocumentDeliveryLog[]) {
  writeStorage(STORAGE_KEYS.documentDeliveryLogs, logs);
}

export function upsertDocumentDeliveryLog(
  input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string }
): DocumentDeliveryLog[] {
  const logs = getDocumentDeliveryLogs();
  const nextLog: DocumentDeliveryLog = {
    ...input,
    id: createClientId(),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };

  const existingIndex = logs.findIndex(
    (log) =>
      log.programId === input.programId &&
      log.sessionId === input.sessionId &&
      log.documentId === input.documentId &&
      log.stage === input.stage &&
      log.timing === input.timing &&
      log.channel === input.channel
  );

  const nextLogs =
    existingIndex >= 0
      ? logs.map((log, index) => (index === existingIndex ? { ...log, ...nextLog, id: log.id } : log))
      : [...logs, nextLog];

  saveDocumentDeliveryLogs(nextLogs);
  return nextLogs.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

const emptyCheckInDraft: CheckInDraft = {
  draftId: '',
  sessionId: '',
  discipline: 'paramedical',
  firstName: '',
  lastName: '',
  role: '',
  site: '',
  service: '',
  email: '',
  signatureDataUrl: '',
  imageConsent: 'accepted',
  fiapStartAnswers: {
    programObjectives: [],
    personalObjectives: [],
  },
  preTestAnswers: {},
  postTestAnswers: {},
  fiapEndAnswers: {
    programObjectiveResults: [],
    personalObjectiveResults: [],
  },
  nonTechnicalCompetencyAnswers: {},
  satisfactionAnswers: {},
  completionConfirmed: false,
};

export function getCheckInDraft(): CheckInDraft {
  ensureCleanDataBaseline();
  const expiryKey = `${STORAGE_KEYS.checkInDraft}_expires_at`;
  const expiresAt = Number(getStorageItem(expiryKey));
  if (expiresAt && expiresAt <= Date.now()) {
    removeStorageItem(STORAGE_KEYS.checkInDraft);
    removeStorageItem(expiryKey);
  }
  const draft = readStorage<Partial<CheckInDraft>>(STORAGE_KEYS.checkInDraft, emptyCheckInDraft);
  if (!expiresAt && draft?.draftId) setStorageItem(expiryKey, String(Date.now() + 30 * 86400000));
  return {
    ...emptyCheckInDraft,
    ...(draft ?? {}),
    fiapStartAnswers: normalizeFiapStartAnswers(draft?.fiapStartAnswers),
    preTestAnswers:
      draft && typeof draft.preTestAnswers === 'object' && draft.preTestAnswers !== null ? draft.preTestAnswers : {},
    postTestAnswers:
      draft && typeof draft.postTestAnswers === 'object' && draft.postTestAnswers !== null ? draft.postTestAnswers : {},
    fiapEndAnswers: normalizeFiapEndAnswers(draft?.fiapEndAnswers),
    nonTechnicalCompetencyAnswers:
      draft &&
      typeof draft.nonTechnicalCompetencyAnswers === 'object' &&
      draft.nonTechnicalCompetencyAnswers !== null
        ? draft.nonTechnicalCompetencyAnswers
        : {},
    satisfactionAnswers:
      draft && typeof draft.satisfactionAnswers === 'object' && draft.satisfactionAnswers !== null
        ? draft.satisfactionAnswers
        : {},
    completionConfirmed: draft?.completionConfirmed === true,
  };
}

export function saveCheckInDraft(draft: CheckInDraft) {
  setStorageItem(`${STORAGE_KEYS.checkInDraft}_expires_at`, String(Date.now() + 30 * 86400000));
  writeStorage(STORAGE_KEYS.checkInDraft, draft);
}

export function clearCheckInDraft() {
  if (typeof window === 'undefined') {
    return;
  }
  removeStorageItem(STORAGE_KEYS.checkInDraft);
}

export function getAdminTemplates(): AdminTemplates {
  ensureCleanDataBaseline();

  const storedTemplates = readStorage<PersistedAdminTemplates | null>(STORAGE_KEYS.templates, null);
  const templates = normalizeAdminTemplates(storedTemplates);
  if (storedTemplates && JSON.stringify(storedTemplates) === JSON.stringify(templates)) {
    return templates;
  }

  writeStorage(STORAGE_KEYS.templates, templates);
  return templates;
}

export function saveAdminTemplates(templates: AdminTemplates) {
  writeStorage(STORAGE_KEYS.templates, templates);
}

export function getQualiopiEvidenceItems(): QualiopiEvidenceItem[] {
  ensureCleanDataBaseline();

  if (typeof window === 'undefined') {
    return cloneValue(defaultQualiopiEvidenceItems);
  }

  const rawValue = getStorageItem(STORAGE_KEYS.qualiopiEvidence);
  if (rawValue === null) {
    const defaultItems = cloneValue(defaultQualiopiEvidenceItems);
    writeStorage(STORAGE_KEYS.qualiopiEvidence, defaultItems);
    return defaultItems;
  }

  const rawItems = readStorage<unknown>(STORAGE_KEYS.qualiopiEvidence, []);
  const storedItems = Array.isArray(rawItems) ? (rawItems as Partial<QualiopiEvidenceItem>[]) : [];
  const items = normalizeQualiopiEvidenceItems(storedItems, false);

  if (JSON.stringify(storedItems) !== JSON.stringify(items)) {
    writeStorage(STORAGE_KEYS.qualiopiEvidence, items);
  }

  return items;
}

export function saveQualiopiEvidenceItems(items: QualiopiEvidenceItem[]) {
  writeStorage(STORAGE_KEYS.qualiopiEvidence, items);
}

export function getAdminSession(): AdminSession | null {
  const session = readStorage<AdminSession | boolean | null>(STORAGE_KEYS.adminSession, null);
  if (
    session !== null &&
    typeof session === 'object' &&
    (session.role === 'admin' || session.role === 'secretary') &&
    typeof session.username === 'string'
  ) {
    return session;
  }

  if (typeof window !== 'undefined') {
    removeStorageItem(STORAGE_KEYS.adminSession);
  }

  return null;
}

export function saveAdminSession(session: AdminSession | null) {
  if (session === null) {
    if (typeof window === 'undefined') {
      return;
    }
    removeStorageItem(STORAGE_KEYS.adminSession);
    return;
  }

  writeStorage(STORAGE_KEYS.adminSession, session);
}

export function getUserAccounts(): UserAccount[] {
  const rawAccounts = readStorage<unknown>(STORAGE_KEYS.userAccounts, []);
  if (!Array.isArray(rawAccounts)) {
    return [];
  }

  return rawAccounts
    .filter(isObjectRecord)
    .map((account): UserAccount => ({
      id: asString(account.id, createClientId()),
      login: normalizeLogin(asString(account.login)),
      email: normalizeLogin(asString(account.email)),
      fullName: asString(account.fullName),
      phone: asString(account.phone),
      site: asString(account.site),
      service: asString(account.service),
      professionalProfile: normalizeOptionalVisitorProfile(account.professionalProfile),
      passwordHash: asString(account.passwordHash),
      createdAt: asString(account.createdAt, new Date().toISOString()),
      resetToken: asString(account.resetToken) || undefined,
      resetTokenExpiresAt: asString(account.resetTokenExpiresAt) || undefined,
    }))
    .filter((account) => account.id && account.login && account.email && account.passwordHash);
}

function saveUserAccounts(accounts: UserAccount[]) {
  writeStorage(STORAGE_KEYS.userAccounts, accounts);
}

export function getUserSession(): UserSession | null {
  const session = readStorage<UserSession | null>(STORAGE_KEYS.userSession, null);
  if (
    isObjectRecord(session) &&
    typeof session.userId === 'string' &&
    typeof session.login === 'string' &&
    typeof session.email === 'string' &&
    typeof session.fullName === 'string'
  ) {
    return {
      userId: session.userId,
      login: session.login,
      email: session.email,
      fullName: session.fullName,
      accountRole: session.accountRole === 'trainer' ? 'trainer' : 'participant',
    };
  }

  if (typeof window !== 'undefined') {
    removeStorageItem(STORAGE_KEYS.userSession);
  }

  return null;
}

export function saveUserSession(session: UserSession | null) {
  if (session === null) {
    if (typeof window === 'undefined') {
      return;
    }
    removeStorageItem(STORAGE_KEYS.userSession);
    return;
  }

  writeStorage(STORAGE_KEYS.userSession, session);
}

export function clearLegacyClientAccessState() {
  removeStorageItem(STORAGE_KEYS.profile);
  removeStorageItem(STORAGE_KEYS.profileConfirmed);
  removeStorageItem(STORAGE_KEYS.adminSession);
  removeStorageItem(STORAGE_KEYS.userSession);
}

export function createUserAccount(input: {
  login: string;
  email: string;
  fullName: string;
  phone: string;
  site: string;
  service: string;
  password: string;
  professionalProfile?: VisitorProfile | null;
}): { ok: true; session: UserSession } | { ok: false; message: string } {
  const accounts = getUserAccounts();
  const login = normalizeLogin(input.login);
  const email = normalizeLogin(input.email);

  if (!login || !email || !input.fullName.trim() || input.password.length < 8) {
    return {
      ok: false,
      message: 'Merci de renseigner un login, un e-mail, un nom et un mot de passe d au moins 8 caracteres.',
    };
  }

  if (accounts.some((account) => normalizeLogin(account.login) === login)) {
    return { ok: false, message: 'Ce login est deja utilise.' };
  }

  if (accounts.some((account) => normalizeLogin(account.email) === email)) {
    return { ok: false, message: 'Un compte existe deja avec cet e-mail.' };
  }

  const account: UserAccount = {
    id: createClientId(),
    login,
    email,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    site: input.site.trim(),
    service: input.service.trim(),
    professionalProfile: input.professionalProfile ?? null,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };

  saveUserAccounts([...accounts, account]);

  const session: UserSession = {
    userId: account.id,
    login: account.login,
    email: account.email,
    fullName: account.fullName,
    accountRole: 'participant',
  };
  saveUserSession(session);
  return { ok: true, session };
}

export function getUserAccountById(userId: string): UserAccount | null {
  return getUserAccounts().find((account) => account.id === userId) ?? null;
}

export function updateUserAccount(input: {
  userId: string;
  login: string;
  email: string;
  fullName: string;
  phone: string;
  site: string;
  service: string;
  professionalProfile: VisitorProfile | null;
  currentPassword?: string;
  password?: string;
}): { ok: true; session: UserSession; account: UserAccount } | { ok: false; message: string } {
  const accounts = getUserAccounts();
  const account = accounts.find((item) => item.id === input.userId);

  if (!account) {
    return { ok: false, message: 'Compte introuvable.' };
  }

  const login = normalizeLogin(input.login);
  const email = normalizeLogin(input.email);

  if (!login || !email || !input.fullName.trim()) {
    return { ok: false, message: 'Merci de renseigner un login, un e-mail et un nom.' };
  }

  if (input.password && input.password.length > 0 && input.password.length < 8) {
    return { ok: false, message: 'Le mot de passe doit contenir au moins 8 caracteres.' };
  }

  if (input.password && input.password.length > 0) {
    if (!input.currentPassword) {
      return { ok: false, message: 'Merci de renseigner votre mot de passe actuel pour le modifier.' };
    }

    if (account.passwordHash !== hashPassword(input.currentPassword)) {
      return { ok: false, message: 'Le mot de passe actuel est incorrect.' };
    }
  }

  if (accounts.some((item) => item.id !== input.userId && normalizeLogin(item.login) === login)) {
    return { ok: false, message: 'Ce login est deja utilise.' };
  }

  if (accounts.some((item) => item.id !== input.userId && normalizeLogin(item.email) === email)) {
    return { ok: false, message: 'Un compte existe deja avec cet e-mail.' };
  }

  const updatedAccount: UserAccount = {
    ...account,
    login,
    email,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    site: input.site.trim(),
    service: input.service.trim(),
    professionalProfile: input.professionalProfile,
    passwordHash: input.password ? hashPassword(input.password) : account.passwordHash,
  };

  saveUserAccounts(accounts.map((item) => (item.id === input.userId ? updatedAccount : item)));

  const session: UserSession = {
    userId: updatedAccount.id,
    login: updatedAccount.login,
    email: updatedAccount.email,
    fullName: updatedAccount.fullName,
    accountRole: 'participant',
  };
  saveUserSession(session);

  return {
    ok: true,
    session,
    account: updatedAccount,
  };
}

export function authenticateUser(loginOrEmail: string, password: string): {
  ok: true;
  session: UserSession;
} | { ok: false; message: string } {
  const normalizedLogin = normalizeLogin(loginOrEmail);
  const account = getUserAccounts().find(
    (item) => normalizeLogin(item.login) === normalizedLogin || normalizeLogin(item.email) === normalizedLogin
  );

  if (!account || account.passwordHash !== hashPassword(password)) {
    return { ok: false, message: 'Login/e-mail ou mot de passe incorrect.' };
  }

  const session: UserSession = {
    userId: account.id,
    login: account.login,
    email: account.email,
    fullName: account.fullName,
    accountRole: 'participant',
  };
  saveUserSession(session);
  return { ok: true, session };
}

export function requestUserPasswordReset(email: string): {
  ok: true;
  message: string;
  token: string;
} | { ok: false; message: string } {
  const normalizedEmail = normalizeLogin(email);
  const accounts = getUserAccounts();
  const account = accounts.find((item) => normalizeLogin(item.email) === normalizedEmail);

  if (!account) {
    return { ok: false, message: 'Aucun compte ne correspond a cet e-mail.' };
  }

  const token = createClientId();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const nextAccounts = accounts.map((item) =>
    item.id === account.id ? { ...item, resetToken: token, resetTokenExpiresAt: expiresAt } : item
  );
  saveUserAccounts(nextAccounts);

  return {
    ok: true,
    token,
    message:
      'Lien de reinitialisation genere. En production, ce lien sera envoye par e-mail via le serveur mail.',
  };
}

export function resetUserPassword(token: string, password: string): { ok: true; message: string } | { ok: false; message: string } {
  if (password.length < 8) {
    return { ok: false, message: 'Le mot de passe doit contenir au moins 8 caracteres.' };
  }

  const accounts = getUserAccounts();
  const account = accounts.find((item) => item.resetToken === token);
  if (!account || !account.resetTokenExpiresAt || new Date(account.resetTokenExpiresAt).getTime() < Date.now()) {
    return { ok: false, message: 'Lien de reinitialisation invalide ou expire.' };
  }

  saveUserAccounts(
    accounts.map((item) =>
      item.id === account.id
        ? {
            ...item,
            passwordHash: hashPassword(password),
            resetToken: undefined,
            resetTokenExpiresAt: undefined,
          }
        : item
    )
  );

  return { ok: true, message: 'Mot de passe mis a jour. Vous pouvez maintenant vous connecter.' };
}

export function getSeatForProfile(
  session: TrainingSession,
  profile: VisitorProfile | null
): SeatAvailability | null {
  const category = buildVisitorCategory(profile);
  if (!category) {
    return null;
  }

  if (session.seats.capacityMode === 'top_13_shared') {
    return session.seats.ghef_medical;
  }

  if (session.seats.capacityMode === 'standard_13_split') {
    return profile?.discipline === 'medical' ? session.seats.ghef_medical : session.seats.ghef_paramedical;
  }

  return session.seats[category];
}

export function isProgramAccessible(program: TrainingProgram, profile: VisitorProfile | null): boolean {
  const category = buildVisitorCategory(profile);
  if (!category) {
    return true;
  }

  return program.sessions.some((session) => {
    const seat = getSeatForProfile(session, profile);
    return Boolean(seat && seat.total > 0);
  });
}

export function getNextSessionForProfile(
  program: TrainingProgram,
  profile: VisitorProfile | null
): TrainingSession | null {
  const category = buildVisitorCategory(profile);
  const sortedSessions = [...program.sessions].sort((left, right) => left.date.localeCompare(right.date));

  if (!category) {
    return sortedSessions[0] ?? null;
  }

  const availableSession = sortedSessions.find((session) => {
    const seats = getSeatForProfile(session, profile);
    if (!seats) {
      return false;
    }
    return seats.total > 0 && seats.available > 0;
  });

  if (availableSession) {
    return availableSession;
  }

  return sortedSessions.find((session) => (getSeatForProfile(session, profile)?.total ?? 0) > 0) ?? null;
}

function getSharedCapacityCategories(session: TrainingSession, category: VisitorCategory): VisitorCategory[] {
  if (session.seats.capacityMode === 'top_13_shared') {
    return ['ghef_medical', 'ghef_paramedical', 'external_medical', 'external_paramedical'];
  }

  if (session.seats.capacityMode === 'standard_13_split') {
    return category.endsWith('_medical')
      ? ['ghef_medical', 'external_medical']
      : ['ghef_paramedical', 'external_paramedical'];
  }

  return [category];
}

function adjustSessionSeatAvailability(
  session: TrainingSession,
  category: VisitorCategory,
  delta: number
): TrainingSession['seats'] {
  const categories = getSharedCapacityCategories(session, category);
  const anchor = session.seats[categories[0]];
  if (!anchor) {
    return session.seats;
  }

  const nextAvailable = Math.max(0, Math.min(anchor.total, anchor.available + delta));
  return categories.reduce<TrainingSession['seats']>(
    (seats, targetCategory) => ({
      ...seats,
      [targetCategory]: {
        ...seats[targetCategory],
        available: nextAvailable,
      },
    }),
    session.seats
  );
}

export function getEffectiveSessionDocumentAssignments(
  program: Pick<TrainingProgram, 'documentAssignments'>,
  session?: unknown
): ProgramDocumentAssignment[] {
  void session;
  return program.documentAssignments.filter((assignment) => assignment.audience !== 'trainer');
}

export function upsertProgram(program: TrainingProgram): TrainingProgram[] {
  const programs = getPrograms();
  const existingIndex = programs.findIndex((item) => item.id === program.id);

  let nextPrograms: TrainingProgram[];
  if (existingIndex >= 0) {
    nextPrograms = programs.map((item) => (item.id === program.id ? program : item));
  } else {
    nextPrograms = [program, ...programs];
  }

  savePrograms(nextPrograms);
  return nextPrograms;
}

export function deleteProgram(programId: string): {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
} {
  const programs = getPrograms().filter((program) => program.id !== programId);
  const registrations = getRegistrations().filter((registration) => registration.programId !== programId);
  const checkIns = getCheckIns().filter((checkIn) => checkIn.programId !== programId);

  savePrograms(programs);
  saveRegistrations(registrations);
  saveCheckIns(checkIns);

  return {
    programs,
    registrations,
    checkIns,
  };
}

export function appendRegistration(record: RegistrationRecord): {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
} {
  const category = buildVisitorCategory(record.profile);
  const reservedSeats = Math.max(countActiveRegistrationParticipants(record), 1);
  const shouldReserveSeats = record.workflowStatus === 'confirmed';

  const programs = shouldReserveSeats
    ? getPrograms().map((program) => {
        if (program.id !== record.programId || !category) {
          return program;
        }

        return {
          ...program,
          sessions: program.sessions.map((session) => {
            if (session.id !== record.sessionId) {
              return session;
            }

            if (!session.seats[category]) {
              return session;
            }
            return {
              ...session,
              seats: adjustSessionSeatAvailability(session, category, -reservedSeats),
            };
          }),
        };
      })
    : getPrograms();

  const registrations = [...getRegistrations(), record];
  savePrograms(programs);
  saveRegistrations(registrations);
  return { programs, registrations };
}

export function confirmRegistration(registrationId: string): {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
} {
  const registrations = getRegistrations();
  const target = registrations.find((registration) => registration.id === registrationId);

  if (!target || target.workflowStatus === 'confirmed') {
    return {
      programs: getPrograms(),
      registrations,
    };
  }

  const category = buildVisitorCategory(target.profile);
  const reservedSeats = Math.max(countActiveRegistrationParticipants(target), 1);

  const nextPrograms = category
    ? getPrograms().map((program) => {
        if (program.id !== target.programId) {
          return program;
        }

        return {
          ...program,
          sessions: program.sessions.map((session) => {
            if (session.id !== target.sessionId) {
              return session;
            }

            if (!session.seats[category]) {
              return session;
            }
            return {
              ...session,
              seats: adjustSessionSeatAvailability(session, category, -reservedSeats),
            };
          }),
        };
      })
    : getPrograms();

  const nextRegistrations: RegistrationRecord[] = registrations.map((registration) =>
    registration.id === registrationId ? { ...registration, workflowStatus: 'confirmed' } : registration
  );

  savePrograms(nextPrograms);
  saveRegistrations(nextRegistrations);

  return {
    programs: nextPrograms,
    registrations: nextRegistrations,
  };
}

export function deleteRegistration(registrationId: string): {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
} {
  const registrations = getRegistrations();
  const target = registrations.find((registration) => registration.id === registrationId);

  if (!target) {
    return {
      programs: getPrograms(),
      registrations,
    };
  }

  const category = buildVisitorCategory(target.profile);
  const releasedSeats = Math.max(countActiveRegistrationParticipants(target), 1);
  const shouldReleaseSeats = target.workflowStatus === 'confirmed' && Boolean(category);

  const programs = shouldReleaseSeats
    ? getPrograms().map((program) => {
        if (program.id !== target.programId || !category) {
          return program;
        }

        return {
          ...program,
          sessions: program.sessions.map((session) => {
            if (session.id !== target.sessionId) {
              return session;
            }

            if (!session.seats[category]) {
              return session;
            }
            return {
              ...session,
              seats: adjustSessionSeatAvailability(session, category, releasedSeats),
            };
          }),
        };
      })
    : getPrograms();

  const nextRegistrations = registrations.filter((registration) => registration.id !== registrationId);

  savePrograms(programs);
  saveRegistrations(nextRegistrations);

  return {
    programs,
    registrations: nextRegistrations,
  };
}

export function requestRegistrationCancellation(
  registrationId: string,
  reason: string,
  participantIndex?: number
): RegistrationRecord[] {
  const registrations = getRegistrations();
  const nextRegistrations = registrations.map((registration) =>
    registration.id === registrationId
      ? {
          ...registration,
          participants:
            typeof participantIndex === 'number'
              ? registration.participants.map((participant, index) =>
                  index === participantIndex
                    ? {
                        ...participant,
                        cancellationStatus: 'requested' as const,
                        cancellationRequestedAt: new Date().toISOString(),
                        cancellationReason: reason.trim(),
                      }
                    : participant
                )
              : registration.participants,
          cancellationStatus: 'requested' as const,
          cancellationRequestedAt: new Date().toISOString(),
          cancellationReason: reason.trim(),
        }
      : registration
  );

  saveRegistrations(nextRegistrations);
  return nextRegistrations;
}

export function appendCheckIn(record: CheckInRecord): CheckInRecord[] {
  const existing = getCheckIns();
  const nextCheckIns = existing.some((checkIn) => checkIn.id === record.id)
    ? existing.map((checkIn) => (checkIn.id === record.id ? record : checkIn))
    : [...existing, record];
  saveCheckIns(nextCheckIns);
  return nextCheckIns;
}

export function resetDemoData(): {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  templates: AdminTemplates;
  documentDeliveryLogs: DocumentDeliveryLog[];
} {
  if (typeof window !== 'undefined') {
    removeStorageItem(STORAGE_KEYS.profile);
    removeStorageItem(STORAGE_KEYS.profileConfirmed);
    removeStorageItem(STORAGE_KEYS.profileGateVersion);
    removeStorageItem(STORAGE_KEYS.checkInDraft);
    removeStorageItem('userType');
    removeStorageItem('personnelType');
    removeStorageItem('isInterne');
    removeStorageItem(STORAGE_KEYS.userAccounts);
    removeStorageItem(STORAGE_KEYS.userSession);
    removeStorageItem(STORAGE_KEYS.qualiopiEvidence);
  }

  const programs = cloneValue(seedPrograms);
  const registrations: RegistrationRecord[] = [];
  const checkIns: CheckInRecord[] = [];
  const documentDeliveryLogs: DocumentDeliveryLog[] = [];
  const templates = cloneValue(defaultAdminTemplates);

  savePrograms(programs);
  saveRegistrations(registrations);
  saveCheckIns(checkIns);
  saveDocumentDeliveryLogs(documentDeliveryLogs);
  saveAdminTemplates(templates);
  saveQualiopiEvidenceItems(cloneValue(defaultQualiopiEvidenceItems));
  saveAdminSession(null);
  if (typeof window !== 'undefined') {
    setStorageItem(STORAGE_KEYS.dataVersion, CURRENT_DATA_VERSION);
  }

  return { programs, registrations, checkIns, templates, documentDeliveryLogs };
}

export function getSessionTotals(session: TrainingSession) {
  if (session.seats.capacityMode === 'top_13_shared') {
    return session.seats.ghef_medical;
  }

  if (session.seats.capacityMode === 'standard_13_split') {
    return {
      total: session.seats.ghef_medical.total + session.seats.ghef_paramedical.total,
      available: session.seats.ghef_medical.available + session.seats.ghef_paramedical.available,
    };
  }

  return [
    session.seats.ghef_medical,
    session.seats.ghef_paramedical,
    session.seats.external_medical,
    session.seats.external_paramedical,
  ].reduce(
    (accumulator, seat) => {
      accumulator.total += seat.total;
      accumulator.available += seat.available;
      return accumulator;
    },
    { total: 0, available: 0 }
  );
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  if (typeof window === 'undefined') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 250);
}

export function downloadCsvFile(filename: string, rows: Array<string[] | Record<string, unknown>>) {
  if (rows.length === 0) {
    downloadTextFile(filename, '\uFEFF', 'text/csv;charset=utf-8');
    return;
  }

  const normalizedRows: string[][] = Array.isArray(rows[0])
    ? (rows as string[][])
    : [
        Object.keys(rows[0] as Record<string, unknown>),
        ...(rows as Record<string, unknown>[]).map((row) =>
          Object.keys(rows[0] as Record<string, unknown>).map((key) => {
            const value = row[key];
            return value == null ? '' : String(value);
          })
        ),
      ];

  const content = `\uFEFF${normalizedRows.map((row) => row.map(escapeCsvValue).join(';')).join('\n')}`;
  downloadTextFile(filename, content, 'text/csv;charset=utf-8');
}

export function triggerDownloadFromUrl(url: string, filename?: string) {
  if (typeof window === 'undefined') {
    return;
  }

  const link = document.createElement('a');
  link.href = url;
  if (filename) {
    link.download = filename;
  }
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.click();
}

function escapeCsvValue(value: string) {
  const normalized = String(value ?? '');
  if (normalized.includes(';') || normalized.includes('"') || normalized.includes('\n')) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }

  return normalized;
}
