import {
  ActivityLog,
  ActivityLogActorRole,
  ACTIVITY_LOG_ACTION_LABELS,
  AdminAccessProfile,
  AdminAccountDetails,
  AdminTemplates,
  AiInsightsChart,
  AiInsightsChartDatum,
  AiInsightsReport,
  AiInsightsReportSection,
  AiInsightsReportMode,
  AiInsightsSuggestionProposal,
  AdminSession,
  CheckInJourneyFixedStep,
  CheckInDraft,
  CheckInLiveMediaAudience,
  CheckInLiveMedia,
  CheckInRecord,
  CheckInSessionStatus,
  CandidateImprovementAction,
  CandidateImprovementActionsState,
  CandidateImprovementActionSource,
  CandidateImprovementFeedbackEntry,
  CandidateQuestionnaireDefinition,
  CandidateQuestionnaireQuestion,
  SessionCandidateRosterEntry,
  TrainerAttendanceRecord,
  DocumentSourceFile,
  DocumentCategory,
  DocumentFamily,
  DocumentLifecycleStage,
  DocumentOutputAction,
  DocumentSourceKind,
  DocumentSubcategory,
  DocumentSystemKind,
  QuestionnaireStage,
  ProgramQuestionnaireConfiguration,
  ProgramQuestionnaireConfigStage,
  ProgramQuestionnaireMailSettings,
  ProgramQuestionnaireOverrides,
  QualiopiCriterionId,
  SeatAvailability,
  DocumentDeliveryLog,
  DocumentTemplate,
  FollowUpQuestionnaireCampaign,
  FollowUpQuestionnaireResponse,
  PublicFollowUpQuestionnaireContext,
  GeneratedDocumentAppearanceKind,
  MailJobRecord,
  QualiopiAuditCampaign,
  QualiopiEvidenceAttachment,
  QualiopiEvidenceItem,
  RegistrationRecord,
  SessionGeneratedDocument,
  SiteTextHighlight,
  TrainingProgram,
  TrainingProgramJourneyStep,
  TrainerSession,
  TrainerMission,
  TrainingSession,
  UserAccountDetails,
  UserSession,
  VisitorProfile,
} from '../types';
import { DEFAULT_ADMIN_PERMISSIONS, DEFAULT_SECRETARY_PERMISSIONS, normalizeAdminPermissions } from './adminAccess';
import { getDefaultQualiopiIndicatorId } from '../data/qualiopi';
import { normalizeActivityLogAction } from './activityLogContracts';
import { getSiteVariant } from './siteVariant';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_SUBCATEGORIES,
  QUALIOPI_AUDIT_WORKFLOW_STATUSES,
  QUALIOPI_EVIDENCE_STATUSES,
} from './domainConstants';
import { normalizeFiapEndAnswers, normalizeFiapStartAnswers } from './fiapUtils';
import {
  defaultAdminTemplates,
  defaultCheckInNonTechnicalCompetencies,
  defaultSiteEvent,
  defaultSiteHome,
  defaultSiteMedia,
  defaultSiteResults,
} from '../data/formations';

interface TrainingProgramsApiResponse {
  ok: boolean;
  programs?: TrainingProgram[];
}

function getAdminTemplateVariantHeader() {
  const variant = getSiteVariant();
  return variant === 'conferences' ? 'conferences' : 'simghef';
}

interface TrainingProgramApiResponse {
  ok: boolean;
  program?: TrainingProgram;
  error?: string;
  message?: string;
}

interface RegistrationsApiResponse {
  ok: boolean;
  registrations?: RegistrationRecord[];
  nextCursor?: string | null;
}

interface CheckInsApiResponse {
  ok: boolean;
  checkIns?: CheckInRecord[];
}

interface CheckInSessionStatusesApiResponse {
  ok: boolean;
  statuses?: CheckInSessionStatus[];
}

interface TrainerAttendanceApiResponse {
  ok: boolean;
  records?: TrainerAttendanceRecord[];
  error?: string;
  message?: string;
}

interface SessionCandidateRosterApiResponse {
  ok: boolean;
  records?: SessionCandidateRosterEntry[];
  error?: string;
  message?: string;
}

interface SessionGeneratedDocumentsApiResponse {
  ok: boolean;
  documents?: SessionGeneratedDocument[];
}

interface RegistrationApiResponse {
  ok: boolean;
  registration?: RegistrationRecord;
  error?: string;
  message?: string;
}

interface CheckInApiResponse {
  ok: boolean;
  checkIn?: CheckInRecord;
  status?: CheckInSessionStatus | null;
  error?: string;
  message?: string;
}

interface CheckInDraftApiResponse {
  ok: boolean;
  draft?: CheckInDraft;
  error?: string;
  message?: string;
}

interface AiInsightsApiResponse {
  ok?: boolean;
  message?: string;
  error?: string;
  generator?: 'gemini' | 'openai' | 'fallback';
  model?: string | null;
  report?: unknown;
}

interface CheckInLiveMediaApiResponse {
  ok: boolean;
  media?: CheckInLiveMedia | null;
  error?: string;
  message?: string;
}

interface DocumentDeliveryLogsApiResponse {
  ok: boolean;
  logs?: DocumentDeliveryLog[];
}

interface DocumentDeliveryLogApiResponse {
  ok: boolean;
  log?: DocumentDeliveryLog;
  error?: string;
  message?: string;
}

interface AdminTemplatesApiResponse {
  ok: boolean;
  templates?: AdminTemplates;
  error?: string;
  message?: string;
}

interface AdminTemplateDocumentApiResponse {
  ok: boolean;
  templates?: AdminTemplates;
  document?: DocumentTemplate;
  error?: string;
  message?: string;
}

interface UploadedAssetApiResponse {
  ok: boolean;
  asset?: {
    assetId: string;
    url: string;
    fileName: string;
    mimeType?: string;
    size?: number;
  };
  error?: string;
  message?: string;
}

interface UploadedAssetChunkApiResponse extends UploadedAssetApiResponse {
  complete?: boolean;
  receivedChunkCount?: number;
  chunkCount?: number;
}

interface QualiopiEvidenceApiResponse {
  ok: boolean;
  items?: QualiopiEvidenceItem[];
  hasStoredState?: boolean;
}

interface QualiopiAuditCampaignsApiResponse {
  ok: boolean;
  campaigns?: QualiopiAuditCampaign[];
  campaign?: QualiopiAuditCampaign;
  message?: string;
  error?: string;
}

interface CandidateImprovementActionsApiResponse {
  ok?: boolean;
  state?: unknown;
  hasStoredState?: boolean;
  message?: string;
  error?: string;
}

interface UserSessionApiResponse {
  ok: boolean;
  session?: UserSession;
  account?: UserAccountDetails;
  message?: string;
}

interface AdminSessionApiResponse {
  ok: boolean;
  session?: AdminSession;
  message?: string;
}

interface AdminAccessProfilesApiResponse {
  ok: boolean;
  profiles?: AdminAccessProfile[];
  profile?: AdminAccessProfile;
  message?: string;
  error?: string;
}

interface AdminAccountsApiResponse {
  ok: boolean;
  accounts?: AdminAccountDetails[];
  account?: AdminAccountDetails;
  message?: string;
  error?: string;
}

function normalizeSiteTextHighlights(value: unknown, legacyHighlight = ''): SiteTextHighlight[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item !== 'object' || item === null) {
          return null;
        }

        const candidate = item as Record<string, unknown>;
        const text = typeof candidate.text === 'string' ? candidate.text.trim() : '';
        const tone = candidate.tone;

        if (!text) {
          return null;
        }

        if (tone !== 'blue' && tone !== 'fire' && tone !== 'emerald' && tone !== 'rose') {
          return { text, tone: 'blue' as const };
        }

        return { text, tone };
      })
      .filter((item): item is SiteTextHighlight => Boolean(item));
  }

  const normalizedLegacyHighlight = typeof legacyHighlight === 'string' ? legacyHighlight.trim() : '';
  return normalizedLegacyHighlight ? [{ text: normalizedLegacyHighlight, tone: 'blue' }] : [];
}

function mergeSiteTextHighlights(...groups: Array<SiteTextHighlight[] | undefined>) {
  const seen = new Set<string>();
  const merged: SiteTextHighlight[] = [];

  groups.forEach((group) => {
    (group ?? []).forEach((item) => {
      const text = item.text.trim();
      if (!text || seen.has(text)) {
        return;
      }

      seen.add(text);
      merged.push(item);
    });
  });

  return merged;
}

interface UserAccountApiResponse {
  ok: boolean;
  account?: UserAccountDetails;
  session?: UserSession;
  message?: string;
}

interface UserAccountsApiResponse {
  ok: boolean;
  accounts?: UserAccountDetails[];
  message?: string;
}

interface FollowUpQuestionnairesApiResponse {
  ok: boolean;
  responses?: FollowUpQuestionnaireResponse[];
  response?: FollowUpQuestionnaireResponse;
  context?: PublicFollowUpQuestionnaireContext;
  message?: string;
  error?: string;
}

interface FollowUpCampaignsApiResponse {
  ok: boolean;
  campaigns?: FollowUpQuestionnaireCampaign[];
  campaign?: FollowUpQuestionnaireCampaign | null;
  message?: string;
  error?: string;
}

interface ClientContextApiResponse {
  ok: boolean;
  userSession?: UserSession | null;
  userAccount?: UserAccountDetails | null;
  adminSession?: AdminSession | null;
  trainerSession?: TrainerSession | null;
  visitorProfile?: VisitorProfile | null;
  visitorProfileConfirmed?: boolean;
}

interface PasswordResetRequestApiResponse {
  ok: boolean;
  token?: string;
  message?: string;
}

interface PasswordResetApiResponse {
  ok: boolean;
  message?: string;
}

interface BasicMutationApiResponse {
  ok: boolean;
  message?: string;
  error?: string;
}

interface ActivityLogsApiResponse {
  ok: boolean;
  logs?: ActivityLog[];
}

interface MailJobsApiResponse {
  ok: boolean;
  jobs?: MailJobRecord[];
  message?: string;
}

export interface ActivityActorInput {
  role: ActivityLogActorRole;
  label?: string;
}

export interface UserAccountInput {
  login: string;
  email: string;
  fullName: string;
  phone: string;
  site: string;
  service: string;
  password: string;
  professionalProfile?: VisitorProfile | null;
}

export type UserAuthResult =
  | { ok: true; session: UserSession; account?: UserAccountDetails; message?: string }
  | { ok: false; message: string; serverUnavailable?: boolean };

export interface UserAccountUpdateInput {
  login?: string;
  email?: string;
  fullName?: string;
  phone?: string;
  site?: string;
  service?: string;
  professionalProfile?: VisitorProfile | null;
  currentPassword?: string;
  password?: string;
}

export type UserAccountUpdateResult =
  | { ok: true; session: UserSession; account: UserAccountDetails }
  | { ok: false; message: string; serverUnavailable?: boolean };

export type PasswordResetRequestResult =
  | { ok: true; message: string; token?: string }
  | { ok: false; message: string; serverUnavailable?: boolean };

export type PasswordResetResult =
  | { ok: true; message: string }
  | { ok: false; message: string; serverUnavailable?: boolean };

export interface UserComplaintInput {
  category: string;
  subject: string;
  description: string;
  expectedResolution: string;
  relatedRegistrationId?: string;
  relatedRegistrationLabel?: string;
  consent: boolean;
}

export type UserComplaintResult =
  | { ok: true; message: string }
  | { ok: false; message: string; serverUnavailable?: boolean };

export interface MailJobRecipientInput {
  email: string;
  name?: string;
}

export interface MailJobQueueInput {
  jobKind: 'password_reset' | 'document_delivery' | 'manual';
  recipients: MailJobRecipientInput[];
  subject: string;
  bodyText: string;
  relatedUserId?: string;
  relatedProgramId?: string;
  relatedSessionId?: string;
  metadata?: Record<string, unknown>;
  actor?: ActivityActorInput;
}

export type MailJobQueueResult =
  | { ok: true; jobs: MailJobRecord[]; message: string }
  | { ok: false; message: string; serverUnavailable?: boolean };

export type UserAccountDeleteResult =
  | { ok: true; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean };

export type AdminAuthResult =
  | { ok: true; session: AdminSession }
  | { ok: false; message: string; serverUnavailable?: boolean };

export type TrainerAuthResult =
  | { ok: true; session: TrainerSession }
  | { ok: false; message: string; serverUnavailable?: boolean };

function authenticateLocalDemoAdmin(username: string, password: string): AdminAuthResult {
  const normalizedUsername = username.trim().toLocaleLowerCase('fr');
  const account =
    (normalizedUsername === 'admin' || normalizedUsername === 'administrateur') && password === 'simuweb-demo'
      ? {
          role: 'admin' as const,
          username: 'admin',
          email: 'admin@simghef.local',
          label: 'Administrateur local',
          profileId: 'profile-admin-full',
          profileLabel: 'Administrateur complet',
          permissions: DEFAULT_ADMIN_PERMISSIONS,
        }
      : (normalizedUsername === 'secretaire' || normalizedUsername === 'secrétaire') &&
          password === 'simuweb-secretaire'
        ? {
            role: 'secretary' as const,
            username: 'secretaire',
            email: 'secretaire@simghef.local',
            label: 'Secrétaire locale',
            profileId: 'profile-secretary-standard',
            profileLabel: 'Secrétariat standard',
            permissions: DEFAULT_SECRETARY_PERMISSIONS,
          }
        : null;

  return account
    ? { ok: true, session: account }
    : { ok: false, message: 'Identifiants administrateur invalides.' };
}

export interface ClientContextResult {
  userSession: UserSession | null;
  userAccount: UserAccountDetails | null;
  adminSession: AdminSession | null;
  trainerSession: TrainerSession | null;
  visitorProfile: VisitorProfile | null;
  visitorProfileConfirmed: boolean;
}

export interface AdminPasswordUpdateInput {
  targetUsername: string;
  actorUsername: string;
  currentPassword: string;
  newPassword: string;
  actor?: ActivityActorInput;
}

export type AdminPasswordUpdateResult =
  | { ok: true; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean };

export interface AdminAccessProfileInput {
  label: string;
  description: string;
  role: 'admin' | 'secretary';
  permissions: AdminAccessProfile['permissions'];
}

export interface AdminAccountInput {
  username: string;
  email: string;
  label: string;
  description: string;
  aliases: string[];
  profileId: string;
  password?: string;
}

export type AdminAccessProfileMutationResult =
  | { ok: true; profile: AdminAccessProfile; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean };

export type AdminAccountMutationResult =
  | { ok: true; account: AdminAccountDetails; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean };

export type AdminAccountDeleteResult =
  | { ok: true; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean };

export interface ApiHealthStatus {
  ok: boolean;
  service: string;
  smtp: 'configured' | 'not_configured';
}

export interface DatabaseHealthStatus {
  ok: boolean;
  database: 'connected';
  now: string;
}

export type RegistrationMutationResult =
  | { ok: true; registration: RegistrationRecord; message: string }
  | { ok: false; message: string; error?: string };

export type CheckInMutationResult =
  | { ok: true; checkIn: CheckInRecord; message: string }
  | { ok: false; message: string; error?: string };

export type CheckInSessionStatusMutationResult =
  | { ok: true; status: CheckInSessionStatus | null; message: string }
  | { ok: false; message: string; error?: string };

export type CheckInLiveMediaMutationResult =
  | { ok: true; media: CheckInLiveMedia | null; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean };

export type SessionGeneratedDocumentsMutationResult =
  | { ok: true; documents: SessionGeneratedDocument[]; message: string }
  | { ok: false; message: string; error?: string };

export type ServerActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string; error?: string };

export type DocumentDeliveryLogMutationResult =
  | { ok: true; log: DocumentDeliveryLog; message: string }
  | { ok: false; message: string; error?: string };

export type ProgramMutationResult =
  | { ok: true; program: TrainingProgram; message: string }
  | { ok: false; message: string; error?: string };

const REQUEST_TIMEOUT_MS = 12_000;

export function createTimedRequestSignal(signal?: AbortSignal) {
  const controller = new AbortController();
  const handleAbort = () => controller.abort();

  if (signal?.aborted) {
    controller.abort();
  } else if (signal) {
    signal.addEventListener('abort', handleAbort, { once: true });
  }

  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  return {
    signal: controller.signal,
    clear() {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', handleAbort);
    },
  };
}

function isTrainingProgramList(value: unknown): value is TrainingProgram[] {
  return (
    Array.isArray(value) &&
    value.every(
      (program) =>
        typeof program === 'object' &&
        program !== null &&
        typeof (program as TrainingProgram).id === 'string' &&
        typeof (program as TrainingProgram).slug === 'string' &&
        typeof (program as TrainingProgram).title === 'string' &&
        Array.isArray((program as TrainingProgram).sessions)
    )
  );
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function normalizeProfile(value: unknown): VisitorProfile {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    organization: candidate.organization === 'external' ? 'external' : 'ghef',
    discipline: candidate.discipline === 'medical' ? 'medical' : 'paramedical',
    isManager: candidate.isManager === true,
    isIntern: candidate.isIntern === true,
  };
}

function normalizeUserSession(value: unknown): UserSession {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    userId: typeof candidate.userId === 'string' ? candidate.userId : '',
    login: typeof candidate.login === 'string' ? candidate.login : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
    fullName: typeof candidate.fullName === 'string' ? candidate.fullName : '',
    accountRole: candidate.accountRole === 'trainer' ? 'trainer' : 'participant',
  };
}

function normalizeAdminSession(value: unknown): AdminSession {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const role = candidate.role === 'secretary' ? 'secretary' : 'admin';

  return {
    role,
    username: typeof candidate.username === 'string' ? candidate.username : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
    label:
      typeof candidate.label === 'string' && candidate.label.trim().length > 0
        ? candidate.label
        : typeof candidate.username === 'string'
          ? candidate.username
          : '',
    profileId: typeof candidate.profileId === 'string' ? candidate.profileId : '',
    profileLabel: typeof candidate.profileLabel === 'string' ? candidate.profileLabel : '',
    permissions: normalizeAdminPermissions(candidate.permissions, role),
  };
}

function normalizeAdminAccessProfile(value: unknown): AdminAccessProfile {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const role = candidate.role === 'secretary' ? 'secretary' : 'admin';

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    key: typeof candidate.key === 'string' ? candidate.key : '',
    label: typeof candidate.label === 'string' ? candidate.label : '',
    description: typeof candidate.description === 'string' ? candidate.description : '',
    role,
    permissions: normalizeAdminPermissions(candidate.permissions, role),
    systemProfile: candidate.systemProfile === true,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : '',
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : '',
  };
}

function normalizeAdminAccountDetails(value: unknown): AdminAccountDetails {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const role = candidate.role === 'secretary' ? 'secretary' : 'admin';

  return {
    username: typeof candidate.username === 'string' ? candidate.username : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
    label:
      typeof candidate.label === 'string' && candidate.label.trim().length > 0
        ? candidate.label
        : typeof candidate.username === 'string'
          ? candidate.username
          : '',
    description: typeof candidate.description === 'string' ? candidate.description : '',
    aliases: normalizeStringArray(candidate.aliases),
    role,
    profileId: typeof candidate.profileId === 'string' ? candidate.profileId : '',
    profileLabel: typeof candidate.profileLabel === 'string' ? candidate.profileLabel : '',
    permissions: normalizeAdminPermissions(candidate.permissions, role),
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : '',
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : '',
  };
}

function normalizeTrainerSession(value: unknown): TrainerSession {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    username: typeof candidate.username === 'string' ? candidate.username : '',
    displayName: typeof candidate.displayName === 'string' ? candidate.displayName : '',
  };
}

function normalizeUserAccount(value: unknown): UserAccountDetails {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    login: typeof candidate.login === 'string' ? candidate.login : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
    fullName: typeof candidate.fullName === 'string' ? candidate.fullName : '',
    phone: typeof candidate.phone === 'string' ? candidate.phone : '',
    site: typeof candidate.site === 'string' ? candidate.site : '',
    service: typeof candidate.service === 'string' ? candidate.service : '',
    professionalProfile: candidate.professionalProfile ? normalizeProfile(candidate.professionalProfile) : null,
    accountRole: candidate.accountRole === 'trainer' ? 'trainer' : 'participant',
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : '',
  };
}

