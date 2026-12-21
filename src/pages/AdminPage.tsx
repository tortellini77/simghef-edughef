import { Dispatch, FormEvent, Suspense, SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileText,
  MonitorPlay,
  Palette,
  Settings,
  ShieldEllipsis,
  UsersRound,
} from 'lucide-react';
import { hasAdminSectionAccess, hasAdminViewAccess } from '../lib/adminAccess';
import {
  buildFlyerDescriptionFromForm,
  serializeFlyerCanvasContent,
} from '../lib/flyerCanvas';
import { openPrintPreview } from '../lib/printDocuments';
import { getActiveRegistrationParticipants } from '../lib/registrationParticipants';
import { getSiteVariantConfig } from '../lib/siteVariant';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import { showFloatingToast } from '../lib/showFloatingToast';
import {
  downloadCsvFile,
  downloadTextFile,
  getEffectiveSessionDocumentAssignments,
} from '../lib/storage';
import { fetchCheckInTrainerAttendance, uploadServerAdminDocumentSource } from '../lib/api';
import {
  getProgramCheckInJourneySteps,
} from '../lib/checkInJourney';
import {
  TRAINING_SUBCATEGORY_OPTIONS,
} from '../lib/themeStyles';
import {
  ActivityLog,
  AdminAccessProfile,
  AdminAccountDetails,
  AdminPermissionView,
  AdminSession,
  AdminTemplates,
  CheckInNonTechnicalCompetency,
  CheckInJourneyFixedStep,
  CheckInRecord,
  CheckInSessionStatus,
  DocumentDeliveryLog,
  DocumentDeliveryTiming,
  DocumentFamily,
  DocumentLifecycleStage,
  DocumentSubcategory,
  DocumentTemplate,
  DOCUMENT_STAGE_LABELS,
  FollowUpQuestionnaireCampaign,
  MailJobRecord,
  QUALIOPI_AUDIT_WORKFLOW_LABELS,
  QUALIOPI_EVIDENCE_STATUS_LABELS,
  ProgramDocumentAssignment,
  QualiopiEvidenceItem,
  RegistrationRecord,
  SessionGeneratedDocument,
  TrainingProgram,
  TrainingSession,
  TrainingSubcategory,
  UserAccountDetails,
} from '../types';
import AdminLayout from '../components/admin/AdminLayout';
import AdminAuthScreen from '../components/admin/AdminAuthScreen';
import {
  AdminSection,
  AdminView,
  DocumentFormState,
  FeedbackState,
  ProgramFormState,
  RegisteredPeopleSortKey,
  RegisteredPeopleYearFilter,
  RegistrationSessionScope,
  SessionFormState,
  SortDirection,
} from '../components/admin/adminTypes';
import {
  DOCUMENT_FAMILY_OPTIONS,
  DOCUMENT_OUTPUT_ACTION_OPTIONS,
  DOCUMENT_SOURCE_KIND_OPTIONS,
  DOCUMENT_STAGE_ORDER,
  DOCUMENT_SUBCATEGORY_OPTIONS,
  TEMPLATE_TOKENS,
  activityRoleTone,
  allowedTimingsForStage,
  buildAttendanceSheetPdf,
  buildDocumentForm,
  buildDocumentPdfPages,
  buildDocumentSourceFileFromForm,
  buildGenericDocumentPdf,
  buildMailtoLink,
  buildProgramForm,
  buildProgramFromForm,
  canConfigureAdditionalCheckInStep,
  createInitialDocumentForm,
  createInitialProgramForm,
  createInitialSessionForm,
  createPlanningSessionKey,
  doesDocumentSubcategoryRequireLink,
  filterDeliveryTimingsForStage,
  formatDateInput,
  formatDateLabel,
  formatDateTimeLabel,
  formatFileSize,
  getDefaultDocumentSubcategory,
  getDefaultQuestionnaireStage,
  getDefaultUsageStagesForSubcategory,
  getDeliveryDate,
  getMailJobTimingLabel,
  getResolvedDocumentOutputActions,
  getSourceFileKindLabel,
  getTechnicalDocumentFields,
  hasRequiredCheckInAnswers,
  isLegacyFiapSubcategory,
  isNonTechnicalCompetencyGridComplete,
  isQuestionnaireDocumentSubcategory,
  mailJobStatusTone,
  orderUsageStages,
  replaceTemplateTokens,
  sanitizeProgramFormState,
  slugify,
} from '../components/admin/adminPageUtils';
import { useAdminComputedData } from '../components/admin/useAdminComputedData';
import { useAdminTemplateActions } from '../components/admin/useAdminTemplateActions';
import { useAdminQualiopiActions } from '../components/admin/useAdminQualiopiActions';
import { useAdminOperationalActions } from '../components/admin/useAdminOperationalActions';
import { useAdminAuthActions } from '../components/admin/useAdminAuthActions';

const AdminProgramsSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminProgramsSection'),
  'AdminProgramsSection'
);
const AdminContentSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminContentSection'),
  'AdminContentSection'
);
const AdminDocumentsSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminDocumentsSection'),
  'AdminDocumentsSection'
);
const AdminQualiopiSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminQualiopiSection'),
  'AdminQualiopiSection'
);
const AdminRegistrationsSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminRegistrationsSection'),
  'AdminRegistrationsSection'
);
const AdminUsersSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminUsersSection'),
  'AdminUsersSection'
);
const AdminSettingsSection = lazyWithRetry(
  () => import('../components/admin/sections/AdminSettingsSection'),
  'AdminSettingsSection'
);

