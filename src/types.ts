export type VisitorOrganization = 'ghef' | 'external';
export type VisitorDiscipline = 'medical' | 'paramedical';
export type VisitorCategory =
  | 'ghef_medical'
  | 'ghef_paramedical'
  | 'external_medical'
  | 'external_paramedical';
export type CatalogSiteVariant = 'simghef' | 'conferences';
export type TrainingCategory = 'crisis' | 'human_factors' | 'procedures' | 'regulatory';
export type TrainingSubcategory =
  | 'obstetrics'
  | 'pediatrics_neonatology'
  | 'critical_care'
  | 'psychiatry'
  | 'care_units';
export type CheckInJourneyFixedStep =
  | 'emargement'
  | 'fiap-debut'
  | 'pre-test'
  | 'post-test'
  | 'fiap-fin'
  | 'competences-non-tech'
  | 'satisfaction';
export type DocumentCategory =
  | 'participant_information'
  | 'pedagogical_support'
  | 'image_rights'
  | 'remote_evaluation'
  | 'questionnaire_link';
export type DocumentFamily = 'pedagogical' | 'administrative';
export type DocumentSubcategory =
  | 'teaching_booklet'
  | 'take_home_messages'
  | 'fiap_start'
  | 'fiap_end'
  | 'additional_pedagogical_support'
  | 'pre_test'
  | 'post_test'
  | 'satisfaction'
  | 'remote_evaluation'
  | 'participant_convocation'
  | 'flyer'
  | 'certificates'
  | 'day_of_candidate_forms'
  | 'additional_administrative_support';
export type DocumentLifecycleStage = 'before_training' | 'day_of_training' | 'after_training';
export type DocumentDeliveryTiming =
  | 'on_registration'
  | 'one_month_before'
  | 'j_minus_15'
  | 'j_minus_7'
  | 'j_minus_3'
  | 'j_plus_30'
  | 'j_plus_90';
export type QuestionnaireStage = 'pre_test' | 'post_test' | 'satisfaction' | 'follow_up';
export type CandidateQuestionnaireStage = QuestionnaireStage;
export type ProgramQuestionnaireConfigStage = 'pre_test' | 'post_test' | 'follow_up';
export type ProgramQuestionnaireSourceMode = 'url' | 'json_import' | 'ai_generated';
export type CandidateQuestionnaireScoringMode = 'none' | 'sum';
export type CandidateQuestionnaireQuestionKind = 'single_choice' | 'multiple_choice' | 'text';
export type CandidateQuestionnaireEvaluationMode = 'self_assessment' | 'knowledge_check';
export type CandidateQuestionnaireAudience = 'all' | VisitorDiscipline;
export type CandidateQuestionnaireScaleStyle = 'numbers' | 'hearts' | 'stars' | 'dots';
export type AiInsightsReportMode = 'qualiopi_results' | 'qualiopi_suggestions';
export type AiInsightsChartType = 'bar' | 'donut' | 'line';
export type DocumentSystemKind = 'standard' | 'attendance_certificate' | 'attendance_sheet';
export type DocumentSourceKind = 'static_pdf' | 'fillable_pdf' | 'tablet_candidate_pdf';
export type DocumentOutputAction = 'generate_pdf' | 'export_pdf' | 'send_email' | 'archive';
export type DocumentDeliveryChannel = 'email' | 'pdf' | 'tablet';
export type DocumentDeliveryStatus =
  | 'scheduled'
  | 'generated'
  | 'sent'
  | 'opened'
  | 'downloaded'
  | 'failed'
  | 'archived';
export type QualiopiScope =
  | 'out_of_scope'
  | 'continuous_training'
  | 'initial_training_internal'
  | 'certifying_training'
  | 'apprenticeship_cfa';
export type QualiopiCriterionId =
  | 'criterion_1'
  | 'criterion_2'
  | 'criterion_3'
  | 'criterion_4'
  | 'criterion_5'
  | 'criterion_6'
  | 'criterion_7';
export type QualiopiEvidenceStatus = 'missing' | 'in_progress' | 'ready' | 'to_review';
export type QualiopiAuditWorkflowStatus = 'draft' | 'to_verify' | 'validated' | 'archived';
export type QualiopiEvidenceSourceKind = 'manual' | 'automatic';
export type QualiopiSuggestionPriority = 'critical' | 'high' | 'medium' | 'low';
export type CandidateImprovementActionStatus = 'not_feasible' | 'in_progress' | 'done';
export type ActivityLogActorRole = 'admin' | 'secretary' | 'user' | 'system';
export type ActivityLogActionKey =
  | 'technical_retention_purged'
  | 'admin_login'
  | 'admin_password_updated'
  | 'user_account_created'
  | 'user_login'
  | 'user_account_updated'
  | 'user_complaint_submitted'
  | 'user_password_reset_requested'
  | 'user_password_reset_completed'
  | 'mail_job_queued'
  | 'mail_job_sent'
  | 'mail_job_failed'
  | 'mail_job_retry_scheduled'
  | 'training_program_saved'
  | 'training_program_deleted'
  | 'registration_created'
  | 'registration_confirmed'
  | 'registration_deleted'
  | 'registration_cancellation_requested'
  | 'registration_cancellation_approved'
  | 'registration_cancellation_refused'
  | 'check_in_saved'
  | 'check_in_deleted'
  | 'check_in_checked_out'
  | 'check_in_session_completed'
  | 'pre_test_correction_mail_queued'
  | 'post_test_correction_mail_queued'
  | 'program_questionnaire_generated'
  | 'follow_up_campaign_scheduled'
  | 'follow_up_campaign_disabled'
  | 'follow_up_campaign_sent_now'
  | 'follow_up_campaign_reminded_now'
  | 'follow_up_campaign_postponed'
  | 'follow_up_campaign_enabled'
  | 'follow_up_questionnaire_answered'
  | 'session_generated_document_updated'
  | 'document_delivery_updated'
  | 'admin_templates_saved'
  | 'qualiopi_evidence_saved'
  | 'qualiopi_candidate_actions_saved'
  | 'qualiopi_candidate_actions_generated'
  | 'user_account_deleted';