function normalizeSeat(value: unknown): SeatAvailability {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const total = typeof candidate.total === 'number' ? candidate.total : 0;
  const available = typeof candidate.available === 'number' ? candidate.available : total;

  return {
    total,
    available,
  };
}

function normalizeSession(value: unknown): TrainingSession {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const seats = typeof candidate.seats === 'object' && candidate.seats !== null ? (candidate.seats as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    date: typeof candidate.date === 'string' ? candidate.date : '',
    startTime: typeof candidate.startTime === 'string' ? candidate.startTime : '09:00',
    endTime: typeof candidate.endTime === 'string' ? candidate.endTime : '17:00',
    ...(typeof candidate.endDate === 'string' ? { endDate:candidate.endDate } : {}),
    site: typeof candidate.site === 'string' ? candidate.site : 'Centre de simulation SIMGHEF',
    room: typeof candidate.room === 'string' ? candidate.room : '',
    seats: {
      capacityMode:
        seats.capacityMode === 'standard_13_split' || seats.capacityMode === 'top_13_shared'
          ? seats.capacityMode
          : 'by_profile',
      ghef_medical: normalizeSeat(seats.ghef_medical),
      ghef_paramedical: normalizeSeat(seats.ghef_paramedical),
      external_medical: normalizeSeat(seats.external_medical),
      external_paramedical: normalizeSeat(seats.external_paramedical),
    },
    mealIncluded: candidate.mealIncluded === true ? true : candidate.mealIncluded === false ? false : null,
    trainerIds: Array.isArray(candidate.trainerIds)
      ? candidate.trainerIds.filter((item): item is string => typeof item === 'string')
      : [],
    trainers: Array.isArray(candidate.trainers)
      ? candidate.trainers
          .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id : '',
            fullName: typeof item.fullName === 'string' ? item.fullName : '',
            email: typeof item.email === 'string' ? item.email : '',
          }))
          .filter((item) => item.id)
      : [],
  };
}

function normalizeDocumentAssignment(
  value: unknown
): TrainingProgram['documentAssignments'][number] | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  if (typeof candidate.documentId !== 'string' || candidate.documentId.length === 0) {
    return null;
  }

  return {
    documentId: candidate.documentId,
    stage:
      candidate.stage === 'day_of_training' || candidate.stage === 'after_training'
        ? candidate.stage
        : 'before_training',
    deliveryTimings: Array.isArray(candidate.deliveryTimings)
      ? candidate.deliveryTimings.filter(
          (item): item is TrainingProgram['documentAssignments'][number]['deliveryTimings'][number] =>
            item === 'on_registration' ||
            item === 'one_month_before' ||
            item === 'j_minus_15' ||
            item === 'j_minus_7' ||
            item === 'j_minus_3' ||
            item === 'j_plus_30' ||
            item === 'j_plus_90'
        )
      : [],
    generatePdf: candidate.generatePdf === true,
    sendByEmail: candidate.sendByEmail === true,
    displayOnTablet: candidate.displayOnTablet === true,
    tabletStepOrder:
      typeof candidate.tabletStepOrder === 'number' && Number.isFinite(candidate.tabletStepOrder)
        ? Math.max(1, Math.round(candidate.tabletStepOrder))
        : undefined,
  };
}

function normalizeActivityLog(value: unknown): ActivityLog {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const normalizedAction = normalizeActivityLogAction(candidate.actionKey, ACTIVITY_LOG_ACTION_LABELS);

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    occurredAt: typeof candidate.occurredAt === 'string' ? candidate.occurredAt : '',
    actorRole:
      candidate.actorRole === 'admin' ||
      candidate.actorRole === 'secretary' ||
      candidate.actorRole === 'user' ||
      candidate.actorRole === 'system'
        ? candidate.actorRole
        : 'system',
    actorLabel: typeof candidate.actorLabel === 'string' ? candidate.actorLabel : '',
    ...normalizedAction,
    targetType: typeof candidate.targetType === 'string' ? candidate.targetType : '',
    targetId: typeof candidate.targetId === 'string' ? candidate.targetId : '',
    targetLabel: typeof candidate.targetLabel === 'string' ? candidate.targetLabel : '',
    details:
      typeof candidate.details === 'object' && candidate.details !== null
        ? (candidate.details as Record<string, unknown>)
        : {},
  };
}

function isQualiopiCriterionId(value: unknown): value is QualiopiCriterionId {
  return (
    value === 'criterion_1' ||
    value === 'criterion_2' ||
    value === 'criterion_3' ||
    value === 'criterion_4' ||
    value === 'criterion_5' ||
    value === 'criterion_6' ||
    value === 'criterion_7'
  );
}

function normalizeDocumentCategory(value: unknown, fallback: DocumentCategory = 'pedagogical_support'): DocumentCategory {
  return typeof value === 'string' && DOCUMENT_CATEGORIES.has(value as never) ? (value as DocumentCategory) : fallback;
}

function normalizeDocumentFamily(value: unknown, fallback: DocumentFamily = 'pedagogical'): DocumentFamily {
  return value === 'administrative' ? 'administrative' : fallback;
}

function normalizeQualiopiEvidenceStatus(value: unknown): QualiopiEvidenceItem['status'] {
  return typeof value === 'string' && QUALIOPI_EVIDENCE_STATUSES.has(value as never)
    ? (value as QualiopiEvidenceItem['status'])
    : 'missing';
}

function normalizeQualiopiEvidenceItem(value: unknown): QualiopiEvidenceItem | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const id = typeof candidate.id === 'string' ? candidate.id : '';
  const title = typeof candidate.title === 'string' ? candidate.title : '';
  const criterionId = typeof candidate.criterionId === 'string' ? candidate.criterionId : '';

  if (
    !id ||
    !title ||
    !isQualiopiCriterionId(criterionId)
  ) {
    return null;
  }

  const now = new Date().toISOString();

  return {
    id,
    criterionId,
    indicatorId:
      typeof candidate.indicatorId === 'string' && candidate.indicatorId.length > 0
        ? candidate.indicatorId
        : getDefaultQualiopiIndicatorId(criterionId),
    title,
    expectedEvidence: typeof candidate.expectedEvidence === 'string' ? candidate.expectedEvidence : '',
    owner: typeof candidate.owner === 'string' ? candidate.owner : '',
    dueDate: typeof candidate.dueDate === 'string' ? candidate.dueDate : '',
    status: normalizeQualiopiEvidenceStatus(candidate.status),
    relatedProgramId: typeof candidate.relatedProgramId === 'string' ? candidate.relatedProgramId : '',
    relatedDocumentTitle: typeof candidate.relatedDocumentTitle === 'string' ? candidate.relatedDocumentTitle : '',
    reminderNote: typeof candidate.reminderNote === 'string' ? candidate.reminderNote : '',
    expectedRenewalMonths:
      typeof candidate.expectedRenewalMonths === 'number' && Number.isFinite(candidate.expectedRenewalMonths)
        ? Math.max(1, Math.round(candidate.expectedRenewalMonths))
        : undefined,
    sourceKind: candidate.sourceKind === 'automatic' ? 'automatic' : 'manual',
    proposalKey:
      typeof candidate.proposalKey === 'string' && candidate.proposalKey.trim().length > 0
        ? candidate.proposalKey
        : undefined,
    attachmentAssetId:
      typeof candidate.attachmentAssetId === 'string' && candidate.attachmentAssetId.trim().length > 0
        ? candidate.attachmentAssetId
        : undefined,
    attachmentUrl:
      typeof candidate.attachmentUrl === 'string' && candidate.attachmentUrl.trim().length > 0
        ? candidate.attachmentUrl
        : undefined,
    attachmentFileName:
      typeof candidate.attachmentFileName === 'string' && candidate.attachmentFileName.trim().length > 0
        ? candidate.attachmentFileName
        : undefined,
    attachmentMimeType:
      typeof candidate.attachmentMimeType === 'string' && candidate.attachmentMimeType.trim().length > 0
        ? candidate.attachmentMimeType
        : undefined,
    attachmentSizeBytes:
      typeof candidate.attachmentSizeBytes === 'number' && Number.isFinite(candidate.attachmentSizeBytes)
        ? Math.max(0, Math.round(candidate.attachmentSizeBytes))
        : undefined,
    attachmentItems: Array.isArray(candidate.attachmentItems)
      ? candidate.attachmentItems
          .map(normalizeQualiopiEvidenceAttachment)
          .filter((attachment): attachment is QualiopiEvidenceAttachment => attachment !== null)
      : [],
    externalLinkUrl:
      typeof candidate.externalLinkUrl === 'string' && candidate.externalLinkUrl.trim().length > 0
        ? candidate.externalLinkUrl
        : undefined,
    auditCampaign:
      typeof candidate.auditCampaign === 'string' && candidate.auditCampaign.trim().length > 0
        ? candidate.auditCampaign
        : undefined,
    internalNote:
      typeof candidate.internalNote === 'string' && candidate.internalNote.trim().length > 0
        ? candidate.internalNote
        : undefined,
    ownerEmail:
      typeof candidate.ownerEmail === 'string' && candidate.ownerEmail.trim().length > 0
        ? candidate.ownerEmail
        : undefined,
    auditWorkflowStatus:
      typeof candidate.auditWorkflowStatus === 'string' &&
      QUALIOPI_AUDIT_WORKFLOW_STATUSES.has(candidate.auditWorkflowStatus as never)
        ? (candidate.auditWorkflowStatus as QualiopiEvidenceItem['auditWorkflowStatus'])
        : 'draft',
    validatedForAuditAt:
      typeof candidate.validatedForAuditAt === 'string' && candidate.validatedForAuditAt.trim().length > 0
        ? candidate.validatedForAuditAt
        : undefined,
    validatedForAuditBy:
      typeof candidate.validatedForAuditBy === 'string' && candidate.validatedForAuditBy.trim().length > 0
        ? candidate.validatedForAuditBy
        : undefined,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : now,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : now,
  };
}

function normalizeQualiopiEvidenceAttachment(value: unknown): QualiopiEvidenceAttachment | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const url = typeof candidate.url === 'string' && candidate.url.trim().length > 0 ? candidate.url : '';

  if (!url) {
    return null;
  }

  return {
    assetId: typeof candidate.assetId === 'string' && candidate.assetId.trim().length > 0 ? candidate.assetId : undefined,
    url,
    fileName:
      typeof candidate.fileName === 'string' && candidate.fileName.trim().length > 0
        ? candidate.fileName
        : 'piece-jointe',
    mimeType: typeof candidate.mimeType === 'string' && candidate.mimeType.trim().length > 0 ? candidate.mimeType : undefined,
    sizeBytes:
      typeof candidate.sizeBytes === 'number' && Number.isFinite(candidate.sizeBytes)
        ? Math.max(0, Math.round(candidate.sizeBytes))
        : undefined,
  };
}

function normalizeQualiopiEvidenceItems(value: unknown): QualiopiEvidenceItem[] {
  return Array.isArray(value)
    ? value
        .map(normalizeQualiopiEvidenceItem)
        .filter((item): item is QualiopiEvidenceItem => Boolean(item))
    : [];
}

function normalizeQualiopiAuditCampaign(value: unknown): QualiopiAuditCampaign | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const id = typeof candidate.id === 'string' ? candidate.id : '';
  const label = typeof candidate.label === 'string' ? candidate.label : '';

  if (!id || !label.trim()) {
    return null;
  }

  return {
    id,
    label,
    auditDate:
      typeof candidate.auditDate === 'string' && candidate.auditDate.trim().length > 0
        ? candidate.auditDate
        : undefined,
    isActive: candidate.isActive === true,
    createdAt:
      typeof candidate.createdAt === 'string' && candidate.createdAt.trim().length > 0
        ? candidate.createdAt
        : new Date().toISOString(),
  };
}

function normalizeQualiopiAuditCampaigns(value: unknown): QualiopiAuditCampaign[] {
  return Array.isArray(value)
    ? value
        .map(normalizeQualiopiAuditCampaign)
        .filter((campaign): campaign is QualiopiAuditCampaign => Boolean(campaign))
    : [];
}

function normalizeCandidateImprovementActionSource(value: unknown): CandidateImprovementActionSource | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const id = typeof candidate.id === 'string' ? candidate.id : '';
  const excerpt = typeof candidate.excerpt === 'string' ? candidate.excerpt.trim() : '';

  if (!id || !excerpt) {
    return null;
  }

  return {
    id,
    checkInId: typeof candidate.checkInId === 'string' ? candidate.checkInId : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    programTitle: typeof candidate.programTitle === 'string' ? candidate.programTitle : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    sessionDate: typeof candidate.sessionDate === 'string' ? candidate.sessionDate : '',
    respondentLabel: typeof candidate.respondentLabel === 'string' ? candidate.respondentLabel : '',
    respondentRole:
      typeof candidate.respondentRole === 'string' && candidate.respondentRole.trim().length > 0
        ? candidate.respondentRole
        : undefined,
    excerpt,
  };
}

function normalizeCandidateImprovementAction(value: unknown): CandidateImprovementAction | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const id = typeof candidate.id === 'string' ? candidate.id : '';
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  const summary = typeof candidate.summary === 'string' ? candidate.summary.trim() : '';

  if (!id || !title || !summary) {
    return null;
  }

  const now = new Date().toISOString();

  return {
    id,
    title,
    summary,
    rationale: typeof candidate.rationale === 'string' ? candidate.rationale.trim() : '',
    status:
      candidate.status === 'done'
        ? 'done'
        : candidate.status === 'not_feasible'
          ? 'not_feasible'
          : 'in_progress',
    sourceExcerptIds: Array.isArray(candidate.sourceExcerptIds)
      ? candidate.sourceExcerptIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
    sourceProgramIds: Array.isArray(candidate.sourceProgramIds)
      ? candidate.sourceProgramIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
    sourceProgramTitles: Array.isArray(candidate.sourceProgramTitles)
      ? candidate.sourceProgramTitles.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
    sourceExcerpts: Array.isArray(candidate.sourceExcerpts)
      ? candidate.sourceExcerpts
          .map(normalizeCandidateImprovementActionSource)
          .filter((item): item is CandidateImprovementActionSource => Boolean(item))
      : [],
    createdAt: typeof candidate.createdAt === 'string' && candidate.createdAt.trim().length > 0 ? candidate.createdAt : now,
    updatedAt: typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim().length > 0 ? candidate.updatedAt : now,
  };
}

function normalizeCandidateImprovementActionsState(value: unknown): CandidateImprovementActionsState {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    items: Array.isArray(candidate.items)
      ? candidate.items
          .map(normalizeCandidateImprovementAction)
          .filter((item): item is CandidateImprovementAction => Boolean(item))
      : [],
    lastGeneratedAt:
      typeof candidate.lastGeneratedAt === 'string' && candidate.lastGeneratedAt.trim().length > 0
        ? candidate.lastGeneratedAt
        : undefined,
    generator:
      candidate.generator === 'gemini' || candidate.generator === 'openai' || candidate.generator === 'fallback'
        ? candidate.generator
        : undefined,
    model: typeof candidate.model === 'string' && candidate.model.trim().length > 0 ? candidate.model : null,
    summary:
      typeof candidate.summary === 'string' && candidate.summary.trim().length > 0
        ? candidate.summary
        : undefined,
    keyThemes: Array.isArray(candidate.keyThemes)
      ? candidate.keyThemes.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
    sourceVerbatimCount:
      typeof candidate.sourceVerbatimCount === 'number' && Number.isFinite(candidate.sourceVerbatimCount)
        ? Math.max(0, Math.round(candidate.sourceVerbatimCount))
        : 0,
  };
}

function normalizeDocumentSubcategory(
  value: unknown,
  fallback: DocumentSubcategory = 'teaching_booklet'
): DocumentSubcategory {
  return typeof value === 'string' && DOCUMENT_SUBCATEGORIES.has(value as never)
    ? (value as DocumentSubcategory)
    : fallback;
}

function normalizeCheckInJourneyFixedStep(value: unknown): CheckInJourneyFixedStep | undefined {
  return value === 'emargement' ||
    value === 'fiap-debut' ||
    value === 'pre-test' ||
    value === 'post-test' ||
    value === 'fiap-fin' ||
    value === 'competences-non-tech' ||
    value === 'satisfaction'
    ? value
    : undefined;
}

function normalizeTrainingProgramJourneyStep(value: unknown): TrainingProgramJourneyStep | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const kind = candidate.kind;

  if (!id || (kind !== 'fixed' && kind !== 'custom')) {
    return null;
  }

  if (kind === 'fixed') {
    const fixedStep = normalizeCheckInJourneyFixedStep(candidate.fixedStep);
    if (!fixedStep) {
      return null;
    }

    return {
      id,
      kind,
      fixedStep,
    };
  }

  const documentId = typeof candidate.documentId === 'string' ? candidate.documentId.trim() : '';
  if (!documentId) {
    return null;
  }

  return {
    id,
    kind,
    documentId,
    adminFunction: typeof candidate.adminFunction === 'string' ? candidate.adminFunction : undefined,
  };
}

function normalizeQuestionnaireStage(value: unknown): QuestionnaireStage | undefined {
  return value === 'pre_test' || value === 'post_test' || value === 'satisfaction' || value === 'follow_up'
    ? value
    : undefined;
}

function normalizeDocumentSystemKind(value: unknown): DocumentSystemKind | undefined {
  return value === 'standard' || value === 'attendance_certificate' || value === 'attendance_sheet'
    ? value
    : undefined;
}

function normalizeDocumentSourceKind(value: unknown): DocumentSourceKind {
  return value === 'fillable_pdf' || value === 'tablet_candidate_pdf' ? value : 'static_pdf';
}

function normalizeDocumentLifecycleStages(value: unknown): DocumentLifecycleStage[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.filter(
    (item): item is DocumentLifecycleStage =>
      item === 'before_training' || item === 'day_of_training' || item === 'after_training'
  );
}

function normalizeDocumentOutputActions(value: unknown): DocumentOutputAction[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.filter(
    (item): item is DocumentOutputAction =>
      item === 'generate_pdf' || item === 'export_pdf' || item === 'send_email' || item === 'archive'
  );
}

function normalizeDocumentTemplate(value: unknown): DocumentTemplate | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const id = typeof candidate.id === 'string' ? candidate.id : '';
  const title = typeof candidate.title === 'string' ? candidate.title : '';

  if (!id || !title) {
    return null;
  }

  const sourceFileCandidate =
    typeof candidate.sourceFile === 'object' && candidate.sourceFile !== null
      ? (candidate.sourceFile as Record<string, unknown>)
      : null;
  const sourceFile =
    sourceFileCandidate &&
    typeof sourceFileCandidate.url === 'string' &&
    typeof sourceFileCandidate.fileName === 'string' &&
    sourceFileCandidate.url &&
    sourceFileCandidate.fileName
      ? {
          assetId: typeof sourceFileCandidate.assetId === 'string' ? sourceFileCandidate.assetId : undefined,
          kind: normalizeDocumentSourceKind(sourceFileCandidate.kind),
          url: sourceFileCandidate.url,
          fileName: sourceFileCandidate.fileName,
          mimeType: typeof sourceFileCandidate.mimeType === 'string' ? sourceFileCandidate.mimeType : undefined,
          size: typeof sourceFileCandidate.size === 'number' ? sourceFileCandidate.size : undefined,
          mergeFields: normalizeStringArray(sourceFileCandidate.mergeFields),
          candidateInputFields: normalizeStringArray(sourceFileCandidate.candidateInputFields),
          candidateInputNote:
            typeof sourceFileCandidate.candidateInputNote === 'string'
              ? sourceFileCandidate.candidateInputNote
              : undefined,
        }
      : undefined;

  return {
    id,
    title,
    category: normalizeDocumentCategory(candidate.category),
    family: normalizeDocumentFamily(candidate.family),
    subcategory: normalizeDocumentSubcategory(candidate.subcategory),
    description: typeof candidate.description === 'string' ? candidate.description : '',
    content: typeof candidate.content === 'string' ? candidate.content : '',
    externalUrl: typeof candidate.externalUrl === 'string' ? candidate.externalUrl : undefined,
    questionnaireStage: normalizeQuestionnaireStage(candidate.questionnaireStage),
    systemKind: normalizeDocumentSystemKind(candidate.systemKind),
    sourceFile,
    usageStages: normalizeDocumentLifecycleStages(candidate.usageStages),
    outputActions: normalizeDocumentOutputActions(candidate.outputActions),
  };
}