interface AdminPageProps {
  adminSession: AdminSession | null;
  section?: AdminSection;
  activityLogs: ActivityLog[];
  mailJobs: MailJobRecord[];
  followUpCampaigns: FollowUpQuestionnaireCampaign[];
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  checkInSessionStatuses: CheckInSessionStatus[];
  sessionGeneratedDocuments: SessionGeneratedDocument[];
  templates: AdminTemplates;
  qualiopiEvidenceItems: QualiopiEvidenceItem[];
  documentDeliveryLogs: DocumentDeliveryLog[];
  userAccounts: UserAccountDetails[];
  adminAccessProfiles: AdminAccessProfile[];
  adminAccounts: AdminAccountDetails[];
  onAdminSessionChange: (session: AdminSession | null) => void;
  onRefreshCatalog: () => Promise<boolean> | Promise<void> | void;
  onRegistrationConfirm: (
    registrationId: string,
    participantIndexes?: number[]
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onCheckInDelete: (
    checkInId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onCheckInCheckOut: (
    checkInId: string,
    checkedOut: boolean
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onCheckInDocumentGeneration: (
    checkInId: string,
    mode?: 'all' | 'bundle_only' | 'certificate_only'
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onCheckInSessionCompletion: (
    sessionId: string,
    completed: boolean
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onSessionDocumentGeneration: (
    sessionId: string,
    mode?: 'all' | 'missing' | 'attendance_only' | 'candidate_only' | 'certificate_only'
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onSessionDocumentArchive: (
    sessionId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onSessionDocumentArchivePurge: (
    sessionId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onSessionDocumentZipDownload: (
    sessionId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onDocumentDeliveryLogUpdate: (
    input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string }
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onQueueServerMail: (input: {
    jobKind: 'password_reset' | 'document_delivery' | 'manual';
    recipients: Array<{ email: string; name?: string }>;
    subject: string;
    bodyText: string;
    relatedUserId?: string;
    relatedProgramId?: string;
    relatedSessionId?: string;
    metadata?: Record<string, unknown>;
  }) => Promise<{ ok: true; jobs: MailJobRecord[]; message: string } | { ok: false; message: string }>;
  onAdminLogin: (login: string, password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  onAdminPasswordResetRequest: (
    email: string
  ) => Promise<{ ok: true; message: string; token?: string } | { ok: false; message: string; serverUnavailable?: boolean }>;
  onAdminPasswordReset: (
    token: string,
    password: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; serverUnavailable?: boolean }>;
  onAdminPasswordChange: (input: {
    targetUsername: string;
    actorUsername: string;
    currentPassword: string;
    newPassword: string;
    actor?: { role: 'admin' | 'secretary' | 'user' | 'system'; label?: string };
  }) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onProgramDelete: (programId: string) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onUserAccountDelete: (userId: string) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onFollowUpCampaignSendNow: (
    campaignId: string
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onFollowUpCampaignRemindNow: (
    campaignId: string
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onFollowUpCampaignPostpone: (
    campaignId: string,
    days?: number
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onFollowUpCampaignDisabled: (
    campaignId: string,
    disabled: boolean,
    reason?: string
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccessProfileCreate: (
    input: {
      label: string;
      description: string;
      role: 'admin' | 'secretary';
      permissions: AdminAccessProfile['permissions'];
    }
  ) => Promise<{ ok: true; profile: AdminAccessProfile; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccessProfileUpdate: (
    profileId: string,
    input: {
      label: string;
      description: string;
      role: 'admin' | 'secretary';
      permissions: AdminAccessProfile['permissions'];
    }
  ) => Promise<{ ok: true; profile: AdminAccessProfile; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccessProfileDelete: (
    profileId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccountCreate: (
    input: {
      username: string;
      email: string;
      label: string;
      description: string;
      aliases: string[];
      profileId: string;
      password: string;
    }
  ) => Promise<{ ok: true; account: AdminAccountDetails; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccountUpdate: (
    username: string,
    input: {
      email: string;
      label: string;
      description: string;
      aliases: string[];
      profileId: string;
    }
  ) => Promise<{ ok: true; account: AdminAccountDetails; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccountDelete: (
    username: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onProgramSave: (
    program: TrainingProgram
  ) => Promise<
    | { ok: true; message: string; program: TrainingProgram }
    | { ok: false; message: string; error?: string }
  >;
  onQualiopiEvidenceSave: (
    items: QualiopiEvidenceItem[]
  ) => Promise<
    | { ok: true; message: string; items: QualiopiEvidenceItem[] }
    | { ok: false; message: string }
  >;
  onTemplateDocumentSave: (
    document: DocumentTemplate
  ) => Promise<
    | { ok: true; message: string; templates: AdminTemplates; document: DocumentTemplate }
    | { ok: false; message: string; error?: string }
  >;
  onTemplateDocumentDelete: (
    documentId: string
  ) => Promise<
    | { ok: true; message: string; templates: AdminTemplates }
    | { ok: false; message: string; error?: string }
  >;
  onReset: () => void;
  onTemplatesSave: (
    templates: AdminTemplates
  ) => Promise<{ ok: true; message: string; templates: AdminTemplates } | { ok: false; message: string }>;
}

export type { AdminSection } from '../components/admin/adminTypes';

const ADMIN_SECTION_META: Record<
  AdminSection,
  {
    eyebrow: string;
    title: string;
    description: string;
  }
> = {
  dashboard: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Accueil opérationnel',
    description: 'Priorités du jour, inscriptions à traiter, sessions proches et suivi des actions en cours.',
  },
  content: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Contenu du site',
    description: 'Pilotez les médias, les visuels, les résultats publics et les évènements affichés sur le site.',
  },
  formations: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Formations',
    description: 'Consultez le catalogue, créez une fiche et modifiez les sessions ou le contenu pédagogique.',
  },
  inscriptions: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Inscriptions & sessions',
    description: 'Traitez les demandes, validations, inscrits, capacités et sessions programmées depuis un même espace.',
  },
  presences: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Jour J & présences',
    description: "Supervisez l'émargement, les check-ins, le déroulé, le CNT et la clôture documentaire.",
  },
  documents: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Documents',
    description: 'Administrez la base documentaire, les jalons d’envoi et le planning documentaire des sessions.',
  },
  users: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Utilisateurs',
    description: 'Retrouvez les inscrits, les comptes du site et les informations de rattachement utiles au suivi des participants.',
  },
  qualiopi: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Qualiopi',
    description: 'Gérez le suivi qualité, les justificatifs, les suggestions et la publication des résultats.',
  },
  settings: {
    eyebrow: 'Back-office SIMGHEF',
    title: 'Paramètres',
    description: 'Réglez les mots de passe administratifs et les paramètres communs aux documents générés.',
  },
};

const JOURNEY_CUSTOM_DOCUMENT_SUBCATEGORIES = new Set<DocumentSubcategory>([
  'additional_pedagogical_support',
  'additional_administrative_support',
]);
const EMPTY_PROGRAM_DOCUMENT_SELECTIONS: Record<DocumentLifecycleStage, string> = {
  before_training: '',
  day_of_training: '',
  after_training: '',
};

const ADMIN_VIEW_VALUES: AdminView[] = [
  'browse',
  'create',
  'documents',
  'media',
  'registrations',
  'registration_requests',
  'registration_pending',
  'registration_complaints',
  'registration_enrolled',
  'registration_sessions',
  'registration_journal',
  'registration_checkins',
  'registration_journey',
  'registration_cnt',
  'directory',
  'accounts',
  'qualiopi',
];

const ADMIN_VIEWS_BY_SECTION: Record<AdminSection, AdminView[]> = {
  dashboard: ['registrations', 'registration_sessions', 'registration_journal', 'registration_checkins', 'registration_journey', 'registration_cnt'],
  content: ['media'],
  formations: ['browse', 'create'],
  inscriptions: ['registrations', 'registration_requests', 'registration_pending', 'registration_complaints', 'registration_enrolled', 'registration_sessions'],
  presences: ['registration_checkins', 'registration_journey', 'registration_cnt', 'registration_journal'],
  documents: ['documents'],
  users: ['directory', 'accounts'],
  qualiopi: ['qualiopi'],
  settings: [],
};

function isAdminView(value: string | null): value is AdminView {
  return value !== null && ADMIN_VIEW_VALUES.includes(value as AdminView);
}

function withAdminView(path: string, view: AdminView | null) {
  const target = new URL(path, 'https://simghef.local');

  if (view) {
    target.searchParams.set('vue', view);
  } else {
    target.searchParams.delete('vue');
  }

  return `${target.pathname}${target.search}${target.hash}`;
}

function AdminSectionLoading({ label = 'Chargement de la rubrique…' }: { label?: string }) {
  return (
    <div className="rounded-[1.6rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-5 py-8 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="h-3 w-3 animate-pulse rounded-full bg-violet-400" />
        <p className="text-sm font-medium text-[var(--tx-2)]">{label}</p>
      </div>
    </div>
  );
}

function deepCloneSerializable<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function serializeComparable(value: unknown) {
  return JSON.stringify(value);
}

export default function AdminPage({
  adminSession,
  section = 'dashboard',
  activityLogs,
  mailJobs,
  followUpCampaigns,
  programs,
  registrations,
  checkIns,
  checkInSessionStatuses,
  sessionGeneratedDocuments,
  templates,
  qualiopiEvidenceItems,
  documentDeliveryLogs,
  userAccounts,
  adminAccessProfiles,
  adminAccounts,
  onAdminSessionChange,
  onRefreshCatalog,
  onRegistrationConfirm,
  onCheckInDelete,
  onCheckInCheckOut,
  onCheckInDocumentGeneration,
  onCheckInSessionCompletion,
  onSessionDocumentGeneration,
  onSessionDocumentArchive,
  onSessionDocumentArchivePurge,
  onSessionDocumentZipDownload,
  onDocumentDeliveryLogUpdate,
  onQueueServerMail,
  onAdminLogin,
  onAdminPasswordResetRequest,
  onAdminPasswordReset,
  onAdminPasswordChange,
  onProgramDelete,
  onUserAccountDelete,
  onFollowUpCampaignSendNow,
  onFollowUpCampaignRemindNow,
  onFollowUpCampaignPostpone,
  onFollowUpCampaignDisabled,
  onAdminAccessProfileCreate,
  onAdminAccessProfileUpdate,
  onAdminAccessProfileDelete,
  onAdminAccountCreate,
  onAdminAccountUpdate,
  onAdminAccountDelete,
  onProgramSave,
  onQualiopiEvidenceSave,
  onTemplateDocumentSave,
  onTemplateDocumentDelete,
  onReset,
  onTemplatesSave,
}: AdminPageProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const formationsNavLabel = isSoireesSite ? 'Conférences' : 'Formations';
  const formationsLoadingLabel = isSoireesSite
    ? 'Chargement des fiches conférence…'
    : 'Chargement des fiches formation…';
  const adminEyebrow = isSoireesSite ? 'Back-office EduGHEF Conférences' : `Back-office ${siteConfig.shortBrandName}`;
  const documentsNavLabel = isSoireesSite ? 'Flyers & documents' : 'Documents';
  const usersNavLabel = isSoireesSite ? 'Participants' : 'Utilisateurs';
  const adminSectionMeta: Record<
    AdminSection,
    {
      eyebrow: string;
      title: string;
      description: string;
    }
  > = isSoireesSite
    ? {
        dashboard: {
          eyebrow: adminEyebrow,
          title: 'Pilotage des conférences',
          description: "Vue d'ensemble des conférences, sessions, inscriptions, présences, envois et ressources associées.",
        },
        content: {
          eyebrow: adminEyebrow,
          title: 'Communication du site',
          description: 'Pilotez les médias, visuels, pages publiques, accroches éditoriales et mise en avant des conférences.',
        },
        formations: {
          eyebrow: adminEyebrow,
          title: 'Conférences',
          description:
            'Consultez le programme des conférences, créez une fiche et pilotez les sessions, intervenants, supports et inscriptions.',
        },
        inscriptions: {
          eyebrow: adminEyebrow,
          title: 'Inscriptions',
          description:
            'Suivez les demandes, les validations, les participants attendus et la capacité des sessions de conférence.',
        },
        presences: {
          eyebrow: adminEyebrow,
          title: 'Parcours participants',
          description:
            "Supervisez l'émargement, la présence, la clôture documentaire et les relances liées aux conférences.",
        },
        documents: {
          eyebrow: adminEyebrow,
          title: 'Flyers & documents',
          description:
            'Administrez la base documentaire, les flyers liés aux conférences et le planning documentaire des sessions.',
        },
        users: {
          eyebrow: adminEyebrow,
          title: 'Participants',
          description:
            'Retrouvez les inscrits, les comptes du site et les informations utiles au suivi des participants et intervenants.',
        },
        qualiopi: {
          eyebrow: adminEyebrow,
          title: 'Qualité & certification',
          description:
            'Gérez le suivi qualité, les justificatifs, les suggestions et les éléments utiles à la certification périodique.',
        },
        settings: {
          eyebrow: adminEyebrow,
          title: 'Paramètres',
          description: 'Réglez les accès administratifs et les paramètres communs aux documents et communications générés.',
        },
      }
    : Object.fromEntries(
        Object.entries(ADMIN_SECTION_META).map(([key, value]) => [key, { ...value, eyebrow: adminEyebrow }])
      ) as Record<
        AdminSection,
        {
          eyebrow: string;
          title: string;
          description: string;
        }
      >;
  const location = useLocation();
  const navigate = useNavigate();
  const dataUrlToFile = useCallback(
    async (dataUrl: string, fileName: string, mimeType?: string) => {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      return new File([blob], fileName || 'document', {
        type: mimeType || blob.type || 'application/octet-stream',
      });
    },
    []
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [adminAuthMode, setAdminAuthMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [authPending, setAuthPending] = useState(false);
  const [isOwnPasswordEditorOpen, setIsOwnPasswordEditorOpen] = useState(false);
  const [isSecretaryPasswordEditorOpen, setIsSecretaryPasswordEditorOpen] = useState(false);
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [nextOwnPassword, setNextOwnPassword] = useState('');
  const [confirmOwnPassword, setConfirmOwnPassword] = useState('');
  const [secretaryAdminPassword, setSecretaryAdminPassword] = useState('');
  const [nextSecretaryPassword, setNextSecretaryPassword] = useState('');
  const [confirmSecretaryPassword, setConfirmSecretaryPassword] = useState('');
  const [ownPasswordPending, setOwnPasswordPending] = useState(false);
  const [secretaryPasswordPending, setSecretaryPasswordPending] = useState(false);
  const [adminView, setAdminViewState] = useState<AdminView>('browse');
  const [programSearch, setProgramSearch] = useState('');
  const [selectedPlanningSessionId, setSelectedPlanningSessionId] = useState('');
  const [selectedRegistrationSessionKey, setSelectedRegistrationSessionKey] = useState('');
  const [selectedCheckInSessionKey, setSelectedCheckInSessionKey] = useState('');
  const [registrationSessionScope, setRegistrationSessionScope] = useState<RegistrationSessionScope>('upcoming');
  const [registeredPeopleYear, setRegisteredPeopleYear] = useState<RegisteredPeopleYearFilter>('all');
  const [registeredPeopleSort, setRegisteredPeopleSort] = useState<{
    key: RegisteredPeopleSortKey;
    direction: SortDirection;
  }>({
    key: 'fullName',
    direction: 'asc',
  });
  const [selectedDocumentFamily, setSelectedDocumentFamily] = useState<DocumentFamily | ''>('');
  const [selectedDocumentSubcategory, setSelectedDocumentSubcategory] = useState<DocumentSubcategory | ''>('');
  const [isDocumentImportPickerOpen, setIsDocumentImportPickerOpen] = useState(false);
  const [programForm, setProgramForm] = useState<ProgramFormState>(() => createInitialProgramForm());
  const [programFormBaseline, setProgramFormBaseline] = useState<ProgramFormState>(() => createInitialProgramForm());
  const [documentForm, setDocumentForm] = useState<DocumentFormState>(() => createInitialDocumentForm());
  const [documentFormBaseline, setDocumentFormBaseline] = useState<DocumentFormState>(() => createInitialDocumentForm());
  const [flyerCreationContext, setFlyerCreationContext] = useState<{
    programId: string | null;
    programTitle: string;
  } | null>(null);
  const [programDocumentSelections, setProgramDocumentSelections] = useState<
    Record<DocumentLifecycleStage, string>
  >(EMPTY_PROGRAM_DOCUMENT_SELECTIONS);
  const [templatesDraft, setTemplatesDraft] = useState(templates);
  const [templatesBaseline, setTemplatesBaseline] = useState(() => deepCloneSerializable(templates));
  const [qualiopiDraftItems, setQualiopiDraftItems] = useState<QualiopiEvidenceItem[]>(qualiopiEvidenceItems);
  const [qualiopiDraftBaseline, setQualiopiDraftBaseline] = useState(() => deepCloneSerializable(qualiopiEvidenceItems));
  const [hiddenQualiopiSuggestionKeys, setHiddenQualiopiSuggestionKeys] = useState<string[]>([]);
  const [pendingQualiopiSuggestionKeys, setPendingQualiopiSuggestionKeys] = useState<string[]>([]);
  const [hiddenQualityActionKeys, setHiddenQualityActionKeys] = useState<string[]>([]);
  const [pendingQualityActionKeys, setPendingQualityActionKeys] = useState<string[]>([]);
  const [feedback, setFeedbackState] = useState<FeedbackState | null>(null);
  const [usersSectionDirty, setUsersSectionDirty] = useState(false);
  const [usersSectionDiscardNonce, setUsersSectionDiscardNonce] = useState(0);
  const [isUnsavedChangesDialogOpen, setIsUnsavedChangesDialogOpen] = useState(false);
  const [unsavedChangesDialogMessage, setUnsavedChangesDialogMessage] = useState(
    'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour continuer ?'
  );
  const pendingUnsavedChangesActionRef = useRef<null | (() => void)>(null);

  const setFeedback = useCallback((nextFeedback: FeedbackState | null) => {
    setFeedbackState(nextFeedback);

    if (!nextFeedback) {
      return;
    }

    showFloatingToast({
      tone: nextFeedback.tone,
      title: nextFeedback.tone === 'success' ? 'Action validée' : 'Action à corriger',
      message: nextFeedback.message,
    });
  }, []);

  const pushFeedback = useCallback((nextFeedback: FeedbackState) => {
    setFeedback(nextFeedback);

    if (nextFeedback.tone === 'error' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [setFeedback]);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const requestedMode = searchParams.get('mode');
    const requestedToken = searchParams.get('token');
    const requestedView = searchParams.get('vue');

    if (requestedMode === 'reset') {
      setAdminAuthMode('reset');
    }

    if (requestedToken) {
      setResetToken(requestedToken);
      setAdminAuthMode('reset');
    }

    if (
      isAdminView(requestedView) &&
      ADMIN_VIEWS_BY_SECTION[section].includes(requestedView) &&
      requestedView !== adminView
    ) {
      setAdminViewState(requestedView);
    }
  }, [adminView, location.search, section]);

  useEffect(() => {
    setTemplatesDraft(templates);
    setTemplatesBaseline(deepCloneSerializable(templates));
  }, [templates]);

  useEffect(() => {
    setQualiopiDraftItems(qualiopiEvidenceItems);
    setQualiopiDraftBaseline(deepCloneSerializable(qualiopiEvidenceItems));
  }, [qualiopiEvidenceItems]);

  const canManagePrograms = adminSession?.role === 'admin';
  const canManageTemplates = adminSession?.role === 'admin';
  const canReset = adminSession?.role === 'admin';
  const canAccessAdminView = useCallback(
    (view: AdminPermissionView) => hasAdminViewAccess(adminSession, view),
    [adminSession]
  );
  const canAccessAdminSection = useCallback(
    (value: AdminSection | 'formateur') => hasAdminSectionAccess(adminSession, value),
    [adminSession]
  );
  const isFormationsSection = section === 'formations';
  const isContentSection = section === 'content';
  const isRegistrationsSection = section === 'inscriptions';
  const isPresencesSection = section === 'presences';
  const isDocumentsSection = section === 'documents';
  const isUsersSection = section === 'users';
  const isQualiopiSection = section === 'qualiopi';
  const isSettingsSection = section === 'settings';
  const isDashboardSection = section === 'dashboard';
  const canAccessRegistrationsLandingView = canAccessAdminView('registrations');
  const canAccessRegistrationSessionsView = canAccessAdminView('registration_sessions');
  const canAccessRegistrationJournalView = canAccessAdminView('registration_journal');
  const canAccessRegistrationCheckInsView = canAccessAdminView('registration_checkins');
  const canAccessRegistrationJourneyView = canAccessAdminView('registration_journey');
  const canAccessRegistrationCntView = canAccessAdminView('registration_cnt');
  const canAccessDirectoryView = canAccessAdminView('directory');
  const canAccessAccountsView = canAccessAdminView('accounts');
  const showDocumentWorkspace = adminView === 'documents' && canAccessAdminView('documents') && !isSettingsSection;
  const showSettingsWorkspace = isSettingsSection;
  const showRegistrationsView =
    (adminView === 'registrations' && canAccessRegistrationsLandingView) ||
    (adminView === 'registration_requests' && canAccessRegistrationsLandingView) ||
    (adminView === 'registration_pending' && canAccessRegistrationsLandingView) ||
    (adminView === 'registration_complaints' && canAccessRegistrationsLandingView) ||
    (adminView === 'registration_enrolled' && canAccessRegistrationsLandingView) ||
    (adminView === 'registration_sessions' && canAccessRegistrationSessionsView) ||
    (adminView === 'registration_journal' && canAccessRegistrationJournalView) ||
    (adminView === 'registration_checkins' && canAccessRegistrationCheckInsView) ||
    (adminView === 'registration_journey' && canAccessRegistrationJourneyView) ||
    (adminView === 'registration_cnt' && canAccessRegistrationCntView);
  const showRegistrationsLandingView = adminView === 'registrations' && canAccessRegistrationsLandingView;
  const showRegistrationRequestsView = adminView === 'registration_requests' && canAccessRegistrationsLandingView;
  const showRegistrationPendingView = adminView === 'registration_pending' && canAccessRegistrationsLandingView;
  const showRegistrationComplaintsView = adminView === 'registration_complaints' && canAccessRegistrationsLandingView;
  const showRegistrationEnrolledView = adminView === 'registration_enrolled' && canAccessRegistrationsLandingView;
  const showRegistrationSessionsView = adminView === 'registration_sessions' && canAccessRegistrationSessionsView;
  const showRegistrationJournalView = adminView === 'registration_journal' && canAccessRegistrationJournalView;
  const showRegistrationCheckInsView = adminView === 'registration_checkins' && canAccessRegistrationCheckInsView;
  const showRegistrationJourneyView = adminView === 'registration_journey' && canAccessRegistrationJourneyView;
  const showRegistrationCntView = adminView === 'registration_cnt' && canAccessRegistrationCntView;
  const showDirectoryView = adminView === 'directory' && canAccessDirectoryView;
  const showAccountsView = adminView === 'accounts' && canAccessAccountsView;
  const showOperationalDashboardPanel = showRegistrationsLandingView;
  const showActivityAndMailPanels = isDashboardSection && showRegistrationsLandingView;
  const showCheckInsLandingPanel = showRegistrationCheckInsView;
  const showValidationQueuePanel = showRegistrationsLandingView;
  const hasPendingProgramDocumentSelection = useMemo(
    () => Object.values(programDocumentSelections).some((value) => value.trim().length > 0),
    [programDocumentSelections]
  );
  const isProgramFormDirty = useMemo(
    () => serializeComparable(programForm) !== serializeComparable(programFormBaseline) || hasPendingProgramDocumentSelection,
    [hasPendingProgramDocumentSelection, programForm, programFormBaseline]
  );
  const isDocumentFormDirty = useMemo(
    () => serializeComparable(documentForm) !== serializeComparable(documentFormBaseline),
    [documentForm, documentFormBaseline]
  );
  const isTemplatesDirty = useMemo(
    () => serializeComparable(templatesDraft) !== serializeComparable(templatesBaseline),
    [templatesBaseline, templatesDraft]
  );
  const isQualiopiDirty = useMemo(
    () => serializeComparable(qualiopiDraftItems) !== serializeComparable(qualiopiDraftBaseline),
    [qualiopiDraftBaseline, qualiopiDraftItems]
  );
  const hasUnsavedSettingsChanges = Boolean(
    currentAdminPassword.trim() ||
      nextOwnPassword.trim() ||
      confirmOwnPassword.trim() ||
      secretaryAdminPassword.trim() ||
      nextSecretaryPassword.trim() ||
      confirmSecretaryPassword.trim()
  );
  const hasUnsavedBackOfficeChanges =
    isProgramFormDirty ||
    isDocumentFormDirty ||
    isTemplatesDirty ||
    isQualiopiDirty ||
    usersSectionDirty ||
    hasUnsavedSettingsChanges;
  const pendingRegistrationCount = registrations.filter((registration) => registration.workflowStatus !== 'confirmed').length;
  const incompleteCheckInCount = checkIns.filter((checkIn) => !checkIn.completionConfirmed).length;
  const adminNavItems: Array<{
    section: AdminSection | 'formateur';
    label: string;
    to: string;
    group: string;
    badge?: number;
    icon: typeof BarChart3;
  }> = [
    { section: 'dashboard', label: 'Accueil', to: '/admin', group: 'Aujourd’hui', icon: BarChart3 },
    {
      section: 'inscriptions',
      label: 'Inscriptions & sessions',
      to: '/admin/inscriptions',
      group: 'Opérations',
      badge: pendingRegistrationCount,
      icon: ClipboardList,
    },
    {
      section: 'presences',
      label: 'Jour J & présences',
      to: '/admin/presences',
      group: 'Opérations',
      badge: incompleteCheckInCount,
      icon: CalendarDays,
    },
    {
      section: 'formateur',
      label: 'Espace formateur',
      to: '/jour-j-formateur',
      group: 'Opérations',
      icon: MonitorPlay,
    },
    { section: 'documents', label: documentsNavLabel, to: '/admin/documents', group: 'Opérations', icon: FileText },
    { section: 'formations', label: formationsNavLabel, to: '/admin/formations', group: 'Pilotage', icon: BookOpen },
    { section: 'content', label: 'Contenu du site', to: '/admin/contenu', group: 'Pilotage', icon: Palette },
    { section: 'users', label: usersNavLabel, to: '/admin/utilisateurs', group: 'Pilotage', icon: UsersRound },
    { section: 'qualiopi', label: 'Qualité & Qualiopi', to: '/admin/qualiopi', group: 'Pilotage', icon: ShieldEllipsis },
    { section: 'settings', label: 'Paramètres', to: '/admin/parametres', group: 'Pilotage', icon: Settings },
  ];
  const visibleAdminNavItems = adminNavItems.filter((item) => canAccessAdminSection(item.section));
  const currentAdminSection = section ?? 'dashboard';
  const currentAdminMeta = adminSectionMeta[currentAdminSection];
  const currentAdminNavItem =
    visibleAdminNavItems.find((item) => item.section === currentAdminSection) ??
    adminNavItems.find((item) => item.section === currentAdminSection) ??
    adminNavItems[0];
  const CurrentAdminSectionIcon = currentAdminNavItem.icon;
  const adminLayoutNavItems = visibleAdminNavItems.map((item) => ({
    ...item,
    isActive:
      item.section === currentAdminSection ||
      location.pathname === item.to ||
      (item.section === 'formateur'
        ? location.pathname.startsWith('/jour-j-formateur')
        : item.to !== '/admin' && location.pathname.startsWith(`${item.to}/`)),
  }));
  const clearUnsavedSettingsChanges = useCallback(() => {
    setIsOwnPasswordEditorOpen(false);
    setIsSecretaryPasswordEditorOpen(false);
    setCurrentAdminPassword('');
    setNextOwnPassword('');
    setConfirmOwnPassword('');
    setSecretaryAdminPassword('');
    setNextSecretaryPassword('');
    setConfirmSecretaryPassword('');
  }, []);
  const discardUnsavedBackOfficeChanges = useCallback(() => {
    setProgramForm(deepCloneSerializable(programFormBaseline));
    setProgramDocumentSelections(EMPTY_PROGRAM_DOCUMENT_SELECTIONS);
    setDocumentForm(deepCloneSerializable(documentFormBaseline));
    setTemplatesDraft(deepCloneSerializable(templatesBaseline));
    setQualiopiDraftItems(deepCloneSerializable(qualiopiDraftBaseline));
    setHiddenQualiopiSuggestionKeys([]);
    setPendingQualiopiSuggestionKeys([]);
    setHiddenQualityActionKeys([]);
    setPendingQualityActionKeys([]);
    clearUnsavedSettingsChanges();
    setUsersSectionDirty(false);
    setUsersSectionDiscardNonce((current) => current + 1);
    setFeedback(null);
  }, [
    clearUnsavedSettingsChanges,
    documentFormBaseline,
    programFormBaseline,
    qualiopiDraftBaseline,
    setFeedback,
    templatesBaseline,
  ]);
  const closeUnsavedChangesDialog = useCallback(() => {
    pendingUnsavedChangesActionRef.current = null;
    setIsUnsavedChangesDialogOpen(false);
    setUnsavedChangesDialogMessage(
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour continuer ?'
    );
  }, []);
  const runWithUnsavedChangesGuard = useCallback(
    (
      onConfirm: () => void,
      message = 'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour continuer ?'
    ) => {
      if (!hasUnsavedBackOfficeChanges) {
        onConfirm();
        return;
      }

      pendingUnsavedChangesActionRef.current = () => {
        discardUnsavedBackOfficeChanges();
        onConfirm();
      };
      setUnsavedChangesDialogMessage(message);
      setIsUnsavedChangesDialogOpen(true);
    },
    [discardUnsavedBackOfficeChanges, hasUnsavedBackOfficeChanges]
  );
  const confirmUnsavedChangesDialog = useCallback(() => {
    const pendingAction = pendingUnsavedChangesActionRef.current;
    closeUnsavedChangesDialog();
    pendingAction?.();
  }, [closeUnsavedChangesDialog]);
  const resolveDefaultAdminViewForSection = useCallback(
    (targetSection: AdminSection): AdminView | null => {
      const pickAllowedView = (views: AdminPermissionView[]) =>
        views.find((view) => canAccessAdminView(view)) ?? null;

      switch (targetSection) {
        case 'dashboard':
          return pickAllowedView([
            'registrations',
            'registration_sessions',
            'registration_journal',
            'registration_checkins',
            'registration_journey',
            'registration_cnt',
          ]) as AdminView | null;
        case 'content':
          return pickAllowedView(['media']) as AdminView | null;
        case 'formations':
          return pickAllowedView(['browse', 'create']) as AdminView | null;
        case 'inscriptions':
          return canAccessRegistrationsLandingView
            ? 'registration_pending'
            : (pickAllowedView(['registration_sessions']) as AdminView | null);
        case 'presences':
          return pickAllowedView([
            'registration_checkins',
            'registration_journey',
            'registration_cnt',
            'registration_journal',
          ]) as AdminView | null;
        case 'documents':
          return pickAllowedView(['documents']) as AdminView | null;
        case 'users':
          return pickAllowedView(['directory', 'accounts']) as AdminView | null;
        case 'qualiopi':
          return pickAllowedView(['qualiopi']) as AdminView | null;
        case 'settings':
          return null;
        default:
          return null;
      }
    },
    [canAccessAdminView, canAccessRegistrationsLandingView]
  );
  const setAdminView = useCallback<Dispatch<SetStateAction<AdminView>>>(
    (value) => {
      const nextView = typeof value === 'function' ? value(adminView) : value;

      if (nextView === adminView) {
        return;
      }

      runWithUnsavedChangesGuard(() => {
        setAdminViewState(nextView);
        const nextPath = withAdminView(`${location.pathname}${location.search}${location.hash}`, nextView);
        if (`${location.pathname}${location.search}${location.hash}` !== nextPath) {
          navigate(nextPath);
        }
      });
    },
    [adminView, location.hash, location.pathname, location.search, navigate, runWithUnsavedChangesGuard]
  );
  const navigateWithinAdmin = useCallback(
    ({
      to,
      section: targetSection,
      view,
    }: {
      to: string;
      section: AdminSection | 'formateur';
      view?: AdminView | null;
    }) => {
      const nextView =
        targetSection !== 'formateur' ? view ?? resolveDefaultAdminViewForSection(targetSection) : null;
      const isSameSection = targetSection !== 'formateur' && targetSection === currentAdminSection;

      const targetPath = withAdminView(to, nextView);

      if (isSameSection && nextView === adminView && `${location.pathname}${location.search}${location.hash}` === targetPath) {
        return;
      }

      runWithUnsavedChangesGuard(() => {
        if (nextView) {
          setAdminViewState(nextView);
        }

        if (`${location.pathname}${location.search}${location.hash}` !== targetPath) {
          navigate(targetPath);
        }
      });
    },
    [
      adminView,
      currentAdminSection,
      location.hash,
      location.pathname,
      location.search,
      navigate,
      resolveDefaultAdminViewForSection,
      runWithUnsavedChangesGuard,
    ]
  );
  const handleAdminNavItemSelect = useCallback(
    (item: { section: string; to: string }) => {
      navigateWithinAdmin({
        to: item.to,
        section: item.section as AdminSection | 'formateur',
      });
    },
    [navigateWithinAdmin]
  );
  const handleAdminLogout = () => {
    runWithUnsavedChangesGuard(
      () => {
        onAdminSessionChange(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner avant de vous déconnecter ?'
    );
  };
  const handleAdminReset = () => {
    runWithUnsavedChangesGuard(
      () => {
        if (window.confirm('Reinitialiser les donnees de demonstration ?')) {
          onReset();
          setFeedback({ tone: 'success', message: 'Donnees de demonstration reinitialisees.' });
        }
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner avant de réinitialiser la démonstration ?'
    );
  };

  useEffect(() => {
    if (!hasUnsavedBackOfficeChanges || typeof window === 'undefined') {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedBackOfficeChanges]);

  useEffect(() => {
    if (!isUnsavedChangesDialogOpen || typeof window === 'undefined') {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeUnsavedChangesDialog();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [closeUnsavedChangesDialog, isUnsavedChangesDialogOpen]);

  useEffect(() => {
    if (!adminSession) {
      return;
    }

    if (!canAccessAdminSection(currentAdminSection)) {
      const fallbackSection = visibleAdminNavItems[0];
      if (fallbackSection) {
        navigate(fallbackSection.to, { replace: true });
      }
      return;
    }

    const resolveAllowedView = (views: AdminPermissionView[]) => views.filter((view) => canAccessAdminView(view));

    if (isContentSection) {
      const allowedViews = resolveAllowedView(['media']);
      if (allowedViews[0] && adminView !== allowedViews[0]) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isFormationsSection) {
      const allowedViews = resolveAllowedView(['browse', 'create']);
      if (allowedViews.length === 0) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }
      if (!allowedViews.includes(adminView as AdminPermissionView)) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isDashboardSection) {
      const allowedViews = resolveAllowedView([
        'registrations',
        'registration_sessions',
        'registration_journal',
        'registration_checkins',
        'registration_journey',
        'registration_cnt',
      ]);
      if (allowedViews.length === 0) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }
      if (!allowedViews.includes(adminView as AdminPermissionView)) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isRegistrationsSection) {
      const hasLandingAccess = canAccessRegistrationsLandingView;
      const hasSessionsAccess = canAccessRegistrationSessionsView;
      const isAllowedRegistrationView =
        ([
          'registrations',
          'registration_requests',
          'registration_pending',
          'registration_complaints',
          'registration_enrolled',
        ] as AdminView[]).includes(adminView) && hasLandingAccess ||
        (adminView === 'registration_sessions' && hasSessionsAccess);

      if (!hasLandingAccess && !hasSessionsAccess) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }

      if (!isAllowedRegistrationView) {
        setAdminViewState(hasLandingAccess ? 'registrations' : 'registration_sessions');
      }
      return;
    }

    if (isPresencesSection) {
      const allowedViews = resolveAllowedView([
        'registration_checkins',
        'registration_journey',
        'registration_cnt',
        'registration_journal',
      ]);
      if (allowedViews.length === 0) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }
      if (!allowedViews.includes(adminView as AdminPermissionView)) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isDocumentsSection) {
      const allowedViews = resolveAllowedView(['documents']);
      if (allowedViews.length === 0) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }
      if (!allowedViews.includes(adminView as AdminPermissionView)) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isUsersSection) {
      const allowedViews = resolveAllowedView(['directory', 'accounts']);
      if (allowedViews.length === 0) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }
      if (!allowedViews.includes(adminView as AdminPermissionView)) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isQualiopiSection) {
      const allowedViews = resolveAllowedView(['qualiopi']);
      if (allowedViews.length === 0) {
        navigate(visibleAdminNavItems[0]?.to ?? '/admin', { replace: true });
        return;
      }
      if (!allowedViews.includes(adminView as AdminPermissionView)) {
        setAdminViewState(allowedViews[0] as AdminView);
      }
      return;
    }

    if (isSettingsSection) {
      return;
    }
  }, [
    adminSession,
    adminView,
    isContentSection,
    isDashboardSection,
    isDocumentsSection,
    isFormationsSection,
    isPresencesSection,
    isQualiopiSection,
    isRegistrationsSection,
    isSettingsSection,
    isUsersSection,
    canAccessAdminView,
    canAccessAdminSection,
    canAccessRegistrationsLandingView,
    canAccessRegistrationSessionsView,
    currentAdminSection,
    navigate,
    visibleAdminNavItems,
  ]);

  const {
    checkInSessionRows,
    dashboardInsights,
    documentCategoryById,
    documentMap,
    documentTimelineEntries,
    documentUsage,
    duplicateRiskMap,
    editedDocument,
    existingPrograms,
    filteredPrograms,
    groupedDocuments,
    qualityActionSuggestions,
    annualSatisfactionSummaries,
    qualiopiAutoSuggestions,
    qualiopiCriterionById,
    qualiopiEvidenceStats,
    qualiopiIndicatorById,
    qualiopiProgramCoverageByProgramId,
    qualiopiScopeSummaries,
    recentActivityLogs,
    recentMailJobs,
    registrationSessionRows,
    registrationYearOptions,
    selectedCheckInSession,
    selectedCheckInSessionAttendanceSheetDocument,
    selectedCheckInSessionGeneratedDocumentMap,
    selectedCheckInSessionGeneratedSummary,
    selectedDocumentFamilyGroup,
    selectedDocumentSubcategoryGroup,
    selectedPlanningSession,
    selectedRegistrationSession,
    selectedRegistrationSessionCheckIns,
    selectedRegistrationSessionTimelineEntries,
    sortedRegisteredPeopleRows,
    upcomingSessions,
    validationQueue,
    visibleQualiopiAutoSuggestions,
    visibleQualityActionSuggestions,
  } = useAdminComputedData({
    activityLogs,
    mailJobs,
    programs,
    registrations,
    checkIns,
    checkInSessionStatuses,
    sessionGeneratedDocuments,
    templatesDraft,
    qualiopiDraftItems,
    documentDeliveryLogs,
    userAccounts,
    documentForm,
    programSearch,
    registrationSessionScope,
    registeredPeopleYear,
    registeredPeopleSort,
    selectedRegistrationSessionKey,
    selectedCheckInSessionKey,
    selectedPlanningSessionId,
    selectedDocumentFamily,
    selectedDocumentSubcategory,
    hiddenQualiopiSuggestionKeys,
    hiddenQualityActionKeys,
  });

  useEffect(() => {
    if (registeredPeopleYear === 'all') {
      return;
    }

    if (!registrationYearOptions.includes(registeredPeopleYear)) {
      setRegisteredPeopleYear('all');
    }
  }, [registeredPeopleYear, registrationYearOptions]);

  useEffect(() => {
    setHiddenQualiopiSuggestionKeys((current) =>
      current.filter((key) => qualiopiAutoSuggestions.some((suggestion) => suggestion.proposalKey === key))
    );
  }, [qualiopiAutoSuggestions]);

  useEffect(() => {
    setHiddenQualityActionKeys((current) =>
      current.filter((key) => qualityActionSuggestions.some((suggestion) => suggestion.proposalKey === key))
    );
  }, [qualityActionSuggestions]);

  const stats = {
    programs: programs.length,
    sessions: upcomingSessions.length,
    registrations: registrations.length,
    checkIns: checkIns.length,
  };

  const pendingManagerQueue = validationQueue.filter(
    (item) => item.registration.workflowStatus === 'pending_manager_approval'
  );
  const pendingHeadQueue = validationQueue.filter(
    (item) => item.registration.workflowStatus === 'pending_head_validation'
  );
  const journeyCustomDocuments = templatesDraft.documents.filter((document) =>
    JOURNEY_CUSTOM_DOCUMENT_SUBCATEGORIES.has(document.subcategory)
  );

  const {
    persistTemplates: persistTemplatesRaw,
    updateDocumentFamily,
    updateDocumentSubcategory,
    updateDocumentSourceKind,
    toggleDocumentUsageStage,
    toggleDocumentOutputAction,
    updateDocumentSourceFile,
    clearDocumentSourceFile,
    updateProgramHeroImage,
    updateTemplateAsset,
    clearTemplateAsset,
    updateSiteMediaAsset,
    clearSiteMediaAsset,
    updateSiteMediaCarouselImage,
    clearSiteMediaCarouselImage,
    updateSiteMediaExperienceImage,
    clearSiteMediaExperienceImage,
    updateSiteEventHeroImage,
    clearSiteEventHeroImage,
    updateSiteEventSupportingImage,
    clearSiteEventSupportingImage,
    updateSiteEventHistoryImage,
    clearSiteEventHistoryImage,
  } = useAdminTemplateActions({
    onTemplatesSave,
    setTemplatesDraft,
    setDocumentForm,
    setProgramForm,
    setFeedback,
  });
  const persistTemplates = useCallback(
    async (nextTemplates: AdminTemplates, message: string, tone: FeedbackState['tone'] = 'success') => {
      const didPersist = await persistTemplatesRaw(nextTemplates, message, tone);

      if (didPersist) {
        setTemplatesBaseline(deepCloneSerializable(nextTemplates));
      }

      return didPersist;
    },
    [persistTemplatesRaw]
  );

  const updateCheckInNonTechnicalCompetency = (competencyId: string, label: string) => {
    setTemplatesDraft((current) => ({
      ...current,
      checkInNonTechnicalCompetencies: current.checkInNonTechnicalCompetencies.map((item) =>
        item.id === competencyId ? { ...item, label } : item
      ),
    }));
  };

  const addCheckInNonTechnicalCompetency = () => {
    setTemplatesDraft((current) => ({
      ...current,
      checkInNonTechnicalCompetencies: [
        ...current.checkInNonTechnicalCompetencies,
        {
          id: `competency-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          label: '',
        },
      ],
    }));
  };

  const removeCheckInNonTechnicalCompetency = (competencyId: string) => {
    setTemplatesDraft((current) => ({
      ...current,
      checkInNonTechnicalCompetencies: current.checkInNonTechnicalCompetencies.filter(
        (item) => item.id !== competencyId
      ),
    }));
  };

  const saveCheckInNonTechnicalCompetencies = async () => {
    const seenIds = new Set<string>();
    const nextCompetencies: CheckInNonTechnicalCompetency[] = templatesDraft.checkInNonTechnicalCompetencies
      .map((item, index) => {
        const label = item.label.trim();
        if (!label) {
          return null;
        }

        let id = item.id.trim() || slugify(label) || `competency-${index + 1}`;
        while (seenIds.has(id)) {
          id = `${id}-${index + 1}`;
        }
        seenIds.add(id);

        return { id, label };
      })
      .filter((item): item is CheckInNonTechnicalCompetency => item !== null);

    const nextTemplates = {
      ...templatesDraft,
      checkInNonTechnicalCompetencies: nextCompetencies,
    };

    setTemplatesDraft(nextTemplates);
    await persistTemplates(nextTemplates, 'Compétences non techniques du parcours enregistrées.');
  };

  const {
    addQualiopiDraftItem,
    addQualiopiDraftItemFromTemplate,
    addMissingQualiopiDraftItemsFromTemplates,
    updateQualiopiDraftItem,
    removeQualiopiDraftItem,
    persistQualiopiDraftItems: persistQualiopiDraftItemsRaw,
    validateQualiopiSuggestion,
    validateAllQualiopiSuggestions,
    validateQualityActionSuggestion,
    validateAllQualityActionSuggestions,
    exportQualiopiSuggestionDraft,
    openQualiopiSuggestionAuditPreview,
    openQualiopiSuggestionAuditPack,
    exportQualityActionDraft,
    openQualityActionAuditPreview,
    openQualityActionAuditPack,
  } = useAdminQualiopiActions({
    existingPrograms,
    qualiopiDraftItems,
    setQualiopiDraftItems,
    visibleQualiopiAutoSuggestions,
    visibleQualityActionSuggestions,
    setHiddenQualiopiSuggestionKeys,
    setPendingQualiopiSuggestionKeys,
    setHiddenQualityActionKeys,
    setPendingQualityActionKeys,
    qualiopiIndicatorById,
    qualiopiCriterionById,
    onQualiopiEvidenceSave,
    setFeedback,
  });
  const persistQualiopiDraftItems = useCallback(async () => {
    const didPersist = await persistQualiopiDraftItemsRaw();

    if (didPersist) {
      setQualiopiDraftBaseline(deepCloneSerializable(qualiopiDraftItems));
    }
  }, [persistQualiopiDraftItemsRaw, qualiopiDraftItems]);

  const {
    handleLogin,
    handleOwnPasswordChange,
    handleSecretaryPasswordChange,
  } = useAdminAuthActions({
    adminSession,
    username,
    password,
    currentAdminPassword,
    nextOwnPassword,
    confirmOwnPassword,
    secretaryAdminPassword,
    nextSecretaryPassword,
    confirmSecretaryPassword,
    setLoginError,
    setPassword,
    setOwnPasswordPending,
    setSecretaryPasswordPending,
    setCurrentAdminPassword,
    setNextOwnPassword,
    setConfirmOwnPassword,
    setIsOwnPasswordEditorOpen,
    setSecretaryAdminPassword,
    setNextSecretaryPassword,
    setConfirmSecretaryPassword,
    setIsSecretaryPasswordEditorOpen,
    setFeedback,
    onAdminLogin,
    onAdminPasswordChange,
  });

  const handleAdminPasswordResetRequestSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthPending(true);
    const result = await onAdminPasswordResetRequest(resetEmail);
    setAuthPending(false);

    if (!result.ok) {
      setLoginError(result.message);
      return;
    }

    setLoginError('');
    setAdminAuthMode('reset');
    if (result.token) {
      setResetToken(result.token);
    }
    setFeedback({
      tone: 'success',
      message: result.token
        ? `${result.message} Code de démonstration : ${result.token}`
        : result.message,
    });
  };

  const handleAdminPasswordResetSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (resetPassword !== confirmResetPassword) {
      setLoginError('La confirmation du nouveau mot de passe ne correspond pas.');
      return;
    }

    setAuthPending(true);
    const result = await onAdminPasswordReset(resetToken, resetPassword);
    setAuthPending(false);

    if (!result.ok) {
      setLoginError(result.message);
      return;
    }

    setLoginError('');
    setResetPassword('');
    setConfirmResetPassword('');
    setPassword('');
    setAdminAuthMode('login');
    setFeedback({ tone: 'success', message: result.message });
    navigate('/admin', { replace: true });
  };

  const {
    exportRegistrations,
    exportRegisteredPeopleDirectory,
    exportSessionRegistrations,
    exportProgramRegistrations,
    confirmSessionRegistrations,
    handleCheckInParticipantCheckOut,
    handleCheckInSessionStatus,
    handleSessionDocumentGeneration,
    handleSessionDocumentArchive,
    handleSessionDocumentArchivePurge,
    handleSessionDocumentZipDownload,
    handleCheckInDocumentGeneration,
    handleRegisteredPeopleCheckInDelete,
    markDocumentDeliveryStatus,
    queueDocumentDeliveryMail,
  } = useAdminOperationalActions({
    adminSession,
    programs,
    registrations,
    sortedRegisteredPeopleRows,
    registeredPeopleYear,
    selectedCheckInSession,
    templatesDraft,
    onRegistrationConfirm,
    onCheckInDelete,
    onCheckInCheckOut,
    onCheckInDocumentGeneration,
    onCheckInSessionCompletion,
    onSessionDocumentGeneration,
    onSessionDocumentArchive,
    onSessionDocumentArchivePurge,
    onSessionDocumentZipDownload,
    onDocumentDeliveryLogUpdate,
    onQueueServerMail,
    setFeedback,
  });

  const toggleRegisteredPeopleSort = (key: RegisteredPeopleSortKey) => {
    setRegisteredPeopleSort((current) =>
      current.key === key
        ? {
            key,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
          }
        : {
            key,
            direction: 'asc',
          }
    );
  };

  useEffect(() => {
    if (upcomingSessions.length === 0) {
      setSelectedPlanningSessionId('');
      return;
    }

    const hasSelectedSession = upcomingSessions.some(
      ({ program, session }) => createPlanningSessionKey(program.id, session.id) === selectedPlanningSessionId
    );

    if (!selectedPlanningSessionId || !hasSelectedSession) {
      const firstSession = upcomingSessions[0];
      setSelectedPlanningSessionId(createPlanningSessionKey(firstSession.program.id, firstSession.session.id));
    }
  }, [selectedPlanningSessionId, upcomingSessions]);

  useEffect(() => {
    if (registrationSessionRows.length === 0) {
      setSelectedRegistrationSessionKey('');
      return;
    }

    if (!registrationSessionRows.some((row) => row.key === selectedRegistrationSessionKey)) {
      setSelectedRegistrationSessionKey('');
    }
  }, [registrationSessionRows, selectedRegistrationSessionKey]);

  useEffect(() => {
    if (checkInSessionRows.length === 0) {
      setSelectedCheckInSessionKey('');
      return;
    }

    if (!selectedCheckInSessionKey || !checkInSessionRows.some((row) => row.key === selectedCheckInSessionKey)) {
      const preferredRow = checkInSessionRows.find((row) => row.checkIns.length > 0) ?? checkInSessionRows[0];
      setSelectedCheckInSessionKey(preferredRow.key);
    }
  }, [checkInSessionRows, selectedCheckInSessionKey]);

  const collectRecipientInfo = (sessionRegistrations: RegistrationRecord[]) => {
    const requesterEmails = new Set<string>();
    const participantEmails = new Set<string>();

    sessionRegistrations.forEach((registration) => {
      const requesterEmail = registration.requesterEmail.trim();
      if (requesterEmail) {
        requesterEmails.add(requesterEmail);
      }

      getActiveRegistrationParticipants(registration)
        .map((participant) => participant.email.trim())
        .filter(Boolean)
        .forEach((email) => participantEmails.add(email));
    });

    requesterEmails.forEach((email) => participantEmails.delete(email));

    return {
      requesterEmails: Array.from(requesterEmails),
      participantEmails: Array.from(participantEmails),
      allEmails: [...requesterEmails, ...participantEmails],
    };
  };

  const inferStageForDocument = (document: DocumentTemplate): DocumentLifecycleStage => {
    if (
      document.systemKind === 'attendance_certificate' ||
      document.systemKind === 'attendance_sheet' ||
      document.category === 'image_rights' ||
      document.subcategory === 'day_of_candidate_forms' ||
      document.subcategory === 'additional_pedagogical_support' ||
      document.subcategory === 'additional_administrative_support' ||
      document.questionnaireStage === 'post_test' ||
      document.questionnaireStage === 'satisfaction'
    ) {
      return 'day_of_training';
    }

    if (document.category === 'remote_evaluation' || document.questionnaireStage === 'follow_up') {
      return 'after_training';
    }

    return 'before_training';
  };

  const createAssignmentForDocument = (
    documentId: string,
    stage?: DocumentLifecycleStage
  ): ProgramDocumentAssignment | null => {
    const document = documentMap.get(documentId);
    if (!document) {
      return null;
    }

    const resolvedStage = stage ?? inferStageForDocument(document);
    const isDayOfSystem = document.systemKind === 'attendance_certificate' || document.systemKind === 'attendance_sheet';
    const isImageRights = document.category === 'image_rights';
    const canGeneratePdf =
      document.outputActions?.includes('generate_pdf') ||
      document.sourceFile?.kind === 'fillable_pdf' ||
      Boolean(document.sourceFile?.mergeFields?.length);
    const displayOnTabletByDefault =
      document.subcategory === 'additional_pedagogical_support' ||
      document.subcategory === 'additional_administrative_support' ||
      document.questionnaireStage === 'pre_test' ||
      document.questionnaireStage === 'post_test' ||
      document.questionnaireStage === 'satisfaction' ||
      document.sourceFile?.kind === 'tablet_candidate_pdf';

    return {
      documentId,
      stage: resolvedStage,
      deliveryTimings: [],
      generatePdf: Boolean(isDayOfSystem || isImageRights || canGeneratePdf),
      sendByEmail: document.systemKind === 'attendance_certificate' || Boolean(document.outputActions?.includes('send_email')),
      displayOnTablet: displayOnTabletByDefault,
      tabletStepOrder: undefined,
    };
  };

  const updateProgramForm = <Key extends keyof ProgramFormState>(
    key: Key,
    value: ProgramFormState[Key]
  ) => {
    setProgramForm((current) => ({ ...current, [key]: value }));
  };

  const updateSessionForm = <Key extends keyof SessionFormState>(
    sessionId: string,
    key: Key,
    value: SessionFormState[Key]
  ) => {
    setProgramForm((current) => ({
      ...current,
      sessions: current.sessions.map((session) =>
        session.id === sessionId ? { ...session, [key]: value } : session
      ),
    }));
  };

  const addSessionForm = () => {
    const nextSession = createInitialSessionForm();
    setProgramForm((current) => ({
      ...current,
      sessions: [...current.sessions, nextSession],
    }));
  };

  const removeSessionForm = (sessionId: string) => {
    setProgramForm((current) => {
      if (current.sessions.length === 1) {
        return current;
      }

      return {
        ...current,
        sessions: current.sessions.filter((session) => session.id !== sessionId),
      };
    });
  };

  const toggleSubcategory = (subcategory: TrainingSubcategory) => {
    setProgramForm((current) => {
      const nextSubcategories = current.subcategories.includes(subcategory)
        ? current.subcategories.filter((item) => item !== subcategory)
        : [...current.subcategories, subcategory];

      return {
        ...current,
        subcategories: TRAINING_SUBCATEGORY_OPTIONS.map((option) => option.value).filter((value) =>
          nextSubcategories.includes(value)
        ),
      };
    });
  };

  const updateProgramDocumentSelection = (stage: DocumentLifecycleStage, documentId: string) => {
    setProgramDocumentSelections((current) => ({
      ...current,
      [stage]: documentId,
    }));
  };

  const addProgramDocument = (stage: DocumentLifecycleStage) => {
    const documentId = programDocumentSelections[stage];
    if (!documentId) {
      return;
    }

    const nextAssignment = createAssignmentForDocument(documentId, stage);
    if (!nextAssignment) {
      pushFeedback({
        tone: 'error',
        message: "Le document sélectionné n'a pas pu être rattaché à la fiche.",
      });
      return;
    }

    const document = documentMap.get(documentId);

    setProgramForm((current) => ({
      ...current,
      documentAssignments: current.documentAssignments.some(
        (assignment) => assignment.stage === stage && assignment.documentId === documentId
      )
        ? current.documentAssignments
        : [...current.documentAssignments, nextAssignment],
    }));
    setProgramDocumentSelections((current) => ({
      ...current,
      [stage]: '',
    }));
    const successFeedback = {
      tone: 'success',
      message: `${document?.title ?? 'Document'} ajouté à la fiche dans « ${DOCUMENT_STAGE_LABELS[stage]} ».`,
    } satisfies FeedbackState;
    setFeedback(successFeedback);
  };

  const removeProgramDocument = (stage: DocumentLifecycleStage, documentId: string) => {
    const document = documentMap.get(documentId);
    setProgramForm((current) => {
      return {
        ...current,
        documentAssignments: current.documentAssignments.filter(
          (assignment) => !(assignment.stage === stage && assignment.documentId === documentId)
        ),
      };
    });
    const successFeedback = {
      tone: 'success',
      message: `${document?.title ?? 'Document'} retiré de « ${DOCUMENT_STAGE_LABELS[stage]} ».`,
    } satisfies FeedbackState;
    setFeedback(successFeedback);
  };

  const updateProgramDocumentAssignment = (
    stage: DocumentLifecycleStage,
    documentId: string,
    updater: (assignment: ProgramDocumentAssignment) => ProgramDocumentAssignment
  ) => {
    setProgramForm((current) => ({
      ...current,
      documentAssignments: current.documentAssignments.map((assignment) =>
        assignment.stage === stage && assignment.documentId === documentId ? updater(assignment) : assignment
      ),
    }));
  };

  const selectJourneyProgram = (programId: string) => {
    const program = programs.find((item) => item.id === programId);
    if (!program) {
      return;
    }

    if (programForm.id === program.id) {
      return;
    }

    runWithUnsavedChangesGuard(
      () => {
        loadProgramIntoForm(program);
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour charger un autre parcours ?'
    );
  };

  const moveProgramJourneyStep = (stepId: string, direction: 'up' | 'down') => {
    setProgramForm((current) => {
      const currentIndex = current.checkInJourneySteps.findIndex((step) => step.id === stepId);
      if (currentIndex < 0) {
        return current;
      }

      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= current.checkInJourneySteps.length) {
        return current;
      }

      const nextSteps = [...current.checkInJourneySteps];
      const [movedStep] = nextSteps.splice(currentIndex, 1);
      nextSteps.splice(targetIndex, 0, movedStep);

      return {
        ...current,
        checkInJourneySteps: nextSteps,
      };
    });
  };

  const removeProgramJourneyStep = (stepId: string) => {
    setProgramForm((current) => {
      const step = current.checkInJourneySteps.find((item) => item.id === stepId);
      if (!step) {
        return current;
      }

      const nextAssignments =
        step.kind === 'custom' && step.documentId
          ? current.documentAssignments.map((assignment) =>
              assignment.stage === 'day_of_training' && assignment.documentId === step.documentId
                ? {
                    ...assignment,
                    displayOnTablet: false,
                    tabletStepOrder: undefined,
                  }
                : assignment
            )
          : current.documentAssignments;

      return {
        ...current,
        checkInJourneySteps: current.checkInJourneySteps.filter((item) => item.id !== stepId),
        documentAssignments: nextAssignments,
      };
    });
  };

  const addProgramJourneyFixedStep = (fixedStep: CheckInJourneyFixedStep, rank: number) => {
    setProgramForm((current) => {
      if (current.checkInJourneySteps.some((step) => step.kind === 'fixed' && step.fixedStep === fixedStep)) {
        return current;
      }

      const boundedRank = Math.max(1, Math.min(rank, current.checkInJourneySteps.length + 1));
      const nextSteps = [...current.checkInJourneySteps];
      nextSteps.splice(boundedRank - 1, 0, {
        id: `fixed-${fixedStep}`,
        kind: 'fixed',
        fixedStep,
      });

      return {
        ...current,
        checkInJourneySteps: nextSteps,
      };
    });
  };

  const addProgramJourneyCustomStep = (documentId: string, rank: number, adminFunction: string) => {
    const document = documentMap.get(documentId);
    if (!document) {
      pushFeedback({
        tone: 'error',
        message: "Le document sélectionné n'a pas été retrouvé dans la base documentaire.",
      });
      return;
    }

    if (!JOURNEY_CUSTOM_DOCUMENT_SUBCATEGORIES.has(document.subcategory)) {
      pushFeedback({
        tone: 'error',
        message: isSoireesSite
          ? 'Choisissez un document pédagogique ou administratif prévu dans le parcours participant de la conférence.'
          : 'Choisissez un document de parcours pédagogique ou administratif prévu pour le Jour J.',
      });
      return;
    }

    const nextAssignment = createAssignmentForDocument(documentId, 'day_of_training');
    if (!nextAssignment) {
      pushFeedback({
        tone: 'error',
        message: isSoireesSite
          ? "Le document n'a pas pu être rattaché au parcours participant."
          : "Le document n'a pas pu être rattaché au parcours Jour J.",
      });
      return;
    }

    const trimmedFunction = adminFunction.trim();
    setProgramForm((current) => {
      if (current.checkInJourneySteps.some((step) => step.kind === 'custom' && step.documentId === documentId)) {
        return current;
      }

      const boundedRank = Math.max(1, Math.min(rank, current.checkInJourneySteps.length + 1));
      const nextSteps = [...current.checkInJourneySteps];
      nextSteps.splice(boundedRank - 1, 0, {
        id: `custom-${documentId}-${Date.now()}`,
        kind: 'custom',
        documentId,
        adminFunction: trimmedFunction || undefined,
      });

      const nextAssignments: ProgramDocumentAssignment[] = current.documentAssignments.some(
        (assignment) => assignment.stage === 'day_of_training' && assignment.documentId === documentId
      )
        ? current.documentAssignments.map((assignment) =>
            assignment.stage === 'day_of_training' && assignment.documentId === documentId
              ? {
                  ...assignment,
                  displayOnTablet: true,
                }
              : assignment
          )
        : [
            ...current.documentAssignments,
            {
              ...nextAssignment,
              stage: 'day_of_training',
              displayOnTablet: true,
            },
          ];

      return {
        ...current,
        checkInJourneySteps: nextSteps,
        documentAssignments: nextAssignments,
      };
    });

      setFeedback({
      tone: 'success',
      message: `${document.title} ajouté au parcours ${isSoireesSite ? 'participant' : 'du Jour J'}.`,
    });
  };

  const updateProgramJourneyCustomFunction = (stepId: string, adminFunction: string) => {
    setProgramForm((current) => ({
      ...current,
      checkInJourneySteps: current.checkInJourneySteps.map((step) =>
        step.id === stepId ? { ...step, adminFunction } : step
      ),
    }));
  };

  const toggleProgramDocumentAction = (
    stage: DocumentLifecycleStage,
    documentId: string,
    action: 'generatePdf' | 'sendByEmail' | 'displayOnTablet'
  ) => {
    updateProgramDocumentAssignment(stage, documentId, (assignment) => {
      const nextValue = !assignment[action];
      return {
        ...assignment,
        [action]: nextValue,
        tabletStepOrder: action === 'displayOnTablet' && !nextValue ? undefined : assignment.tabletStepOrder,
        deliveryTimings:
          action === 'sendByEmail' && !nextValue
            ? []
            : filterDeliveryTimingsForStage(assignment.stage, assignment.deliveryTimings),
      };
    });
  };

  const toggleDeliveryTiming = (stage: DocumentLifecycleStage, documentId: string, timing: DocumentDeliveryTiming) => {
    updateProgramDocumentAssignment(stage, documentId, (assignment) => {
      if (!assignment.sendByEmail || assignment.stage === 'day_of_training') {
        return {
          ...assignment,
          deliveryTimings: [],
        };
      }

      const nextTimings = assignment.deliveryTimings.includes(timing)
        ? assignment.deliveryTimings.filter((item) => item !== timing)
        : [...assignment.deliveryTimings, timing];

      return {
        ...assignment,
        deliveryTimings: filterDeliveryTimingsForStage(assignment.stage, nextTimings),
      };
    });
  };

  const openMergedPdf = (title: string, pagesHtml: string) => {
    const opened = openPrintPreview(title, pagesHtml);
    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Impossible d'ouvrir la fenetre d'impression. Autorise les pop-ups pour generer le PDF.",
      });
    }
  };

  const openAttendancePdf = async (
    program: TrainingProgram,
    session: TrainingSession,
    sessionCheckIns: CheckInRecord[]
  ) => {
    const trainerAttendances = await fetchCheckInTrainerAttendance(session.id);
    const sessionRegistrations = registrations.filter(
      (registration) =>
        registration.sessionId === session.id && registration.cancellationStatus !== 'approved'
    );
    openMergedPdf(
      `Feuille d'emargement - ${program.title} - ${session.date}`,
      buildAttendanceSheetPdf(
        templatesDraft.attendanceSheetTemplate,
        program,
        session,
        sessionCheckIns,
        sessionRegistrations,
        trainerAttendances,
        templatesDraft
      )
    );
  };

  const openAttendanceCertificatesPdf = (
    program: TrainingProgram,
    session: TrainingSession,
    sessionCheckIns: CheckInRecord[]
  ) => {
    openMergedPdf(
      `Attestations - ${program.title} - ${session.date}`,
      buildDocumentPdfPages(
        templatesDraft.attendanceCertificate,
        program,
        session,
        sessionCheckIns,
        templatesDraft,
        'certificate'
      )
    );
  };

  const openImageRightsPdf = (
    document: DocumentTemplate,
    program: TrainingProgram,
    session: TrainingSession,
    sessionCheckIns: CheckInRecord[]
  ) => {
    openMergedPdf(
      `${document.title} - ${program.title} - ${session.date}`,
      buildDocumentPdfPages(
        document.content,
        program,
        session,
        sessionCheckIns,
        templatesDraft,
        'image_rights'
      )
    );
  };

  const openProgramDocumentPdf = (document: DocumentTemplate, program: TrainingProgram, session: TrainingSession) => {
    const sessionCheckIns = checkIns.filter(
      (record) => record.programId === program.id && record.sessionId === session.id
    );

    if (document.systemKind === 'attendance_sheet') {
      void openAttendancePdf(program, session, sessionCheckIns);
      return;
    }

    if (document.systemKind === 'attendance_certificate') {
      openAttendanceCertificatesPdf(program, session, sessionCheckIns);
      return;
    }

    if (document.category === 'image_rights') {
      openImageRightsPdf(document, program, session, sessionCheckIns);
      return;
    }

    openMergedPdf(
      `${document.title} - ${program.title} - ${session.date}`,
      buildGenericDocumentPdf(document, program, session, templatesDraft)
    );
  };

  const loadProgramIntoForm = useCallback((program: TrainingProgram) => {
    const nextForm = sanitizeProgramFormState(buildProgramForm(program), documentCategoryById);
    const journeySteps = getProgramCheckInJourneySteps(program, templatesDraft);
    const hydratedForm = {
      ...nextForm,
      checkInJourneySteps: journeySteps.map((step) => ({ ...step })),
    };
    setProgramForm(hydratedForm);
    setProgramFormBaseline(deepCloneSerializable(hydratedForm));
    setProgramDocumentSelections(EMPTY_PROGRAM_DOCUMENT_SELECTIONS);
  }, [documentCategoryById, templatesDraft]);

  useEffect(() => {
    if (!adminSession || !showRegistrationJourneyView || programForm.id || programs.length === 0) {
      return;
    }

    loadProgramIntoForm(programs[0]);
  }, [adminSession, loadProgramIntoForm, programForm.id, programs, showRegistrationJourneyView]);

  const beginEditProgram = (program: TrainingProgram) => {
    runWithUnsavedChangesGuard(
      () => {
        loadProgramIntoForm(program);
        setAdminViewState('create');
        navigate(withAdminView('/admin/formations', 'create'));
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour ouvrir une autre fiche ?'
    );
  };

  const selectProgramQuestionnaireWorkspace = (program: TrainingProgram) => {
    runWithUnsavedChangesGuard(
      () => {
        loadProgramIntoForm(program);
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour ouvrir les questionnaires d’une autre fiche ?'
    );
  };

  const resetProgramEditorState = useCallback(() => {
    const nextForm = createInitialProgramForm();
    setProgramForm(nextForm);
    setProgramFormBaseline(deepCloneSerializable(nextForm));
    setProgramDocumentSelections(EMPTY_PROGRAM_DOCUMENT_SELECTIONS);
    setFlyerCreationContext(null);
    setFeedback(null);
    setAdminViewState('browse');
    navigate(withAdminView('/admin/formations', 'browse'));
  }, [navigate, setFeedback]);

  const resetProgramEditor = () => {
    runWithUnsavedChangesGuard(
      () => {
        resetProgramEditorState();
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous revenir à la liste sans les enregistrer ?'
    );
  };

  const beginEditDocument = (document: DocumentTemplate) => {
    runWithUnsavedChangesGuard(
      () => {
        setSelectedDocumentFamily(document.family);
        setSelectedDocumentSubcategory(document.subcategory);
        const nextForm = buildDocumentForm(document);
        setDocumentForm(nextForm);
        setDocumentFormBaseline(deepCloneSerializable(nextForm));
        setAdminViewState('documents');
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour ouvrir un autre document ?'
    );
  };

  const resetDocumentEditorState = useCallback(() => {
    if (selectedDocumentFamily && selectedDocumentSubcategory) {
      const nextForm = {
        ...createInitialDocumentForm(),
        family: selectedDocumentFamily,
        subcategory: selectedDocumentSubcategory,
        questionnaireStage: getDefaultQuestionnaireStage(selectedDocumentSubcategory),
        usageStages: getDefaultUsageStagesForSubcategory(selectedDocumentSubcategory),
      };
      setDocumentForm(nextForm);
      setDocumentFormBaseline(deepCloneSerializable(nextForm));
      return;
    }

    const nextForm = createInitialDocumentForm();
    setDocumentForm(nextForm);
    setDocumentFormBaseline(deepCloneSerializable(nextForm));
  }, [selectedDocumentFamily, selectedDocumentSubcategory]);

  const resetDocumentEditor = () => {
    runWithUnsavedChangesGuard(
      () => {
        resetDocumentEditorState();
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous abandonner cette édition de document ?'
    );
  };

  const selectDocumentFamily = (family: DocumentFamily) => {
    runWithUnsavedChangesGuard(
      () => {
        setSelectedDocumentFamily(family);
        setSelectedDocumentSubcategory('');
        const nextForm = {
          ...createInitialDocumentForm(),
          family,
          subcategory: getDefaultDocumentSubcategory(family),
          usageStages: getDefaultUsageStagesForSubcategory(getDefaultDocumentSubcategory(family)),
        };
        setDocumentForm(nextForm);
        setDocumentFormBaseline(deepCloneSerializable(nextForm));
        setIsDocumentImportPickerOpen(false);
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour changer de famille documentaire ?'
    );
  };

  const selectDocumentSubcategory = (subcategory: DocumentSubcategory) => {
    if (!selectedDocumentFamily) {
      return;
    }

    runWithUnsavedChangesGuard(
      () => {
        setSelectedDocumentSubcategory(subcategory);
        const nextForm = {
          ...createInitialDocumentForm(),
          family: selectedDocumentFamily,
          subcategory,
          questionnaireStage: getDefaultQuestionnaireStage(subcategory),
          usageStages: getDefaultUsageStagesForSubcategory(subcategory),
        };
        setDocumentForm(nextForm);
        setDocumentFormBaseline(deepCloneSerializable(nextForm));
        setIsDocumentImportPickerOpen(false);
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour changer de sous-catégorie ?'
    );
  };

  const openDocumentImportPicker = () => {
    runWithUnsavedChangesGuard(
      () => {
        setSelectedDocumentFamily('');
        setSelectedDocumentSubcategory('');
        const nextForm = createInitialDocumentForm();
        setDocumentForm(nextForm);
        setDocumentFormBaseline(deepCloneSerializable(nextForm));
        setIsDocumentImportPickerOpen(true);
        setAdminViewState('documents');
        setFeedback(null);
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour démarrer un nouveau document ?'
    );
  };

  const openStandaloneConferenceFlyerCreator = useCallback(() => {
    if (!isSoireesSite) {
      return;
    }

    runWithUnsavedChangesGuard(
      () => {
        const nextForm = {
          ...createInitialDocumentForm(),
          family: 'administrative' as const,
          subcategory: 'flyer' as const,
          description: 'Flyer de communication pour une conférence scientifique.',
          usageStages: ['before_training' as const],
        };

        setSelectedDocumentFamily('administrative');
        setSelectedDocumentSubcategory('flyer');
        setDocumentForm(nextForm);
        setDocumentFormBaseline(deepCloneSerializable(nextForm));
        setIsDocumentImportPickerOpen(false);
        setFlyerCreationContext(null);
        setAdminViewState('documents');
        if (location.pathname !== '/admin/documents') {
          navigate('/admin/documents');
        }
        setFeedback({
          tone: 'success',
          message: 'Canevas flyer prêt. Vous pouvez maintenant saisir le contenu de la conférence et importer son visuel.',
        });
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour créer un nouveau flyer ?'
    );
  }, [isSoireesSite, location.pathname, navigate, runWithUnsavedChangesGuard, setFeedback]);

  const openConferenceFlyerCreator = useCallback(() => {
    if (!isSoireesSite) {
      return;
    }

    const trimmedTitle = programForm.title.trim();
    const baseTitle = trimmedTitle.length > 0 ? trimmedTitle : 'Nouvelle conférence';
    const nextForm = {
      ...createInitialDocumentForm(),
      title: trimmedTitle ? `${trimmedTitle} - Flyer` : '',
      family: 'administrative' as const,
      subcategory: 'flyer' as const,
      description: trimmedTitle
        ? `Flyer de communication pour la conférence « ${trimmedTitle} ».`
        : 'Flyer de communication pour une conférence scientifique.',
      flyerHeadline: trimmedTitle,
      flyerSpeakers: programForm.trainers.trim(),
      flyerBody: programForm.shortDescription.trim(),
      flyerDateLabel:
        programForm.sessions[0]?.date && programForm.sessions[0]?.startTime
          ? `${formatDateLabel(programForm.sessions[0].date)} · ${programForm.sessions[0].startTime}`
          : '',
      flyerLocation: [programForm.sessions[0]?.site, programForm.sessions[0]?.room].filter(Boolean).join(' · '),
      flyerTopics: programForm.objectives.trim(),
      linkedFlyerProgramId: programForm.id ?? '',
      usageStages: ['before_training' as const],
    };

    setSelectedDocumentFamily('administrative');
    setSelectedDocumentSubcategory('flyer');
    setDocumentForm(nextForm);
    setDocumentFormBaseline(deepCloneSerializable(nextForm));
    setIsDocumentImportPickerOpen(false);
    setFlyerCreationContext({
      programId: programForm.id,
      programTitle: baseTitle,
    });
    setAdminViewState('documents');
    if (location.pathname !== '/admin/documents') {
      navigate('/admin/documents');
    }
    setFeedback({
      tone: 'success',
      message: `Formulaire flyer prêt pour « ${baseTitle} ». Importez maintenant le visuel ou le PDF du poster.`,
    });
  }, [
    isSoireesSite,
    location.pathname,
    navigate,
    programForm.id,
    programForm.objectives,
    programForm.sessions,
    programForm.shortDescription,
    programForm.title,
    programForm.trainers,
    setFeedback,
  ]);

  const openConferenceFlyerEditor = useCallback(
    (document: DocumentTemplate) => {
      if (!isSoireesSite) {
        return;
      }

      setFlyerCreationContext({
        programId: programForm.id,
        programTitle: programForm.title.trim() || 'Conférence en cours',
      });

      const nextForm = buildDocumentForm(document);
      setSelectedDocumentFamily(document.family);
      setSelectedDocumentSubcategory(document.subcategory);
      setDocumentForm({
        ...nextForm,
        linkedFlyerProgramId: programForm.id ?? nextForm.linkedFlyerProgramId,
      });
      setDocumentFormBaseline(
        deepCloneSerializable({
          ...nextForm,
          linkedFlyerProgramId: programForm.id ?? nextForm.linkedFlyerProgramId,
        })
      );
      setIsDocumentImportPickerOpen(false);
      setAdminViewState('documents');
      if (location.pathname !== '/admin/documents') {
        navigate('/admin/documents');
      }
      setFeedback({
        tone: 'success',
        message: `Flyer « ${document.title} » ouvert dans le canevas de conférence.`,
      });
    },
    [isSoireesSite, location.pathname, navigate, programForm.id, programForm.title, setFeedback]
  );

  const returnToConferenceEditor = useCallback(() => {
    runWithUnsavedChangesGuard(
      () => {
        setFlyerCreationContext(null);
        setAdminViewState('create');
        if (location.pathname !== '/admin/formations') {
          navigate('/admin/formations');
        }
      },
      'Des modifications non enregistrées sont en cours. Voulez-vous quitter l’édition du flyer et revenir à la conférence ?'
    );
  }, [location.pathname, navigate, runWithUnsavedChangesGuard]);

  const exportQualiopiEvidence = () => {
    downloadCsvFile(
      'simghef-qualiopi-justificatifs.csv',
      qualiopiDraftItems.map((item) => ({
        critere: qualiopiCriterionById.get(item.criterionId)?.number ?? item.criterionId,
        rubrique: qualiopiCriterionById.get(item.criterionId)?.shortTitle ?? '',
        indicateur: qualiopiIndicatorById.get(item.indicatorId)?.number ?? '',
        libelle_indicateur: qualiopiIndicatorById.get(item.indicatorId)?.title ?? '',
        justificatif: item.title,
        origine: item.sourceKind === 'automatic' ? 'Proposition automatique validee' : 'Saisie manuelle',
        statut: QUALIOPI_EVIDENCE_STATUS_LABELS[item.status],
        workflow_audit: QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus],
        responsable: item.owner,
        responsable_email: item.ownerEmail ?? '',
        campagne_audit: item.auditCampaign ?? '',
        date_rappel: item.dueDate,
        formation_reliee: programs.find((program) => program.id === item.relatedProgramId)?.title ?? '',
        document_relie: item.relatedDocumentTitle ?? '',
        piece_jointe: item.attachmentFileName ?? '',
        piece_jointe_url: item.attachmentUrl ?? '',
        pieces_jointes: (item.attachmentItems ?? []).map((attachment) => attachment.fileName).join(' | '),
        lien_externe: item.externalLinkUrl ?? '',
        preuve_attendue: item.expectedEvidence,
        rappel_action: item.reminderNote,
        commentaire_interne: item.internalNote ?? '',
        validation_audit_le: item.validatedForAuditAt ?? '',
        validation_audit_par: item.validatedForAuditBy ?? '',
      }))
    );
  };

  const saveProgramForm = async () => {
    try {
      if (!programForm.title.trim()) {
        pushFeedback({
          tone: 'error',
          message: "Renseignez l'intitulé de la fiche avant l'enregistrement.",
        });
        return;
      }

      const incompleteSessionIndex = programForm.sessions.findIndex(
        (session) =>
          !session.date.trim() ||
          !session.startTime.trim() ||
          !session.endTime.trim() ||
          !session.site.trim() ||
          !session.room.trim()
      );

      if (incompleteSessionIndex >= 0) {
        pushFeedback({
          tone: 'error',
          message: `La session ${incompleteSessionIndex + 1} est incomplete. Renseignez date, horaires, lieu et salle avant d'enregistrer la fiche.`,
        });
        return;
      }

      const pendingStageSelection = DOCUMENT_STAGE_ORDER.find((stage) => Boolean(programDocumentSelections[stage]));
      if (pendingStageSelection) {
        const pendingDocumentTitle =
          documentMap.get(programDocumentSelections[pendingStageSelection])?.title ?? 'ce document';
        pushFeedback({
          tone: 'error',
          message: `${pendingDocumentTitle} est encore sélectionné dans « ${DOCUMENT_STAGE_LABELS[pendingStageSelection]} ». Cliquez d'abord sur « Ajouter ».`,
        });
        return;
      }

      const invalidMailAssignment = programForm.documentAssignments
        .map((assignment) => ({
          assignment,
          document: documentMap.get(assignment.documentId),
        }))
        .find(
          ({ assignment }) =>
            assignment.sendByEmail &&
            assignment.stage !== 'day_of_training' &&
            assignment.deliveryTimings.length === 0
        );

      if (invalidMailAssignment) {
        pushFeedback({
          tone: 'error',
          message: `${invalidMailAssignment.document?.title ?? 'Ce document'} est marqué « A envoyer » sans jalon d'envoi. Choisissez au moins une échéance.`,
        });
        return;
      }

      const nextProgram = buildProgramFromForm(sanitizeProgramFormState(programForm, documentCategoryById));
      const result = await onProgramSave(nextProgram);

      if (!result.ok) {
        setFeedback({ tone: 'error', message: result.message });
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      if (programForm.id) {
        const nextForm = sanitizeProgramFormState(buildProgramForm(result.program), documentCategoryById);
        setProgramForm(nextForm);
        setProgramFormBaseline(deepCloneSerializable(nextForm));
      } else {
        const nextForm = createInitialProgramForm();
        setProgramForm(nextForm);
        setProgramFormBaseline(deepCloneSerializable(nextForm));
      }
      setProgramDocumentSelections(EMPTY_PROGRAM_DOCUMENT_SELECTIONS);
      const successFeedback = {
        tone: 'success',
        message: result.message,
      } satisfies FeedbackState;
      setFeedback(successFeedback);
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Une erreur inattendue a bloque l'enregistrement de la fiche.";
      pushFeedback({ tone: 'error', message });
    }
  };

  const handleProgramSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await saveProgramForm();
  };

  const saveJourneyProgramConfiguration = async () => {
    await saveProgramForm();
  };

  const handleProgramDeleteClick = async (program: TrainingProgram) => {
    const linkedRegistrations = registrations.filter((registration) => registration.programId === program.id).length;
    const linkedCheckIns = checkIns.filter((checkIn) => checkIn.programId === program.id).length;

    const confirmed = window.confirm(
      `Supprimer la fiche "${program.title}" ?\n\nCette action retirera aussi ${linkedRegistrations} inscription(s) et ${linkedCheckIns} check-in(s) relies.`
    );

    if (!confirmed) {
      return;
    }

    const result = await onProgramDelete(program.id);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    if (programForm.id === program.id) {
      resetProgramEditorState();
    }
    setFeedback({ tone: 'success', message: result.message });
  };

  const handleDocumentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const hasFlyerCanvasContent =
      documentForm.subcategory === 'flyer' &&
      Boolean(
        documentForm.flyerHeadline.trim() ||
          documentForm.flyerSpeakers.trim() ||
          documentForm.flyerBody.trim() ||
          documentForm.flyerDateLabel.trim() ||
          documentForm.flyerTopics.trim()
      );

    if (doesDocumentSubcategoryRequireLink(documentForm.subcategory) && !documentForm.externalUrl.trim()) {
      setFeedback({
        tone: 'error',
        message: 'Ajoutez le lien du questionnaire pour enregistrer ce document.',
      });
      return;
    }

    if (!documentForm.content.trim() && !documentForm.sourceFileUrl.trim() && !documentForm.externalUrl.trim() && !hasFlyerCanvasContent) {
      setFeedback({
        tone: 'error',
        message: 'Ajoutez un fichier, un lien ou une note de contenu pour enregistrer ce document.',
      });
      return;
    }

    if (documentForm.subcategory === 'flyer' && !documentForm.flyerHeadline.trim()) {
      setFeedback({
        tone: 'error',
        message: 'Renseignez le titre affiché sur le flyer avant l’enregistrement.',
      });
      return;
    }

    if (
      documentForm.subcategory === 'flyer' &&
      documentForm.flyerMode === 'upload' &&
      !documentForm.sourceFileUrl.trim() &&
      !documentForm.externalUrl.trim()
    ) {
      setFeedback({
        tone: 'error',
        message: 'Importez le PDF ou l’image du flyer avant de l’enregistrer.',
      });
      return;
    }

    if (documentForm.usageStages.length === 0) {
      setFeedback({
        tone: 'error',
        message: isSoireesSite
          ? 'Choisissez au moins une utilisation : avant conférence, pendant la conférence ou après conférence.'
          : 'Choisissez au moins une utilisation : avant formation, jour J ou apres formation.',
      });
      return;
    }

    const documentId = documentForm.id ?? `${slugify(documentForm.title)}-${Date.now()}`;
    const previousDocument = templatesDraft.documents.find((document) => document.id === documentId);
    const technicalFields = getTechnicalDocumentFields(documentForm, previousDocument);
    const resolvedDescription =
      documentForm.subcategory === 'flyer'
        ? buildFlyerDescriptionFromForm(documentForm)
        : documentForm.description;
    const resolvedContent =
      documentForm.subcategory === 'flyer'
        ? serializeFlyerCanvasContent(documentForm)
        : documentForm.content.trim() || 'Document source importe dans la base documentaire.';
    let sourceFile = buildDocumentSourceFileFromForm(documentForm);
    const usageStages = orderUsageStages(documentForm.usageStages);
    const outputActions = getResolvedDocumentOutputActions(documentForm);
    const shouldLinkFlyerToProgram =
      isSoireesSite &&
      documentForm.subcategory === 'flyer' &&
      flyerCreationContext &&
      programForm.id &&
      flyerCreationContext.programId === programForm.id;
    const linkedProgramTitle = flyerCreationContext?.programTitle || programForm.title.trim() || 'la conférence';
    const successMessage = shouldLinkFlyerToProgram
      ? documentForm.id
        ? `Flyer mis à jour et relié à « ${linkedProgramTitle} ».`
        : `Flyer ajouté et relié à « ${linkedProgramTitle} ».`
      : documentForm.id
        ? 'Document mis a jour dans la base documentaire.'
        : 'Document ajoute a la base documentaire.';

    if (sourceFile?.url?.startsWith('data:')) {
      try {
        const uploadFile = await dataUrlToFile(sourceFile.url, sourceFile.fileName, sourceFile.mimeType);
        const uploadResult = await uploadServerAdminDocumentSource(uploadFile);

        if (!uploadResult.ok) {
          setFeedback({ tone: 'error', message: uploadResult.message });
          return;
        }

        sourceFile = {
          ...sourceFile,
          assetId: uploadResult.asset.assetId,
          url: uploadResult.asset.url,
          fileName: uploadResult.asset.fileName || sourceFile.fileName,
          mimeType: uploadResult.asset.mimeType || sourceFile.mimeType,
          size: uploadResult.asset.size ?? sourceFile.size,
        };
      } catch {
        setFeedback({
          tone: 'error',
          message: "Le fichier n'a pas pu être préparé pour l'enregistrement du document.",
        });
        return;
      }
    }

    const nextDocument: DocumentTemplate = {
      id: documentId,
      title: documentForm.title,
      category: technicalFields.category,
      family: documentForm.family,
      subcategory: documentForm.subcategory,
      description: resolvedDescription,
      content: resolvedContent,
      externalUrl: technicalFields.externalUrl,
      questionnaireStage: technicalFields.questionnaireStage,
      systemKind: technicalFields.systemKind,
      sourceFile,
      usageStages,
      outputActions,
    };

    const result = await onTemplateDocumentSave(nextDocument);

    if (!result.ok && result.error === 'authentication_required') {
      const nextDocuments = templatesDraft.documents.some((document) => document.id === documentId)
        ? templatesDraft.documents.map((document) => (document.id === documentId ? nextDocument : document))
        : [...templatesDraft.documents, nextDocument];

      const didPersist = await persistTemplates(
        {
          ...templatesDraft,
          documents: nextDocuments.sort((left, right) => left.title.localeCompare(right.title)),
        },
        successMessage
      );

      if (!didPersist) {
        return;
      }
    } else if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    } else {
      setTemplatesDraft(result.templates);
    }

    if (shouldLinkFlyerToProgram) {
      setProgramForm((current) => {
        if (current.documentAssignments.some((assignment) => assignment.documentId === documentId)) {
          return current;
        }

        return {
          ...current,
          documentAssignments: [
            ...current.documentAssignments,
            {
              documentId,
              stage: 'before_training',
              deliveryTimings: ['j_minus_15'],
              generatePdf: false,
              sendByEmail: false,
              displayOnTablet: false,
            },
          ],
        };
      });
      setFlyerCreationContext(null);
    }

    if (documentForm.subcategory === 'flyer' && documentForm.linkedFlyerProgramId.trim()) {
      const targetProgramId = documentForm.linkedFlyerProgramId.trim();
      const targetProgramSource =
        targetProgramId === programForm.id
          ? buildProgramFromForm(sanitizeProgramFormState(programForm, documentCategoryById))
          : programs.find((program) => program.id === targetProgramId);

      if (targetProgramSource) {
        const alreadyLinked = targetProgramSource.documentAssignments.some(
          (assignment) => assignment.documentId === documentId
        );

        if (!alreadyLinked) {
          const targetProgram = {
            ...targetProgramSource,
            documentAssignments: [
              ...targetProgramSource.documentAssignments,
              {
                documentId,
                stage: 'before_training' as const,
                deliveryTimings: ['j_minus_15' as const],
                generatePdf: false,
                sendByEmail: false,
                displayOnTablet: false,
              },
            ],
          };

          const assignResult = await onProgramSave(targetProgram);

          if (!assignResult.ok) {
            setFeedback({
              tone: 'error',
              message: `Le flyer a bien été enregistré, mais son rattachement à la conférence a échoué : ${assignResult.message}`,
            });
            return;
          }

          if (targetProgramId === programForm.id) {
            const nextProgramForm = sanitizeProgramFormState(buildProgramForm(assignResult.program), documentCategoryById);
            setProgramForm(nextProgramForm);
            setProgramFormBaseline(deepCloneSerializable(nextProgramForm));
          }
        }
      }
    }

    setFeedback({ tone: 'success', message: successMessage });

    setSelectedDocumentFamily(documentForm.family);
    setSelectedDocumentSubcategory(documentForm.subcategory);
    const nextForm = {
      ...createInitialDocumentForm(),
      family: documentForm.family,
      subcategory: documentForm.subcategory,
      questionnaireStage: getDefaultQuestionnaireStage(documentForm.subcategory),
      usageStages: getDefaultUsageStagesForSubcategory(documentForm.subcategory),
    };
    setDocumentForm(nextForm);
    setDocumentFormBaseline(deepCloneSerializable(nextForm));
  };

  const handleDocumentDelete = async (document: DocumentTemplate) => {
    const linkedPrograms = programs.filter((program) =>
      program.documentAssignments.some((assignment) => assignment.documentId === document.id)
    );

    if (linkedPrograms.length > 0) {
      setFeedback({
        tone: 'error',
        message: `Le document "${document.title}" est encore rattaché à ${linkedPrograms.length} fiche(s). Retirez-le des ${
          isSoireesSite ? 'conférences' : 'formations'
        } avant suppression.`,
      });
      return;
    }

    const confirmed = window.confirm(`Supprimer le document "${document.title}" de la base documentaire ?`);
    if (!confirmed) {
      return;
    }

    const result = await onTemplateDocumentDelete(document.id);

    if (!result.ok && result.error === 'authentication_required') {
      const didPersist = await persistTemplates(
        {
          ...templatesDraft,
          documents: templatesDraft.documents.filter((item) => item.id !== document.id),
        },
        'Document supprime de la base documentaire.'
      );

      if (!didPersist) {
        return;
      }
    } else if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    } else {
      setTemplatesDraft(result.templates);
      setFeedback({ tone: 'success', message: result.message });
    }

    if (documentForm.id === document.id) {
      resetDocumentEditorState();
    }

    setProgramForm((current) => ({
      ...current,
      documentAssignments: current.documentAssignments.filter((assignment) => assignment.documentId !== document.id),
    }));
  };

  const handleTemplatesSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await persistTemplates(templatesDraft, 'Parametres des documents generes enregistres.');
  };

  if (!adminSession) {
    return (
      <AdminAuthScreen
        adminAuthMode={adminAuthMode}
        loginError={loginError}
        authPending={authPending}
        username={username}
        password={password}
        resetEmail={resetEmail}
        resetToken={resetToken}
        resetPassword={resetPassword}
        confirmResetPassword={confirmResetPassword}
        setUsername={setUsername}
        setPassword={setPassword}
        setResetEmail={setResetEmail}
        setResetToken={setResetToken}
        setResetPassword={setResetPassword}
        setConfirmResetPassword={setConfirmResetPassword}
        onSwitchMode={setAdminAuthMode}
        onClearError={() => setLoginError('')}
        onLoginSubmit={handleLogin}
        onForgotSubmit={handleAdminPasswordResetRequestSubmit}
        onResetSubmit={handleAdminPasswordResetSubmit}
      />
    );
  }

  return (
    <>
      <AdminLayout
        adminSession={adminSession}
        navItems={adminLayoutNavItems}
        currentSection={currentAdminSection}
        currentMeta={currentAdminMeta}
        currentSectionIcon={CurrentAdminSectionIcon}
        showResetButton={canReset && currentAdminSection === 'dashboard'}
        onReset={handleAdminReset}
        onLogout={handleAdminLogout}
        onNavItemSelect={handleAdminNavItemSelect}
        dashboardOverview={
          <div className="mt-6">
            <p className="mb-4 text-sm text-[var(--tx-3)]">
              {adminSession.role === 'secretary'
                ? 'Accédez directement aux actions de suivi : inscriptions, sessions, présences et documents.'
                : 'Suivez les opérations quotidiennes, puis pilotez le catalogue, les contenus et la qualité.'}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {adminSession.role === 'admin' ? (
            <StatCard
              label={isSoireesSite ? 'Conférences' : 'Fiches'}
              value={stats.programs}
              tone="sky"
              onClick={() => navigateWithinAdmin({ to: '/admin/formations', section: 'formations', view: 'browse' })}
            />
          ) : null}
          <StatCard
            label="Sessions"
            value={stats.sessions}
            tone="cyan"
            onClick={() => {
              navigateWithinAdmin({
                to: '/admin/inscriptions',
                section: 'inscriptions',
                view: 'registration_sessions',
              });
            }}
          />
          <StatCard
            label="Inscriptions"
            value={stats.registrations}
            tone="emerald"
            onClick={() => navigateWithinAdmin({ to: '/admin/inscriptions', section: 'inscriptions' })}
          />
          <StatCard
            label="Check-ins"
            value={stats.checkIns}
            tone="violet"
            hint={isSoireesSite ? 'Voir les présences et émargements' : 'Voir les émargements Jour J'}
            onClick={() =>
              navigateWithinAdmin({
                to: '/admin/presences',
                section: 'presences',
                view: 'registration_checkins',
              })
            }
          />
            </div>
        </div>
        }
      >
      {isFormationsSection && (
        <Suspense fallback={<AdminSectionLoading label={formationsLoadingLabel} />}>
          <AdminProgramsSection
            canManagePrograms={canManagePrograms}
            trainerAccounts={userAccounts.filter((account) => account.accountRole === 'trainer')}
            questionnaireGenerationActor={
              adminSession
                ? {
                    role: adminSession.role === 'secretary' ? 'secretary' : 'admin',
                    label: adminSession.username || adminSession.label || 'Back-office',
                  }
                : undefined
            }
            adminView={adminView}
            feedback={feedback}
            setFeedback={setFeedback}
            programSearch={programSearch}
            setProgramSearch={setProgramSearch}
            onRefreshCatalog={async () => { await onRefreshCatalog(); }}
            resetProgramEditor={resetProgramEditor}
            setAdminView={setAdminView}
            filteredPrograms={filteredPrograms}
            beginEditProgram={beginEditProgram}
            handleProgramDeleteClick={handleProgramDeleteClick}
            formatDateLabel={formatDateLabel}
            handleProgramSubmit={handleProgramSubmit}
            programForm={programForm}
            createInitialProgramForm={createInitialProgramForm}
            setProgramForm={setProgramForm}
            setProgramDocumentSelections={setProgramDocumentSelections}
            updateProgramForm={updateProgramForm}
            toggleSubcategory={toggleSubcategory}
            updateProgramHeroImage={updateProgramHeroImage}
            templatesDraft={templatesDraft}
            documentMap={documentMap}
            qualiopiProgramCoverageByProgramId={qualiopiProgramCoverageByProgramId}
            programDocumentSelections={programDocumentSelections}
            updateProgramDocumentSelection={updateProgramDocumentSelection}
            addProgramDocument={addProgramDocument}
            removeProgramDocument={removeProgramDocument}
            toggleProgramDocumentAction={toggleProgramDocumentAction}
          allowedTimingsForStage={allowedTimingsForStage}
          toggleDeliveryTiming={toggleDeliveryTiming}
          isLegacyFiapSubcategory={isLegacyFiapSubcategory}
          canConfigureAdditionalCheckInStep={canConfigureAdditionalCheckInStep}
          updateProgramDocumentAssignment={updateProgramDocumentAssignment}
          addSessionForm={addSessionForm}
          removeSessionForm={removeSessionForm}
          updateSessionForm={updateSessionForm}
          openConferenceFlyerCreator={openConferenceFlyerCreator}
          openConferenceFlyerEditor={openConferenceFlyerEditor}
          />
        </Suspense>
      )}

      {isContentSection && (
        <Suspense fallback={<AdminSectionLoading label="Chargement du contenu du site…" />}>
          <AdminContentSection
            templatesDraft={templatesDraft}
            setTemplatesDraft={setTemplatesDraft}
            persistTemplates={persistTemplates}
            updateSiteMediaAsset={updateSiteMediaAsset}
            clearSiteMediaAsset={clearSiteMediaAsset}
            updateSiteMediaCarouselImage={updateSiteMediaCarouselImage}
            clearSiteMediaCarouselImage={clearSiteMediaCarouselImage}
            updateSiteMediaExperienceImage={updateSiteMediaExperienceImage}
            clearSiteMediaExperienceImage={clearSiteMediaExperienceImage}
            updateSiteEventHeroImage={updateSiteEventHeroImage}
            clearSiteEventHeroImage={clearSiteEventHeroImage}
            updateSiteEventSupportingImage={updateSiteEventSupportingImage}
            clearSiteEventSupportingImage={clearSiteEventSupportingImage}
            updateSiteEventHistoryImage={updateSiteEventHistoryImage}
            clearSiteEventHistoryImage={clearSiteEventHistoryImage}
          />
        </Suspense>
      )}

      {isQualiopiSection && (
        <Suspense fallback={<AdminSectionLoading label="Chargement de la rubrique Qualiopi…" />}>
          <AdminQualiopiSection
            canManagePrograms={canManagePrograms}
            adminView={adminView}
            existingPrograms={existingPrograms}
            checkIns={checkIns}
            annualSatisfactionSummaries={annualSatisfactionSummaries}
            qualiopiDraftItems={qualiopiDraftItems}
            setQualiopiDraftItems={setQualiopiDraftItems}
            visibleQualiopiAutoSuggestions={visibleQualiopiAutoSuggestions}
            visibleQualityActionSuggestions={visibleQualityActionSuggestions}
            qualiopiScopeSummaries={qualiopiScopeSummaries}
            qualiopiEvidenceStats={qualiopiEvidenceStats}
            recentActivityLogs={recentActivityLogs}
            templatesDraft={templatesDraft}
            setFeedback={setFeedback}
            exportQualiopiEvidence={exportQualiopiEvidence}
            persistQualiopiDraftItems={persistQualiopiDraftItems}
            beginEditProgram={beginEditProgram}
            openDocumentSource={(documentId) => {
              const document = documentMap.get(documentId);

              if (!document) {
                setFeedback({ tone: 'error', message: 'Le document source n’est plus disponible dans la base documentaire.' });
                return;
              }

              runWithUnsavedChangesGuard(
                () => {
                  setSelectedDocumentFamily(document.family);
                  setSelectedDocumentSubcategory(document.subcategory);
                  const nextForm = buildDocumentForm(document);
                  setDocumentForm(nextForm);
                  setDocumentFormBaseline(deepCloneSerializable(nextForm));
                  setAdminViewState('documents');
                  setFeedback(null);
                  navigate(withAdminView('/admin/documents', 'documents'));
                },
                'Des modifications non enregistrées sont en cours. Voulez-vous les abandonner pour ouvrir le document source ?'
              );
            }}
            openSiteResultsContent={() =>
              navigateWithinAdmin({
                to: '/admin/content#testimonials',
                section: 'content',
                view: 'media',
              })
            }
            openQualiopiSuggestionAuditPack={openQualiopiSuggestionAuditPack}
            validateAllQualiopiSuggestions={validateAllQualiopiSuggestions}
            pendingQualiopiSuggestionKeys={pendingQualiopiSuggestionKeys}
            openQualiopiSuggestionAuditPreview={openQualiopiSuggestionAuditPreview}
            exportQualiopiSuggestionDraft={exportQualiopiSuggestionDraft}
            validateQualiopiSuggestion={validateQualiopiSuggestion}
            setHiddenQualiopiSuggestionKeys={setHiddenQualiopiSuggestionKeys}
            qualiopiIndicatorById={qualiopiIndicatorById}
            qualiopiCriterionById={qualiopiCriterionById}
            openQualityActionAuditPack={openQualityActionAuditPack}
            validateAllQualityActionSuggestions={validateAllQualityActionSuggestions}
            pendingQualityActionKeys={pendingQualityActionKeys}
            openQualityActionAuditPreview={openQualityActionAuditPreview}
            exportQualityActionDraft={exportQualityActionDraft}
            validateQualityActionSuggestion={validateQualityActionSuggestion}
            setHiddenQualityActionKeys={setHiddenQualityActionKeys}
            addQualiopiDraftItem={addQualiopiDraftItem}
            addQualiopiDraftItemFromTemplate={addQualiopiDraftItemFromTemplate}
            addMissingQualiopiDraftItemsFromTemplates={addMissingQualiopiDraftItemsFromTemplates}
            removeQualiopiDraftItem={removeQualiopiDraftItem}
            updateQualiopiDraftItem={updateQualiopiDraftItem}
          />
        </Suspense>
      )}

      {(isDashboardSection || isRegistrationsSection || isPresencesSection) && (
        <Suspense
          fallback={
            <AdminSectionLoading
              label={
                isDashboardSection
                  ? 'Chargement du tableau de bord opérationnel…'
                  : 'Chargement des inscriptions et présences…'
              }
            />
          }
        >
          <AdminRegistrationsSection
          adminSession={adminSession}
          isDashboardSection={isDashboardSection}
          isRegistrationsSection={isRegistrationsSection}
          isPresencesSection={isPresencesSection}
          showRegistrationsView={showRegistrationsView}
          showRegistrationsLandingView={showRegistrationsLandingView}
          showRegistrationRequestsView={showRegistrationRequestsView}
          showRegistrationPendingView={showRegistrationPendingView}
          showRegistrationComplaintsView={showRegistrationComplaintsView}
          showRegistrationEnrolledView={showRegistrationEnrolledView}
          showRegistrationSessionsView={showRegistrationSessionsView}
          showRegistrationJournalView={showRegistrationJournalView}
          showRegistrationCheckInsView={showRegistrationCheckInsView}
          showRegistrationJourneyView={showRegistrationJourneyView}
          showRegistrationCntView={showRegistrationCntView}
          canAccessRegistrationsLandingView={canAccessRegistrationsLandingView}
          canAccessRegistrationSessionsView={canAccessRegistrationSessionsView}
          canAccessRegistrationJournalView={canAccessRegistrationJournalView}
          canAccessRegistrationCheckInsView={canAccessRegistrationCheckInsView}
          canAccessRegistrationJourneyView={canAccessRegistrationJourneyView}
          canAccessRegistrationCntView={canAccessRegistrationCntView}
          showOperationalDashboardPanel={showOperationalDashboardPanel}
          showActivityAndMailPanels={showActivityAndMailPanels}
          showCheckInsLandingPanel={showCheckInsLandingPanel}
          showValidationQueuePanel={showValidationQueuePanel}
          setAdminView={setAdminView}
          setFeedback={setFeedback}
          registrationSessionRows={registrationSessionRows}
          registrations={registrations}
          validationQueue={validationQueue}
          userAccounts={userAccounts}
          dashboardInsights={dashboardInsights}
          programs={programs}
          exportRegistrations={exportRegistrations}
          exportProgramRegistrations={exportProgramRegistrations}
          confirmSessionRegistrations={confirmSessionRegistrations}
          activityLogs={activityLogs}
          recentActivityLogs={recentActivityLogs}
          recentMailJobs={recentMailJobs}
          formatDateLabel={formatDateLabel}
          formatDateTimeLabel={formatDateTimeLabel}
          activityRoleTone={activityRoleTone}
          mailJobStatusTone={mailJobStatusTone}
          getMailJobTimingLabel={getMailJobTimingLabel}
          checkInSessionRows={checkInSessionRows}
          selectedCheckInSession={selectedCheckInSession}
          setSelectedCheckInSessionKey={setSelectedCheckInSessionKey}
          selectedCheckInSessionAttendanceSheetDocument={selectedCheckInSessionAttendanceSheetDocument}
          selectedCheckInSessionGeneratedSummary={selectedCheckInSessionGeneratedSummary}
          selectedCheckInSessionGeneratedDocumentMap={selectedCheckInSessionGeneratedDocumentMap}
          handleSessionDocumentGeneration={handleSessionDocumentGeneration}
          handleSessionDocumentArchive={handleSessionDocumentArchive}
          handleSessionDocumentArchivePurge={handleSessionDocumentArchivePurge}
          handleSessionDocumentZipDownload={handleSessionDocumentZipDownload}
          handleCheckInSessionStatus={handleCheckInSessionStatus}
          handleCheckInDocumentGeneration={handleCheckInDocumentGeneration}
          handleCheckInParticipantCheckOut={handleCheckInParticipantCheckOut}
          hasRequiredCheckInAnswers={hasRequiredCheckInAnswers}
          isNonTechnicalCompetencyGridComplete={(record) =>
            isNonTechnicalCompetencyGridComplete(record, templatesDraft.checkInNonTechnicalCompetencies)
          }
          pendingManagerQueue={pendingManagerQueue}
          pendingHeadQueue={pendingHeadQueue}
          selectedRegistrationSession={selectedRegistrationSession}
          setSelectedRegistrationSessionKey={setSelectedRegistrationSessionKey}
          registrationSessionScope={registrationSessionScope}
          setRegistrationSessionScope={setRegistrationSessionScope}
          duplicateRiskMap={duplicateRiskMap}
          exportSessionRegistrations={exportSessionRegistrations}
          selectedRegistrationSessionCheckIns={selectedRegistrationSessionCheckIns}
          selectedRegistrationSessionTimelineEntries={selectedRegistrationSessionTimelineEntries}
          documentTimelineEntries={documentTimelineEntries}
          queueDocumentDeliveryMail={queueDocumentDeliveryMail}
          markDocumentDeliveryStatus={markDocumentDeliveryStatus}
          journeyProgramForm={programForm}
          selectJourneyProgram={selectJourneyProgram}
          moveProgramJourneyStep={moveProgramJourneyStep}
          removeProgramJourneyStep={removeProgramJourneyStep}
          addProgramJourneyFixedStep={addProgramJourneyFixedStep}
          addProgramJourneyCustomStep={addProgramJourneyCustomStep}
          updateProgramJourneyCustomFunction={updateProgramJourneyCustomFunction}
          saveJourneyProgramConfiguration={saveJourneyProgramConfiguration}
          journeyCustomDocuments={journeyCustomDocuments}
          checkInNonTechnicalCompetencies={templatesDraft.checkInNonTechnicalCompetencies}
          updateCheckInNonTechnicalCompetency={updateCheckInNonTechnicalCompetency}
          addCheckInNonTechnicalCompetency={addCheckInNonTechnicalCompetency}
          removeCheckInNonTechnicalCompetency={removeCheckInNonTechnicalCompetency}
          saveCheckInNonTechnicalCompetencies={saveCheckInNonTechnicalCompetencies}
          />
        </Suspense>
      )}

      {isUsersSection && (
        <Suspense fallback={<AdminSectionLoading label="Chargement des utilisateurs…" />}>
          <AdminUsersSection
          showDirectoryView={showDirectoryView}
          showAccountsView={showAccountsView}
          canAccessDirectoryView={canAccessDirectoryView}
          canAccessAccountsView={canAccessAccountsView}
          adminSession={adminSession}
          setAdminView={setAdminView}
          exportRegisteredPeopleDirectory={exportRegisteredPeopleDirectory}
          registeredPeopleYear={registeredPeopleYear}
          setRegisteredPeopleYear={setRegisteredPeopleYear}
          registrationYearOptions={registrationYearOptions}
          sortedRegisteredPeopleRows={sortedRegisteredPeopleRows}
          registeredPeopleSort={registeredPeopleSort}
          toggleRegisteredPeopleSort={toggleRegisteredPeopleSort}
          handleRegisteredPeopleCheckInDelete={handleRegisteredPeopleCheckInDelete}
          formatDateLabel={formatDateLabel}
          formatDateTimeLabel={formatDateTimeLabel}
          userAccounts={userAccounts}
          adminAccessProfiles={adminAccessProfiles}
          adminAccounts={adminAccounts}
          registrations={registrations}
          onUserAccountDelete={onUserAccountDelete}
          onAdminAccessProfileCreate={onAdminAccessProfileCreate}
          onAdminAccessProfileUpdate={onAdminAccessProfileUpdate}
          onAdminAccessProfileDelete={onAdminAccessProfileDelete}
          onAdminAccountCreate={onAdminAccountCreate}
          onAdminAccountUpdate={onAdminAccountUpdate}
          onAdminAccountDelete={onAdminAccountDelete}
          onRefreshCatalog={onRefreshCatalog}
          setFeedback={setFeedback}
          onDirtyChange={setUsersSectionDirty}
          discardNonce={usersSectionDiscardNonce}
          />
        </Suspense>
      )}

      {showDocumentWorkspace && (
        <Suspense fallback={<AdminSectionLoading label="Chargement de la base documentaire…" />}>
          <AdminDocumentsSection
          canManageTemplates={canManageTemplates}
          questionnaireGenerationActor={
            adminSession
              ? {
                  role: adminSession.role === 'secretary' ? 'secretary' : 'admin',
                  label: adminSession.username || adminSession.label || 'Back-office',
                }
              : undefined
          }
          templatesDraft={templatesDraft}
          programs={programs}
          programForm={programForm}
          setProgramForm={setProgramForm}
          saveProgramQuestionnaires={saveProgramForm}
          documentMap={documentMap}
          setFeedback={setFeedback}
          selectProgramQuestionnaireWorkspace={selectProgramQuestionnaireWorkspace}
          groupedDocuments={groupedDocuments}
          openDocumentImportPicker={openDocumentImportPicker}
          isDocumentImportPickerOpen={isDocumentImportPickerOpen}
          selectedDocumentFamily={selectedDocumentFamily}
          setSelectedDocumentFamily={setSelectedDocumentFamily}
          selectedDocumentSubcategory={selectedDocumentSubcategory}
          setSelectedDocumentSubcategory={setSelectedDocumentSubcategory}
          createInitialDocumentForm={createInitialDocumentForm}
          setDocumentForm={setDocumentForm}
          selectedDocumentFamilyGroup={selectedDocumentFamilyGroup}
          selectDocumentFamily={selectDocumentFamily}
          selectDocumentSubcategory={selectDocumentSubcategory}
          selectedDocumentSubcategoryGroup={selectedDocumentSubcategoryGroup}
          setIsDocumentImportPickerOpen={setIsDocumentImportPickerOpen}
          getDefaultDocumentSubcategory={getDefaultDocumentSubcategory}
          documentForm={documentForm}
          editedDocument={editedDocument}
          getSourceFileKindLabel={getSourceFileKindLabel}
          formatFileSize={formatFileSize}
          documentUsage={documentUsage}
          beginEditDocument={beginEditDocument}
          resetDocumentEditor={resetDocumentEditor}
          handleDocumentSubmit={handleDocumentSubmit}
          updateDocumentFamily={updateDocumentFamily}
          updateDocumentSubcategory={updateDocumentSubcategory}
          updateDocumentSourceKind={updateDocumentSourceKind}
          clearDocumentSourceFile={clearDocumentSourceFile}
          updateDocumentSourceFile={updateDocumentSourceFile}
          toggleDocumentUsageStage={toggleDocumentUsageStage}
          toggleDocumentOutputAction={toggleDocumentOutputAction}
          isQuestionnaireDocumentSubcategory={isQuestionnaireDocumentSubcategory}
          setTemplatesDraft={setTemplatesDraft}
          updateTemplateAsset={updateTemplateAsset}
          clearTemplateAsset={clearTemplateAsset}
          handleTemplatesSubmit={handleTemplatesSubmit}
          handleDocumentDelete={handleDocumentDelete}
          downloadTextFile={downloadTextFile}
          slugify={slugify}
          getDefaultUsageStagesForSubcategory={getDefaultUsageStagesForSubcategory}
          TEMPLATE_TOKENS={TEMPLATE_TOKENS}
          upcomingSessions={upcomingSessions}
          createPlanningSessionKey={createPlanningSessionKey}
          selectedPlanningSessionId={selectedPlanningSessionId}
          setSelectedPlanningSessionId={setSelectedPlanningSessionId}
          formatDateLabel={formatDateLabel}
          selectedPlanningSession={selectedPlanningSession}
          registrations={registrations}
          checkIns={checkIns}
          followUpCampaigns={followUpCampaigns}
          getEffectiveSessionDocumentAssignments={getEffectiveSessionDocumentAssignments}
          collectRecipientInfo={collectRecipientInfo}
          queueDocumentDeliveryMail={queueDocumentDeliveryMail}
          buildMailtoLink={buildMailtoLink}
          replaceTemplateTokens={replaceTemplateTokens}
          getDeliveryDate={getDeliveryDate}
          formatDateInput={formatDateInput}
          openProgramDocumentPdf={openProgramDocumentPdf}
          exportRegistrations={exportRegistrations}
          onFollowUpCampaignSendNow={onFollowUpCampaignSendNow}
          onFollowUpCampaignRemindNow={onFollowUpCampaignRemindNow}
          onFollowUpCampaignPostpone={onFollowUpCampaignPostpone}
          onFollowUpCampaignDisabled={onFollowUpCampaignDisabled}
          onRefreshCatalog={async () => { await onRefreshCatalog(); }}
          DOCUMENT_FAMILY_OPTIONS={DOCUMENT_FAMILY_OPTIONS}
          DOCUMENT_SUBCATEGORY_OPTIONS={DOCUMENT_SUBCATEGORY_OPTIONS}
          DOCUMENT_SOURCE_KIND_OPTIONS={DOCUMENT_SOURCE_KIND_OPTIONS}
          DOCUMENT_OUTPUT_ACTION_OPTIONS={DOCUMENT_OUTPUT_ACTION_OPTIONS}
          DOCUMENT_STAGE_ORDER={DOCUMENT_STAGE_ORDER}
          openStandaloneConferenceFlyerCreator={openStandaloneConferenceFlyerCreator}
          flyerCreationContext={flyerCreationContext}
          returnToConferenceEditor={returnToConferenceEditor}
          />
        </Suspense>
      )}

      {adminSession && (
        <Suspense fallback={<AdminSectionLoading label="Chargement des paramètres…" />}>
          <AdminSettingsSection
          showSettingsWorkspace={showSettingsWorkspace}
          adminSession={adminSession}
          isOwnPasswordEditorOpen={isOwnPasswordEditorOpen}
          setIsOwnPasswordEditorOpen={setIsOwnPasswordEditorOpen}
          isSecretaryPasswordEditorOpen={isSecretaryPasswordEditorOpen}
          setIsSecretaryPasswordEditorOpen={setIsSecretaryPasswordEditorOpen}
          currentAdminPassword={currentAdminPassword}
          setCurrentAdminPassword={setCurrentAdminPassword}
          nextOwnPassword={nextOwnPassword}
          setNextOwnPassword={setNextOwnPassword}
          confirmOwnPassword={confirmOwnPassword}
          setConfirmOwnPassword={setConfirmOwnPassword}
          secretaryAdminPassword={secretaryAdminPassword}
          setSecretaryAdminPassword={setSecretaryAdminPassword}
          nextSecretaryPassword={nextSecretaryPassword}
          setNextSecretaryPassword={setNextSecretaryPassword}
          confirmSecretaryPassword={confirmSecretaryPassword}
          setConfirmSecretaryPassword={setConfirmSecretaryPassword}
          ownPasswordPending={ownPasswordPending}
          secretaryPasswordPending={secretaryPasswordPending}
          handleOwnPasswordChange={handleOwnPasswordChange}
          handleSecretaryPasswordChange={handleSecretaryPasswordChange}
          />
        </Suspense>
      )}
      </AdminLayout>

      <UnsavedChangesDialog
        open={isUnsavedChangesDialogOpen}
        message={unsavedChangesDialogMessage}
        onCancel={closeUnsavedChangesDialog}
        onConfirm={confirmUnsavedChangesDialog}
      />
    </>
  );
}

function UnsavedChangesDialog({
  open,
  message,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-[1.4rem] border border-white/10 bg-[var(--bg-surface)] p-6 shadow-[0_30px_90px_rgba(2,8,23,0.45)]">
        <div className="flex items-start gap-4">
          <div className="mt-0.5 rounded-2xl border border-amber-500/25 bg-amber-500/12 p-3 text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-300/90">
              Modifications non enregistrées
            </p>
            <h2 className="mt-2 text-xl font-bold text-[var(--tx-1)]">Confirmer le changement de vue</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--tx-2)]">{message}</p>
            <p className="mt-2 text-xs text-[var(--tx-4)]">
              Choisis <span className="font-semibold text-[var(--tx-2)]">Rester</span> pour revenir enregistrer tes
              changements, ou <span className="font-semibold text-[var(--tx-2)]">Abandonner</span> pour continuer sans
              les conserver.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--bg-surface)]"
          >
            Rester
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/12 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/18"
          >
            Abandonner les modifications
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function StatCard({
  label,
  value,
  onClick,
  hint,
  tone = 'sky',
}: {
  label: string;
  value: number;
  onClick?: () => void;
  hint?: string;
  tone?: 'sky' | 'cyan' | 'emerald' | 'violet' | 'slate';
}) {
  const toneMap = {
    sky:     { shell:'stat-card--sky',     num:'text-sky-300',           label:'text-sky-200/80' },
    cyan:    { shell:'stat-card--cyan',    num:'text-[var(--accent)]',   label:'text-[var(--accent)]/70' },
    emerald: { shell:'stat-card--emerald', num:'text-emerald-300',       label:'text-emerald-200/80' },
    violet:  { shell:'stat-card--violet',  num:'text-violet-300',        label:'text-violet-200/80' },
    slate:   { shell:'stat-card--slate',   num:'text-[var(--tx-1)]',     label:'text-[var(--tx-3)]' },
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`stat-card rounded-[1.35rem] border p-4 text-left shadow-sm ${toneMap.shell} ${
        onClick ? 'transition hover:-translate-y-0.5 hover:shadow-md' : ''
      }`}
    >
      <p className={`stat-card__value text-3xl font-bold ${toneMap.num}`}>{value}</p>
      <p className={`stat-card__label mt-1 text-sm font-semibold ${toneMap.label}`}>{label}</p>
      {hint && <p className="stat-card__hint mt-2 text-xs font-medium opacity-80">{hint}</p>}
    </button>
  );
}
