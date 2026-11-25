import {
  CatalogSiteVariant,
  DocumentCategory,
  DocumentFamily,
  DocumentLifecycleStage,
  DocumentOutputAction,
  DocumentSourceKind,
  DocumentSubcategory,
  ProgramDocumentAssignment,
  ProgramQuestionnaireMailSettings,
  ProgramQuestionnaireOverrides,
  QualiopiScope,
  QuestionnaireStage,
  ProgramScenarioSource,
  TrainingProgramJourneyStep,
  TrainingCategory,
  TrainingDetailSectionKey,
  TrainingSubcategory,
  VisitorProfile,
} from '../../types';

export interface SessionFormState {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  endDate?: string;
  site: string;
  room: string;
  mealIncluded: boolean | null;
  capacityMode: 'by_profile' | 'standard_13_split' | 'top_13_shared';
  ghefMedicalTotal: string;
  ghefMedicalAvailable: string;
  ghefParamedicalTotal: string;
  ghefParamedicalAvailable: string;
  externalMedicalTotal: string;
  externalMedicalAvailable: string;
  externalParamedicalTotal: string;
  externalParamedicalAvailable: string;
  trainerIds: string[];
}

export interface ProgramFormState {
  id: string | null;
  siteVariant: CatalogSiteVariant;
  title: string;
  isActive: boolean;
  shortDescription: string;
  heroImageUrl: string;
  reference: string;
  duration: string;
  price: string;
  inSituPricing: string;
  location: string;
  contactPhone: string;
  contactEmail: string;
  participantMin: string;
  participantMax: string;
  registrationDeadline: string;
  registrationInstructions: string;
  trainers: string;
  pedagogicalManagers: string;
  accessibility: string;
  handicapContact: string;
  qualiopiScope: QualiopiScope;
  category: TrainingCategory;
  subcategories: TrainingSubcategory[];
  publicTarget: string;
  objectives: string;
  content: string;
  methodsAndTools: string;
  evaluationMethods: string;
  prerequisites: string;
  detailSectionOrder: TrainingDetailSectionKey[];
  pricingNote: string;
  documentAssignments: ProgramDocumentAssignment[];
  checkInJourneySteps: TrainingProgramJourneyStep[];
  scenarioSources: ProgramScenarioSource[];
  questionnaireOverrides: ProgramQuestionnaireOverrides;
  questionnaireMailSettings: ProgramQuestionnaireMailSettings;
  sessions: SessionFormState[];
}

export interface DocumentFormState {
  id: string | null;
  title: string;
  category: DocumentCategory;
  family: DocumentFamily;
  subcategory: DocumentSubcategory;
  description: string;
  content: string;
  flyerHeader: string;
  flyerMode: 'canvas' | 'upload';
  flyerTheme: 'aurora' | 'horizon' | 'canopee' | 'braise' | 'noctis' | 'opaline';
  flyerHeadline: string;
  flyerSpeakers: string;
  flyerBody: string;
  flyerDateLabel: string;
  flyerLocation: string;
  flyerTopics: string;
  linkedFlyerProgramId: string;
  externalUrl: string;
  questionnaireStage: QuestionnaireStage | '';
  sourceFileKind: DocumentSourceKind | '';
  sourceFileUrl: string;
  sourceFileName: string;
  sourceFileMimeType: string;
  sourceFileSize: number;
  sourceMergeFields: string;
  sourceCandidateInputFields: string;
  sourceCandidateInputNote: string;
  usageStages: DocumentLifecycleStage[];
  outputActions: DocumentOutputAction[];
}

export interface FeedbackState {
  tone: 'success' | 'error';
  message: string;
}

export type RegisteredPeopleSortKey =
  | 'fullName'
  | 'email'
  | 'role'
  | 'discipline'
  | 'organization'
  | 'site'
  | 'service'
  | 'trainingTitles'
  | 'trainingDates';

export type SortDirection = 'asc' | 'desc';
export type RegistrationSessionScope = 'upcoming' | 'past' | 'all';
export type RegisteredPeopleYearFilter = 'all' | string;

export interface RegisteredPersonEnrollment {
  registrationId: string;
  programId: string;
  programTitle: string;
  sessionId: string;
  sessionDate: string;
  source: 'registration' | 'checkin' | 'registration_and_checkin';
  checkInId?: string;
}

export interface RegisteredPersonRow {
  key: string;
  linkedUserAccountId: string | null;
  fullName: string;
  email: string;
  role: string;
  profile: VisitorProfile;
  site: string;
  service: string;
  trainings: RegisteredPersonEnrollment[];
  latestSessionDate: string;
  checkInIds: string[];
}

export type AdminView =
  | 'browse'
  | 'create'
  | 'documents'
  | 'media'
  | 'registrations'
  | 'registration_requests'
  | 'registration_pending'
  | 'registration_complaints'
  | 'registration_enrolled'
  | 'registration_sessions'
  | 'registration_journal'
  | 'registration_checkins'
  | 'registration_journey'
  | 'registration_cnt'
  | 'directory'
  | 'accounts'
  | 'qualiopi';

export type AdminSection =
  | 'dashboard'
  | 'content'
  | 'formations'
  | 'inscriptions'
  | 'presences'
  | 'documents'
  | 'users'
  | 'qualiopi'
  | 'settings';