function normalizeProgramScenarioSource(value: unknown, index: number) {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const sourceFileCandidate =
    typeof candidate.sourceFile === 'object' && candidate.sourceFile !== null
      ? (candidate.sourceFile as Record<string, unknown>)
      : null;
  const url = typeof sourceFileCandidate?.url === 'string' ? sourceFileCandidate.url : '';
  const fileName = typeof sourceFileCandidate?.fileName === 'string' ? sourceFileCandidate.fileName : '';

  if (!url || !fileName) {
    return null;
  }

  return {
    id: typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : `scenario-${index + 1}`,
    title:
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title.trim()
        : `Scénario ${index + 1}`,
    summary: typeof candidate.summary === 'string' ? candidate.summary : '',
    useForQuestionnaireGeneration: candidate.useForQuestionnaireGeneration !== false,
    sourceFile: {
      assetId:
        typeof sourceFileCandidate?.assetId === 'string' && sourceFileCandidate.assetId.trim()
          ? sourceFileCandidate.assetId.trim()
          : undefined,
      kind: normalizeDocumentSourceKind(sourceFileCandidate?.kind),
      url,
      fileName,
      mimeType:
        typeof sourceFileCandidate?.mimeType === 'string' && sourceFileCandidate.mimeType.trim()
          ? sourceFileCandidate.mimeType.trim()
          : undefined,
      size:
        typeof sourceFileCandidate?.size === 'number' && Number.isFinite(sourceFileCandidate.size)
          ? sourceFileCandidate.size
          : undefined,
    },
  };
}

function normalizeCandidateQuestionnaireOptions(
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

const LEGACY_GENERIC_SATISFACTION_QUESTION_IDS = new Set([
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

function isLegacyGenericSatisfactionQuestionnaire(value: unknown) {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const questions = Array.isArray((value as Record<string, unknown>).questions)
    ? ((value as Record<string, unknown>).questions as unknown[])
    : [];
  if (questions.length !== LEGACY_GENERIC_SATISFACTION_QUESTION_IDS.size) {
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
    ids.length === LEGACY_GENERIC_SATISFACTION_QUESTION_IDS.size &&
    ids.every((id) => LEGACY_GENERIC_SATISFACTION_QUESTION_IDS.has(id))
  );
}

function normalizeCandidateQuestionnaireDefinition(
  stage: keyof AdminTemplates['candidateQuestionnaires'],
  value: unknown
): CandidateQuestionnaireDefinition {
  const fallback = defaultAdminTemplates.candidateQuestionnaires[stage];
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
        const normalizedCorrectOptionValues =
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
          correctOptionValues:
            evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
              ? normalizedCorrectOptionValues
              : [],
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

function normalizeAiInsightsSuggestionProposal(value: unknown): AiInsightsSuggestionProposal | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const criterionId = typeof candidate.criterionId === 'string' ? candidate.criterionId.trim() : '';
  const indicatorId = typeof candidate.indicatorId === 'string' ? candidate.indicatorId.trim() : '';
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  const expectedEvidence =
    typeof candidate.expectedEvidence === 'string' ? candidate.expectedEvidence.trim() : '';

  if (!criterionId || !indicatorId || !title || !expectedEvidence) {
    return null;
  }

  return {
    criterionId: criterionId as AiInsightsSuggestionProposal['criterionId'],
    indicatorId,
    title,
    expectedEvidence,
    owner: typeof candidate.owner === 'string' && candidate.owner.trim() ? candidate.owner.trim() : 'Référent qualité',
    dueDate: typeof candidate.dueDate === 'string' ? candidate.dueDate.trim() : '',
    reminderNote: typeof candidate.reminderNote === 'string' ? candidate.reminderNote.trim() : '',
    relatedProgramId:
      typeof candidate.relatedProgramId === 'string' && candidate.relatedProgramId.trim()
        ? candidate.relatedProgramId.trim()
        : undefined,
    relatedDocumentTitle:
      typeof candidate.relatedDocumentTitle === 'string' && candidate.relatedDocumentTitle.trim()
        ? candidate.relatedDocumentTitle.trim()
        : undefined,
    confidence: candidate.confidence === 'high' ? 'high' : 'medium',
    rationale: typeof candidate.rationale === 'string' ? candidate.rationale.trim() : '',
    sourceLabels: Array.isArray(candidate.sourceLabels)
      ? candidate.sourceLabels
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      : [],
  };
}

function normalizeAiInsightsChartDatum(value: unknown): AiInsightsChartDatum | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const label = typeof candidate.label === 'string' ? candidate.label.trim() : '';
  if (!label) {
    return null;
  }

  const numericValue = Number(candidate.value);
  return {
    label,
    value: Number.isFinite(numericValue) ? numericValue : 0,
    secondaryValue: Number.isFinite(Number(candidate.secondaryValue)) ? Number(candidate.secondaryValue) : undefined,
    note: typeof candidate.note === 'string' && candidate.note.trim() ? candidate.note.trim() : undefined,
  };
}

function normalizeAiInsightsChart(value: unknown): AiInsightsChart | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  if (!id || !title) {
    return null;
  }

  const type =
    candidate.type === 'donut' || candidate.type === 'line' || candidate.type === 'bar'
      ? candidate.type
      : 'bar';

  return {
    id,
    title,
    type,
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description.trim()
        : undefined,
    unit: typeof candidate.unit === 'string' && candidate.unit.trim() ? candidate.unit.trim() : undefined,
    data: Array.isArray(candidate.data)
      ? candidate.data
          .map(normalizeAiInsightsChartDatum)
          .filter((item): item is AiInsightsChartDatum => Boolean(item))
      : [],
  };
}

function normalizeAiInsightsReportSection(value: unknown): AiInsightsReportSection | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  const summary = typeof candidate.summary === 'string' ? candidate.summary.trim() : '';
  if (!id || !title) {
    return null;
  }

  return {
    id,
    title,
    summary,
    keyFindings: Array.isArray(candidate.keyFindings)
      ? candidate.keyFindings
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      : [],
    textInsights: Array.isArray(candidate.textInsights)
      ? candidate.textInsights
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      : [],
    charts: Array.isArray(candidate.charts)
      ? candidate.charts
          .map(normalizeAiInsightsChart)
          .filter((item): item is AiInsightsChart => Boolean(item))
      : [],
    suggestions: Array.isArray(candidate.suggestions)
      ? candidate.suggestions
          .map(normalizeAiInsightsSuggestionProposal)
          .filter((item): item is AiInsightsSuggestionProposal => Boolean(item))
      : undefined,
  };
}

function normalizeAiInsightsReport(mode: AiInsightsReportMode, value: unknown): AiInsightsReport | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  if (!title) {
    return null;
  }

  return {
    mode,
    title,
    subtitle: typeof candidate.subtitle === 'string' ? candidate.subtitle.trim() : '',
    generatedAt:
      typeof candidate.generatedAt === 'string' && candidate.generatedAt.trim()
        ? candidate.generatedAt.trim()
        : new Date().toISOString(),
    generator:
      candidate.generator === 'gemini' || candidate.generator === 'openai' || candidate.generator === 'fallback'
        ? candidate.generator
        : 'fallback',
    model: typeof candidate.model === 'string' && candidate.model.trim() ? candidate.model.trim() : null,
    summary: typeof candidate.summary === 'string' ? candidate.summary.trim() : '',
    keyFindings: Array.isArray(candidate.keyFindings)
      ? candidate.keyFindings
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      : [],
    recommendations: Array.isArray(candidate.recommendations)
      ? candidate.recommendations
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      : [],
    sections: Array.isArray(candidate.sections)
      ? candidate.sections
          .map(normalizeAiInsightsReportSection)
          .filter((item): item is AiInsightsReportSection => Boolean(item))
      : [],
  };
}

function normalizeProgramQuestionnaireOverrides(value: unknown): ProgramQuestionnaireOverrides {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const normalizeStageConfig = (stage: ProgramQuestionnaireConfigStage): ProgramQuestionnaireConfiguration | undefined => {
    const stageCandidate =
      typeof candidate[stage] === 'object' && candidate[stage] !== null
        ? (candidate[stage] as Record<string, unknown>)
        : null;

    if (stageCandidate) {
      const sourceMode =
        stageCandidate.sourceMode === 'url'
          ? 'url'
          : stageCandidate.sourceMode === 'ai_generated'
            ? 'ai_generated'
            : 'json_import';
      const definitionCandidate =
        sourceMode !== 'url' && stageCandidate.definition
          ? normalizeCandidateQuestionnaireDefinition(stage, stageCandidate.definition)
          : undefined;
      const externalUrl =
        typeof stageCandidate.externalUrl === 'string' && stageCandidate.externalUrl.trim()
          ? stageCandidate.externalUrl.trim()
          : undefined;
      const knowledgeAudiences = Array.isArray(stageCandidate.knowledgeAudiences)
        ? Array.from(
            new Set(
              stageCandidate.knowledgeAudiences.filter(
                (value): value is 'medical' | 'paramedical' =>
                  value === 'medical' || value === 'paramedical'
              )
            )
          )
        : undefined;

      if (sourceMode === 'url' && !externalUrl) {
        return undefined;
      }

      return {
        stage,
        isActive: stageCandidate.isActive !== false,
        sourceMode,
        externalUrl,
        definition: sourceMode === 'url' ? undefined : definitionCandidate,
        knowledgeAudiences,
      };
    }

    const legacyDefinition = candidate[stage];
    if (!legacyDefinition) {
      return undefined;
    }

    return {
      stage,
      isActive: true,
      sourceMode: 'json_import',
      definition: normalizeCandidateQuestionnaireDefinition(stage, legacyDefinition),
    };
  };

  return {
    ...(normalizeStageConfig('pre_test') ? { pre_test: normalizeStageConfig('pre_test') } : {}),
    ...(normalizeStageConfig('post_test') ? { post_test: normalizeStageConfig('post_test') } : {}),
    ...(normalizeStageConfig('follow_up') ? { follow_up: normalizeStageConfig('follow_up') } : {}),
  };
}

function normalizeProgramQuestionnaireMailSettings(value: unknown): ProgramQuestionnaireMailSettings {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    sendPreTestCorrectionEmail: candidate.sendPreTestCorrectionEmail === true,
    preTestCorrectionDeliveryTiming:
      candidate.preTestCorrectionDeliveryTiming === 'after_pre_test' ? 'after_pre_test' : 'after_completion',
    sendPostTestCorrectionEmail: candidate.sendPostTestCorrectionEmail === true,
    postTestCorrectionDeliveryTiming:
      candidate.postTestCorrectionDeliveryTiming === 'after_post_test' || candidate.correctionDeliveryTiming === 'after_post_test'
        ? 'after_post_test'
        : 'after_completion',
  };
}