export type WorkflowStatus = 'confirmed' | 'pending_manager_approval' | 'pending_head_validation';
export type AdminRole = 'admin' | 'secretary';
export type AdminSidebarSection =
  | 'dashboard'
  | 'content'
  | 'formations'
  | 'inscriptions'
  | 'presences'
  | 'formateur'
  | 'documents'
  | 'users'
  | 'qualiopi'
  | 'settings';
export type AdminPermissionView =
  | 'media'
  | 'browse'
  | 'create'
  | 'documents'
  | 'registrations'
  | 'registration_sessions'
  | 'registration_journal'
  | 'registration_checkins'
  | 'registration_journey'
  | 'registration_cnt'
  | 'directory'
  | 'accounts'
  | 'qualiopi';
export type CancellationStatus = 'requested' | 'approved' | 'refused';

export interface AdminAccessPermissions {
  sections: AdminSidebarSection[];
  views: AdminPermissionView[];
}

export interface AdminAccessProfile {
  id: string;
  key: string;
  label: string;
  description: string;
  role: AdminRole;
  permissions: AdminAccessPermissions;
  systemProfile: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountDetails {
  username: string;
  email: string;
  label: string;
  description: string;
  aliases: string[];
  role: AdminRole;
  profileId: string;
  profileLabel: string;
  permissions: AdminAccessPermissions;
  createdAt: string;
  updatedAt: string;
}

export interface VisitorProfile {
  organization: VisitorOrganization;
  discipline: VisitorDiscipline;
  isManager: boolean;
  isIntern: boolean;
}

export interface SeatAvailability {
  total: number;
  available: number;
}

export type SessionCapacityMode = 'by_profile' | 'standard_13_split' | 'top_13_shared';

/**
 * `capacityMode` makes shared quotas explicit while retaining the four profile
 * entries used by legacy sessions and the registration API.
 */
export type SeatMatrix = Record<VisitorCategory, SeatAvailability> & {
  capacityMode?: SessionCapacityMode;
};

export interface ProgramDocumentAssignment {
  audience?: 'participant' | 'trainer' | 'both';
  documentId: string;
  stage: DocumentLifecycleStage;
  deliveryTimings: DocumentDeliveryTiming[];
  generatePdf: boolean;
  sendByEmail: boolean;
  displayOnTablet: boolean;
  tabletStepOrder?: number;
}

export interface TrainingProgramJourneyStep {
  id: string;
  kind: 'fixed' | 'custom';
  fixedStep?: CheckInJourneyFixedStep;
  documentId?: string;
  adminFunction?: string;
}

export interface DocumentSourceFile {
  assetId?: string;
  kind: DocumentSourceKind;
  url: string;
  fileName: string;
  mimeType?: string;
  size?: number;
  mergeFields?: readonly string[];
  candidateInputFields?: readonly string[];
  candidateInputNote?: string;
}

export interface ProgramScenarioSource {
  id: string;
  title: string;
  summary: string;
  useForQuestionnaireGeneration: boolean;
  sourceFile: DocumentSourceFile;
}

export interface DocumentTemplate {
  id: string;
  title: string;
  category: DocumentCategory;
  family: DocumentFamily;
  subcategory: DocumentSubcategory;
  description: string;
  content: string;
  externalUrl?: string;
  questionnaireStage?: QuestionnaireStage;
  systemKind?: DocumentSystemKind;
  sourceFile?: DocumentSourceFile;
  usageStages?: readonly DocumentLifecycleStage[];
  outputActions?: readonly DocumentOutputAction[];
}

export interface TrainingSession {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  endDate?: string;
  site: string;
  room: string;
  mealIncluded?: boolean | null;
  seats: SeatMatrix;
  trainerIds?: string[];
  trainers?: Array<{ id: string; fullName: string; email: string }>;
}

export const TRAINING_DETAIL_SECTION_KEYS = [
  'objectives',
  'content',
  'methodsAndTools',
  'evaluationMethods',
  'publicTarget',
  'prerequisites',
] as const;

export type TrainingDetailSectionKey = (typeof TRAINING_DETAIL_SECTION_KEYS)[number];

export const DEFAULT_TRAINING_DETAIL_SECTION_ORDER: TrainingDetailSectionKey[] = [...TRAINING_DETAIL_SECTION_KEYS];

export interface TrainingProgram {
  id: string;
  slug: string;
  siteVariant?: CatalogSiteVariant;
  title: string;
  isActive: boolean;
  shortDescription: string;
  heroImageUrl?: string;
  reference?: string;
  publicTarget: string[];
  objectives: string[];
  content: string[];
  methodsAndTools: string[];
  evaluationMethods: string[];
  prerequisites: string[];
  detailSectionOrder?: TrainingDetailSectionKey[];
  duration: string;
  pricingNote: string;
  price?: string;
  inSituPricing?: string;
  location?: string;
  contactPhone?: string;
  contactEmail?: string;
  participantMin?: number;
  participantMax?: number;
  registrationDeadline?: string;
  registrationInstructions?: string[];
  trainers?: string[];
  pedagogicalManagers?: string[];
  accessibility?: string;
  handicapContact?: string;
  qualiopiScope: QualiopiScope;
  category: TrainingCategory;
  subcategories: TrainingSubcategory[];
  documentAssignments: ProgramDocumentAssignment[];
  checkInJourneySteps?: TrainingProgramJourneyStep[];
  scenarioSources?: ProgramScenarioSource[];
  questionnaireOverrides?: ProgramQuestionnaireOverrides;
  questionnaireMailSettings?: ProgramQuestionnaireMailSettings;
  sessions: TrainingSession[];
}

export type TrainerMissionState = 'upcoming' | 'ongoing' | 'past' | 'unknown';

export interface TrainerMission {
  sessionId: string;
  program: { id: string; title: string } | null;
  date: string;
  startTime: string;
  endTime: string;
  endDate?: string;
  site: string;
  room: string;
  location: string;
  mealIncluded: boolean | null;
  state: TrainerMissionState;
}

export interface TrainerResource {
  id: string;
  title: string;
  fileName: string;
  assetId: string;
}

export interface TrainerMissionOrder {
  id: string;
  sessionId: string;
  trainerUserId: string;
  version: number;
  snapshot: { trainerName: string; programTitle: string; date: string };
  generatedAt: string | null;
  confirmedAt: string | null;
  revokedAt: string | null;
  errorMessage: string | null;
  assetId: string | null;
  mailStatus: string | null;
  mailError: string | null;
  deliveryUncertain?: boolean;
}

export interface QualiopiCriterion {
  id: QualiopiCriterionId;
  number: number;
  title: string;
  shortTitle: string;
}

export interface QualiopiIndicator {
  id: string;
  criterionId: QualiopiCriterionId;
  number: number;
  title: string;
  applicability: 'common' | 'certifying_only' | 'cfa_only';
}

export interface QualiopiEvidenceAttachment {
  assetId?: string;
  url: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface QualiopiEvidenceItem {
  id: string;
  criterionId: QualiopiCriterionId;
  indicatorId: string;
  title: string;
  expectedEvidence: string;
  owner: string;
  ownerEmail?: string;
  dueDate: string;
  status: QualiopiEvidenceStatus;
  auditWorkflowStatus: QualiopiAuditWorkflowStatus;
  auditCampaign?: string;
  relatedProgramId?: string;
  relatedTrainerUserId?: string;
  relatedDocumentTitle?: string;
  reminderNote: string;
  expectedRenewalMonths?: number;
  internalNote?: string;
  sourceKind?: QualiopiEvidenceSourceKind;
  proposalKey?: string;
  attachmentAssetId?: string;
  attachmentUrl?: string;
  attachmentFileName?: string;
  attachmentMimeType?: string;
  attachmentSizeBytes?: number;
  attachmentItems?: QualiopiEvidenceAttachment[];
  externalLinkUrl?: string;
  validatedForAuditAt?: string;
  validatedForAuditBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QualiopiEvidenceSuggestion {
  proposalKey: string;
  criterionId: QualiopiCriterionId;
  indicatorId: string;
  title: string;
  expectedEvidence: string;
  owner: string;
  dueDate: string;
  relatedProgramId?: string;
  relatedDocumentTitle?: string;
  reminderNote: string;
  expectedRenewalMonths?: number;
  confidence: 'high' | 'medium';
  rationale: string;
  sourceLabels: string[];
}

export interface QualiopiAuditCampaign {
  id: string;
  label: string;
  auditDate?: string;
  isActive: boolean;
  createdAt: string;
}

export interface QualiopiQualityActionSuggestion {
  proposalKey: string;
  criterionId: QualiopiCriterionId;
  indicatorId: string;
  title: string;
  issueSummary: string;
  proposedAction: string;
  expectedOutcome: string;
  owner: string;
  dueDate: string;
  priority: QualiopiSuggestionPriority;
  rationale: string;
  sourceLabels: string[];
  relatedProgramId?: string;
}

export interface CandidateImprovementFeedbackEntry {
  id: string;
  checkInId: string;
  programId: string;
  programTitle: string;
  sessionId: string;
  sessionDate: string;
  respondentLabel: string;
  respondentRole?: string;
  submittedAt: string;
  overallScore?: number | null;
  excerpt: string;
}

export interface CandidateImprovementActionSource {
  id: string;
  checkInId: string;
  programId: string;
  programTitle: string;
  sessionId: string;
  sessionDate: string;
  respondentLabel: string;
  respondentRole?: string;
  excerpt: string;
}

export interface CandidateImprovementAction {
  id: string;
  title: string;
  summary: string;
  rationale: string;
  status: CandidateImprovementActionStatus;
  sourceExcerptIds: string[];
  sourceProgramIds: string[];
  sourceProgramTitles: string[];
  sourceExcerpts: CandidateImprovementActionSource[];
  createdAt: string;
  updatedAt: string;
}

export interface CandidateImprovementActionsState {
  items: CandidateImprovementAction[];
  lastGeneratedAt?: string;
  generator?: 'gemini' | 'openai' | 'fallback';
  model?: string | null;
  summary?: string;
  keyThemes: string[];
  sourceVerbatimCount: number;
}

export interface RegistrationParticipant {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  site: string;
  service: string;
  cancellationStatus?: CancellationStatus;
  cancellationRequestedAt?: string;
  cancellationReason?: string;
}

export interface RegistrationRecord {
  id: string;
  programId: string;
  sessionId: string;
  submittedAt: string;
  requesterUserId?: string;
  profile: VisitorProfile;
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  requesterService: string;
  requesterSite: string;
  managerEmail?: string;
  managerName?: string;
  serviceHeadEmail?: string;
  poleHeadEmail?: string;
  headValidationConfirmed?: boolean;
  participants: RegistrationParticipant[];
  workflowStatus: WorkflowStatus;
  cancellationStatus?: CancellationStatus;
  cancellationRequestedAt?: string;
  cancellationReason?: string;
}

export type FiapObjectiveStatus = 'achieved' | 'partially_achieved' | 'not_achieved';

export interface FiapObjectiveResult {
  label: string;
  status: FiapObjectiveStatus;
}

export interface FiapStartAnswers {
  completed?: string;
  programObjectives: string[];
  personalObjectives: string[];
}

export interface FiapEndAnswers {
  completed?: string;
  programObjectiveResults: FiapObjectiveResult[];
  personalObjectiveResults: FiapObjectiveResult[];
  comments?: string;
}

export interface CheckInRecord {
  id: string;
  programId: string;
  sessionId: string;
  submittedAt: string;
  discipline: VisitorDiscipline;
  firstName: string;
  lastName: string;
  role: string;
  site: string;
  service: string;
  email: string;
  signatureDataUrl: string;
  imageConsent: 'accepted' | 'refused';
  fiapStartAnswers: FiapStartAnswers;
  preTestAnswers: Record<string, string>;
  postTestAnswers: Record<string, string>;
  fiapEndAnswers: FiapEndAnswers;
  nonTechnicalCompetencyAnswers: Record<string, string>;
  satisfactionAnswers: Record<string, string>;
  completionConfirmed: boolean;
  checkedOutAt?: string;
  checkedOutByRole?: ActivityLogActorRole;
  checkedOutByLabel?: string;
}

export interface CheckInSessionStatus {
  sessionId: string;
  programId: string;
  completedAt: string;
  completedByRole: ActivityLogActorRole;
  completedByLabel: string;
}

export interface FollowUpQuestionnaireResponse {
  id: string;
  programId: string;
  sessionId: string;
  registrationId?: string;
  userAccountId?: string;
  respondentEmail: string;
  questionnaireStage: 'follow_up';
  answers: Record<string, string>;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type FollowUpQuestionnaireCampaignStatus =
  | 'planned'
  | 'due_today'
  | 'sent'
  | 'reminder_due'
  | 'reminded'
  | 'responded'
  | 'email_failed'
  | 'expired'
  | 'disabled';

export interface FollowUpQuestionnaireCampaign {
  id: string;
  programId: string;
  programTitle: string;
  sessionId: string;
  sessionDate: string;
  sessionSite: string;
  sessionRoom: string;
  registrationId?: string;
  respondentName: string;
  respondentEmail: string;
  questionnaireStage: 'follow_up';
  status: FollowUpQuestionnaireCampaignStatus;
  initialTargetDate: string;
  initialSentAt?: string;
  reminderTargetDate?: string;
  reminderSentAt?: string;
  respondedAt?: string;
  responseId?: string;
  responseCompletedAt?: string;
  answeredCount?: number;
  expiresAt?: string;
  disabledAt?: string;
  disabledReason?: string;
  lastMailJobId?: string;
  lastMailJobStatus?: MailJobStatus | string;
  lastMailJobUpdatedAt?: string;
  lastErrorMessage?: string;
  metadata: Record<string, unknown>;
  publicUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicFollowUpQuestionnaireContext {
  programId: string;
  programTitle: string;
  sessionId: string;
  sessionDate: string;
  sessionSite: string;
  sessionRoom: string;
  respondentEmail: string;
  respondentName?: string;
  respondentDiscipline?: VisitorDiscipline;
  introductionText: string;
  sourceMode: ProgramQuestionnaireSourceMode;
  definition?: CandidateQuestionnaireDefinition;
  response?: FollowUpQuestionnaireResponse | null;
  primaryExternalUrl?: string;
  supportUrl?: string;
  supportLabel?: string;
}

export interface AiInsightsChartDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  note?: string;
}

export interface AiInsightsChart {
  id: string;
  title: string;
  type: AiInsightsChartType;
  description?: string;
  unit?: string;
  data: AiInsightsChartDatum[];
}

export interface AiInsightsSuggestionProposal {
  criterionId: QualiopiCriterionId;
  indicatorId: string;
  title: string;
  expectedEvidence: string;
  owner: string;
  dueDate: string;
  reminderNote: string;
  relatedProgramId?: string;
  relatedDocumentTitle?: string;
  confidence: 'high' | 'medium';
  rationale: string;
  sourceLabels: string[];
}

export interface AiInsightsReportSection {
  id: string;
  title: string;
  summary: string;
  keyFindings: string[];
  textInsights: string[];
  charts: AiInsightsChart[];
  suggestions?: AiInsightsSuggestionProposal[];
}

export interface AiInsightsReport {
  mode: AiInsightsReportMode;
  title: string;
  subtitle: string;
  generatedAt: string;
  generator: 'gemini' | 'openai' | 'fallback';
  model?: string | null;
  summary: string;
  keyFindings: string[];
  recommendations: string[];
  sections: AiInsightsReportSection[];
}

export interface TrainerAttendanceRecord {
  id: string;
  sessionId: string;
  firstName: string;
  lastName: string;
  signatureDataUrl: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SessionCandidateRosterEntry {
  id: string;
  sessionId: string;
  firstName: string;
  lastName: string;
  role: string;
  site: string;
  service: string;
  sourceFileName?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type CheckInLiveMediaType = 'pdf' | 'image' | 'video' | 'document' | 'link';
export type CheckInLiveMediaAudienceMode = 'all' | 'discipline' | 'participant';

export interface CheckInLiveMediaAudience {
  mode: CheckInLiveMediaAudienceMode;
  discipline?: VisitorDiscipline;
  participantEmail?: string;
  participantLabel?: string;
  participantEmails?: string[];
  participantLabels?: string[];
}

export interface CheckInLiveMedia {
  id: string;
  sessionId: string;
  title: string;
  mediaType: CheckInLiveMediaType;
  audience: CheckInLiveMediaAudience;
  uploadedAssetId?: string;
  assetUrl?: string;
  sourceUrl?: string;
  mimeType?: string;
  fileName?: string;
  isActive: boolean;
  updatedByRole?: ActivityLogActorRole;
  updatedByLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export type SessionGeneratedDocumentKind =
  | 'session_attendance_sheet'
  | 'candidate_bundle'
  | 'attendance_certificate'
  | 'trainer_mission_order';

export type GeneratedDocumentAppearanceKind =
  | 'session_attendance_sheet'
  | 'attendance_certificate'
  | 'fiap_end'
  | 'image_rights'
  | 'non_technical_competencies';

export interface GeneratedDocumentAppearanceSettings {
  includeDocumentTitle: boolean;
  includeCenterHeader: boolean;
  includeCenterLogo: boolean;
  includeSignatory: boolean;
  includeSignatorySignature: boolean;
  includeCenterStamp: boolean;
}

export type GeneratedDocumentAppearanceSettingsMap = Record<
  GeneratedDocumentAppearanceKind,
  GeneratedDocumentAppearanceSettings
>;

export type SessionGeneratedDocumentStatus =
  | 'pending'
  | 'generated'
  | 'queued'
  | 'sent'
  | 'missing'
  | 'failed'
  | 'archived';

export interface SessionGeneratedDocument {
  id: string;
  programId: string;
  sessionId: string;
  checkInId?: string;
  documentKind: SessionGeneratedDocumentKind;
  status: SessionGeneratedDocumentStatus;
  uploadedAssetId?: string;
  assetUrl?: string;
  fileName?: string;
  storageDirectory?: string;
  storagePath?: string;
  recipientEmail?: string;
  errorMessage?: string;
  metadata: Record<string, unknown>;
  generatedAt?: string;
  sentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CheckInDraft {
  draftId: string;
  sessionId: string;
  discipline: VisitorDiscipline;
  firstName: string;
  lastName: string;
  role: string;
  site: string;
  service: string;
  email: string;
  signatureDataUrl: string;
  imageConsent: 'accepted' | 'refused';
  fiapStartAnswers: FiapStartAnswers;
  preTestAnswers: Record<string, string>;
  postTestAnswers: Record<string, string>;
  fiapEndAnswers: FiapEndAnswers;
  nonTechnicalCompetencyAnswers: Record<string, string>;
  satisfactionAnswers: Record<string, string>;
  completionConfirmed: boolean;
}

export interface CandidateQuestionnaireChoice {
  id: string;
  label: string;
  value: string;
  score: number;
}

export interface CandidateQuestionnaireQuestion {
  id: string;
  prompt: string;
  description?: string;
  kind: CandidateQuestionnaireQuestionKind;
  evaluationMode: CandidateQuestionnaireEvaluationMode;
  audience?: CandidateQuestionnaireAudience;
  required: boolean;
  placeholder?: string;
  options: CandidateQuestionnaireChoice[];
  correctOptionValue?: string;
  correctOptionValues?: string[];
  correctionExplanation?: string;
}

export interface CandidateQuestionnaireDefinition {
  stage: CandidateQuestionnaireStage;
  enabled: boolean;
  title: string;
  description: string;
  scaleStyle?: CandidateQuestionnaireScaleStyle;
  scoringMode: CandidateQuestionnaireScoringMode;
  questions: CandidateQuestionnaireQuestion[];
}

export type CandidateQuestionnaireMap = Record<
  CandidateQuestionnaireStage,
  CandidateQuestionnaireDefinition
>;

export interface ProgramQuestionnaireConfiguration {
  stage: ProgramQuestionnaireConfigStage;
  isActive: boolean;
  sourceMode: ProgramQuestionnaireSourceMode;
  externalUrl?: string;
  definition?: CandidateQuestionnaireDefinition;
  knowledgeAudiences?: VisitorDiscipline[];
}

export type ProgramQuestionnaireOverrides = Partial<
  Record<ProgramQuestionnaireConfigStage, ProgramQuestionnaireConfiguration>
>;

export type PreTestCorrectionDeliveryTiming = 'after_pre_test' | 'after_completion';
export type PostTestCorrectionDeliveryTiming = 'after_post_test' | 'after_completion';

export interface ProgramQuestionnaireMailSettings {
  sendPreTestCorrectionEmail: boolean;
  preTestCorrectionDeliveryTiming: PreTestCorrectionDeliveryTiming;
  sendPostTestCorrectionEmail: boolean;
  postTestCorrectionDeliveryTiming: PostTestCorrectionDeliveryTiming;
  correctionDeliveryTiming?: PostTestCorrectionDeliveryTiming;
}

export interface AdminTemplates {
  attendanceCertificate: string;
  attendanceSheetTemplate: string;
  certificateReference: string;
  signatoryName: string;
  signatoryTitle: string;
  centerSignatureDataUrl: string;
  signatorySignatureDataUrl: string;
  centerStampDataUrl: string;
  generatedDocumentSettings: GeneratedDocumentAppearanceSettingsMap;
  siteHome: SiteHomeSettings;
  siteMedia: SiteMediaSettings;
  siteEvent: SiteEventSettings;
  siteResults: SiteResultsSettings;
  checkInNonTechnicalCompetencies: CheckInNonTechnicalCompetency[];
  candidateQuestionnaires: CandidateQuestionnaireMap;
  documents: DocumentTemplate[];
}

export interface CheckInNonTechnicalCompetency {
  id: string;
  label: string;
}

export type SiteTextHighlightTone = 'blue' | 'fire' | 'emerald' | 'rose';

export interface SiteTextHighlight {
  text: string;
  tone: SiteTextHighlightTone;
}

export interface SiteHomeSettings {
  heroBadge: string;
  heroTitle: string;
  heroTitleHighlights: SiteTextHighlight[];
  heroTitleLine1: string;
  heroTitleLine1Highlight: string;
  heroTitleLine1Highlights: SiteTextHighlight[];
  heroTitleLine2: string;
  heroTitleLine2Highlight: string;
  heroTitleLine2Highlights: SiteTextHighlight[];
  heroSubtitle: string;
  domainsEyebrow: string;
  domainsTitle: string;
  whyEyebrow: string;
  whyTitle: string;
  whyDescription: string;
  experienceEyebrow: string;
  experienceTitle: string;
  experienceDescription: string;
  experienceDescriptionSecondary: string;
  experienceBadgeEyebrow: string;
  experienceBadgeText: string;
  contactEyebrow: string;
  contactTitle: string;
  contactTitleHighlights: SiteTextHighlight[];
  contactDescription: string;
  contactEmail: string;
  contactPhone: string;
  legalEntityName: string;
  legalEntityAddress: string;
  legalPublicationDirector: string;
  legalHostingProvider: string;
  legalHostingAddress: string;
  legalHostingPhone: string;
  legalPrivacyEmail: string;
}

export interface SiteMediaImage {
  url: string;
  alt: string;
  eyebrow?: string;
  caption?: string;
}

export interface SiteMediaSettings {
  headerLogoUrl: string;
  headerLogoAlt: string;
  headerBackgroundImageUrl: string;
  headerBackgroundOpacity: number;
  headerOverlayOpacity: number;
  checkInWelcomeLogoUrl: string;
  checkInWelcomeLogoAlt: string;
  landingCarouselImages: SiteMediaImage[];
  experiencePrimaryImage: SiteMediaImage;
  experienceSecondaryImage: SiteMediaImage;
}

export interface SiteResultMetric {
  value: string;
  valueHighlights: SiteTextHighlight[];
  label: string;
  helper: string;
}

export interface SiteResultTestimonial {
  quote: string;
  author: string;
  role: string;
}

export interface SiteEventSettings {
  isVisible: boolean;
  eyebrow: string;
  title: string;
  titleHighlights: SiteTextHighlight[];
  dateLabel: string;
  contextLabel: string;
  description: string;
  featuredText: string;
  linkLabel: string;
  linkUrl: string;
  heroImage: SiteMediaImage;
  supportingImages: SiteMediaImage[];
  historyItems: SiteEventHistoryItem[];
}

export interface SiteEventHistoryItem {
  title: string;
  dateLabel: string;
  contextLabel: string;
  description: string;
  linkLabel: string;
  linkUrl: string;
  image: SiteMediaImage;
}

export interface SiteResultsSettings {
  eyebrow: string;
  title: string;
  titleHighlights: SiteTextHighlight[];
  description: string;
  updateLabel: string;
  satisfactionMetric: SiteResultMetric;
  trainedPeopleMetric: SiteResultMetric;
  qualityStatement: string;
  qualityHighlights: string[];
  testimonials: SiteResultTestimonial[];
}

export interface DocumentDeliveryLog {
  id: string;
  programId: string;
  sessionId: string;
  documentId: string;
  stage: DocumentLifecycleStage;
  timing?: DocumentDeliveryTiming;
  channel: DocumentDeliveryChannel;
  status: DocumentDeliveryStatus;
  updatedAt: string;
  actorRole: 'admin' | 'secretary' | 'user' | 'system';
  note?: string;
  recipientCount?: number;
}

export interface ActivityLog {
  id: string;
  occurredAt: string;
  actorRole: ActivityLogActorRole;
  actorLabel: string;
  actionKey: ActivityLogDisplayActionKey;
  unknownActionKey?: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  details: Record<string, unknown>;
}

export type MailJobKind =
  | 'password_reset'
  | 'document_delivery'
  | 'manual'
  | 'pre_test_correction'
  | 'post_test_correction';
export type MailJobStatus = 'queued' | 'previewed' | 'sent' | 'failed' | 'archived';

export interface MailJobRecord {
  id: string;
  jobKind: MailJobKind;
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  bodyText: string;
  relatedUserId?: string;
  relatedProgramId?: string;
  relatedSessionId?: string;
  status: MailJobStatus;
  errorMessage?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSession {
  role: AdminRole;
  username: string;
  email: string;
  label: string;
  profileId: string;
  profileLabel: string;
  permissions: AdminAccessPermissions;
}

export interface TrainerSession {
  username: string;
  displayName: string;
}

export interface UserAccount {
  id: string;
  login: string;
  email: string;
  fullName: string;
  phone: string;
  site: string;
  service: string;
  professionalProfile: VisitorProfile | null;
  passwordHash: string;
  createdAt: string;
  resetToken?: string;
  resetTokenExpiresAt?: string;
}

export interface UserAccountDetails {
  id: string;
  login: string;
  email: string;
  fullName: string;
  phone: string;
  site: string;
  service: string;
  professionalProfile: VisitorProfile | null;
  accountRole: 'participant' | 'trainer';
  createdAt: string;
}

export interface UserSession {
  userId: string;
  login: string;
  email: string;
  fullName: string;
  accountRole: 'participant' | 'trainer';
}

export const CATEGORY_LABELS: Record<VisitorCategory, string> = {
  ghef_medical: 'GHEF médical',
  ghef_paramedical: 'GHEF paramédical',
  external_medical: 'Hors GHEF médical',
  external_paramedical: 'Hors GHEF paramédical',
};

export const TRAINING_CATEGORY_LABELS: Record<TrainingCategory, string> = {
  crisis: 'Gestion de crises',
  human_factors: 'Facteurs humains',
  procedures: 'Procédures',
  regulatory: 'Réglementaire',
};

export const TRAINING_SUBCATEGORY_LABELS: Record<TrainingSubcategory, string> = {
  obstetrics: 'Obstétrique',
  pediatrics_neonatology: 'Pédiatrie / Néonatologie',
  critical_care: 'Soins critiques',
  psychiatry: 'Psychiatrie',
  care_units: 'Service de soins',
};

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  participant_information: 'Informations participants',
  pedagogical_support: 'Documents pédagogiques',
  image_rights: "Autorisation de droit à l'image",
  remote_evaluation: 'Evaluation à distance',
  questionnaire_link: 'Liens de questionnaires',
};

export const DOCUMENT_FAMILY_LABELS: Record<DocumentFamily, string> = {
  pedagogical: 'Documents pédagogiques',
  administrative: 'Documents administratifs',
};

export const DOCUMENT_SUBCATEGORY_LABELS: Record<DocumentSubcategory, string> = {
  teaching_booklet: 'Livret pédagogique',
  take_home_messages: 'Take home messages',
  fiap_start: "FIAP - début de formation",
  fiap_end: "FIAP - fin de formation",
  additional_pedagogical_support: 'Autre document pédagogique du parcours',
  additional_administrative_support: 'Autre document administratif du parcours',
  pre_test: 'Pre-test',
  post_test: 'Post-test',
  satisfaction: 'Satisfaction',
  remote_evaluation: 'Evaluation à distance',
  participant_convocation: 'Information et convocation participants',
  flyer: 'Flyer lié à la conférence',
  certificates: 'Attestations',
  day_of_candidate_forms: 'Formulaires candidat Jour J',
};

export const CHECK_IN_FIXED_STEP_LABELS: Record<CheckInJourneyFixedStep, string> = {
  emargement: 'Émargement',
  'fiap-debut': 'Objectifs de début de session',
  'pre-test': 'Pré-test',
  'post-test': 'Post-test',
  'fiap-fin': 'Bilan des objectifs',
  'competences-non-tech': 'Compétences non techniques',
  satisfaction: 'Satisfaction',
};

export const QUESTIONNAIRE_STAGE_LABELS: Record<QuestionnaireStage, string> = {
  pre_test: 'Pre-test',
  post_test: 'Post-test',
  satisfaction: 'Satisfaction',
  follow_up: 'Evaluation à distance',
};

export const DOCUMENT_STAGE_LABELS: Record<DocumentLifecycleStage, string> = {
  before_training: 'Avant la formation',
  day_of_training: 'Jour J',
  after_training: 'Apres la formation',
};

export const DOCUMENT_DELIVERY_LABELS: Record<DocumentDeliveryTiming, string> = {
  on_registration: "A l'inscription",
  one_month_before: '1 mois avant',
  j_minus_15: 'J-15',
  j_minus_7: 'J-7',
  j_minus_3: 'J-3',
  j_plus_30: '1 mois apres',
  j_plus_90: 'J+90',
};

export const DOCUMENT_OUTPUT_ACTION_LABELS: Record<DocumentOutputAction, string> = {
  generate_pdf: 'Générer un PDF après fusion',
  export_pdf: 'Exporter le PDF',
  send_email: 'Envoyer par mail',
  archive: 'Stocker pour archivage',
};

export const DOCUMENT_DELIVERY_CHANNEL_LABELS: Record<DocumentDeliveryChannel, string> = {
  email: 'Mail',
  pdf: 'PDF',
  tablet: 'Tablette',
};

export const DOCUMENT_DELIVERY_STATUS_LABELS: Record<DocumentDeliveryStatus, string> = {
  scheduled: 'Planifié',
  generated: 'Généré',
  sent: 'Envoyé',
  opened: 'Ouvert',
  downloaded: 'Téléchargé',
  failed: 'Échec',
  archived: 'Archivé',
};

export type ActivityLogDisplayActionKey = ActivityLogActionKey | 'unknown';

export const ACTIVITY_LOG_ACTION_LABELS: Record<ActivityLogDisplayActionKey, string> = {
  technical_retention_purged: 'Nettoyage des données techniques expirées',
  admin_login: 'Connexion admin',
  admin_password_updated: 'Mise à jour d un mot de passe admin',
  user_account_created: 'Création de compte utilisateur',
  user_login: 'Connexion utilisateur',
  user_account_updated: 'Mise à jour du compte utilisateur',
  user_complaint_submitted: 'Transmission d une réclamation utilisateur',
  user_password_reset_requested: 'Demande de réinitialisation du mot de passe',
  user_password_reset_completed: 'Réinitialisation du mot de passe',
  mail_job_queued: 'Mise en file d un mail serveur',
  mail_job_sent: 'Envoi SMTP réussi',
  mail_job_failed: 'Échec d envoi SMTP',
  mail_job_retry_scheduled: 'Nouvelle tentative SMTP planifiée',
  training_program_saved: 'Enregistrement d une fiche de formation',
  training_program_deleted: 'Suppression d une fiche de formation',
  registration_created: 'Création d une inscription',
  registration_confirmed: 'Validation d une inscription',
  registration_deleted: 'Suppression d une inscription',
  registration_cancellation_requested: 'Demande d annulation',
  registration_cancellation_approved: 'Annulation approuvée',
  registration_cancellation_refused: 'Annulation refusée',
  check_in_saved: 'Validation Jour J',
  check_in_deleted: 'Suppression d un check-in Jour J',
  check_in_checked_out: 'Clôture d un participant Jour J',
  check_in_session_completed: 'Clôture d une session Jour J',
  pre_test_correction_mail_queued: 'Mise en file du corrigé pré-test',
  post_test_correction_mail_queued: 'Mise en file du corrigé post-test',
  program_questionnaire_generated: 'Génération d un questionnaire de formation',
  follow_up_campaign_scheduled: 'Planification d une campagne de questionnaire à distance',
  follow_up_campaign_disabled: 'Désactivation d une campagne de questionnaire à distance',
  follow_up_campaign_sent_now: 'Envoi immédiat d un questionnaire à distance',
  follow_up_campaign_reminded_now: 'Relance immédiate d un questionnaire à distance',
  follow_up_campaign_postponed: 'Report d une campagne de questionnaire à distance',
  follow_up_campaign_enabled: 'Réactivation d une campagne de questionnaire à distance',
  follow_up_questionnaire_answered: 'Réponse à un questionnaire à distance',
  session_generated_document_updated: 'Mise à jour d un document de clôture',
  document_delivery_updated: 'Mise à jour d un jalon documentaire',
  admin_templates_saved: 'Mise à jour de la base documentaire',
  qualiopi_evidence_saved: 'Mise à jour du suivi Qualiopi',
  qualiopi_candidate_actions_saved: 'Mise à jour des suggestions candidats Qualiopi',
  qualiopi_candidate_actions_generated: 'Analyse IA des suggestions candidats',
  user_account_deleted: 'Suppression d un compte utilisateur',
  unknown: 'Action d activité non reconnue',
};

export const CANDIDATE_IMPROVEMENT_ACTION_STATUS_LABELS: Record<CandidateImprovementActionStatus, string> = {
  not_feasible: 'Non réalisable',
  in_progress: 'En cours',
  done: 'Réalisé',
};

export const MAIL_JOB_STATUS_LABELS: Record<MailJobStatus, string> = {
  queued: 'En attente',
  previewed: 'Préparé',
  sent: 'Envoyé',
  failed: 'Échec',
  archived: 'Archivé',
};

export const SESSION_GENERATED_DOCUMENT_KIND_LABELS: Record<SessionGeneratedDocumentKind, string> = {
  trainer_mission_order: 'Ordre de mission formateur',
  session_attendance_sheet: 'Feuille d emargement generale',
  candidate_bundle: 'Dossier candidat',
  attendance_certificate: 'Attestation de formation',
};

export const SESSION_GENERATED_DOCUMENT_STATUS_LABELS: Record<SessionGeneratedDocumentStatus, string> = {
  pending: 'En preparation',
  generated: 'Genere',
  queued: 'Programme',
  sent: 'Envoye',
  missing: 'Manquant',
  failed: 'Echec',
  archived: 'Archive',
};

export const QUALIOPI_SCOPE_LABELS: Record<QualiopiScope, string> = {
  out_of_scope: 'Hors périmètre Qualiopi',
  continuous_training: 'Action de formation - formation continue',
  initial_training_internal: 'Formation initiale suivie en qualité interne',
  certifying_training: 'Formation certifiante',
  apprenticeship_cfa: 'Apprentissage / CFA',
};

export const QUALIOPI_EVIDENCE_STATUS_LABELS: Record<QualiopiEvidenceStatus, string> = {
  missing: 'À produire',
  in_progress: 'En cours',
  ready: 'Prêt',
  to_review: 'À revoir',
};

export const QUALIOPI_AUDIT_WORKFLOW_LABELS: Record<QualiopiAuditWorkflowStatus, string> = {
  draft: 'Brouillon',
  to_verify: 'À vérifier',
  validated: 'Validé pour audit',
  archived: 'Archivé',
};

export const WORKFLOW_LABELS: Record<WorkflowStatus, string> = {
  confirmed: 'Confirmée',
  pending_manager_approval: 'En attente du cadre',
  pending_head_validation: 'À valider par le chef de service/pôle',
};
