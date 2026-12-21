import { createTrainerAutomationService } from './trainerAutomationService.js';
import registerTrainerDevelopmentRoutes from './routes/trainerDevelopmentRoutes.js';
import { createTrainerMissionOrderService } from './trainerMissionOrderService.js';
import { createPortalAssetAuthorization } from './trainerDocumentService.js';
import './loadEnvironment.js';
import { isMailWorkerEnabled } from './mailWorkerConfig.js';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pg from 'pg';
import crypto from 'node:crypto';
import registerAccountRoutes from './routes/accountRoutes.js';
import registerCheckInRoutes from './routes/checkInRoutes.js';
import registerCoreRoutes from './routes/coreRoutes.js';
import registerRetentionRoutes from './routes/retentionRoutes.js';
import registerOperationsRoutes from './routes/operationsRoutes.js';
import registerProgramRoutes from './routes/programRoutes.js';
import registerRegistrationRoutes from './routes/registrationRoutes.js';
import registerTemplateRoutes from './routes/templateRoutes.js';
import registerTrainerPortalRoutes from './routes/trainerPortalRoutes.js';
import { createAdminNamespaceGuard, createTrainerOrAdminGuard } from './routeAuthorization.js';
import { getProductionRuntimeConfigurationErrors } from './productionConfig.js';
import { createPublicWriteRateLimiter } from './publicWriteRateLimiter.js';
import { normalizeAdminPermissions } from './adminAccess.js';
import { createPayloadNormalizationHelpers } from './payloadNormalization.js';
import { createPdfGenerationHelpers } from './pdfGeneration.js';
import { createQuestionnaireGenerationService } from './questionnaireGenerationService.js';
import { createAiInsightsService } from './aiInsightsService.js';
import { createCandidateImprovementActionsService } from './candidateImprovementActionsService.js';
import { getTrainerMissionState } from './trainerMissionService.js';
import { createCheckInClosureService } from './checkInClosureService.js';
import { createFollowUpCampaignService } from './followUpCampaignService.js';
import { createMailQueueService } from './mailQueueService.js';
import { createSessionAccessHelpers } from './sessionAccessService.js';
import { normalizeUserSessionRow } from './userAccountNormalization.js';
import { createActivityDocumentHelpers } from './activityDocumentService.js';
import { createServerBusinessHelpers } from './serverBusinessService.js';
import { defaultAdminTemplates } from './defaultAdminTemplates.js';
import {
  ACTIVITY_LOG_ACTOR_ROLES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_DELIVERY_TIMINGS,
  DOCUMENT_FAMILIES,
  DOCUMENT_LIFECYCLE_STAGES,
  DOCUMENT_OUTPUT_ACTIONS,
  DOCUMENT_SOURCE_KINDS,
  DOCUMENT_SUBCATEGORIES,
  DOCUMENT_SYSTEM_KINDS,
  QUALIOPI_AUDIT_WORKFLOW_STATUSES,
  QUALIOPI_CRITERION_IDS,
  QUALIOPI_EVIDENCE_SOURCE_KINDS,
  QUALIOPI_EVIDENCE_STATUSES,
  QUALIOPI_INDICATOR_IDS,
  QUALIOPI_SCOPES,
  QUESTIONNAIRE_STAGES,
  SESSION_GENERATED_DOCUMENT_KINDS,
  SESSION_GENERATED_DOCUMENT_STATUSES,
  TRAINING_CATEGORIES,
  TRAINING_SUBCATEGORIES,
} from './domainConstants.js';
import {
  hasNonEmptyCheckInAnswer,
  isFiapEndComplete,
  isFiapStartComplete,
  normalizeFiapEndAnswers,
  normalizeFiapStartAnswers,
} from './fiapUtils.js';
import {
  buildAllowedOriginSet,
  formatLongDateLabel as formatLongDateLabelForTimeZone,
  getCurrentDateInTimeZone as getCurrentDateInTimeZoneForTimeZone,
  getCurrentHourInTimeZone as getCurrentHourInTimeZoneForTimeZone,
  parseBooleanEnv,
  parseIntegerEnv,
} from './runtimeUtils.js';
import { createPasswordResetToken, hashOpaqueToken, hashPassword, timingSafeStringEqual, verifyPassword } from './securityUtils.js';