function normalizeAdminTemplates(value: unknown): AdminTemplates {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const siteHomeCandidate =
    typeof candidate.siteHome === 'object' && candidate.siteHome !== null
      ? (candidate.siteHome as Record<string, unknown>)
      : {};
  const siteMediaCandidate =
    typeof candidate.siteMedia === 'object' && candidate.siteMedia !== null
      ? (candidate.siteMedia as Record<string, unknown>)
      : {};
  const landingCarouselCandidate = Array.isArray(siteMediaCandidate.landingCarouselImages)
    ? siteMediaCandidate.landingCarouselImages
    : [];
  const landingCarouselImages = defaultSiteMedia.landingCarouselImages.map((fallback, index) => {
    const item =
      typeof landingCarouselCandidate[index] === 'object' && landingCarouselCandidate[index] !== null
        ? (landingCarouselCandidate[index] as Record<string, unknown>)
        : {};

    return {
      url: typeof item.url === 'string' && item.url.trim() ? item.url : fallback.url,
      alt: typeof item.alt === 'string' && item.alt.trim() ? item.alt : fallback.alt,
      eyebrow:
        typeof item.eyebrow === 'string' && item.eyebrow.trim()
          ? item.eyebrow
          : fallback.eyebrow ?? '',
      caption:
        typeof item.caption === 'string' && item.caption.trim()
          ? item.caption
          : fallback.caption ?? '',
    };
  });
  const experiencePrimaryCandidate =
    typeof siteMediaCandidate.experiencePrimaryImage === 'object' && siteMediaCandidate.experiencePrimaryImage !== null
      ? (siteMediaCandidate.experiencePrimaryImage as Record<string, unknown>)
      : {};
  const experienceSecondaryCandidate =
    typeof siteMediaCandidate.experienceSecondaryImage === 'object' &&
    siteMediaCandidate.experienceSecondaryImage !== null
      ? (siteMediaCandidate.experienceSecondaryImage as Record<string, unknown>)
      : {};
  const siteEventCandidate =
    typeof candidate.siteEvent === 'object' && candidate.siteEvent !== null
      ? (candidate.siteEvent as Record<string, unknown>)
      : {};
  const siteEventHeroCandidate =
    typeof siteEventCandidate.heroImage === 'object' && siteEventCandidate.heroImage !== null
      ? (siteEventCandidate.heroImage as Record<string, unknown>)
      : {};
  const siteEventSupportingCandidates = Array.isArray(siteEventCandidate.supportingImages)
    ? siteEventCandidate.supportingImages
    : [];
  const siteEventHistoryCandidates = Array.isArray(siteEventCandidate.historyItems) ? siteEventCandidate.historyItems : [];
  const siteResultsCandidate =
    typeof candidate.siteResults === 'object' && candidate.siteResults !== null
      ? (candidate.siteResults as Record<string, unknown>)
      : {};
  const satisfactionMetricCandidate =
    typeof siteResultsCandidate.satisfactionMetric === 'object' && siteResultsCandidate.satisfactionMetric !== null
      ? (siteResultsCandidate.satisfactionMetric as Record<string, unknown>)
      : {};
  const trainedPeopleMetricCandidate =
    typeof siteResultsCandidate.trainedPeopleMetric === 'object' && siteResultsCandidate.trainedPeopleMetric !== null
      ? (siteResultsCandidate.trainedPeopleMetric as Record<string, unknown>)
      : {};
  const qualityHighlightsCandidate = Array.isArray(siteResultsCandidate.qualityHighlights)
    ? siteResultsCandidate.qualityHighlights
    : [];
  const testimonialsCandidate = Array.isArray(siteResultsCandidate.testimonials)
    ? siteResultsCandidate.testimonials
    : [];
  const generatedDocumentSettingsCandidate =
    typeof candidate.generatedDocumentSettings === 'object' && candidate.generatedDocumentSettings !== null
      ? (candidate.generatedDocumentSettings as Record<string, unknown>)
      : {};
  const checkInNonTechnicalCompetencies = Array.isArray(candidate.checkInNonTechnicalCompetencies)
    ? candidate.checkInNonTechnicalCompetencies
        .map((item, index) => {
          if (typeof item !== 'object' || item === null) {
            return null;
          }

          const entry = item as Record<string, unknown>;
          const id =
            typeof entry.id === 'string' && entry.id.trim()
              ? entry.id.trim()
              : defaultCheckInNonTechnicalCompetencies[index]?.id ?? '';
          const label =
            typeof entry.label === 'string' && entry.label.trim()
              ? entry.label.trim()
              : defaultCheckInNonTechnicalCompetencies[index]?.label ?? '';

          if (!id || !label) {
            return null;
          }

          return { id, label };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : defaultCheckInNonTechnicalCompetencies;
  const candidateQuestionnairesCandidate =
    typeof candidate.candidateQuestionnaires === 'object' && candidate.candidateQuestionnaires !== null
      ? (candidate.candidateQuestionnaires as Record<string, unknown>)
      : {};
  return {
    attendanceCertificate: typeof candidate.attendanceCertificate === 'string' ? candidate.attendanceCertificate : '',
    attendanceSheetTemplate:
      typeof candidate.attendanceSheetTemplate === 'string' ? candidate.attendanceSheetTemplate : '',
    certificateReference: typeof candidate.certificateReference === 'string' ? candidate.certificateReference : '',
    signatoryName: typeof candidate.signatoryName === 'string' ? candidate.signatoryName : '',
    signatoryTitle: typeof candidate.signatoryTitle === 'string' ? candidate.signatoryTitle : '',
    centerSignatureDataUrl:
      typeof candidate.centerSignatureDataUrl === 'string' ? candidate.centerSignatureDataUrl : '',
    signatorySignatureDataUrl:
      typeof candidate.signatorySignatureDataUrl === 'string' ? candidate.signatorySignatureDataUrl : '',
    centerStampDataUrl: typeof candidate.centerStampDataUrl === 'string' ? candidate.centerStampDataUrl : '',
    generatedDocumentSettings: Object.fromEntries(
      Object.entries(defaultAdminTemplates.generatedDocumentSettings).map(([documentKind, defaults]) => {
        const entry =
          typeof generatedDocumentSettingsCandidate[documentKind] === 'object' &&
          generatedDocumentSettingsCandidate[documentKind] !== null
            ? (generatedDocumentSettingsCandidate[documentKind] as Record<string, unknown>)
            : {};

        return [
          documentKind,
          {
            includeDocumentTitle:
              typeof entry.includeDocumentTitle === 'boolean'
                ? entry.includeDocumentTitle
                : defaults.includeDocumentTitle,
            includeCenterHeader:
              typeof entry.includeCenterHeader === 'boolean'
                ? entry.includeCenterHeader
                : defaults.includeCenterHeader,
            includeCenterLogo:
              typeof entry.includeCenterLogo === 'boolean'
                ? entry.includeCenterLogo
                : defaults.includeCenterLogo,
            includeSignatory:
              typeof entry.includeSignatory === 'boolean'
                ? entry.includeSignatory
                : defaults.includeSignatory,
            includeSignatorySignature:
              typeof entry.includeSignatorySignature === 'boolean'
                ? entry.includeSignatorySignature
                : defaults.includeSignatorySignature,
            includeCenterStamp:
              typeof entry.includeCenterStamp === 'boolean'
                ? entry.includeCenterStamp
                : defaults.includeCenterStamp,
          },
        ];
      })
    ) as AdminTemplates['generatedDocumentSettings'],
    siteHome: {
      heroBadge:
        typeof siteHomeCandidate.heroBadge === 'string' && siteHomeCandidate.heroBadge.trim()
          ? siteHomeCandidate.heroBadge
          : defaultSiteHome.heroBadge,
      heroTitle:
        typeof siteHomeCandidate.heroTitle === 'string' && siteHomeCandidate.heroTitle.trim()
          ? siteHomeCandidate.heroTitle
          : [
              typeof siteHomeCandidate.heroTitleLine1 === 'string' && siteHomeCandidate.heroTitleLine1.trim()
                ? siteHomeCandidate.heroTitleLine1
                : defaultSiteHome.heroTitleLine1,
              typeof siteHomeCandidate.heroTitleLine2 === 'string' && siteHomeCandidate.heroTitleLine2.trim()
                ? siteHomeCandidate.heroTitleLine2
                : defaultSiteHome.heroTitleLine2,
            ]
              .filter(Boolean)
              .join('\n'),
      heroTitleHighlights: (() => {
        const directHighlights = normalizeSiteTextHighlights(siteHomeCandidate.heroTitleHighlights);
        if (directHighlights.length > 0) {
          return directHighlights;
        }

        return mergeSiteTextHighlights(
          normalizeSiteTextHighlights(
            siteHomeCandidate.heroTitleLine1Highlights,
            typeof siteHomeCandidate.heroTitleLine1Highlight === 'string'
              ? siteHomeCandidate.heroTitleLine1Highlight
              : defaultSiteHome.heroTitleLine1Highlight
          ),
          normalizeSiteTextHighlights(
            siteHomeCandidate.heroTitleLine2Highlights,
            typeof siteHomeCandidate.heroTitleLine2Highlight === 'string'
              ? siteHomeCandidate.heroTitleLine2Highlight
              : defaultSiteHome.heroTitleLine2Highlight
          )
        );
      })(),
      heroTitleLine1:
        typeof siteHomeCandidate.heroTitleLine1 === 'string' && siteHomeCandidate.heroTitleLine1.trim()
          ? siteHomeCandidate.heroTitleLine1
          : defaultSiteHome.heroTitleLine1,
      heroTitleLine1Highlight:
        typeof siteHomeCandidate.heroTitleLine1Highlight === 'string'
          ? siteHomeCandidate.heroTitleLine1Highlight
          : defaultSiteHome.heroTitleLine1Highlight,
      heroTitleLine1Highlights: normalizeSiteTextHighlights(
        siteHomeCandidate.heroTitleLine1Highlights,
        typeof siteHomeCandidate.heroTitleLine1Highlight === 'string'
          ? siteHomeCandidate.heroTitleLine1Highlight
          : defaultSiteHome.heroTitleLine1Highlight
      ),
      heroTitleLine2:
        typeof siteHomeCandidate.heroTitleLine2 === 'string' && siteHomeCandidate.heroTitleLine2.trim()
          ? siteHomeCandidate.heroTitleLine2
          : defaultSiteHome.heroTitleLine2,
      heroTitleLine2Highlight:
        typeof siteHomeCandidate.heroTitleLine2Highlight === 'string'
          ? siteHomeCandidate.heroTitleLine2Highlight
          : defaultSiteHome.heroTitleLine2Highlight,
      heroTitleLine2Highlights: normalizeSiteTextHighlights(
        siteHomeCandidate.heroTitleLine2Highlights,
        typeof siteHomeCandidate.heroTitleLine2Highlight === 'string'
          ? siteHomeCandidate.heroTitleLine2Highlight
          : defaultSiteHome.heroTitleLine2Highlight
      ),
      heroSubtitle:
        typeof siteHomeCandidate.heroSubtitle === 'string' && siteHomeCandidate.heroSubtitle.trim()
          ? siteHomeCandidate.heroSubtitle
          : defaultSiteHome.heroSubtitle,
      domainsEyebrow:
        typeof siteHomeCandidate.domainsEyebrow === 'string' && siteHomeCandidate.domainsEyebrow.trim()
          ? siteHomeCandidate.domainsEyebrow
          : defaultSiteHome.domainsEyebrow,
      domainsTitle:
        typeof siteHomeCandidate.domainsTitle === 'string' && siteHomeCandidate.domainsTitle.trim()
          ? siteHomeCandidate.domainsTitle
          : defaultSiteHome.domainsTitle,
      whyEyebrow:
        typeof siteHomeCandidate.whyEyebrow === 'string' && siteHomeCandidate.whyEyebrow.trim()
          ? siteHomeCandidate.whyEyebrow
          : defaultSiteHome.whyEyebrow,
      whyTitle:
        typeof siteHomeCandidate.whyTitle === 'string' && siteHomeCandidate.whyTitle.trim()
          ? siteHomeCandidate.whyTitle
          : defaultSiteHome.whyTitle,
      whyDescription:
        typeof siteHomeCandidate.whyDescription === 'string' && siteHomeCandidate.whyDescription.trim()
          ? siteHomeCandidate.whyDescription
          : defaultSiteHome.whyDescription,
      experienceEyebrow:
        typeof siteHomeCandidate.experienceEyebrow === 'string' && siteHomeCandidate.experienceEyebrow.trim()
          ? siteHomeCandidate.experienceEyebrow
          : defaultSiteHome.experienceEyebrow,
      experienceTitle:
        typeof siteHomeCandidate.experienceTitle === 'string' && siteHomeCandidate.experienceTitle.trim()
          ? siteHomeCandidate.experienceTitle
          : defaultSiteHome.experienceTitle,
      experienceDescription:
        typeof siteHomeCandidate.experienceDescription === 'string' && siteHomeCandidate.experienceDescription.trim()
          ? siteHomeCandidate.experienceDescription
          : defaultSiteHome.experienceDescription,
      experienceDescriptionSecondary:
        typeof siteHomeCandidate.experienceDescriptionSecondary === 'string' &&
        siteHomeCandidate.experienceDescriptionSecondary.trim()
          ? siteHomeCandidate.experienceDescriptionSecondary
          : defaultSiteHome.experienceDescriptionSecondary,
      experienceBadgeEyebrow:
        typeof siteHomeCandidate.experienceBadgeEyebrow === 'string' &&
        siteHomeCandidate.experienceBadgeEyebrow.trim()
          ? siteHomeCandidate.experienceBadgeEyebrow
          : defaultSiteHome.experienceBadgeEyebrow,
      experienceBadgeText:
        typeof siteHomeCandidate.experienceBadgeText === 'string' && siteHomeCandidate.experienceBadgeText.trim()
          ? siteHomeCandidate.experienceBadgeText
          : defaultSiteHome.experienceBadgeText,
      contactEyebrow:
        typeof siteHomeCandidate.contactEyebrow === 'string' && siteHomeCandidate.contactEyebrow.trim()
          ? siteHomeCandidate.contactEyebrow
          : defaultSiteHome.contactEyebrow,
      contactTitle:
        typeof siteHomeCandidate.contactTitle === 'string' && siteHomeCandidate.contactTitle.trim()
          ? siteHomeCandidate.contactTitle
          : defaultSiteHome.contactTitle,
      contactTitleHighlights: normalizeSiteTextHighlights(siteHomeCandidate.contactTitleHighlights),
      contactDescription:
        typeof siteHomeCandidate.contactDescription === 'string' && siteHomeCandidate.contactDescription.trim()
          ? siteHomeCandidate.contactDescription
          : defaultSiteHome.contactDescription,
      contactEmail:
        typeof siteHomeCandidate.contactEmail === 'string' && siteHomeCandidate.contactEmail.trim()
          ? siteHomeCandidate.contactEmail
          : defaultSiteHome.contactEmail,
      contactPhone:
        typeof siteHomeCandidate.contactPhone === 'string' && siteHomeCandidate.contactPhone.trim()
          ? siteHomeCandidate.contactPhone
          : defaultSiteHome.contactPhone,
      legalEntityName:
        typeof siteHomeCandidate.legalEntityName === 'string' && siteHomeCandidate.legalEntityName.trim()
          ? siteHomeCandidate.legalEntityName
          : defaultSiteHome.legalEntityName,
      legalEntityAddress:
        typeof siteHomeCandidate.legalEntityAddress === 'string' && siteHomeCandidate.legalEntityAddress.trim()
          ? siteHomeCandidate.legalEntityAddress
          : defaultSiteHome.legalEntityAddress,
      legalPublicationDirector:
        typeof siteHomeCandidate.legalPublicationDirector === 'string'
          ? siteHomeCandidate.legalPublicationDirector
          : defaultSiteHome.legalPublicationDirector,
      legalHostingProvider:
        typeof siteHomeCandidate.legalHostingProvider === 'string' && siteHomeCandidate.legalHostingProvider.trim()
          ? siteHomeCandidate.legalHostingProvider
          : defaultSiteHome.legalHostingProvider,
      legalHostingAddress:
        typeof siteHomeCandidate.legalHostingAddress === 'string'
          ? siteHomeCandidate.legalHostingAddress
          : defaultSiteHome.legalHostingAddress,
      legalHostingPhone:
        typeof siteHomeCandidate.legalHostingPhone === 'string'
          ? siteHomeCandidate.legalHostingPhone
          : defaultSiteHome.legalHostingPhone,
      legalPrivacyEmail:
        typeof siteHomeCandidate.legalPrivacyEmail === 'string' && siteHomeCandidate.legalPrivacyEmail.trim()
          ? siteHomeCandidate.legalPrivacyEmail
          : defaultSiteHome.legalPrivacyEmail,
    },
    siteMedia: {
      headerLogoUrl:
        typeof siteMediaCandidate.headerLogoUrl === 'string' ? siteMediaCandidate.headerLogoUrl : defaultSiteMedia.headerLogoUrl,
      headerLogoAlt:
        typeof siteMediaCandidate.headerLogoAlt === 'string' && siteMediaCandidate.headerLogoAlt.trim()
          ? siteMediaCandidate.headerLogoAlt
          : defaultSiteMedia.headerLogoAlt,
      headerBackgroundImageUrl:
        typeof siteMediaCandidate.headerBackgroundImageUrl === 'string' && siteMediaCandidate.headerBackgroundImageUrl.trim()
          ? siteMediaCandidate.headerBackgroundImageUrl
          : defaultSiteMedia.headerBackgroundImageUrl,
      headerBackgroundOpacity:
        typeof siteMediaCandidate.headerBackgroundOpacity === 'number' && Number.isFinite(siteMediaCandidate.headerBackgroundOpacity)
          ? Math.max(0, Math.min(100, Math.round(siteMediaCandidate.headerBackgroundOpacity)))
          : defaultSiteMedia.headerBackgroundOpacity,
      headerOverlayOpacity:
        typeof siteMediaCandidate.headerOverlayOpacity === 'number' && Number.isFinite(siteMediaCandidate.headerOverlayOpacity)
          ? Math.max(0, Math.min(100, Math.round(siteMediaCandidate.headerOverlayOpacity)))
          : defaultSiteMedia.headerOverlayOpacity,
      checkInWelcomeLogoUrl:
        typeof siteMediaCandidate.checkInWelcomeLogoUrl === 'string' && siteMediaCandidate.checkInWelcomeLogoUrl.trim()
          ? siteMediaCandidate.checkInWelcomeLogoUrl
          : defaultSiteMedia.checkInWelcomeLogoUrl,
      checkInWelcomeLogoAlt:
        typeof siteMediaCandidate.checkInWelcomeLogoAlt === 'string' && siteMediaCandidate.checkInWelcomeLogoAlt.trim()
          ? siteMediaCandidate.checkInWelcomeLogoAlt
          : defaultSiteMedia.checkInWelcomeLogoAlt,
      landingCarouselImages,
      experiencePrimaryImage: {
        url:
          typeof experiencePrimaryCandidate.url === 'string' && experiencePrimaryCandidate.url.trim()
            ? experiencePrimaryCandidate.url
            : defaultSiteMedia.experiencePrimaryImage.url,
        alt:
          typeof experiencePrimaryCandidate.alt === 'string' && experiencePrimaryCandidate.alt.trim()
            ? experiencePrimaryCandidate.alt
            : defaultSiteMedia.experiencePrimaryImage.alt,
      },
      experienceSecondaryImage: {
        url:
          typeof experienceSecondaryCandidate.url === 'string' && experienceSecondaryCandidate.url.trim()
            ? experienceSecondaryCandidate.url
            : defaultSiteMedia.experienceSecondaryImage.url,
        alt:
          typeof experienceSecondaryCandidate.alt === 'string' && experienceSecondaryCandidate.alt.trim()
            ? experienceSecondaryCandidate.alt
            : defaultSiteMedia.experienceSecondaryImage.alt,
      },
    },
    siteEvent: {
      isVisible: siteEventCandidate.isVisible !== false,
      eyebrow:
        typeof siteEventCandidate.eyebrow === 'string' && siteEventCandidate.eyebrow.trim()
          ? siteEventCandidate.eyebrow
          : defaultSiteEvent.eyebrow,
      title:
        typeof siteEventCandidate.title === 'string' && siteEventCandidate.title.trim()
          ? siteEventCandidate.title
          : defaultSiteEvent.title,
      titleHighlights: normalizeSiteTextHighlights(siteEventCandidate.titleHighlights),
      dateLabel:
        typeof siteEventCandidate.dateLabel === 'string' && siteEventCandidate.dateLabel.trim()
          ? siteEventCandidate.dateLabel
          : defaultSiteEvent.dateLabel,
      contextLabel:
        typeof siteEventCandidate.contextLabel === 'string' && siteEventCandidate.contextLabel.trim()
          ? siteEventCandidate.contextLabel
          : defaultSiteEvent.contextLabel,
      description:
        typeof siteEventCandidate.description === 'string' && siteEventCandidate.description.trim()
          ? siteEventCandidate.description
          : defaultSiteEvent.description,
      featuredText:
        typeof siteEventCandidate.featuredText === 'string' && siteEventCandidate.featuredText.trim()
          ? siteEventCandidate.featuredText
          : defaultSiteEvent.featuredText,
      linkLabel:
        typeof siteEventCandidate.linkLabel === 'string' && siteEventCandidate.linkLabel.trim()
          ? siteEventCandidate.linkLabel
          : defaultSiteEvent.linkLabel,
      linkUrl:
        typeof siteEventCandidate.linkUrl === 'string' && siteEventCandidate.linkUrl.trim()
          ? siteEventCandidate.linkUrl
          : defaultSiteEvent.linkUrl,
      heroImage: {
        url:
          typeof siteEventHeroCandidate.url === 'string' && siteEventHeroCandidate.url.trim()
            ? siteEventHeroCandidate.url
            : defaultSiteEvent.heroImage.url,
        alt:
          typeof siteEventHeroCandidate.alt === 'string' && siteEventHeroCandidate.alt.trim()
            ? siteEventHeroCandidate.alt
            : defaultSiteEvent.heroImage.alt,
      },
      supportingImages: defaultSiteEvent.supportingImages.map((fallback, index) => {
        const item =
          typeof siteEventSupportingCandidates[index] === 'object' && siteEventSupportingCandidates[index] !== null
            ? (siteEventSupportingCandidates[index] as Record<string, unknown>)
            : {};

        return {
          url: typeof item.url === 'string' && item.url.trim() ? item.url : fallback.url,
          alt: typeof item.alt === 'string' && item.alt.trim() ? item.alt : fallback.alt,
          eyebrow:
            typeof item.eyebrow === 'string' && item.eyebrow.trim() ? item.eyebrow : fallback.eyebrow ?? '',
          caption:
            typeof item.caption === 'string' && item.caption.trim() ? item.caption : fallback.caption ?? '',
        };
      }),
      historyItems: defaultSiteEvent.historyItems.map((fallback, index) => {
        const item =
          typeof siteEventHistoryCandidates[index] === 'object' && siteEventHistoryCandidates[index] !== null
            ? (siteEventHistoryCandidates[index] as Record<string, unknown>)
            : {};
        const imageCandidate =
          typeof item.image === 'object' && item.image !== null ? (item.image as Record<string, unknown>) : {};

        return {
          title: typeof item.title === 'string' && item.title.trim() ? item.title : fallback.title,
          dateLabel: typeof item.dateLabel === 'string' && item.dateLabel.trim() ? item.dateLabel : fallback.dateLabel,
          contextLabel:
            typeof item.contextLabel === 'string' && item.contextLabel.trim() ? item.contextLabel : fallback.contextLabel,
          description:
            typeof item.description === 'string' && item.description.trim() ? item.description : fallback.description,
          linkLabel: typeof item.linkLabel === 'string' && item.linkLabel.trim() ? item.linkLabel : fallback.linkLabel,
          linkUrl: typeof item.linkUrl === 'string' && item.linkUrl.trim() ? item.linkUrl : fallback.linkUrl,
          image: {
            url: typeof imageCandidate.url === 'string' && imageCandidate.url.trim() ? imageCandidate.url : fallback.image.url,
            alt: typeof imageCandidate.alt === 'string' && imageCandidate.alt.trim() ? imageCandidate.alt : fallback.image.alt,
          },
        };
      }),
    },
    siteResults: {
      eyebrow:
        typeof siteResultsCandidate.eyebrow === 'string' && siteResultsCandidate.eyebrow.trim()
          ? siteResultsCandidate.eyebrow
          : defaultSiteResults.eyebrow,
      title:
        typeof siteResultsCandidate.title === 'string' && siteResultsCandidate.title.trim()
          ? siteResultsCandidate.title
          : defaultSiteResults.title,
      titleHighlights: normalizeSiteTextHighlights(siteResultsCandidate.titleHighlights),
      description:
        typeof siteResultsCandidate.description === 'string' && siteResultsCandidate.description.trim()
          ? siteResultsCandidate.description
          : defaultSiteResults.description,
      updateLabel:
        typeof siteResultsCandidate.updateLabel === 'string' && siteResultsCandidate.updateLabel.trim()
          ? siteResultsCandidate.updateLabel
          : defaultSiteResults.updateLabel,
      satisfactionMetric: {
        value:
          typeof satisfactionMetricCandidate.value === 'string' && satisfactionMetricCandidate.value.trim()
            ? satisfactionMetricCandidate.value
            : defaultSiteResults.satisfactionMetric.value,
        valueHighlights: normalizeSiteTextHighlights(satisfactionMetricCandidate.valueHighlights),
        label:
          typeof satisfactionMetricCandidate.label === 'string' && satisfactionMetricCandidate.label.trim()
            ? satisfactionMetricCandidate.label
            : defaultSiteResults.satisfactionMetric.label,
        helper:
          typeof satisfactionMetricCandidate.helper === 'string' && satisfactionMetricCandidate.helper.trim()
            ? satisfactionMetricCandidate.helper
            : defaultSiteResults.satisfactionMetric.helper,
      },
      trainedPeopleMetric: {
        value:
          typeof trainedPeopleMetricCandidate.value === 'string' && trainedPeopleMetricCandidate.value.trim()
            ? trainedPeopleMetricCandidate.value
            : defaultSiteResults.trainedPeopleMetric.value,
        valueHighlights: normalizeSiteTextHighlights(trainedPeopleMetricCandidate.valueHighlights),
        label:
          typeof trainedPeopleMetricCandidate.label === 'string' && trainedPeopleMetricCandidate.label.trim()
            ? trainedPeopleMetricCandidate.label
            : defaultSiteResults.trainedPeopleMetric.label,
        helper:
          typeof trainedPeopleMetricCandidate.helper === 'string' && trainedPeopleMetricCandidate.helper.trim()
            ? trainedPeopleMetricCandidate.helper
            : defaultSiteResults.trainedPeopleMetric.helper,
      },
      qualityStatement:
        typeof siteResultsCandidate.qualityStatement === 'string' && siteResultsCandidate.qualityStatement.trim()
          ? siteResultsCandidate.qualityStatement
          : defaultSiteResults.qualityStatement,
      qualityHighlights: defaultSiteResults.qualityHighlights.map((fallback, index) => {
        const item = qualityHighlightsCandidate[index];
        return typeof item === 'string' && item.trim() ? item : fallback;
      }),
      testimonials: defaultSiteResults.testimonials.map((fallback, index) => {
        const item =
          typeof testimonialsCandidate[index] === 'object' && testimonialsCandidate[index] !== null
            ? (testimonialsCandidate[index] as Record<string, unknown>)
            : {};

        return {
          quote: typeof item.quote === 'string' && item.quote.trim() ? item.quote : fallback.quote,
          author: typeof item.author === 'string' && item.author.trim() ? item.author : fallback.author,
          role: typeof item.role === 'string' && item.role.trim() ? item.role : fallback.role,
        };
      }),
    },
    checkInNonTechnicalCompetencies,
    candidateQuestionnaires: {
      pre_test: normalizeCandidateQuestionnaireDefinition('pre_test', candidateQuestionnairesCandidate.pre_test),
      post_test: normalizeCandidateQuestionnaireDefinition('post_test', candidateQuestionnairesCandidate.post_test),
      satisfaction: normalizeCandidateQuestionnaireDefinition(
        'satisfaction',
        candidateQuestionnairesCandidate.satisfaction
      ),
      follow_up: normalizeCandidateQuestionnaireDefinition('follow_up', candidateQuestionnairesCandidate.follow_up),
    },
    documents: Array.isArray(candidate.documents)
      ? candidate.documents
          .map(normalizeDocumentTemplate)
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [],
  };
}

function normalizeProgram(value: unknown): TrainingProgram {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    slug: typeof candidate.slug === 'string' ? candidate.slug : '',
    siteVariant:
      candidate.siteVariant === 'conferences' || candidate.siteVariant === 'soirees'
        ? 'conferences'
        : 'simghef',
    title: typeof candidate.title === 'string' ? candidate.title : 'Formation',
    isActive: candidate.isActive !== false,
    shortDescription: typeof candidate.shortDescription === 'string' ? candidate.shortDescription : '',
    heroImageUrl: typeof candidate.heroImageUrl === 'string' ? candidate.heroImageUrl : undefined,
    reference: typeof candidate.reference === 'string' ? candidate.reference : undefined,
    publicTarget: normalizeStringArray(candidate.publicTarget),
    objectives: normalizeStringArray(candidate.objectives),
    content: normalizeStringArray(candidate.content),
    methodsAndTools: normalizeStringArray(candidate.methodsAndTools),
    evaluationMethods: normalizeStringArray(candidate.evaluationMethods),
    prerequisites: normalizeStringArray(candidate.prerequisites),
    duration: typeof candidate.duration === 'string' ? candidate.duration : '',
    pricingNote: typeof candidate.pricingNote === 'string' ? candidate.pricingNote : '',
    price: typeof candidate.price === 'string' ? candidate.price : undefined,
    inSituPricing: typeof candidate.inSituPricing === 'string' ? candidate.inSituPricing : undefined,
    location: typeof candidate.location === 'string' ? candidate.location : undefined,
    contactPhone: typeof candidate.contactPhone === 'string' ? candidate.contactPhone : undefined,
    contactEmail: typeof candidate.contactEmail === 'string' ? candidate.contactEmail : undefined,
    participantMin: typeof candidate.participantMin === 'number' ? candidate.participantMin : undefined,
    participantMax: typeof candidate.participantMax === 'number' ? candidate.participantMax : undefined,
    registrationDeadline: typeof candidate.registrationDeadline === 'string' ? candidate.registrationDeadline : undefined,
    registrationInstructions: normalizeStringArray(candidate.registrationInstructions),
    trainers: normalizeStringArray(candidate.trainers),
    pedagogicalManagers: normalizeStringArray(candidate.pedagogicalManagers),
    accessibility: typeof candidate.accessibility === 'string' ? candidate.accessibility : undefined,
    handicapContact: typeof candidate.handicapContact === 'string' ? candidate.handicapContact : undefined,
    qualiopiScope:
      candidate.qualiopiScope === 'out_of_scope' ||
      candidate.qualiopiScope === 'continuous_training' ||
      candidate.qualiopiScope === 'initial_training_internal' ||
      candidate.qualiopiScope === 'certifying_training' ||
      candidate.qualiopiScope === 'apprenticeship_cfa'
        ? candidate.qualiopiScope
        : 'continuous_training',
    category:
      candidate.category === 'human_factors' ||
      candidate.category === 'procedures' ||
      candidate.category === 'regulatory'
        ? candidate.category
        : 'crisis',
    subcategories: Array.isArray(candidate.subcategories)
      ? candidate.subcategories.filter(
          (item): item is TrainingProgram['subcategories'][number] =>
            item === 'obstetrics' ||
            item === 'pediatrics_neonatology' ||
            item === 'critical_care' ||
            item === 'psychiatry' ||
            item === 'care_units'
        )
      : [],
    documentAssignments: Array.isArray(candidate.documentAssignments)
      ? candidate.documentAssignments
          .map(normalizeDocumentAssignment)
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [],
    scenarioSources: Array.isArray(candidate.scenarioSources)
      ? candidate.scenarioSources
          .map(normalizeProgramScenarioSource)
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [],
    questionnaireOverrides: normalizeProgramQuestionnaireOverrides(candidate.questionnaireOverrides),
    questionnaireMailSettings: normalizeProgramQuestionnaireMailSettings(candidate.questionnaireMailSettings),
    checkInJourneySteps: Array.isArray(candidate.checkInJourneySteps)
      ? candidate.checkInJourneySteps
          .map(normalizeTrainingProgramJourneyStep)
          .filter((item): item is TrainingProgramJourneyStep => item !== null)
      : undefined,
    sessions: Array.isArray(candidate.sessions) ? candidate.sessions.map(normalizeSession) : [],
  };
}

function isRegistrationList(value: unknown): value is RegistrationRecord[] {
  return (
    Array.isArray(value) &&
    value.every(
      (registration) =>
        typeof registration === 'object' &&
        registration !== null &&
        typeof (registration as RegistrationRecord).id === 'string' &&
        typeof (registration as RegistrationRecord).programId === 'string' &&
        typeof (registration as RegistrationRecord).sessionId === 'string' &&
        Array.isArray((registration as RegistrationRecord).participants)
    )
  );
}

function normalizeRegistration(value: unknown): RegistrationRecord {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    submittedAt: typeof candidate.submittedAt === 'string' ? candidate.submittedAt : new Date().toISOString(),
    requesterUserId: typeof candidate.requesterUserId === 'string' ? candidate.requesterUserId : undefined,
    profile: normalizeProfile(candidate.profile),
    requesterName: typeof candidate.requesterName === 'string' ? candidate.requesterName : '',
    requesterEmail: typeof candidate.requesterEmail === 'string' ? candidate.requesterEmail : '',
    requesterPhone: typeof candidate.requesterPhone === 'string' ? candidate.requesterPhone : '',
    requesterService: typeof candidate.requesterService === 'string' ? candidate.requesterService : '',
    requesterSite: typeof candidate.requesterSite === 'string' ? candidate.requesterSite : '',
    managerEmail: typeof candidate.managerEmail === 'string' ? candidate.managerEmail : undefined,
    managerName: typeof candidate.managerName === 'string' ? candidate.managerName : undefined,
    serviceHeadEmail: typeof candidate.serviceHeadEmail === 'string' ? candidate.serviceHeadEmail : undefined,
    poleHeadEmail: typeof candidate.poleHeadEmail === 'string' ? candidate.poleHeadEmail : undefined,
    headValidationConfirmed: candidate.headValidationConfirmed === true,
    participants: Array.isArray(candidate.participants)
      ? candidate.participants
          .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
          .map((participant) => ({
            firstName: typeof participant.firstName === 'string' ? participant.firstName : '',
            lastName: typeof participant.lastName === 'string' ? participant.lastName : '',
            email: typeof participant.email === 'string' ? participant.email : '',
            role: typeof participant.role === 'string' ? participant.role : '',
            site: typeof participant.site === 'string' ? participant.site : '',
            service: typeof participant.service === 'string' ? participant.service : '',
            cancellationStatus:
              participant.cancellationStatus === 'requested' ||
              participant.cancellationStatus === 'approved' ||
              participant.cancellationStatus === 'refused'
                ? participant.cancellationStatus
                : undefined,
            cancellationRequestedAt:
              typeof participant.cancellationRequestedAt === 'string'
                ? participant.cancellationRequestedAt
                : undefined,
            cancellationReason:
              typeof participant.cancellationReason === 'string' ? participant.cancellationReason : undefined,
          }))
      : [],
    workflowStatus:
      candidate.workflowStatus === 'confirmed' ||
      candidate.workflowStatus === 'pending_head_validation'
        ? candidate.workflowStatus
        : 'pending_manager_approval',
    cancellationStatus:
      candidate.cancellationStatus === 'requested' ||
      candidate.cancellationStatus === 'approved' ||
      candidate.cancellationStatus === 'refused'
        ? candidate.cancellationStatus
        : undefined,
    cancellationRequestedAt:
      typeof candidate.cancellationRequestedAt === 'string' ? candidate.cancellationRequestedAt : undefined,
    cancellationReason: typeof candidate.cancellationReason === 'string' ? candidate.cancellationReason : undefined,
  };
}

function isCheckInList(value: unknown): value is CheckInRecord[] {
  return (
    Array.isArray(value) &&
    value.every(
      (checkIn) =>
        typeof checkIn === 'object' &&
        checkIn !== null &&
        typeof (checkIn as CheckInRecord).id === 'string' &&
        typeof (checkIn as CheckInRecord).programId === 'string' &&
        typeof (checkIn as CheckInRecord).sessionId === 'string'
    )
  );
}

function normalizeCheckIn(value: unknown): CheckInRecord {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    submittedAt: typeof candidate.submittedAt === 'string' ? candidate.submittedAt : new Date().toISOString(),
    discipline: candidate.discipline === 'medical' ? 'medical' : 'paramedical',
    firstName: typeof candidate.firstName === 'string' ? candidate.firstName : '',
    lastName: typeof candidate.lastName === 'string' ? candidate.lastName : '',
    role: typeof candidate.role === 'string' ? candidate.role : '',
    site: typeof candidate.site === 'string' ? candidate.site : '',
    service: typeof candidate.service === 'string' ? candidate.service : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
    signatureDataUrl: typeof candidate.signatureDataUrl === 'string' ? candidate.signatureDataUrl : '',
    imageConsent: candidate.imageConsent === 'refused' ? 'refused' : 'accepted',
    fiapStartAnswers: normalizeFiapStartAnswers(candidate.fiapStartAnswers),
    preTestAnswers:
      typeof candidate.preTestAnswers === 'object' && candidate.preTestAnswers !== null
        ? (candidate.preTestAnswers as Record<string, string>)
        : {},
    postTestAnswers:
      typeof candidate.postTestAnswers === 'object' && candidate.postTestAnswers !== null
        ? (candidate.postTestAnswers as Record<string, string>)
        : {},
    fiapEndAnswers: normalizeFiapEndAnswers(candidate.fiapEndAnswers),
    nonTechnicalCompetencyAnswers:
      typeof candidate.nonTechnicalCompetencyAnswers === 'object' && candidate.nonTechnicalCompetencyAnswers !== null
        ? (candidate.nonTechnicalCompetencyAnswers as Record<string, string>)
        : {},
    satisfactionAnswers:
      typeof candidate.satisfactionAnswers === 'object' && candidate.satisfactionAnswers !== null
        ? (candidate.satisfactionAnswers as Record<string, string>)
        : {},
    completionConfirmed: candidate.completionConfirmed === true,
    checkedOutAt: typeof candidate.checkedOutAt === 'string' ? candidate.checkedOutAt : undefined,
    checkedOutByRole:
      candidate.checkedOutByRole === 'admin' ||
      candidate.checkedOutByRole === 'secretary' ||
      candidate.checkedOutByRole === 'user' ||
      candidate.checkedOutByRole === 'system'
        ? candidate.checkedOutByRole
        : undefined,
    checkedOutByLabel: typeof candidate.checkedOutByLabel === 'string' ? candidate.checkedOutByLabel : undefined,
  };
}

function normalizeCheckInSessionStatus(value: unknown): CheckInSessionStatus {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    completedAt: typeof candidate.completedAt === 'string' ? candidate.completedAt : new Date().toISOString(),
    completedByRole:
      candidate.completedByRole === 'admin' ||
      candidate.completedByRole === 'secretary' ||
      candidate.completedByRole === 'user' ||
      candidate.completedByRole === 'system'
        ? candidate.completedByRole
        : 'system',
    completedByLabel: typeof candidate.completedByLabel === 'string' ? candidate.completedByLabel : '',
  };
}