const { Pool } = pg;
const app = express();
const port = process.env.PORT || 3000;
const serverTimeZone = process.env.APP_TIMEZONE || 'Europe/Paris';
const defaultMailProcessIntervalMs = 60_000;
const defaultMailProcessBatchSize = 20;
const defaultGeneratedDocumentsRoot = process.env.GENERATED_DOCUMENTS_ROOT || '/app/generated-documents';
const complaintRecipientEmail = process.env.COMPLAINT_RECIPIENT_EMAIL || 'simghef@ghef.fr';
const DEFAULT_PROGRAM_QUESTIONNAIRE_MAIL_SETTINGS = Object.freeze({
  sendPreTestCorrectionEmail: false,
  preTestCorrectionDeliveryTiming: 'after_completion',
  sendPostTestCorrectionEmail: false,
  postTestCorrectionDeliveryTiming: 'after_completion',
});
const SESSION_COOKIE_NAME = 'simghef_session';
const TRAINER_SESSION_COOKIE_NAME = 'simghef_trainer_session';
const VISITOR_CONTEXT_COOKIE_NAME = 'simghef_visitor_context';
const SESSION_TOKEN_VERSION = 'v1';
const defaultSessionLifetimeMs = 1000 * 60 * 60 * 24 * 7;
const defaultVisitorContextLifetimeMs = 1000 * 60 * 60 * 24 * 180;
const getCurrentDateInServerTimeZone = (timeZone = serverTimeZone) => getCurrentDateInTimeZoneForTimeZone(timeZone);
const getCurrentHourInServerTimeZone = (timeZone = serverTimeZone) => getCurrentHourInTimeZoneForTimeZone(timeZone);
const formatLongDateLabel = (dateValue, timeZone = serverTimeZone) =>
  formatLongDateLabelForTimeZone(dateValue, timeZone);

function assertProductionRuntimeConfiguration() {
  const errors = getProductionRuntimeConfigurationErrors(process.env);
  if (errors.length > 0) {
    console.error(`ERREUR : configuration de production invalide : ${errors.join('; ')}.`);
    process.exit(1);
  }
}

function normalizeProgramQuestionnaireMailSettings(value) {
  const candidate = value && typeof value === 'object' ? value : {};
  return {
    ...DEFAULT_PROGRAM_QUESTIONNAIRE_MAIL_SETTINGS,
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

assertProductionRuntimeConfiguration();

// Only local/private reverse proxies may supply forwarding metadata.
app.set('trust proxy', process.env.TRUST_PROXY_CIDRS?.split(',').map((value) => value.trim()).filter(Boolean) || ['loopback', 'linklocal', 'uniquelocal']);
const allowedOrigins = buildAllowedOriginSet({ includeLocalDefaults: process.env.NODE_ENV !== 'production' });
const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }

    const error = new Error('cors_origin_not_allowed');
    error.statusCode = 403;
    callback(error);
  },
  credentials: true,
  optionsSuccessStatus: 204,
};

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    ok: false,
    error: 'too_many_attempts',
    message: 'Trop de tentatives de connexion. Merci de réessayer dans quelques minutes.',
  },
});

const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'too_many_reset_requests',
    message: 'Trop de demandes de réinitialisation. Merci de réessayer dans quelques minutes.',
  },
});

const passwordResetConsumeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'too_many_attempts',
    message: 'Trop de tentatives de reinitialisation. Merci de reessayer dans quelques minutes.',
  },
});

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(['/trainer/auth/login', '/admin/auth/login', '/auth/login'], loginRateLimiter);
app.use(['/admin/auth/password-reset-request', '/auth/password-reset-request'], passwordResetRequestLimiter);
app.use(['/admin/auth/password-reset', '/auth/password-reset'], passwordResetConsumeLimiter);
app.use(['/registrations', '/public'], createPublicWriteRateLimiter({ max: parseIntegerEnv(process.env.PUBLIC_WRITE_RATE_LIMIT_MAX, 40) }));
app.use(express.json({ limit: '25mb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: parseIntegerEnv(process.env.PG_POOL_MAX, 10),
  idleTimeoutMillis: parseIntegerEnv(process.env.PG_IDLE_TIMEOUT_MS, 30_000),
  connectionTimeoutMillis: parseIntegerEnv(process.env.PG_CONNECTION_TIMEOUT_MS, 5_000),
  statement_timeout: parseIntegerEnv(process.env.PG_STATEMENT_TIMEOUT_MS, 15_000),
  query_timeout: parseIntegerEnv(process.env.PG_QUERY_TIMEOUT_MS, 20_000),
});

const EMPTY_ADMIN_TEMPLATES = defaultAdminTemplates;


function getGeneratedDocumentsRoot() {
  return asTrimmedString(process.env.GENERATED_DOCUMENTS_ROOT) || defaultGeneratedDocumentsRoot;
}

function asyncRoute(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

function normalizeProgramRow(row, sessions = []) {
  return {
    id: row.id,
    slug: row.slug,
    siteVariant: row.site_variant === 'conferences' || row.site_variant === 'soirees' ? 'conferences' : 'simghef',
    title: row.title,
    isActive: row.is_active !== false,
    shortDescription: row.short_description,
    heroImageUrl: row.hero_image_url,
    reference: row.reference,
    publicTarget: row.public_target,
    objectives: row.objectives,
    content: row.content,
    methodsAndTools: row.methods_and_tools,
    evaluationMethods: row.evaluation_methods,
    prerequisites: row.prerequisites,
    detailSectionOrder: Array.isArray(row.detail_section_order) ? row.detail_section_order : [],
    duration: row.duration,
    pricingNote: row.pricing_note,
    price: row.price,
    inSituPricing: row.in_situ_pricing,
    location: row.location,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    participantMin: row.participant_min,
    participantMax: row.participant_max,
    registrationDeadline: row.registration_deadline,
    registrationInstructions: row.registration_instructions,
    trainers: row.trainers,
    pedagogicalManagers: row.pedagogical_managers,
    accessibility: row.accessibility,
    handicapContact: row.handicap_contact,
    qualiopiScope: row.qualiopi_scope,
    category: row.category,
    subcategories: row.subcategories,
    documentAssignments: row.document_assignments,
    checkInJourneySteps: row.check_in_journey_config,
    scenarioSources: Array.isArray(row.scenario_sources) ? row.scenario_sources : [],
    questionnaireOverrides:
      row.questionnaire_overrides && typeof row.questionnaire_overrides === 'object' ? row.questionnaire_overrides : {},
    questionnaireMailSettings: normalizeProgramQuestionnaireMailSettings(row.questionnaire_mail_settings),
    sessions: sessions.map(normalizeSessionRow),
  };
}

function normalizeSessionRow(row) {
  return {
    id: row.id,
    date: row.date_as_text,
    ...(row.end_date_as_text ? { endDate:row.end_date_as_text } : {}),
    startTime: row.start_time_as_text,
    endTime: row.end_time_as_text,
    site: row.site,
    room: row.room,
    mealIncluded: typeof row.meal_included === 'boolean' ? row.meal_included : null,
    seats: row.seats,
    trainerIds: Array.isArray(row.trainer_ids) ? row.trainer_ids : [],
    trainers: Array.isArray(row.trainers) ? row.trainers : [],
  };
}

function normalizeLogin(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeAdminSessionRow(row) {
  const role = row.role === 'secretary' ? 'secretary' : 'admin';
  return {
    role,
    username: row.username,
    email: row.email ?? '',
    label: row.label ?? row.username,
    profileId: row.profile_id ?? '',
    profileLabel: row.profile_label ?? '',
    permissions: normalizeAdminPermissions(row.permissions, role),
  };
}

function normalizeTrainerSessionRow(input) {
  return {
    username: input.username,
    displayName: input.display_name || input.displayName || 'Formateur SIMGHEF',
  };
}

function normalizeProfessionalProfile(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const organization = value.organization === 'external' ? 'external' : value.organization === 'ghef' ? 'ghef' : null;
  const discipline = value.discipline === 'medical' ? 'medical' : value.discipline === 'paramedical' ? 'paramedical' : null;

  if (!organization || !discipline) {
    return null;
  }

  return {
    organization,
    discipline,
    isManager: value.isManager === true,
    isIntern: discipline === 'medical' ? value.isIntern === true : false,
  };
}

function normalizeUserAccountRow(row) {
  return {
    id: row.id,
    login: row.login,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone ?? '',
    site: row.site ?? '',
    service: row.service ?? '',
    professionalProfile: normalizeProfessionalProfile(row.professional_profile),
    accountRole: row.account_role === 'trainer' ? 'trainer' : 'participant',
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

const {
  getPublicBaseUrl,
  getRequestPublicBaseUrl,
  buildPublicFollowUpQuestionnaireUrl,
  readPublicFollowUpQuestionnaireToken,
  buildPublicRegistrationApprovalUrl,
  readPublicRegistrationApprovalToken,
  getCookieValue,
  setSessionCookie,
  clearSessionCookie,
  setTrainerSessionCookie,
  clearTrainerSessionCookie,
  setVisitorContextCookie,
  clearVisitorContextCookie,
  buildUserSessionCookiePayload,
  buildAdminSessionCookiePayload,
  getTrainerAuthConfig,
  buildTrainerSessionCookiePayload,
  buildVisitorContextCookiePayload,
  resolveUserSessionFromRequest,
  resolveAdminSessionFromRequest,
  resolveTrainerSessionFromRequest,
  requireUserSessionContext,
  requireAdminSessionContext,
  requireTrainerOrAdminSessionContext,
  requireTrainerUserSessionContext,
  requireAssignedTrainerSessionContext,
  authorizeUserAccountAccess,
  readVisitorContextFromRequest,
} = createSessionAccessHelpers({
  pool,
  crypto,
  asTrimmedString,
  parseBooleanEnv,
  parseIntegerEnv,
  normalizeLogin,
  normalizeProfessionalProfile,
  normalizeUserSessionRow,
  normalizeUserAccountRow,
  normalizeAdminSessionRow,
  normalizeTrainerSessionRow,
  defaultSessionLifetimeMs,
  defaultVisitorContextLifetimeMs,
  SESSION_COOKIE_NAME,
  TRAINER_SESSION_COOKIE_NAME,
  VISITOR_CONTEXT_COOKIE_NAME,
  SESSION_TOKEN_VERSION,
});

function formatDisplayDate(value) {
  const date = asTrimmedString(value);
  if (!date) {
    return '';
  }

  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return date;
  }

  return `${match[3]}/${match[2]}/${match[1]}`;
}

function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeStringList(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string' && item.trim().length > 0) : [];
}

const {
  normalizeRegistrationRow,
  normalizeCheckInRow,
  normalizeCheckInSessionStatusRow,
  normalizeTrainerAttendanceRow,
  normalizeCheckInDraftPayload,
  normalizeCheckInDraftRow,
  normalizeDocumentDeliveryLogRow,
  normalizeActivityLogRow,
  normalizeMailJobRow,
  normalizeSessionGeneratedDocumentRow,
  normalizeTrainingProgramPayload,
  getVisitorCategory,
  getReservedSeatCount,
  validateRegistrationPayload,
  validateCheckInPayload,
  isCheckInJourneyComplete,
  validateCheckInDraftPayload,
  validateDocumentDeliveryLogPayload,
} = createPayloadNormalizationHelpers({
  asTrimmedString,
  normalizeFiapStartAnswers,
  normalizeFiapEndAnswers,
  normalizeStringList,
  isFiapStartComplete,
  isFiapEndComplete,
  DOCUMENT_LIFECYCLE_STAGES,
  DOCUMENT_DELIVERY_TIMINGS,
  QUALIOPI_SCOPES,
  TRAINING_CATEGORIES,
  TRAINING_SUBCATEGORIES,
  ACTIVITY_LOG_ACTOR_ROLES,
  SESSION_GENERATED_DOCUMENT_KINDS,
  SESSION_GENERATED_DOCUMENT_STATUSES,
});

const {
  normalizeActivityActor,
  appendActivityLog,
  upsertSessionGeneratedDocument,
  loadSessionGeneratedDocuments,
  upsertDocumentDeliveryLog,
} = createActivityDocumentHelpers({
  crypto,
  asTrimmedString,
  normalizeDocumentDeliveryLogRow,
  normalizeActivityLogRow,
  normalizeSessionGeneratedDocumentRow,
  ACTIVITY_LOG_ACTOR_ROLES,
  SESSION_GENERATED_DOCUMENT_KINDS,
  SESSION_GENERATED_DOCUMENT_STATUSES,
});

let followUpCampaignHelpers = null;

function prepareFollowUpCampaignMailJobForDeliveryProxy(...args) {
  if (!followUpCampaignHelpers?.prepareFollowUpCampaignMailJobForDelivery) {
    return { action: 'send' };
  }

  return followUpCampaignHelpers.prepareFollowUpCampaignMailJobForDelivery(...args);
}

function syncFollowUpCampaignMailJobStatusProxy(...args) {
  if (!followUpCampaignHelpers?.syncFollowUpCampaignMailJobStatus) {
    return null;
  }

  return followUpCampaignHelpers.syncFollowUpCampaignMailJobStatus(...args);
}

const {
  getSmtpConfig,
  isSmtpConfigured,
  buildMailFromHeader,
  getSmtpTransporter,
  queueOutboundMailJob,
  triggerOutboundMailProcessing,
  startOutboundMailProcessingScheduler,
} = createMailQueueService({
  pool,
  crypto,
  asTrimmedString,
  parseBooleanEnv,
  parseIntegerEnv,
  normalizeLogin,
  prepareTrainerMissionOrders: async () => { await trainerMissionOrders.processPendingOrders(); await trainerAutomations.prepare(); },
  isTrainerAutomationEligible: (job) => trainerAutomations.eligible(job),
  deliverTrainerMissionOrder: (...args) => trainerMissionOrders.deliverOrder(...args),
  quarantineTrainerMissionDeliveries: (deadline) => trainerMissionOrders.quarantineUncertainDeliveries(deadline),
  defaultMailProcessIntervalMs,
  defaultMailProcessBatchSize,
  getCurrentDateInTimeZone: getCurrentDateInServerTimeZone,
  getCurrentHourInTimeZone: getCurrentHourInServerTimeZone,
  upsertDocumentDeliveryLog,
  appendActivityLog,
  normalizeMailJobRow,
  normalizeSessionGeneratedDocumentRow,
  prepareFollowUpCampaignMailJobForDelivery: prepareFollowUpCampaignMailJobForDeliveryProxy,
  syncFollowUpCampaignMailJobStatus: syncFollowUpCampaignMailJobStatusProxy,
});

const {
  loadGlobalAdminTemplates,
  buildUserAccountConfirmationMail,
  buildUserComplaintMail,
  resolveAdministrativeNotificationRecipients,
  buildRegistrationCancellationRequestMail,
  buildRegistrationManagerApprovalMail,
  buildRegistrationAdministrativeNotificationMail,
  updateUserAccountById,
  normalizeAdminTemplatesPayload,
  normalizeQualiopiEvidenceItemsPayload,
  persistTemplateSourceFiles,
  extractUploadedAssetIdFromUrl,
  persistUploadedAsset,
  sanitizeFileSegment,
  formatCheckInMissingItemLabel,
  getCheckInClosureState,
  buildGeneratedDocumentReplacements,
  applyGeneratedTemplateTokens,
  formatAnswerKeyLabel,
  formatAnswerValue,
  buildAnswerEntries,
  resolveProgramDocument,
  persistBinaryUploadedAsset,
  embedOptionalPdfImage,
  fetchProgramWithSessions,
  upsertProgramWithSessions,
  findDuplicateRegistration,
  getNormalizedProfessionalProfileFromBody,
  queueRegistrationStatusMailJob,
  queueRegistrationLifecycleMailJobs,
  adjustSessionSeats,
  insertRegistration,
} = createServerBusinessHelpers({
  pool,
  crypto,
  EMPTY_ADMIN_TEMPLATES,
  serverTimeZone,
  DOCUMENT_CATEGORIES,
  DOCUMENT_FAMILIES,
  DOCUMENT_SUBCATEGORIES,
  QUESTIONNAIRE_STAGES,
  DOCUMENT_SYSTEM_KINDS,
  DOCUMENT_SOURCE_KINDS,
  DOCUMENT_LIFECYCLE_STAGES,
  DOCUMENT_OUTPUT_ACTIONS,
  QUALIOPI_CRITERION_IDS,
  QUALIOPI_INDICATOR_IDS,
  QUALIOPI_EVIDENCE_STATUSES,
  QUALIOPI_AUDIT_WORKFLOW_STATUSES,
  QUALIOPI_EVIDENCE_SOURCE_KINDS,
  asTrimmedString,
  normalizeStringList,
  normalizeLogin,
  verifyPassword,
  hashPassword,
  normalizeProfessionalProfile,
  normalizeUserSessionRow,
  normalizeUserAccountRow,
  normalizeProgramRow,
  normalizeSessionRow,
  normalizeRegistrationRow,
  getVisitorCategory,
  queueOutboundMailJob,
  triggerOutboundMailProcessing,
  appendActivityLog,
  getPublicBaseUrl,
  buildPublicFollowUpQuestionnaireUrl,
  formatDisplayDate,
  formatLongDateLabel,
  getCurrentDateInTimeZone: getCurrentDateInServerTimeZone,
});

const {
  generateProgramQuestionnaire,
  queuePreTestCorrectionMailIfNeeded,
  queuePostTestCorrectionMailIfNeeded,
} = createQuestionnaireGenerationService({
  pool,
  loadGlobalAdminTemplates,
  queueOutboundMailJob,
  triggerOutboundMailProcessing,
  appendActivityLog,
  normalizeLogin,
  formatLongDateLabel,
});

const { generateInsights: generateAiInsights } = createAiInsightsService();
const { generateActions: generateCandidateImprovementActions } = createCandidateImprovementActionsService();

const {
  createOrRefreshFollowUpCampaignsForSession,
  disablePendingFollowUpCampaignsForSession,
  loadFollowUpCampaigns,
  queueFollowUpCampaignManualSend,
  postponeFollowUpCampaign,
  setFollowUpCampaignDisabled,
  markFollowUpCampaignResponded,
  prepareFollowUpCampaignMailJobForDelivery,
  syncFollowUpCampaignMailJobStatus,
} = createFollowUpCampaignService({
  pool,
  crypto,
  asTrimmedString,
  normalizeLogin,
  fetchProgramWithSessions,
  loadGlobalAdminTemplates,
  queueOutboundMailJob,
  appendActivityLog,
  getPublicBaseUrl,
  buildPublicFollowUpQuestionnaireUrl,
  formatLongDateLabel,
  getCurrentDateInTimeZone: getCurrentDateInServerTimeZone,
});
followUpCampaignHelpers = {
  prepareFollowUpCampaignMailJobForDelivery,
  syncFollowUpCampaignMailJobStatus,
};

const {
  wrapPdfText,
  buildSessionAttendanceParticipantRows,
  createPdfPage,
  getGeneratedDocumentAppearanceSettings,
  getGeneratedDocumentSignoffHeight,
  drawGeneratedDocumentSignoffBlock,
  drawPdfPageHeader,
  drawWrappedParagraph,
  drawFieldList,
  buildTrainerMissionOrderPdfBuffer,
  buildGeneratedDocumentPreviewBuffer,
  buildAttendanceSheetPdfBuffer,
  buildCandidateBundlePdfBuffer,
  buildAttendanceCertificatePdfBuffer,
} = createPdfGenerationHelpers({
  EMPTY_ADMIN_TEMPLATES,
  asTrimmedString,
  embedOptionalPdfImage,
  normalizeFiapStartAnswers,
  normalizeFiapEndAnswers,
  hasNonEmptyCheckInAnswer,
  formatCheckInMissingItemLabel,
  getCheckInClosureState,
  buildGeneratedDocumentReplacements,
  applyGeneratedTemplateTokens,
  formatAnswerKeyLabel,
  formatAnswerValue,
  buildAnswerEntries,
  resolveProgramDocument,
  formatLongDateLabel,
  getCurrentDateInTimeZone: getCurrentDateInServerTimeZone,
});

const trainerAutomations = createTrainerAutomationService({ pool, queueOutboundMailJob, getPublicBaseUrl });
const trainerMissionOrders = createTrainerMissionOrderService({ pool, queueOutboundMailJob, buildTrainerMissionOrderPdfBuffer, getPublicBaseUrl });
const authorizePortalAsset = createPortalAssetAuthorization({ pool, resolveAdminSessionFromRequest, resolveUserSessionFromRequest });

const {
  archiveSessionGeneratedDocuments,
  buildSessionGeneratedDocumentsZip,
  generateSessionClosureArtifacts,
  generateCheckInClosureArtifacts,
  purgeArchivedSessionGeneratedDocuments,
} = createCheckInClosureService({
  getGeneratedDocumentsRoot,
  sanitizeFileSegment,
  persistBinaryUploadedAsset,
  upsertSessionGeneratedDocument,
  queueOutboundMailJob,
  appendActivityLog,
  triggerOutboundMailProcessing,
  formatDisplayDate,
  formatLongDateLabel,
  loadGlobalAdminTemplates,
  fetchProgramWithSessions,
  loadSessionGeneratedDocuments,
  normalizeSessionRow,
  normalizeCheckInRow,
  normalizeRegistrationRow,
  normalizeTrainerAttendanceRow,
  getCheckInClosureState,
  buildAttendanceSheetPdfBuffer,
  buildCandidateBundlePdfBuffer,
  buildAttendanceCertificatePdfBuffer,
});

registerCoreRoutes(app, {
  isMailWorkerEnabled,
  getRequestPublicBaseUrl,
  asyncRoute,
  pool,
  resolveUserSessionFromRequest,
  resolveAdminSessionFromRequest,
  resolveTrainerSessionFromRequest,
  readVisitorContextFromRequest,
  getCookieValue,
  SESSION_COOKIE_NAME,
  TRAINER_SESSION_COOKIE_NAME,
  VISITOR_CONTEXT_COOKIE_NAME,
  clearSessionCookie,
  clearTrainerSessionCookie,
  clearVisitorContextCookie,
  normalizeProfessionalProfile,
  setVisitorContextCookie,
  buildVisitorContextCookiePayload,
  isSmtpConfigured,
});

registerProgramRoutes(app, {
  asyncRoute,
  pool,
  normalizeProgramRow,
  normalizeTrainingProgramPayload,
  upsertProgramWithSessions,
  normalizeActivityActor,
  appendActivityLog,
  requireAdminSessionContext,
  resolveAdminSessionFromRequest,
});

registerTrainerDevelopmentRoutes(app, { pool, asyncRoute, requireTrainerUserSessionContext, requireAssignedTrainerSessionContext, requireAdminSessionContext });

registerTrainerPortalRoutes(app, {
  loadGlobalAdminTemplates,
  trainerMissionOrders,
  requireAdminSessionContext,
  authorizePortalAsset,
  asyncRoute,
  pool,
  requireTrainerUserSessionContext,
  requireAssignedTrainerSessionContext,
  getTrainerMissionState: (session) => getTrainerMissionState(session, { timeZone: serverTimeZone }),
});

// Administrative handlers are registered below. Keep only their explicit
// login/reset entry points public; CORS and frontend routing are not access
// controls.
app.use('/admin', createAdminNamespaceGuard({ requireAdminSessionContext }));

// Jour J data is operated by an administrator or the legacy shared trainer
// account. Individual trainer attendance keeps its narrower assignment check
// in checkInRoutes and is intentionally not covered by this namespace guard.
app.use(
  [
    '/check-in-session-candidate-roster',
    '/check-in-live-media',
    '/check-in-drafts',
    '/check-ins',
    '/check-in-session-statuses',
  ],
  createTrainerOrAdminGuard({ requireTrainerOrAdminSessionContext })
);

registerRetentionRoutes(app, { asyncRoute, pool, requireAdminSessionContext, verifyPassword, appendActivityLog });

registerAccountRoutes(app, {
  asyncRoute,
  pool,
  crypto,
  normalizeLogin,
  verifyPassword,
  timingSafeStringEqual,
  appendActivityLog,
  setSessionCookie,
  setTrainerSessionCookie,
  buildAdminSessionCookiePayload,
  buildUserSessionCookiePayload,
  buildTrainerSessionCookiePayload,
  runtimeEnv: process.env,
  normalizeAdminSessionRow,
  normalizeTrainerSessionRow,
  hashPassword,
  getNormalizedProfessionalProfileFromBody,
  buildUserAccountConfirmationMail,
  getRequestPublicBaseUrl,
  readPublicFollowUpQuestionnaireToken,
  queueOutboundMailJob,
  normalizeUserSessionRow,
  normalizeUserAccountRow,
  isSmtpConfigured,
  triggerOutboundMailProcessing,
  requireAdminSessionContext,
  requireUserSessionContext,
  buildUserComplaintMail,
  resolveAdministrativeNotificationRecipients,
  asTrimmedString,
  getSmtpTransporter,
  getSmtpConfig,
  buildMailFromHeader,
  complaintRecipientEmail,
  authorizeUserAccountAccess,
  updateUserAccountById,
  clearSessionCookie,
  clearTrainerSessionCookie,
  createPasswordResetToken,
  hashOpaqueToken,
  normalizeActivityActor,
  getTrainerAuthConfig,
  normalizeAdminPermissions,
  loadGlobalAdminTemplates,
  fetchProgramWithSessions,
  formatLongDateLabel,
  markFollowUpCampaignResponded,
});

registerRegistrationRoutes(app, {
  asyncRoute,
  pool,
  normalizeRegistrationRow,
  validateRegistrationPayload,
  findDuplicateRegistration,
  adjustSessionSeats,
  getReservedSeatCount,
  insertRegistration,
  normalizeActivityActor,
  queueRegistrationStatusMailJob,
  getRequestPublicBaseUrl,
  queueRegistrationLifecycleMailJobs,
  appendActivityLog,
  queueOutboundMailJob,
  triggerOutboundMailProcessing,
  resolveAdministrativeNotificationRecipients,
  buildRegistrationCancellationRequestMail,
  buildRegistrationManagerApprovalMail,
  buildRegistrationAdministrativeNotificationMail,
  complaintRecipientEmail,
  buildPublicRegistrationApprovalUrl,
  readPublicRegistrationApprovalToken,
  requireAdminSessionContext,
  resolveUserSessionFromRequest,
  resolveAdminSessionFromRequest,
});

registerCheckInRoutes(app, {
  asyncRoute,
  pool,
  normalizeCheckInDraftRow,
  validateCheckInDraftPayload,
  normalizeCheckInDraftPayload,
  normalizeCheckInRow,
  isCheckInJourneyComplete,
  appendActivityLog,
  normalizeActivityActor,
  ACTIVITY_LOG_ACTOR_ROLES,
  validateCheckInPayload,
  normalizeCheckInSessionStatusRow,
  archiveSessionGeneratedDocuments,
  buildSessionGeneratedDocumentsZip,
  generateSessionClosureArtifacts,
  generateCheckInClosureArtifacts,
  loadSessionGeneratedDocuments,
  requireAdminSessionContext,
  requireTrainerOrAdminSessionContext,
  requireAssignedTrainerSessionContext,
  resolveUserSessionFromRequest,
  formatCheckInMissingItemLabel,
  getCheckInClosureState,
  persistUploadedAsset,
  loadGlobalAdminTemplates,
  createOrRefreshFollowUpCampaignsForSession,
  disablePendingFollowUpCampaignsForSession,
  fetchProgramWithSessions,
  queuePreTestCorrectionMailIfNeeded,
  queuePostTestCorrectionMailIfNeeded,
});

registerOperationsRoutes(app, {
  asyncRoute,
  pool,
  normalizeDocumentDeliveryLogRow,
  validateDocumentDeliveryLogPayload,
  upsertDocumentDeliveryLog,
  normalizeActivityActor,
  appendActivityLog,
  normalizeActivityLogRow,
  requireAdminSessionContext,
  loadSessionGeneratedDocuments,
  asTrimmedString,
  normalizeMailJobRow,
  normalizeLogin,
  queueOutboundMailJob,
  triggerOutboundMailProcessing,
  loadFollowUpCampaigns,
  queueFollowUpCampaignManualSend,
  postponeFollowUpCampaign,
  setFollowUpCampaignDisabled,
});

registerTemplateRoutes(app, {
  authorizePortalAsset,
  asyncRoute,
  pool,
  EMPTY_ADMIN_TEMPLATES,
  normalizeAdminTemplatesPayload,
  normalizeTrainingProgramPayload,
  persistTemplateSourceFiles,
  buildGeneratedDocumentPreviewBuffer,
  normalizeActivityActor,
  appendActivityLog,
  normalizeQualiopiEvidenceItemsPayload,
  requireAdminSessionContext,
  resolveUserSessionFromRequest,
  generateProgramQuestionnaire,
  generateAiInsights,
  generateCandidateImprovementActions,
});


app.use((req, res) => {
  res.status(404).json({ ok: false, error: 'not_found' });
});

app.use((error, req, res, next) => {
  console.error(error);
  const statusCode =
    typeof error?.statusCode === 'number' && Number.isInteger(error.statusCode) ? error.statusCode : 500;
  const errorCode =
    typeof error?.code === 'string'
      ? error.code
      : typeof error?.message === 'string' && error.message.trim().length > 0
        ? error.message.trim()
        : 'internal_server_error';

  res.status(statusCode).json({
    ok: false,
    error: statusCode >= 500 ? 'internal_server_error' : errorCode,
    message: statusCode >= 500 ? 'Erreur serveur. Merci de réessayer.' : errorCode,
  });
});

const httpServer = app.listen(port, '0.0.0.0', () => {
  console.log(`SIMGHEF API listening on port ${httpServer.address().port}`);

  const intervalMs = startOutboundMailProcessingScheduler();
  if (intervalMs) {
    console.log(`SMTP configured. Outbound mail queue will be processed every ${intervalMs} ms.`);
  } else {
    console.log(isMailWorkerEnabled() ? 'Mail worker enabled; SMTP not configured.' : 'Mail worker disabled; no queue processing.');
  }
});