function normalizeFollowUpQuestionnaireResponse(value: unknown): FollowUpQuestionnaireResponse {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    registrationId: typeof candidate.registrationId === 'string' ? candidate.registrationId : undefined,
    userAccountId: typeof candidate.userAccountId === 'string' ? candidate.userAccountId : undefined,
    respondentEmail: typeof candidate.respondentEmail === 'string' ? candidate.respondentEmail : '',
    questionnaireStage: 'follow_up',
    answers:
      typeof candidate.answers === 'object' && candidate.answers !== null
        ? Object.fromEntries(
            Object.entries(candidate.answers as Record<string, unknown>)
              .map(([key, item]) => [key, typeof item === 'string' ? item : ''])
              .filter(([key]) => Boolean(key))
          )
        : {},
    completedAt: typeof candidate.completedAt === 'string' ? candidate.completedAt : undefined,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function normalizeFollowUpQuestionnaireCampaign(value: unknown): FollowUpQuestionnaireCampaign {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const statusCandidate =
    candidate.status === 'planned' ||
    candidate.status === 'due_today' ||
    candidate.status === 'sent' ||
    candidate.status === 'reminder_due' ||
    candidate.status === 'reminded' ||
    candidate.status === 'responded' ||
    candidate.status === 'email_failed' ||
    candidate.status === 'expired' ||
    candidate.status === 'disabled'
      ? candidate.status
      : 'planned';

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    programTitle: typeof candidate.programTitle === 'string' ? candidate.programTitle : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    sessionDate: typeof candidate.sessionDate === 'string' ? candidate.sessionDate : '',
    sessionSite: typeof candidate.sessionSite === 'string' ? candidate.sessionSite : '',
    sessionRoom: typeof candidate.sessionRoom === 'string' ? candidate.sessionRoom : '',
    registrationId: typeof candidate.registrationId === 'string' ? candidate.registrationId : undefined,
    respondentName: typeof candidate.respondentName === 'string' ? candidate.respondentName : '',
    respondentEmail: typeof candidate.respondentEmail === 'string' ? candidate.respondentEmail : '',
    questionnaireStage: 'follow_up',
    status: statusCandidate,
    initialTargetDate: typeof candidate.initialTargetDate === 'string' ? candidate.initialTargetDate : '',
    initialSentAt: typeof candidate.initialSentAt === 'string' ? candidate.initialSentAt : undefined,
    reminderTargetDate: typeof candidate.reminderTargetDate === 'string' ? candidate.reminderTargetDate : undefined,
    reminderSentAt: typeof candidate.reminderSentAt === 'string' ? candidate.reminderSentAt : undefined,
    respondedAt: typeof candidate.respondedAt === 'string' ? candidate.respondedAt : undefined,
    responseId: typeof candidate.responseId === 'string' ? candidate.responseId : undefined,
    responseCompletedAt:
      typeof candidate.responseCompletedAt === 'string' ? candidate.responseCompletedAt : undefined,
    answeredCount:
      typeof candidate.answeredCount === 'number'
        ? candidate.answeredCount
        : Number.parseInt(String(candidate.answeredCount ?? ''), 10) || 0,
    expiresAt: typeof candidate.expiresAt === 'string' ? candidate.expiresAt : undefined,
    disabledAt: typeof candidate.disabledAt === 'string' ? candidate.disabledAt : undefined,
    disabledReason: typeof candidate.disabledReason === 'string' ? candidate.disabledReason : undefined,
    lastMailJobId: typeof candidate.lastMailJobId === 'string' ? candidate.lastMailJobId : undefined,
    lastMailJobStatus: typeof candidate.lastMailJobStatus === 'string' ? candidate.lastMailJobStatus : undefined,
    lastMailJobUpdatedAt:
      typeof candidate.lastMailJobUpdatedAt === 'string' ? candidate.lastMailJobUpdatedAt : undefined,
    lastErrorMessage: typeof candidate.lastErrorMessage === 'string' ? candidate.lastErrorMessage : undefined,
    metadata:
      candidate.metadata && typeof candidate.metadata === 'object'
        ? (candidate.metadata as Record<string, unknown>)
        : {},
    publicUrl: typeof candidate.publicUrl === 'string' ? candidate.publicUrl : '',
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function normalizePublicFollowUpQuestionnaireContext(value: unknown): PublicFollowUpQuestionnaireContext | null {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const programId = typeof candidate.programId === 'string' ? candidate.programId : '';
  const sessionId = typeof candidate.sessionId === 'string' ? candidate.sessionId : '';
  const respondentEmail = typeof candidate.respondentEmail === 'string' ? candidate.respondentEmail : '';
  const sourceMode =
    candidate.sourceMode === 'url'
      ? 'url'
      : candidate.sourceMode === 'ai_generated'
        ? 'ai_generated'
        : 'json_import';
  const definition =
    candidate.definition && typeof candidate.definition === 'object'
      ? normalizeCandidateQuestionnaireDefinition('follow_up', candidate.definition)
      : undefined;
  const primaryExternalUrl =
    typeof candidate.primaryExternalUrl === 'string' && candidate.primaryExternalUrl.trim()
      ? candidate.primaryExternalUrl.trim()
      : undefined;

  if (!programId || !sessionId || !respondentEmail) {
    return null;
  }

  if (sourceMode === 'url' && !primaryExternalUrl) {
    return null;
  }

  if (sourceMode !== 'url' && !definition?.enabled) {
    return null;
  }

  return {
    programId,
    programTitle: typeof candidate.programTitle === 'string' ? candidate.programTitle : '',
    sessionId,
    sessionDate: typeof candidate.sessionDate === 'string' ? candidate.sessionDate : '',
    sessionSite: typeof candidate.sessionSite === 'string' ? candidate.sessionSite : '',
    sessionRoom: typeof candidate.sessionRoom === 'string' ? candidate.sessionRoom : '',
    respondentEmail,
    respondentName: typeof candidate.respondentName === 'string' ? candidate.respondentName : undefined,
    respondentDiscipline:
      candidate.respondentDiscipline === 'medical' || candidate.respondentDiscipline === 'paramedical'
        ? candidate.respondentDiscipline
        : undefined,
    introductionText: typeof candidate.introductionText === 'string' ? candidate.introductionText : '',
    sourceMode,
    definition,
    response: candidate.response ? normalizeFollowUpQuestionnaireResponse(candidate.response) : null,
    primaryExternalUrl,
    supportUrl: typeof candidate.supportUrl === 'string' ? candidate.supportUrl : undefined,
    supportLabel: typeof candidate.supportLabel === 'string' ? candidate.supportLabel : undefined,
  };
}

function normalizeTrainerAttendanceRecord(value: unknown): TrainerAttendanceRecord {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    firstName: typeof candidate.firstName === 'string' ? candidate.firstName : '',
    lastName: typeof candidate.lastName === 'string' ? candidate.lastName : '',
    signatureDataUrl: typeof candidate.signatureDataUrl === 'string' ? candidate.signatureDataUrl : '',
    sortOrder: typeof candidate.sortOrder === 'number' && Number.isFinite(candidate.sortOrder) ? candidate.sortOrder : 0,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function normalizeSessionCandidateRosterRecord(value: unknown): SessionCandidateRosterEntry {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    firstName: typeof candidate.firstName === 'string' ? candidate.firstName : '',
    lastName: typeof candidate.lastName === 'string' ? candidate.lastName : '',
    role: typeof candidate.role === 'string' ? candidate.role : '',
    site: typeof candidate.site === 'string' ? candidate.site : '',
    service: typeof candidate.service === 'string' ? candidate.service : '',
    sourceFileName: typeof candidate.sourceFileName === 'string' ? candidate.sourceFileName : undefined,
    sortOrder: typeof candidate.sortOrder === 'number' && Number.isFinite(candidate.sortOrder) ? candidate.sortOrder : 0,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function normalizeLiveMediaStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
    : [];
}

function normalizeCheckInLiveMedia(value: unknown): CheckInLiveMedia {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const audienceCandidate =
    typeof candidate.audience === 'object' && candidate.audience !== null
      ? (candidate.audience as Record<string, unknown>)
      : {};
  const participantEmails = normalizeLiveMediaStringArray(audienceCandidate.participantEmails);
  const participantLabels = normalizeLiveMediaStringArray(audienceCandidate.participantLabels);
  const participantEmail =
    typeof audienceCandidate.participantEmail === 'string'
      ? audienceCandidate.participantEmail
      : participantEmails[0];
  const participantLabel =
    typeof audienceCandidate.participantLabel === 'string'
      ? audienceCandidate.participantLabel
      : participantLabels[0];

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    title: typeof candidate.title === 'string' ? candidate.title : '',
    mediaType:
      candidate.mediaType === 'pdf' ||
      candidate.mediaType === 'image' ||
      candidate.mediaType === 'video' ||
      candidate.mediaType === 'document' ||
      candidate.mediaType === 'link'
        ? candidate.mediaType
        : 'document',
    audience: {
      mode:
        audienceCandidate.mode === 'discipline' ||
        audienceCandidate.mode === 'participant' ||
        audienceCandidate.mode === 'all'
          ? audienceCandidate.mode
          : 'all',
      discipline:
        audienceCandidate.discipline === 'medical' || audienceCandidate.discipline === 'paramedical'
          ? audienceCandidate.discipline
          : undefined,
      participantEmail: participantEmail || undefined,
      participantLabel: participantLabel || undefined,
      participantEmails,
      participantLabels,
    },
    uploadedAssetId: typeof candidate.uploadedAssetId === 'string' ? candidate.uploadedAssetId : undefined,
    assetUrl: typeof candidate.assetUrl === 'string' ? candidate.assetUrl : undefined,
    sourceUrl: typeof candidate.sourceUrl === 'string' ? candidate.sourceUrl : undefined,
    mimeType: typeof candidate.mimeType === 'string' ? candidate.mimeType : undefined,
    fileName: typeof candidate.fileName === 'string' ? candidate.fileName : undefined,
    isActive: candidate.isActive === true,
    updatedByRole:
      candidate.updatedByRole === 'admin' ||
      candidate.updatedByRole === 'secretary' ||
      candidate.updatedByRole === 'user' ||
      candidate.updatedByRole === 'system'
        ? candidate.updatedByRole
        : undefined,
    updatedByLabel: typeof candidate.updatedByLabel === 'string' ? candidate.updatedByLabel : undefined,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function normalizeSessionGeneratedDocument(value: unknown): SessionGeneratedDocument {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    programId: typeof candidate.programId === 'string' ? candidate.programId : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    checkInId: typeof candidate.checkInId === 'string' ? candidate.checkInId : undefined,
    documentKind:
      candidate.documentKind === 'candidate_bundle' || candidate.documentKind === 'attendance_certificate'
        ? candidate.documentKind
        : 'session_attendance_sheet',
    status:
      candidate.status === 'generated' ||
      candidate.status === 'queued' ||
      candidate.status === 'sent' ||
      candidate.status === 'missing' ||
      candidate.status === 'failed' ||
      candidate.status === 'archived'
        ? candidate.status
        : 'pending',
    uploadedAssetId: typeof candidate.uploadedAssetId === 'string' ? candidate.uploadedAssetId : undefined,
    assetUrl: typeof candidate.assetUrl === 'string' ? candidate.assetUrl : undefined,
    fileName: typeof candidate.fileName === 'string' ? candidate.fileName : undefined,
    storageDirectory: typeof candidate.storageDirectory === 'string' ? candidate.storageDirectory : undefined,
    storagePath: typeof candidate.storagePath === 'string' ? candidate.storagePath : undefined,
    recipientEmail: typeof candidate.recipientEmail === 'string' ? candidate.recipientEmail : undefined,
    errorMessage: typeof candidate.errorMessage === 'string' ? candidate.errorMessage : undefined,
    metadata:
      candidate.metadata && typeof candidate.metadata === 'object' ? (candidate.metadata as Record<string, unknown>) : {},
    generatedAt: typeof candidate.generatedAt === 'string' ? candidate.generatedAt : undefined,
    sentAt: typeof candidate.sentAt === 'string' ? candidate.sentAt : undefined,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function normalizeCheckInDraft(value: unknown): CheckInDraft {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    draftId: typeof candidate.draftId === 'string' ? candidate.draftId : '',
    sessionId: typeof candidate.sessionId === 'string' ? candidate.sessionId : '',
    discipline: candidate.discipline === 'medical' ? 'medical' : 'paramedical',
    firstName: typeof candidate.firstName === 'string' ? candidate.firstName : '',
    lastName: typeof candidate.lastName === 'string' ? candidate.lastName : '',
    role: typeof candidate.role === 'string' ? candidate.role : '',
    site: typeof candidate.site === 'string' ? candidate.site : '',
    service: typeof candidate.service === 'string' ? candidate.service : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
    signatureDataUrl: typeof candidate.signatureDataUrl === 'string' ? candidate.signatureDataUrl : '',
    imageConsent: candidate.imageConsent === 'refused' ? 'refused' : 'accepted',
    fiapStartAnswers: normalizeFiapStartAnswers(candidate.fiapStartAnswers),
    preTestAnswers:
      typeof candidate.preTestAnswers === 'object' && candidate.preTestAnswers !== null
        ? (candidate.preTestAnswers as Record<string, string>)
        : {},
    postTestAnswers:
      typeof candidate.postTestAnswers === 'object' && candidate.postTestAnswers !== null
        ? (candidate.postTestAnswers as Record<string, string>)
        : {},
    fiapEndAnswers: normalizeFiapEndAnswers(candidate.fiapEndAnswers),
    nonTechnicalCompetencyAnswers:
      typeof candidate.nonTechnicalCompetencyAnswers === 'object' && candidate.nonTechnicalCompetencyAnswers !== null
        ? (candidate.nonTechnicalCompetencyAnswers as Record<string, string>)
        : {},
    satisfactionAnswers:
      typeof candidate.satisfactionAnswers === 'object' && candidate.satisfactionAnswers !== null
        ? (candidate.satisfactionAnswers as Record<string, string>)
        : {},
    completionConfirmed: candidate.completionConfirmed === true,
  };
}

function isDocumentDeliveryLogList(value: unknown): value is DocumentDeliveryLog[] {
  return (
    Array.isArray(value) &&
    value.every(
      (log) =>
        typeof log === 'object' &&
        log !== null &&
        typeof (log as DocumentDeliveryLog).programId === 'string' &&
        typeof (log as DocumentDeliveryLog).sessionId === 'string' &&
        typeof (log as DocumentDeliveryLog).documentId === 'string' &&
        typeof (log as DocumentDeliveryLog).channel === 'string'
    )
  );
}

function normalizeMailJob(value: unknown): MailJobRecord {
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

  return {
    id: typeof candidate.id === 'string' ? candidate.id : '',
    jobKind:
      candidate.jobKind === 'document_delivery' ||
      candidate.jobKind === 'manual' ||
      candidate.jobKind === 'pre_test_correction' ||
      candidate.jobKind === 'post_test_correction'
        ? candidate.jobKind
        : 'password_reset',
    recipientEmail: typeof candidate.recipientEmail === 'string' ? candidate.recipientEmail : '',
    recipientName: typeof candidate.recipientName === 'string' ? candidate.recipientName : undefined,
    subject: typeof candidate.subject === 'string' ? candidate.subject : '',
    bodyText: typeof candidate.bodyText === 'string' ? candidate.bodyText : '',
    relatedUserId: typeof candidate.relatedUserId === 'string' ? candidate.relatedUserId : undefined,
    relatedProgramId: typeof candidate.relatedProgramId === 'string' ? candidate.relatedProgramId : undefined,
    relatedSessionId: typeof candidate.relatedSessionId === 'string' ? candidate.relatedSessionId : undefined,
    status:
      candidate.status === 'previewed' ||
      candidate.status === 'sent' ||
      candidate.status === 'failed' ||
      candidate.status === 'archived'
        ? candidate.status
        : 'queued',
    errorMessage: typeof candidate.errorMessage === 'string' ? candidate.errorMessage : undefined,
    metadata: candidate.metadata && typeof candidate.metadata === 'object' ? (candidate.metadata as Record<string, unknown>) : {},
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

export async function fetchTrainingPrograms(signal?: AbortSignal): Promise<TrainingProgram[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/formations', {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      cache: 'no-store',
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as TrainingProgramsApiResponse;

    if (!payload.ok || !isTrainingProgramList(payload.programs)) {
      return null;
    }

    return payload.programs.map(normalizeProgram);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchServerHealthStatus(signal?: AbortSignal): Promise<ApiHealthStatus | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/health', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as Partial<ApiHealthStatus> | null;
    if (!payload || payload.ok !== true || typeof payload.service !== 'string') {
      return null;
    }

    return {
      ok: true,
      service: payload.service,
      smtp: payload.smtp === 'configured' ? 'configured' : 'not_configured',
    };
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchServerDatabaseHealthStatus(signal?: AbortSignal): Promise<DatabaseHealthStatus | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/db-health', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as Partial<DatabaseHealthStatus> | null;
    if (!payload || payload.ok !== true || payload.database !== 'connected' || typeof payload.now !== 'string') {
      return null;
    }

    return {
      ok: true,
      database: 'connected',
      now: payload.now,
    };
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

function getProgramErrorMessage(error?: string, fallback?: string) {
  switch (error) {
    case 'invalid_program_payload':
      return 'La fiche de formation est incomplete ou contient des champs invalides.';
    case 'invalid_program_schedule':
      return 'Une date ou un horaire de session est invalide.';
    case 'program_conflict':
      return 'Une autre fiche utilise deja ce slug ou cet identifiant.';
    case 'formation_not_found':
      return 'La fiche de formation n a pas ete retrouvee sur le serveur.';
    case 'uploaded_asset_invalid_data_url':
      return 'Un fichier ou un visuel lié à la fiche est invalide. Réimportez-le puis réessayez.';
    default:
      return fallback ?? "Le serveur n'a pas pu enregistrer la fiche de formation.";
  }
}

export async function saveServerTrainingProgram(
  program: TrainingProgram,
  actor?: ActivityActorInput
): Promise<ProgramMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/formations/${encodeURIComponent(program.id)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...program, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as TrainingProgramApiResponse | null;

    if (response.status === 413) {
      return {
        ok: false,
        message: "L'image rend la fiche trop volumineuse pour l'envoi. Utilisez un PNG ou JPG de moins de 1,5 Mo.",
      };
    }

    if (!response.ok || !payload?.ok || !payload.program) {
      return {
        ok: false,
        error: payload?.error,
        message: getProgramErrorMessage(payload?.error, payload?.message),
      };
    }

    return {
      ok: true,
      program: normalizeProgram(payload.program),
      message: payload.message ?? 'Fiche de formation enregistree sur le serveur.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur des formations ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function deleteServerTrainingProgram(
  programId: string,
  actor?: ActivityActorInput
): Promise<{ ok: true } | { ok: false; message: string; error?: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/formations/${encodeURIComponent(programId)}`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;

    if (!response.ok || payload?.ok !== true) {
      return {
        ok: false,
        error: payload?.error,
        message: getProgramErrorMessage(payload?.error, payload?.message ?? 'Suppression impossible pour le moment.'),
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'Le serveur des formations ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchRegistrations(signal?: AbortSignal): Promise<RegistrationRecord[] | null> {
  const records: RegistrationRecord[] = [];
  let cursor: string | null = null;
  do {
    const request = createTimedRequestSignal(signal);
    try {
      const response = await fetch(`/api/registrations?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, {
        headers: { Accept: 'application/json' }, signal: request.signal,
      });
      if (!response.ok) return null;
      const payload = (await response.json()) as RegistrationsApiResponse;
      if (!payload.ok || !isRegistrationList(payload.registrations)) return null;
      records.push(...payload.registrations.map(normalizeRegistration));
      cursor = payload.nextCursor ?? null;
    } catch { return null; }
    finally { request.clear(); }
  } while (cursor && !signal?.aborted);
  return signal?.aborted ? null : records;
}

export async function fetchCheckIns(signal?: AbortSignal): Promise<CheckInRecord[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/check-ins', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as CheckInsApiResponse;

    if (!payload.ok || !isCheckInList(payload.checkIns)) {
      return null;
    }

    return payload.checkIns.map(normalizeCheckIn);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchCheckInSessionStatuses(signal?: AbortSignal): Promise<CheckInSessionStatus[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/check-in-session-statuses', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as CheckInSessionStatusesApiResponse;

    if (!payload.ok || !Array.isArray(payload.statuses)) {
      return null;
    }

    return payload.statuses.map(normalizeCheckInSessionStatus);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchCheckInLiveMedia(
  sessionId: string,
  signal?: AbortSignal
): Promise<CheckInLiveMedia | null> {
  if (!sessionId.trim()) {
    return null;
  }

  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch(`/api/check-in-live-media/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as CheckInLiveMediaApiResponse | null;
    return payload?.ok && payload.media ? normalizeCheckInLiveMedia(payload.media) : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchCheckInTrainerAttendance(sessionId: string): Promise<TrainerAttendanceRecord[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-trainer-attendance/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      credentials: 'same-origin',
    });

    if (!response.ok) {
      return [];
    }

    const payload = (await response.json().catch(() => null)) as TrainerAttendanceApiResponse | null;
    if (!payload?.ok || !Array.isArray(payload.records)) {
      return [];
    }

    return payload.records.map(normalizeTrainerAttendanceRecord);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function saveCheckInTrainerAttendance(
  sessionId: string,
  entries: Array<Pick<TrainerAttendanceRecord, 'id' | 'firstName' | 'lastName' | 'signatureDataUrl' | 'sortOrder'>>
): Promise<{ ok: true; records: TrainerAttendanceRecord[]; message: string } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-trainer-attendance/${encodeURIComponent(sessionId)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify({ entries }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as TrainerAttendanceApiResponse | null;
    if (!response.ok || !payload?.ok || !Array.isArray(payload.records)) {
      return {
        ok: false,
        message: payload?.message ?? "Le serveur n'a pas pu enregistrer l'émargement formateurs.",
      };
    }

    return {
      ok: true,
      records: payload.records.map(normalizeTrainerAttendanceRecord),
      message: payload.message ?? "Émargement formateurs enregistré.",
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur ne répond pas pour l'émargement formateurs.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchCheckInSessionCandidateRoster(sessionId: string): Promise<SessionCandidateRosterEntry[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-candidate-roster/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      credentials: 'same-origin',
    });

    if (!response.ok) {
      return [];
    }

    const payload = (await response.json().catch(() => null)) as SessionCandidateRosterApiResponse | null;
    if (!payload?.ok || !Array.isArray(payload.records)) {
      return [];
    }

    return payload.records.map(normalizeSessionCandidateRosterRecord);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function saveCheckInSessionCandidateRoster(
  sessionId: string,
  entries: Array<
    Pick<SessionCandidateRosterEntry, 'id' | 'firstName' | 'lastName' | 'role' | 'site' | 'service' | 'sortOrder'> & {
      sourceFileName?: string;
    }
  >
): Promise<{ ok: true; records: SessionCandidateRosterEntry[]; message: string } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-candidate-roster/${encodeURIComponent(sessionId)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify({ entries }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as SessionCandidateRosterApiResponse | null;
    if (!response.ok || !payload?.ok || !Array.isArray(payload.records)) {
      return {
        ok: false,
        message: payload?.message ?? "Le serveur n'a pas pu enregistrer la liste des candidats.",
      };
    }

    return {
      ok: true,
      records: payload.records.map(normalizeSessionCandidateRosterRecord),
      message: payload.message ?? 'Liste des candidats enregistrée.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur ne répond pas pour la liste des candidats.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function getCheckInLiveMediaStreamUrl(sessionId: string) {
  return `/api/check-in-live-media/stream/${encodeURIComponent(sessionId)}`;
}

export async function publishCheckInLiveMedia(input: {
  sessionId: string;
  title: string;
  mediaType: CheckInLiveMedia['mediaType'];
  audience?: CheckInLiveMediaAudience;
  sourceUrl?: string;
  sourceFile?: Pick<DocumentSourceFile, 'assetId' | 'url' | 'fileName' | 'mimeType' | 'size'>;
}): Promise<CheckInLiveMediaMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/check-in-live-media', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CheckInLiveMediaApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.media) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le support n'a pas pu être diffusé pour le moment.",
      };
    }

    return {
      ok: true,
      media: normalizeCheckInLiveMedia(payload.media),
      message: payload.message ?? 'Support diffusé sur les tablettes candidates.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne répond pas pour le moment. Merci de réessayer.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export interface UploadedCheckInLiveMediaAsset {
  assetId: string;
  url: string;
  fileName: string;
  mimeType?: string;
  size?: number;
}

export async function uploadCheckInLiveMediaAsset(file: File): Promise<{
  ok: true;
  asset: UploadedCheckInLiveMediaAsset;
} | {
  ok: false;
  message: string;
  serverUnavailable?: boolean;
}> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/check-in-live-media/upload', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': file.type || 'application/octet-stream',
        'X-Upload-Filename': encodeURIComponent(file.name),
        'X-Upload-Size': String(file.size),
      },
      body: file,
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          error?: string;
          message?: string;
          asset?: {
            assetId?: string;
            url?: string;
            fileName?: string;
            mimeType?: string;
            size?: number;
          };
        }
      | null;

    if (!response.ok || !payload?.ok || !payload.asset?.assetId || !payload.asset.url || !payload.asset.fileName) {
      return {
        ok: false,
        message: payload?.message ?? "Le fichier n'a pas pu être préparé pour la diffusion.",
      };
    }

    return {
      ok: true,
      asset: {
        assetId: payload.asset.assetId,
        url: payload.asset.url,
        fileName: payload.asset.fileName,
        mimeType: payload.asset.mimeType,
        size: typeof payload.asset.size === 'number' ? payload.asset.size : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne répond pas pour le moment. Merci de réessayer.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function clearCheckInLiveMedia(sessionId: string): Promise<CheckInLiveMediaMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-live-media/${encodeURIComponent(sessionId)}/clear`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CheckInLiveMediaApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le support n'a pas pu être retiré pour le moment.",
      };
    }

    return {
      ok: true,
      media: payload.media ? normalizeCheckInLiveMedia(payload.media) : null,
      message: payload.message ?? 'Support retiré des tablettes candidates.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne répond pas pour le moment. Merci de réessayer.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchSessionGeneratedDocuments(signal?: AbortSignal): Promise<SessionGeneratedDocument[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/session-generated-documents', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as SessionGeneratedDocumentsApiResponse | null;

    if (!payload?.ok || !Array.isArray(payload.documents)) {
      return null;
    }

    return payload.documents.map(normalizeSessionGeneratedDocument);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchGeneratedDocumentPreviewPdf(
  documentKind: GeneratedDocumentAppearanceKind,
  templates: AdminTemplates
): Promise<{ ok: true; blob: Blob } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/admin/generated-document-preview/${encodeURIComponent(documentKind)}`, {
      method: 'POST',
      headers: {
        Accept: 'application/pdf',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ templates }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      return {
        ok: false,
        message: payload?.message ?? "L'aperçu PDF n'a pas pu être généré pour le moment.",
      };
    }

    const blob = await response.blob();
    return {
      ok: true,
      blob: blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' }),
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur n'a pas pu préparer l'aperçu PDF pour le moment.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchDocumentDeliveryLogs(signal?: AbortSignal): Promise<DocumentDeliveryLog[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/document-deliveries', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as DocumentDeliveryLogsApiResponse;

    if (!payload.ok || !isDocumentDeliveryLogList(payload.logs)) {
      return null;
    }

    return payload.logs;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchActivityLogs(signal?: AbortSignal): Promise<ActivityLog[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/activity-logs', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as ActivityLogsApiResponse | null;

    if (!payload?.ok || !Array.isArray(payload.logs)) {
      return null;
    }

    return payload.logs.map(normalizeActivityLog);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchServerMailJobs(signal?: AbortSignal): Promise<MailJobRecord[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/mail-jobs', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as MailJobsApiResponse | null;
    return payload?.ok && Array.isArray(payload.jobs) ? payload.jobs.map(normalizeMailJob) : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function queueServerMailJobs(input: MailJobQueueInput): Promise<MailJobQueueResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/mail-jobs', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as MailJobsApiResponse | null;

    if (!response.ok || !payload?.ok || !Array.isArray(payload.jobs)) {
      return {
        ok: false,
        message: payload?.message ?? "La file serveur n'a pas pu enregistrer ce mail pour le moment.",
      };
    }

    return {
      ok: true,
      jobs: payload.jobs.map(normalizeMailJob),
      message: payload.message ?? 'Mail ajouté à la file serveur.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur mail indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerAdminTemplates(signal?: AbortSignal): Promise<AdminTemplates | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/templates', {
      headers: {
        Accept: 'application/json',
        'X-Site-Variant': getAdminTemplateVariantHeader(),
      },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as AdminTemplatesApiResponse;

    if (!payload.ok) {
      return null;
    }

    return normalizeAdminTemplates(payload.templates);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchServerQualiopiEvidenceItems(
  signal?: AbortSignal
): Promise<{ items: QualiopiEvidenceItem[]; hasStoredState: boolean } | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/qualiopi-evidence', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as QualiopiEvidenceApiResponse;

    if (!payload.ok) {
      return null;
    }

    return {
      items: normalizeQualiopiEvidenceItems(payload.items),
      hasStoredState: payload.hasStoredState === true,
    };
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

function getRegistrationErrorMessage(error?: string, fallback?: string) {
  switch (error) {
    case 'not_enough_seats':
      return 'Le serveur indique qu il n y a plus assez de places disponibles pour ce statut.';
    case 'session_not_found':
      return 'La session choisie n a pas été retrouvée sur le serveur.';
    case 'registration_already_exists':
      return 'Cette demande d inscription existe déjà sur le serveur.';
    case 'duplicate_participant_in_session':
      return fallback ?? 'Un candidat de cette demande est deja inscrit sur la meme session.';
    case 'required_field_missing':
    case 'participants_missing':
    case 'profile_invalid':
      return 'Certaines informations d inscription sont incomplètes ou invalides.';
    default:
      return fallback ?? "Le serveur n'a pas pu enregistrer la demande.";
  }
}

function getCheckInErrorMessage(error?: string, fallback?: string) {
  switch (error) {
    case 'required_field_missing':
    case 'discipline_invalid':
    case 'image_consent_invalid':
    case 'payload_invalid':
      return 'Certaines informations Jour J sont incomplètes ou invalides.';
    default:
      return fallback ?? "Le serveur n'a pas pu enregistrer le check-in.";
  }
}

async function sendRegistrationRequest(path: string, init: RequestInit): Promise<RegistrationMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...init.headers,
      },
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as RegistrationApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.registration) {
      return {
        ok: false,
        error: payload?.error,
        message: getRegistrationErrorMessage(payload?.error, payload?.message),
      };
    }

    return {
      ok: true,
      registration: payload.registration,
      message: payload.message ?? 'Demande enregistrée sur le serveur.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur d'inscription ne répond pas pour le moment. Merci de réessayer dans quelques secondes.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function createRegistration(
  record: RegistrationRecord,
  actor?: ActivityActorInput
): Promise<RegistrationMutationResult> {
  return sendRegistrationRequest('/api/registrations', {
    method: 'POST',
    body: JSON.stringify({ ...record, actor }),
  });
}

export function confirmServerRegistration(
  registrationId: string,
  actor?: ActivityActorInput,
  participantIndexes?: number[]
): Promise<RegistrationMutationResult> {
  return sendRegistrationRequest(`/api/registrations/${encodeURIComponent(registrationId)}/confirm`, {
    method: 'PATCH',
    body: JSON.stringify({ actor, participantIndexes }),
  });
}

export async function deleteServerRegistration(
  registrationId: string,
  actor?: ActivityActorInput
): Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch(`/api/registrations/${encodeURIComponent(registrationId)}`, {
      method: 'DELETE',
      signal: request.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ actor }),
    });

    const payload = (await response.json().catch(() => null)) as BasicMutationApiResponse | null;

    if (!response.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: getRegistrationErrorMessage(payload?.error, payload?.message),
      };
    }

    if (payload?.ok !== true) {
      return {
        ok: false,
        error: payload?.error,
        message: getRegistrationErrorMessage(payload?.error, payload?.message),
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Inscription supprimée sur le serveur.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur d'inscription ne répond pas pour le moment. Merci de réessayer dans quelques secondes.",
    };
  } finally {
    request.clear();
  }
}

export function requestServerRegistrationCancellation(
  registrationId: string,
  reason: string,
  actor?: ActivityActorInput,
  participantIndex?: number
): Promise<RegistrationMutationResult> {
  return sendRegistrationRequest(`/api/registrations/${encodeURIComponent(registrationId)}/cancellation-request`, {
    method: 'PATCH',
    body: JSON.stringify({ reason, actor, participantIndex }),
  });
}

export function decideServerRegistrationCancellation(
  registrationId: string,
  decision: 'approved' | 'refused',
  actor?: ActivityActorInput,
  participantIndex?: number
): Promise<RegistrationMutationResult> {
  return sendRegistrationRequest(`/api/registrations/${encodeURIComponent(registrationId)}/cancellation-decision`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, actor, participantIndex }),
  });
}

export async function createServerCheckIn(
  record: CheckInRecord,
  actor?: ActivityActorInput
): Promise<CheckInMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/check-ins', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...record, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CheckInApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.checkIn) {
      return {
        ok: false,
        error: payload?.error,
        message: getCheckInErrorMessage(payload?.error, payload?.message),
      };
    }

    return {
      ok: true,
      checkIn: normalizeCheckIn(payload.checkIn),
      message: payload.message ?? 'Check-in enregistre sur le serveur.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function deleteServerCheckIn(
  checkInId: string,
  actor?: ActivityActorInput
): Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-ins/${encodeURIComponent(checkInId)}`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as BasicMutationApiResponse | null;

    if (!response.ok || payload?.ok !== true) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu supprimer ce check-in.",
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Check-in supprimé du serveur.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function updateServerCheckInCheckOut(
  checkInId: string,
  checkedOut: boolean,
  actor?: ActivityActorInput
): Promise<CheckInMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-ins/${encodeURIComponent(checkInId)}/check-out`, {
      method: 'PATCH',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ checkedOut, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CheckInApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.checkIn) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu mettre a jour le participant Jour J.",
      };
    }

    return {
      ok: true,
      checkIn: normalizeCheckIn(payload.checkIn),
      message: payload.message ?? 'Participant Jour J mis a jour.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function updateServerCheckInSessionCompletion(
  sessionId: string,
  completed: boolean,
  actor?: ActivityActorInput
): Promise<CheckInSessionStatusMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-statuses/${encodeURIComponent(sessionId)}/complete`, {
      method: 'PATCH',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ completed, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CheckInApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu mettre a jour la session Jour J.",
      };
    }

    return {
      ok: true,
      status: payload.status ? normalizeCheckInSessionStatus(payload.status) : null,
      message: payload.message ?? 'Session Jour J mise a jour.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur Jour J ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function generateServerSessionDocuments(
  sessionId: string,
  input?: {
    mode?: 'all' | 'missing' | 'attendance_only' | 'candidate_only' | 'certificate_only';
    actor?: ActivityActorInput;
  }
): Promise<SessionGeneratedDocumentsMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-statuses/${encodeURIComponent(sessionId)}/generate-documents`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mode: input?.mode,
        actor: input?.actor,
      }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | (SessionGeneratedDocumentsApiResponse & { message?: string; error?: string })
      | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu generer les documents de cloture.",
      };
    }

    return {
      ok: true,
      documents: Array.isArray(payload.documents) ? payload.documents.map(normalizeSessionGeneratedDocument) : [],
      message: payload.message ?? 'Documents de cloture generes.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur de cloture ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function archiveServerSessionDocuments(
  sessionId: string,
  actor?: ActivityActorInput
): Promise<SessionGeneratedDocumentsMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-statuses/${encodeURIComponent(sessionId)}/archive-documents`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | (SessionGeneratedDocumentsApiResponse & { message?: string; error?: string })
      | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu archiver les documents de session.",
      };
    }

    return {
      ok: true,
      documents: Array.isArray(payload.documents) ? payload.documents.map(normalizeSessionGeneratedDocument) : [],
      message: payload.message ?? 'Documents de session archivés.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function purgeArchivedServerSessionDocuments(
  sessionId: string,
  actor?: ActivityActorInput
): Promise<ServerActionResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-statuses/${encodeURIComponent(sessionId)}/purge-documents`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | { ok?: boolean; message?: string; error?: string }
      | null;

    if (!response.ok || payload?.ok !== true) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu purger les archives de session.",
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Archives de session purgées.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function downloadServerSessionDocumentsZip(sessionId: string): Promise<ServerActionResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-session-statuses/${encodeURIComponent(sessionId)}/documents.zip`, {
      method: 'GET',
      headers: {
        Accept: 'application/zip, application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu preparer l'archive ZIP de cette session.",
      };
    }

    const blob = await response.blob();
    const contentDisposition = response.headers.get('Content-Disposition') || '';
    const fileNameMatch = contentDisposition.match(/filename="?([^"]+)"?/i);
    const fileName = fileNameMatch?.[1] || `documents-session-${sessionId}.zip`;
    const objectUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(objectUrl);

    return {
      ok: true,
      message: 'Archive ZIP téléchargée.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function generateServerCheckInDocuments(
  checkInId: string,
  input?: {
    mode?: 'all' | 'bundle_only' | 'certificate_only';
    actor?: ActivityActorInput;
  }
): Promise<SessionGeneratedDocumentsMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-ins/${encodeURIComponent(checkInId)}/generate-documents`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mode: input?.mode,
        actor: input?.actor,
      }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | (SessionGeneratedDocumentsApiResponse & { message?: string; error?: string })
      | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu generer les documents du candidat.",
      };
    }

    return {
      ok: true,
      documents: Array.isArray(payload.documents) ? payload.documents.map(normalizeSessionGeneratedDocument) : [],
      message: payload.message ?? 'Documents candidat generes.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur de cloture ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerCheckInDraft(draftId: string, signal?: AbortSignal): Promise<CheckInDraft | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch(`/api/check-in-drafts/${encodeURIComponent(draftId)}`, {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as CheckInDraftApiResponse | null;

    if (!payload?.ok || !payload.draft) {
      return null;
    }

    return normalizeCheckInDraft(payload.draft);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function saveServerCheckInDraft(draft: CheckInDraft): Promise<CheckInDraft | null> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-drafts/${encodeURIComponent(draft.draftId)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(draft),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CheckInDraftApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.draft) {
      return null;
    }

    return normalizeCheckInDraft(payload.draft);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function deleteServerCheckInDraft(draftId: string): Promise<boolean> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/check-in-drafts/${encodeURIComponent(draftId)}`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json().catch(() => null)) as { ok?: boolean } | null;
    return payload?.ok === true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function upsertServerDocumentDeliveryLog(
  input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string },
  actor?: ActivityActorInput
): Promise<DocumentDeliveryLogMutationResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/document-deliveries', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...input, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as DocumentDeliveryLogApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.log) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu mettre a jour le journal documentaire.",
      };
    }

    return {
      ok: true,
      log: payload.log,
      message: payload.message ?? 'Journal documentaire mis a jour sur le serveur.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function saveServerAdminTemplates(
  templates: AdminTemplates,
  actor?: ActivityActorInput
): Promise<
  | { ok: true; templates: AdminTemplates }
  | { ok: false; message: string; error?: string }
> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/templates', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Site-Variant': getAdminTemplateVariantHeader(),
      },
      body: JSON.stringify({ ...templates, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AdminTemplatesApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur documentaire n'a pas pu enregistrer la base.",
      };
    }

    return {
      ok: true,
      templates: normalizeAdminTemplates(payload.templates),
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function generateServerProgramQuestionnaire(
  program: TrainingProgram,
  stage: 'pre_test' | 'post_test' | 'follow_up',
  questionCount: number,
  composition: {
    selfAssessmentCount: number;
    knowledgeQuestionCount: number;
    freeTextCount: number;
  },
  knowledgeAudiences: Array<'medical' | 'paramedical'>,
  actor?: ActivityActorInput
): Promise<
  | {
      ok: true;
      questionnaire: CandidateQuestionnaireDefinition;
      generator: 'gemini' | 'openai' | 'fallback';
      model: string | null;
      message: string;
    }
  | { ok: false; message: string; error?: string }
> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS * 2);

  try {
    const response = await fetch('/api/admin/program-questionnaires/generate', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        program,
        stage,
        questionCount,
        composition,
        knowledgeAudiences,
        actor,
      }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          message?: string;
          error?: string;
          generator?: 'gemini' | 'openai' | 'fallback';
          model?: string | null;
          questionnaire?: unknown;
        }
      | null;

    if (!response.ok || !payload?.ok || !payload.questionnaire) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu générer le questionnaire demandé.",
      };
    }

    return {
      ok: true,
      questionnaire: normalizeCandidateQuestionnaireDefinition(stage, payload.questionnaire),
      generator:
        payload.generator === 'gemini'
          ? 'gemini'
          : payload.generator === 'openai'
            ? 'openai'
            : 'fallback',
      model: typeof payload.model === 'string' ? payload.model : null,
      message:
        typeof payload.message === 'string' && payload.message.trim()
          ? payload.message
          : 'Questionnaire généré.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur de génération ne répond pas pour le moment. Merci de réessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function generateServerAdminAiInsights(
  kind: AiInsightsReportMode,
  promptData: Record<string, unknown>,
  actor?: ActivityActorInput
): Promise<
  | {
      ok: true;
      report: AiInsightsReport;
      generator: 'gemini' | 'openai' | 'fallback';
      model: string | null;
      message: string;
    }
  | { ok: false; message: string; error?: string }
> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS * 3);

  try {
    const response = await fetch('/api/admin/ai-insights', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        kind,
        promptData,
        actor,
      }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AiInsightsApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.report) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu produire l'analyse IA demandée.",
      };
    }

    const normalizedReport = normalizeAiInsightsReport(kind, {
      ...(typeof payload.report === 'object' && payload.report !== null ? payload.report : {}),
      generator:
        payload.generator === 'gemini' || payload.generator === 'openai' || payload.generator === 'fallback'
          ? payload.generator
          : 'fallback',
      model: typeof payload.model === 'string' ? payload.model : null,
    });
    if (!normalizedReport) {
      return {
        ok: false,
        message: "Le rapport IA reçu n'a pas pu être interprété correctement.",
      };
    }

    return {
      ok: true,
      report: normalizedReport,
      generator: normalizedReport.generator,
      model: normalizedReport.model ?? null,
      message: payload.message ?? 'Analyse IA générée.',
    };
  } catch {
    return {
      ok: false,
      message: "Le service d'analyse IA ne répond pas pour le moment. Merci de réessayer.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function upsertServerAdminTemplateDocument(
  document: DocumentTemplate,
  actor?: ActivityActorInput
): Promise<
  | { ok: true; templates: AdminTemplates; document: DocumentTemplate }
  | { ok: false; message: string; error?: string }
> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/template-documents', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Site-Variant': getAdminTemplateVariantHeader(),
      },
      body: JSON.stringify({ document, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AdminTemplateDocumentApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.templates || !payload.document) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur documentaire n'a pas pu enregistrer ce document.",
      };
    }

    return {
      ok: true,
      templates: normalizeAdminTemplates(payload.templates),
      document: normalizeDocumentTemplate(payload.document) ?? document,
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function deleteServerAdminTemplateDocument(
  documentId: string
): Promise<
  | { ok: true; templates: AdminTemplates }
  | { ok: false; message: string; error?: string }
> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/admin/template-documents/${encodeURIComponent(documentId)}/delete`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Site-Variant': getAdminTemplateVariantHeader(),
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AdminTemplateDocumentApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.templates) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur documentaire n'a pas pu supprimer ce document.",
      };
    }

    return {
      ok: true,
      templates: normalizeAdminTemplates(payload.templates),
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function uploadServerAdminDocumentSource(
  file: File
): Promise<
  | {
      ok: true;
      asset: {
        assetId: string;
        url: string;
        fileName: string;
        mimeType?: string;
        size?: number;
      };
    }
  | { ok: false; message: string; error?: string }
> {
  const uploadId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `upload-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const chunkingThreshold = 700_000;
  const chunkSize = 512 * 1024;
  const chunkCount = Math.max(1, Math.ceil(file.size / chunkSize));

  if (file.size > chunkingThreshold && chunkCount > 1) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS * Math.max(2, chunkCount));

    try {
      for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
        const start = chunkIndex * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        const chunk = await file.slice(start, end).arrayBuffer();

        const response = await fetch('/api/admin/template-source-upload-chunk', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/octet-stream',
            'X-Upload-Id': uploadId,
            'X-Upload-Filename': encodeURIComponent(file.name),
            'X-Upload-Mimetype': file.type || 'application/octet-stream',
            'X-Upload-Chunk-Index': String(chunkIndex),
            'X-Upload-Chunk-Count': String(chunkCount),
          },
          body: chunk,
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => null)) as UploadedAssetChunkApiResponse | null;

        if (!response.ok || !payload?.ok) {
          if (response.status === 413) {
            return {
              ok: false,
              error: 'payload_too_large',
              message: 'Le fichier est trop lourd pour être transmis au serveur. Réduisez sa taille puis réessayez.',
            };
          }

          return {
            ok: false,
            error: payload?.error,
            message: payload?.message ?? "Le serveur n'a pas pu importer le fichier source.",
          };
        }

        if (chunkIndex === chunkCount - 1) {
          if (!payload.asset) {
            return {
              ok: false,
              error: 'uploaded_asset_missing',
              message: "Le serveur n'a pas confirmé l'import complet du fichier.",
            };
          }

          return {
            ok: true,
            asset: payload.asset,
          };
        }
      }

      return {
        ok: false,
        error: 'uploaded_asset_incomplete',
        message: "Le serveur n'a pas confirmé l'import complet du fichier.",
      };
    } catch {
      return {
        ok: false,
        message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
      };
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/template-source-upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': file.type || 'application/octet-stream',
        'X-Upload-Filename': encodeURIComponent(file.name),
      },
      body: await file.arrayBuffer(),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as UploadedAssetApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.asset) {
      if (response.status === 413) {
        return {
          ok: false,
          error: 'payload_too_large',
          message: 'Le fichier est trop lourd pour être transmis au serveur. Réduisez sa taille puis réessayez.',
        };
      }

      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu importer le fichier source.",
      };
    }

    return {
      ok: true,
      asset: payload.asset,
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function saveServerQualiopiEvidenceItems(
  items: QualiopiEvidenceItem[],
  actor?: ActivityActorInput
): Promise<{ items: QualiopiEvidenceItem[]; hasStoredState: boolean } | null> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/qualiopi-evidence', {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ items, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as QualiopiEvidenceApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return null;
    }

    return {
      items: normalizeQualiopiEvidenceItems(payload.items),
      hasStoredState: payload.hasStoredState === true,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerQualiopiCandidateActionsState(
  signal?: AbortSignal
): Promise<{ state: CandidateImprovementActionsState; hasStoredState: boolean } | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/qualiopi-candidate-actions', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as CandidateImprovementActionsApiResponse;

    if (!payload.ok) {
      return null;
    }

    return {
      state: normalizeCandidateImprovementActionsState(payload.state),
      hasStoredState: payload.hasStoredState === true,
    };
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function saveServerQualiopiCandidateActionsState(
  state: CandidateImprovementActionsState,
  actor?: ActivityActorInput
): Promise<{ state: CandidateImprovementActionsState; hasStoredState: boolean } | null> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/qualiopi-candidate-actions', {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify({ state, actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CandidateImprovementActionsApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return null;
    }

    return {
      state: normalizeCandidateImprovementActionsState(payload.state),
      hasStoredState: payload.hasStoredState === true,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function generateServerQualiopiCandidateActions(
  input: {
    entries: CandidateImprovementFeedbackEntry[];
    overview?: Record<string, unknown>;
  },
  actor?: ActivityActorInput
): Promise<
  | {
      ok: true;
      state: CandidateImprovementActionsState;
      message: string;
    }
  | {
      ok: false;
      error?: string;
      message: string;
    }
> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS * 3);

  try {
    const response = await fetch('/api/admin/qualiopi-candidate-actions/generate', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify({
        entries: input.entries,
        overview: input.overview ?? {},
        actor,
      }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as CandidateImprovementActionsApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.state) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu compiler les suggestions candidats.",
      };
    }

    return {
      ok: true,
      state: normalizeCandidateImprovementActionsState(payload.state),
      message: payload.message ?? 'Suggestions candidats compilées.',
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur d'analyse des suggestions candidats ne répond pas pour le moment. Merci de réessayer.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerQualiopiAuditCampaigns(signal?: AbortSignal): Promise<QualiopiAuditCampaign[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/qualiopi-evidence/campaigns', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as QualiopiAuditCampaignsApiResponse;

    if (!payload.ok) {
      return null;
    }

    return normalizeQualiopiAuditCampaigns(payload.campaigns);
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function createServerQualiopiAuditCampaign(input: {
  label: string;
  auditDate?: string;
  activate?: boolean;
}): Promise<{
  ok: boolean;
  campaign?: QualiopiAuditCampaign;
  campaigns?: QualiopiAuditCampaign[];
  message: string;
  error?: string;
}> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/qualiopi-evidence/campaigns', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as QualiopiAuditCampaignsApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu créer la campagne d'audit Qualiopi.",
      };
    }

    return {
      ok: true,
      campaign: payload.campaign ? normalizeQualiopiAuditCampaign(payload.campaign) ?? undefined : undefined,
      campaigns: normalizeQualiopiAuditCampaigns(payload.campaigns),
      message: payload.message ?? "Campagne d'audit Qualiopi créée.",
    };
  } catch {
    return {
      ok: false,
      message: "Le serveur n'a pas pu créer la campagne d'audit Qualiopi.",
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function downloadServerQualiopiAuditPackZip(
  items: QualiopiEvidenceItem[]
): Promise<ServerActionResult> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch('/api/admin/qualiopi-evidence/audit-pack.zip', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/zip, application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ items }),
      signal: request.signal,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? "Le serveur n'a pas pu préparer le pack audit ZIP Qualiopi.",
      };
    }

    const blob = await response.blob();
    const contentDisposition = response.headers.get('Content-Disposition') || '';
    const fileNameMatch = contentDisposition.match(/filename="?([^"]+)"?/i);
    const fileName = fileNameMatch?.[1] || 'simghef-pack-audit-qualiopi.zip';
    const objectUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(objectUrl);

    return {
      ok: true,
      message: 'Pack audit ZIP téléchargé.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur documentaire ne repond pas pour le moment. Merci de reessayer.',
    };
  } finally {
    request.clear();
  }
}

export async function authenticateServerAdmin(username: string, password: string): Promise<AdminAuthResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AdminSessionApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.session) {
      if (import.meta.env.DEV && (response.status === 404 || response.status >= 500)) {
        return authenticateLocalDemoAdmin(username, password);
      }

      return {
        ok: false,
        message: payload?.message ?? 'Connexion administrateur impossible pour le moment.',
      };
    }

    return {
      ok: true,
      session: normalizeAdminSession(payload.session),
    };
  } catch {
    if (import.meta.env.DEV) {
      return authenticateLocalDemoAdmin(username, password);
    }

    return {
      ok: false,
      message: 'Serveur administrateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function authenticateServerTrainer(username: string, password: string): Promise<TrainerAuthResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/trainer/auth/login', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as
      | ({ ok?: boolean; session?: TrainerSession; message?: string } & Record<string, unknown>)
      | null;

    if (!response.ok || !payload?.ok || !payload.session) {
      return {
        ok: false,
        message: payload?.message ?? 'Connexion formateur impossible pour le moment.',
      };
    }

    return {
      ok: true,
      session: normalizeTrainerSession(payload.session),
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur formateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function logoutTrainerSession(): Promise<boolean> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch('/api/trainer/auth/logout', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json().catch(() => null)) as { ok?: boolean } | null;
    return payload?.ok === true;
  } catch {
    return false;
  } finally {
    request.clear();
  }
}

export async function fetchTrainerMissions(signal?: AbortSignal): Promise<TrainerMission[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/trainer/missions', {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      signal: request.signal,
    });
    const payload = (await response.json().catch(() => null)) as { ok?: boolean; missions?: TrainerMission[] } | null;
    return response.ok && payload?.ok && Array.isArray(payload.missions) ? payload.missions : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchTrainerMission(sessionId: string, signal?: AbortSignal): Promise<TrainerMission | null> {
  if (!sessionId.trim()) {
    return null;
  }

  const request = createTimedRequestSignal(signal);
  try {
    const response = await fetch(`/api/trainer/missions/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      signal: request.signal,
    });
    const payload = (await response.json().catch(() => null)) as { ok?: boolean; mission?: TrainerMission } | null;
    return response.ok && payload?.ok && payload.mission ? payload.mission : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function updateServerAdminPassword(input: AdminPasswordUpdateInput): Promise<AdminPasswordUpdateResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/admin/accounts/${encodeURIComponent(input.targetUsername)}/password`, {
      method: 'PATCH',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        actor: input.actor,
        actorUsername: input.actorUsername,
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
      }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as BasicMutationApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? 'Changement de mot de passe administrateur impossible pour le moment.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Mot de passe mis a jour.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur administrateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function requestServerAdminPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/auth/password-reset-request', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as PasswordResetRequestApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Demande de reinitialisation back-office impossible pour le moment.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Demande de reinitialisation back-office enregistree.',
      token: typeof payload.token === 'string' ? payload.token : undefined,
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur administrateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function resetServerAdminPassword(token: string, password: string): Promise<PasswordResetResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/auth/password-reset', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token, password }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as PasswordResetApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Reinitialisation du mot de passe back-office impossible pour le moment.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Mot de passe back-office reinitialise avec succes.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur administrateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerAdminAccessProfiles(signal?: AbortSignal): Promise<AdminAccessProfile[] | null> {
  const controller = signal ? null : new AbortController();
  const timeoutId = window.setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/access-profiles', {
      headers: { Accept: 'application/json' },
      signal: signal ?? controller?.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as AdminAccessProfilesApiResponse | null;
    return payload?.ok && Array.isArray(payload.profiles)
      ? payload.profiles.map((profile) => normalizeAdminAccessProfile(profile))
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerAdminAccounts(signal?: AbortSignal): Promise<AdminAccountDetails[] | null> {
  const controller = signal ? null : new AbortController();
  const timeoutId = window.setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/admin/accounts', {
      headers: { Accept: 'application/json' },
      signal: signal ?? controller?.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as AdminAccountsApiResponse | null;
    return payload?.ok && Array.isArray(payload.accounts)
      ? payload.accounts.map((account) => normalizeAdminAccountDetails(account))
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function sendAdminProfileMutationRequest(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<AdminAccessProfileMutationResult | { ok: true; message: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AdminAccessProfilesApiResponse | BasicMutationApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? 'Action sur le profil back-office impossible pour le moment.',
      };
    }

    if ('profile' in payload && payload.profile) {
      return {
        ok: true,
        profile: normalizeAdminAccessProfile(payload.profile),
        message: payload.message ?? 'Profil back-office enregistre.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Profil back-office supprime.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur administrateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function createServerAdminAccessProfile(
  input: AdminAccessProfileInput
): Promise<AdminAccessProfileMutationResult> {
  return sendAdminProfileMutationRequest('/api/admin/access-profiles', 'POST', input) as Promise<AdminAccessProfileMutationResult>;
}

export function updateServerAdminAccessProfile(
  profileId: string,
  input: AdminAccessProfileInput
): Promise<AdminAccessProfileMutationResult> {
  return sendAdminProfileMutationRequest(
    `/api/admin/access-profiles/${encodeURIComponent(profileId)}`,
    'PATCH',
    input
  ) as Promise<AdminAccessProfileMutationResult>;
}

export async function deleteServerAdminAccessProfile(profileId: string): Promise<AdminAccountDeleteResult> {
  const result = await sendAdminProfileMutationRequest(
    `/api/admin/access-profiles/${encodeURIComponent(profileId)}`,
    'DELETE'
  );

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    message: result.message,
  };
}

async function sendAdminAccountMutationRequest(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<AdminAccountMutationResult | AdminAccountDeleteResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as AdminAccountsApiResponse | BasicMutationApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error,
        message: payload?.message ?? 'Action sur le compte back-office impossible pour le moment.',
      };
    }

    if ('account' in payload && payload.account) {
      return {
        ok: true,
        account: normalizeAdminAccountDetails(payload.account),
        message: payload.message ?? 'Compte back-office enregistre.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Compte back-office supprime.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur administrateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function createServerAdminAccount(input: AdminAccountInput): Promise<AdminAccountMutationResult> {
  return sendAdminAccountMutationRequest('/api/admin/accounts', 'POST', input) as Promise<AdminAccountMutationResult>;
}

export function updateServerAdminAccount(
  username: string,
  input: Omit<AdminAccountInput, 'username' | 'password'> & { password?: never }
): Promise<AdminAccountMutationResult> {
  return sendAdminAccountMutationRequest(`/api/admin/accounts/${encodeURIComponent(username)}`, 'PATCH', input) as Promise<AdminAccountMutationResult>;
}

export async function deleteServerAdminAccount(username: string): Promise<AdminAccountDeleteResult> {
  const result = await sendAdminAccountMutationRequest(
    `/api/admin/accounts/${encodeURIComponent(username)}`,
    'DELETE'
  );

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    message: result.message,
  };
}

export async function fetchServerClientContext(signal?: AbortSignal): Promise<ClientContextResult | null> {
  const controller = signal ? null : new AbortController();
  const timeoutId = window.setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/client-context', {
      headers: { Accept: 'application/json' },
      signal: signal ?? controller?.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as ClientContextApiResponse | null;
    if (!payload?.ok) {
      return null;
    }

    return {
      userSession: payload.userSession ? normalizeUserSession(payload.userSession) : null,
      userAccount: payload.userAccount ? normalizeUserAccount(payload.userAccount) : null,
      adminSession: payload.adminSession ? normalizeAdminSession(payload.adminSession) : null,
      trainerSession: payload.trainerSession ? normalizeTrainerSession(payload.trainerSession) : null,
      visitorProfile: payload.visitorProfile ? normalizeProfile(payload.visitorProfile) : null,
      visitorProfileConfirmed: payload.visitorProfileConfirmed === true,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function saveServerVisitorProfile(
  profile: VisitorProfile | null,
  confirmed: boolean
): Promise<{ ok: true; profile: VisitorProfile | null; confirmed: boolean } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/visitor-profile', {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ profile, confirmed }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as ClientContextApiResponse | null;
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: 'Le serveur n a pas pu enregistrer le profil visiteur.',
      };
    }

    return {
      ok: true,
      profile: payload.visitorProfile ? normalizeProfile(payload.visitorProfile) : null,
      confirmed: payload.visitorProfileConfirmed === true,
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur ne répond pas pour le moment. Merci de réessayer.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function clearServerVisitorProfile(): Promise<boolean> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/visitor-profile', {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json().catch(() => null)) as ClientContextApiResponse | null;
    return payload?.ok === true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function logoutServerSession(): Promise<boolean> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json().catch(() => null)) as BasicMutationApiResponse | null;
    return payload?.ok === true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function sendUserAuthRequest(path: string, body: unknown): Promise<UserAuthResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as UserSessionApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.session) {
      return {
        ok: false,
        message: payload?.message ?? 'Action impossible pour le moment.',
      };
    }

    return {
      ok: true,
      session: normalizeUserSession(payload.session),
      account: payload.account ? normalizeUserAccount(payload.account) : undefined,
      message: payload.message,
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function createServerUserAccount(input: UserAccountInput): Promise<UserAuthResult> {
  return sendUserAuthRequest('/api/users', input);
}

export function authenticateServerUser(loginOrEmail: string, password: string): Promise<UserAuthResult> {
  return sendUserAuthRequest('/api/auth/login', { loginOrEmail, password });
}

export async function fetchServerUserAccounts(signal?: AbortSignal): Promise<UserAccountDetails[] | null> {
  const controller = signal ? null : new AbortController();
  const timeoutId = window.setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/users', {
      headers: { Accept: 'application/json' },
      signal: signal ?? controller?.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as UserAccountsApiResponse | null;
    return payload?.ok && Array.isArray(payload.accounts)
      ? payload.accounts.map((account) => normalizeUserAccount(account))
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchServerCurrentUserAccount(): Promise<UserAccountDetails | null> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch('/api/users/me', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as UserAccountApiResponse | null;
    return payload?.ok && payload.account ? normalizeUserAccount(payload.account) : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchServerFollowUpQuestionnaireResponses(): Promise<FollowUpQuestionnaireResponse[] | null> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch('/api/users/me/follow-up-questionnaires', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as FollowUpQuestionnairesApiResponse | null;
    return payload?.ok && Array.isArray(payload.responses)
      ? payload.responses.map((item) => normalizeFollowUpQuestionnaireResponse(item))
      : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchServerAdminFollowUpQuestionnaireResponses(): Promise<FollowUpQuestionnaireResponse[] | null> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch('/api/admin/follow-up-questionnaire-responses', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as FollowUpQuestionnairesApiResponse | null;
    return payload?.ok && Array.isArray(payload.responses)
      ? payload.responses.map((item) => normalizeFollowUpQuestionnaireResponse(item))
      : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function fetchPublicFollowUpQuestionnaire(
  token: string
): Promise<
  | { ok: true; context: PublicFollowUpQuestionnaireContext }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean }
> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch(`/api/public/follow-up-questionnaire/${encodeURIComponent(token)}`, {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    const payload = (await response.json().catch(() => null)) as FollowUpQuestionnairesApiResponse | null;
    const context = payload?.context ? normalizePublicFollowUpQuestionnaireContext(payload.context) : null;

    if (!response.ok || !payload?.ok || !context) {
      return {
        ok: false,
        message: payload?.message ?? "Le questionnaire à distance n'est pas accessible pour le moment.",
        error: payload?.error,
      };
    }

    return {
      ok: true,
      context,
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur est indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    request.clear();
  }
}

export async function savePublicFollowUpQuestionnaireResponse(
  token: string,
  input: { registrationId?: string; answers: Record<string, string> }
): Promise<
  | { ok: true; response: FollowUpQuestionnaireResponse; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean }
> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch(`/api/public/follow-up-questionnaire/${encodeURIComponent(token)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: request.signal,
    });

    const payload = (await response.json().catch(() => null)) as FollowUpQuestionnairesApiResponse | null;
    if (!response.ok || !payload?.ok || !payload.response) {
      return {
        ok: false,
        message: payload?.message ?? "Le questionnaire à distance n'a pas pu être enregistré.",
        error: payload?.error,
      };
    }

    return {
      ok: true,
      response: normalizeFollowUpQuestionnaireResponse(payload.response),
      message: payload.message ?? 'Questionnaire à distance enregistré.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur est indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    request.clear();
  }
}

export async function saveServerFollowUpQuestionnaireResponse(
  sessionId: string,
  input: { registrationId?: string; answers: Record<string, string> }
): Promise<
  | { ok: true; response: FollowUpQuestionnaireResponse; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean }
> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch(`/api/users/me/follow-up-questionnaires/${encodeURIComponent(sessionId)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: request.signal,
    });

    const payload = (await response.json().catch(() => null)) as FollowUpQuestionnairesApiResponse | null;
    if (!response.ok || !payload?.ok || !payload.response) {
      return {
        ok: false,
        message: payload?.message ?? "Le questionnaire à distance n'a pas pu être enregistré.",
        error: payload?.error,
      };
    }

    return {
      ok: true,
      response: normalizeFollowUpQuestionnaireResponse(payload.response),
      message: payload.message ?? 'Questionnaire à distance enregistré.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur utilisateur est indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    request.clear();
  }
}

export async function fetchServerFollowUpCampaigns(
  signal?: AbortSignal
): Promise<FollowUpQuestionnaireCampaign[] | null> {
  const request = createTimedRequestSignal(signal);

  try {
    const response = await fetch('/api/admin/follow-up-campaigns', {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => null)) as FollowUpCampaignsApiResponse | null;
    return payload?.ok && Array.isArray(payload.campaigns)
      ? payload.campaigns.map((item) => normalizeFollowUpQuestionnaireCampaign(item))
      : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

async function postFollowUpCampaignAction(
  campaignId: string,
  actionPath: string,
  body?: Record<string, unknown>
): Promise<
  | { ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string }
  | { ok: false; message: string; error?: string; serverUnavailable?: boolean }
> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch(`/api/admin/follow-up-campaigns/${encodeURIComponent(campaignId)}/${actionPath}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body ?? {}),
      signal: request.signal,
    });

    const payload = (await response.json().catch(() => null)) as FollowUpCampaignsApiResponse | null;
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Le suivi J+90 n’a pas pu être mis à jour.',
        error: payload?.error,
      };
    }

    return {
      ok: true,
      campaign: payload.campaign ? normalizeFollowUpQuestionnaireCampaign(payload.campaign) : null,
      message: payload.message ?? 'Suivi J+90 mis à jour.',
    };
  } catch {
    return {
      ok: false,
      message: 'Le serveur est indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    request.clear();
  }
}

export function sendServerFollowUpCampaignNow(campaignId: string) {
  return postFollowUpCampaignAction(campaignId, 'send-now');
}

export function remindServerFollowUpCampaignNow(campaignId: string) {
  return postFollowUpCampaignAction(campaignId, 'remind-now');
}

export function postponeServerFollowUpCampaign(campaignId: string, days = 7) {
  return postFollowUpCampaignAction(campaignId, 'postpone', { days });
}

export function setServerFollowUpCampaignDisabled(campaignId: string, disabled: boolean, reason = '') {
  return postFollowUpCampaignAction(campaignId, 'disable', { disabled, reason });
}

export async function fetchServerUserAccount(userId: string): Promise<UserAccountDetails | null> {
  const request = createTimedRequestSignal();

  try {
    const response = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as UserAccountApiResponse;
    return payload.ok && payload.account ? normalizeUserAccount(payload.account) : null;
  } catch {
    return null;
  } finally {
    request.clear();
  }
}

export async function setServerUserAccountRole(userId: string, accountRole: 'participant' | 'trainer') {
  const response = await fetch(`/api/admin/user-accounts/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountRole }),
  });
  const payload = (await response.json().catch(() => null)) as UserAccountApiResponse | null;
  return payload?.ok && payload.account
    ? { ok: true as const, account: normalizeUserAccount(payload.account) }
    : { ok: false as const, message: payload?.message ?? 'Mise à jour du rôle impossible.' };
}

export async function updateServerCurrentUserAccount(input: UserAccountUpdateInput): Promise<UserAccountUpdateResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/users/me', {
      method: 'PATCH',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as UserAccountApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.account || !payload.session) {
      return {
        ok: false,
        message: payload?.message ?? 'Mise à jour du compte impossible pour le moment.',
      };
    }

    return {
      ok: true,
      session: normalizeUserSession(payload.session),
      account: normalizeUserAccount(payload.account),
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function updateServerUserAccount(
  userId: string,
  input: UserAccountUpdateInput
): Promise<UserAccountUpdateResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as UserAccountApiResponse | null;

    if (!response.ok || !payload?.ok || !payload.account || !payload.session) {
      return {
        ok: false,
        message: payload?.message ?? 'Mise à jour du compte impossible pour le moment.',
      };
    }

    return {
      ok: true,
      session: normalizeUserSession(payload.session),
      account: normalizeUserAccount(payload.account),
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function requestServerUserPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/auth/password-reset-request', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as PasswordResetRequestApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Demande de reinitialisation impossible pour le moment.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Demande de reinitialisation enregistree.',
      token: typeof payload.token === 'string' ? payload.token : undefined,
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function submitServerUserComplaint(input: UserComplaintInput): Promise<UserComplaintResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/users/me/complaints', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as BasicMutationApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Envoi de la réclamation impossible pour le moment.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Réclamation envoyée.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function resetServerUserPassword(token: string, password: string): Promise<PasswordResetResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/auth/password-reset', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token, password }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as PasswordResetApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Reinitialisation du mot de passe impossible pour le moment.',
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Mot de passe reinitialise avec succes.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function deleteServerUserAccount(
  userId: string,
  actor?: ActivityActorInput
): Promise<UserAccountDeleteResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`/api/admin/user-accounts/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ actor }),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => null)) as BasicMutationApiResponse | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.message ?? 'Suppression du compte impossible pour le moment.',
        error: payload?.error,
      };
    }

    return {
      ok: true,
      message: payload.message ?? 'Compte utilisateur supprimé avec succès.',
    };
  } catch {
    return {
      ok: false,
      message: 'Serveur utilisateur indisponible pour le moment.',
      serverUnavailable: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}
