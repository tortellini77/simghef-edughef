import { Dispatch, SetStateAction, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Download, Plus, Save, Trash2, UserCog, UsersRound } from 'lucide-react';
import {
  getFixedJourneyStepFunction,
  getFixedJourneyStepLabel } from '../../../lib/checkInJourney';
import { fetchCheckInTrainerAttendance } from '../../../lib/api';
import { isSoireesVariant } from '../../../lib/siteVariant';
import {
  DashboardInsight,
  DocumentTimelineEntry,
  DuplicateRisk,
  ValidationQueueItem } from '../../../lib/adminInsights';
import {
  ACTIVITY_LOG_ACTION_LABELS,
  ActivityLog,
  AdminSession,
  CATEGORY_LABELS,
  CheckInNonTechnicalCompetency,
  CheckInJourneyFixedStep,
  CheckInRecord,
  CheckInSessionStatus,
  DocumentTemplate,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_DELIVERY_STATUS_LABELS,
  DOCUMENT_STAGE_LABELS,
  MAIL_JOB_STATUS_LABELS,
  MailJobRecord,
  RegistrationRecord,
  SESSION_GENERATED_DOCUMENT_STATUS_LABELS,
  SessionGeneratedDocument,
  TrainingProgram,
  TrainingSession,
  UserAccountDetails,
  VisitorCategory } from '../../../types';
import {
  AdminSectionTabs,
  CompactStatusItem,
  DashboardCard,
  Field,
  SelectField,
  WorkspaceHeader } from '../AdminShared';
import {
  countActiveRegistrationParticipants,
  getActiveRegistrationParticipants,
  getRegistrationParticipantLabel,
  isRegistrationParticipantCancelled,
  getRequestedRegistrationParticipants,
} from '../../../lib/registrationParticipants';
import { AdminView, FeedbackState, ProgramFormState } from '../adminTypes';

type RegistrationSessionScope = 'upcoming' | 'past' | 'all';

interface RegistrationSessionRow {
  key: string;
  program: TrainingProgram;
  session: TrainingSession;
  isPast: boolean;
  registrations: RegistrationRecord[];
  documentMilestoneCount: number;
  confirmedCount: number;
  pendingCount: number;
  registeredByCategory: Record<VisitorCategory, number>;
}

interface CheckInSessionRow {
  key: string;
  program: TrainingProgram;
  session: TrainingSession;
  checkIns: CheckInRecord[];
  completedCount: number;
  status: CheckInSessionStatus | null;
}

interface GeneratedSummary {
  candidateBundlesReady: number;
  candidateBundlesMissing: number;
  certificatesReady: number;
  certificatesMissing: number;
}

interface SessionConfirmationCandidate {
  registrationId: string;
  participantIndex: number;
  participantLabel: string;
  role: string;
  site: string;
  service: string;
  requesterLabel: string;
}

interface RegistrationOverviewComplaintRow {
  id: string;
  submittedAt: string;
  actorLabel: string;
  subject: string;
  category: string;
  relatedRegistrationId?: string;
  relatedRegistrationLabel?: string;
}

interface RegistrationOverviewEnrollmentRow {
  key: string;
  fullName: string;
  role: string;
  service: string;
  site: string;
  sessionLabel: string;
  sessionDate: string;
}

interface AdminRegistrationsSectionProps {
  adminSession: AdminSession | null;
  isDashboardSection: boolean;
  isRegistrationsSection: boolean;
  isPresencesSection: boolean;
  showRegistrationsView: boolean;
  showRegistrationsLandingView: boolean;
  showRegistrationRequestsView: boolean;
  showRegistrationPendingView: boolean;
  showRegistrationComplaintsView: boolean;
  showRegistrationEnrolledView: boolean;
  showRegistrationSessionsView: boolean;
  showRegistrationJournalView: boolean;
  showRegistrationCheckInsView: boolean;
  showRegistrationJourneyView: boolean;
  showRegistrationCntView: boolean;
  canAccessRegistrationsLandingView: boolean;
  canAccessRegistrationSessionsView: boolean;
  canAccessRegistrationJournalView: boolean;
  canAccessRegistrationCheckInsView: boolean;
  canAccessRegistrationJourneyView: boolean;
  canAccessRegistrationCntView: boolean;
  showOperationalDashboardPanel: boolean;
  showActivityAndMailPanels: boolean;
  showCheckInsLandingPanel: boolean;
  showValidationQueuePanel: boolean;
  setAdminView: Dispatch<SetStateAction<AdminView>>;
  setFeedback: (feedback: FeedbackState | null) => void;
  registrationSessionRows: RegistrationSessionRow[];
  registrations: RegistrationRecord[];
  validationQueue: ValidationQueueItem[];
  userAccounts: UserAccountDetails[];
  dashboardInsights: DashboardInsight;
  programs: TrainingProgram[];
  exportRegistrations: (mode?: 'all' | 'confirmed' | 'pending') => void;
  exportProgramRegistrations: (program: TrainingProgram, mode?: 'all' | 'confirmed' | 'pending') => void;
  confirmSessionRegistrations: (
    row: RegistrationSessionRow,
    selections?: Array<{ registrationId: string; participantIndexes?: number[] }>
  ) => Promise<boolean>;
  activityLogs: ActivityLog[];
  recentActivityLogs: ActivityLog[];
  recentMailJobs: MailJobRecord[];
  formatDateLabel: (value: string | Date) => string;
  formatDateTimeLabel: (value: string | Date) => string;
  activityRoleTone: (role: ActivityLog['actorRole']) => string;
  mailJobStatusTone: (status: MailJobRecord['status']) => string;
  getMailJobTimingLabel: (job: MailJobRecord) => string | null;
  checkInSessionRows: CheckInSessionRow[];
  selectedCheckInSession: CheckInSessionRow | null;
  setSelectedCheckInSessionKey: Dispatch<SetStateAction<string>>;
  selectedCheckInSessionAttendanceSheetDocument: SessionGeneratedDocument | null;
  selectedCheckInSessionGeneratedSummary: GeneratedSummary;
  selectedCheckInSessionGeneratedDocumentMap: Map<string, SessionGeneratedDocument>;
  handleSessionDocumentGeneration: (
    mode?: 'all' | 'missing' | 'attendance_only' | 'candidate_only' | 'certificate_only'
  ) => void;
  handleSessionDocumentArchive: () => void;
  handleSessionDocumentArchivePurge: () => void;
  handleSessionDocumentZipDownload: () => void;
  handleCheckInSessionStatus: (completed: boolean) => void;
  handleCheckInDocumentGeneration: (
    checkInId: string,
    mode?: 'all' | 'bundle_only' | 'certificate_only'
  ) => void;
  handleCheckInParticipantCheckOut: (record: CheckInRecord, checkedOut: boolean) => void;
  hasRequiredCheckInAnswers: (answers: Record<string, unknown>, requiredKeys: string[]) => boolean;
  isNonTechnicalCompetencyGridComplete: (record: CheckInRecord) => boolean;
  pendingManagerQueue: ValidationQueueItem[];
  pendingHeadQueue: ValidationQueueItem[];
  selectedRegistrationSession: RegistrationSessionRow | null;
  setSelectedRegistrationSessionKey: Dispatch<SetStateAction<string>>;
  registrationSessionScope: RegistrationSessionScope;
  setRegistrationSessionScope: Dispatch<SetStateAction<RegistrationSessionScope>>;
  duplicateRiskMap: Map<string, DuplicateRisk[]>;
  exportSessionRegistrations: (row: RegistrationSessionRow, mode?: 'all' | 'confirmed' | 'pending') => void;
  selectedRegistrationSessionCheckIns: CheckInRecord[];
  selectedRegistrationSessionTimelineEntries: DocumentTimelineEntry[];
  documentTimelineEntries: DocumentTimelineEntry[];
  queueDocumentDeliveryMail: (input: {
    document: DocumentTimelineEntry['document'];
    program: TrainingProgram;
    session: TrainingSession;
    recipients: string[];
    stage: DocumentTimelineEntry['assignment']['stage'];
    timing?: DocumentTimelineEntry['timing'];
    recipientCount: number;
  }) => Promise<void>;
  markDocumentDeliveryStatus: (input: {
    entry: DocumentTimelineEntry;
    channel: 'email' | 'pdf' | 'tablet';
    status: 'sent' | 'failed' | 'generated' | 'opened';
    note: string;
  }) => Promise<void>;
  journeyProgramForm: ProgramFormState;
  selectJourneyProgram: (programId: string) => void;
  moveProgramJourneyStep: (stepId: string, direction: 'up' | 'down') => void;
  removeProgramJourneyStep: (stepId: string) => void;
  addProgramJourneyFixedStep: (fixedStep: CheckInJourneyFixedStep, rank: number) => void;
  addProgramJourneyCustomStep: (documentId: string, rank: number, adminFunction: string) => void;
  updateProgramJourneyCustomFunction: (stepId: string, adminFunction: string) => void;
  saveJourneyProgramConfiguration: () => Promise<void>;
  journeyCustomDocuments: DocumentTemplate[];
  checkInNonTechnicalCompetencies: CheckInNonTechnicalCompetency[];
  updateCheckInNonTechnicalCompetency: (competencyId: string, label: string) => void;
  addCheckInNonTechnicalCompetency: () => void;
  removeCheckInNonTechnicalCompetency: (competencyId: string) => void;
  saveCheckInNonTechnicalCompetencies: () => Promise<void>;
}

const VISITOR_CATEGORY_ORDER: VisitorCategory[] = [
  'ghef_medical',
  'ghef_paramedical',
  'external_medical',
  'external_paramedical',
];

function buildParticipantIdentityKey(firstName: string, lastName: string, email?: string) {
  const normalizedEmail = email?.trim().toLocaleLowerCase('fr');
  if (normalizedEmail) {
    return `email:${normalizedEmail}`;
  }

  return `name:${firstName.trim().toLocaleLowerCase('fr')}::${lastName.trim().toLocaleLowerCase('fr')}`;
}

function adminViewMatchesOverviewButton(
  view: 'registration_requests' | 'registration_pending' | 'registration_complaints' | 'registration_enrolled',
  showRegistrationRequestsView: boolean,
  showRegistrationPendingView: boolean,
  showRegistrationComplaintsView: boolean,
  showRegistrationEnrolledView: boolean
) {
  switch (view) {
    case 'registration_requests':
      return showRegistrationRequestsView;
    case 'registration_pending':
      return showRegistrationPendingView;
    case 'registration_complaints':
      return showRegistrationComplaintsView;
    case 'registration_enrolled':
      return showRegistrationEnrolledView;
  }
}

function getActiveParticipantEntries(registration: Pick<RegistrationRecord, 'participants'>) {
  return (registration.participants ?? [])
    .map((participant, index) => ({ participant, index }))
    .filter(({ participant }) => !isRegistrationParticipantCancelled(participant));
}

export default function AdminRegistrationsSection({
  adminSession,
  isDashboardSection,
  isRegistrationsSection,
  isPresencesSection,
  showRegistrationsView,
  showRegistrationsLandingView,
  showRegistrationRequestsView,
  showRegistrationPendingView,
  showRegistrationComplaintsView,
  showRegistrationEnrolledView,
  showRegistrationSessionsView,
  showRegistrationJournalView,
  showRegistrationCheckInsView,
  showRegistrationJourneyView,
  showRegistrationCntView,
  canAccessRegistrationsLandingView,
  canAccessRegistrationSessionsView,
  canAccessRegistrationJournalView,
  canAccessRegistrationCheckInsView,
  canAccessRegistrationJourneyView,
  canAccessRegistrationCntView,
  showOperationalDashboardPanel,
  showActivityAndMailPanels,
  showCheckInsLandingPanel,
  showValidationQueuePanel,
  setAdminView,
  setFeedback,
  registrationSessionRows,
  registrations,
  validationQueue,
  userAccounts,
  dashboardInsights,
  programs,
  exportRegistrations,
  exportProgramRegistrations,
  confirmSessionRegistrations,
  activityLogs,
  recentActivityLogs,
  recentMailJobs,
  formatDateLabel,
  formatDateTimeLabel,
  activityRoleTone,
  mailJobStatusTone,
  getMailJobTimingLabel,
  checkInSessionRows,
  selectedCheckInSession,
  setSelectedCheckInSessionKey,
  selectedCheckInSessionAttendanceSheetDocument,
  selectedCheckInSessionGeneratedSummary,
  selectedCheckInSessionGeneratedDocumentMap,
  handleSessionDocumentGeneration,
  handleSessionDocumentArchive,
  handleSessionDocumentArchivePurge,
  handleSessionDocumentZipDownload,
  handleCheckInSessionStatus,
  handleCheckInDocumentGeneration,
  handleCheckInParticipantCheckOut,
  hasRequiredCheckInAnswers,
  isNonTechnicalCompetencyGridComplete,
  pendingManagerQueue,
  pendingHeadQueue,
  selectedRegistrationSession,
  setSelectedRegistrationSessionKey,
  registrationSessionScope,
  setRegistrationSessionScope,
  duplicateRiskMap,
  exportSessionRegistrations,
  selectedRegistrationSessionCheckIns,
  selectedRegistrationSessionTimelineEntries,
  documentTimelineEntries,
  queueDocumentDeliveryMail,
  markDocumentDeliveryStatus,
  journeyProgramForm,
  selectJourneyProgram,
  moveProgramJourneyStep,
  removeProgramJourneyStep,
  addProgramJourneyFixedStep,
  addProgramJourneyCustomStep,
  updateProgramJourneyCustomFunction,
  saveJourneyProgramConfiguration,
  journeyCustomDocuments,
  checkInNonTechnicalCompetencies,
  updateCheckInNonTechnicalCompetency,
  addCheckInNonTechnicalCompetency,
  removeCheckInNonTechnicalCompetency,
  saveCheckInNonTechnicalCompetencies,
}: AdminRegistrationsSectionProps) {
  const isConferencesSite = isSoireesVariant();
  const [journeyInsertionRank, setJourneyInsertionRank] = useState('1');
  const [journeyFixedStepToAdd, setJourneyFixedStepToAdd] = useState('');
  const [journeyCustomDocumentId, setJourneyCustomDocumentId] = useState('');
  const [journeyCustomFunction, setJourneyCustomFunction] = useState('');
  const [journalSearchTerm, setJournalSearchTerm] = useState('');
  const [journalChannelFilter, setJournalChannelFilter] = useState<'all' | 'email' | 'pdf' | 'tablet'>('all');
  const [journalStatusFilter, setJournalStatusFilter] = useState<
    'all' | 'planned' | 'generated' | 'sent' | 'opened' | 'failed'
  >('all');
  const [journalTimingFilter, setJournalTimingFilter] = useState<'all' | 'today' | 'past_due' | 'upcoming'>('all');
  const [trainerAttendanceCount, setTrainerAttendanceCount] = useState(0);
  const [isTrainerAttendanceLoading, setIsTrainerAttendanceLoading] = useState(false);
  const [sessionConfirmationRow, setSessionConfirmationRow] = useState<RegistrationSessionRow | null>(null);
  const [selectedConfirmationKeys, setSelectedConfirmationKeys] = useState<string[]>([]);
  const [isSubmittingSessionConfirmation, setIsSubmittingSessionConfirmation] = useState(false);

  const todayIsoDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
  const todaysRegistrationSessions = useMemo(
    () => registrationSessionRows.filter((row) => row.session.date === todayIsoDate),
    [registrationSessionRows, todayIsoDate]
  );
  const todaysCheckInSessions = useMemo(
    () => checkInSessionRows.filter((row) => row.session.date === todayIsoDate),
    [checkInSessionRows, todayIsoDate]
  );
  const totalActiveRegisteredParticipants = useMemo(
    () => registrations.reduce((total, registration) => total + countActiveRegistrationParticipants(registration), 0),
    [registrations]
  );
  const registrationSessionLookup = useMemo(
    () =>
      new Map(
        programs.flatMap((program) =>
          program.sessions.map((session) => [
            `${program.id}:${session.id}`,
            {
              programTitle: program.title,
              sessionDate: session.date,
              site: session.site,
              room: session.room,
            },
          ] as const)
        )
      ),
    [programs]
  );
  const complaintRows = useMemo<RegistrationOverviewComplaintRow[]>(
    () =>
      activityLogs
        .filter((log) => log.actionKey === 'user_complaint_submitted')
        .map((log) => {
          const details =
            typeof log.details === 'object' && log.details !== null ? (log.details as Record<string, unknown>) : {};
          return {
            id: log.id,
            submittedAt: log.occurredAt,
            actorLabel: log.actorLabel || 'Utilisateur',
            subject: log.targetLabel || 'Réclamation sans objet',
            category: typeof details.category === 'string' ? details.category : 'Non renseignée',
            relatedRegistrationId:
              typeof details.relatedRegistrationId === 'string' ? details.relatedRegistrationId : undefined,
            relatedRegistrationLabel:
              typeof details.relatedRegistrationLabel === 'string' ? details.relatedRegistrationLabel : undefined,
          };
        }),
    [activityLogs]
  );
  const enrolledRows = useMemo<RegistrationOverviewEnrollmentRow[]>(() => {
    return registrations
      .filter((registration) => registration.workflowStatus === 'confirmed')
      .flatMap((registration) => {
        const sessionInfo = registrationSessionLookup.get(`${registration.programId}:${registration.sessionId}`);
        return getActiveRegistrationParticipants(registration).map((participant, index) => ({
          key: `${registration.id}:${participant.email || `${participant.firstName}-${participant.lastName}`}:${index}`,
          fullName: `${participant.firstName} ${participant.lastName}`.trim() || participant.email || 'Participant',
          role: participant.role || 'Non renseigné',
          service: participant.service || 'Non renseigné',
          site: participant.site || sessionInfo?.site || 'Non renseigné',
          sessionLabel: sessionInfo
            ? `${sessionInfo.programTitle} · ${formatDateLabel(sessionInfo.sessionDate)}`
            : 'Session non retrouvée',
          sessionDate: sessionInfo?.sessionDate || '',
        }));
      })
      .sort((left, right) => {
        const dateSort = left.sessionDate.localeCompare(right.sessionDate);
        if (dateSort !== 0) {
          return dateSort;
        }

        return left.fullName.localeCompare(right.fullName, 'fr');
      });
  }, [formatDateLabel, registrationSessionLookup, registrations]);
  const selectedSessionRegistrations = useMemo(() => {
    if (!selectedCheckInSession) {
      return [];
    }

    return registrations.filter(
      (registration) =>
        registration.programId === selectedCheckInSession.program.id &&
        registration.sessionId === selectedCheckInSession.session.id &&
        registration.cancellationStatus !== 'approved'
    );
  }, [registrations, selectedCheckInSession]);
  const selectedSessionConfirmedParticipants = useMemo(
    () =>
      selectedSessionRegistrations
        .filter((registration) => registration.workflowStatus === 'confirmed')
        .flatMap((registration) => getActiveRegistrationParticipants(registration)),
    [selectedSessionRegistrations]
  );
  const selectedSessionPendingParticipants = useMemo(
    () =>
      selectedSessionRegistrations
        .filter((registration) => registration.workflowStatus !== 'confirmed')
        .flatMap((registration) => getActiveRegistrationParticipants(registration)),
    [selectedSessionRegistrations]
  );
  const selectedSessionCancellationRequests = useMemo(
    () => selectedSessionRegistrations.flatMap((registration) => getRequestedRegistrationParticipants(registration)),
    [selectedSessionRegistrations]
  );
  const sessionConfirmationCandidates = useMemo<SessionConfirmationCandidate[]>(() => {
    if (!sessionConfirmationRow) {
      return [];
    }

    return sessionConfirmationRow.registrations
      .filter((registration) => registration.workflowStatus !== 'confirmed')
      .flatMap((registration) =>
        getActiveParticipantEntries(registration).map(({ participant, index }) => ({
          registrationId: registration.id,
          participantIndex: index,
          participantLabel: getRegistrationParticipantLabel(participant),
          role: participant.role.trim() || 'Non renseigné',
          site: participant.site.trim() || registration.requesterSite || 'Non renseigné',
          service: participant.service.trim() || registration.requesterService || 'Non renseigné',
          requesterLabel: registration.requesterName || registration.requesterEmail || 'Demandeur',
        }))
      );
  }, [sessionConfirmationRow]);
  const selectedSessionMissingCheckInParticipants = useMemo(() => {
    if (!selectedCheckInSession) {
      return [];
    }

    const seenCheckIns = new Set(
      selectedCheckInSession.checkIns.map((record) =>
        buildParticipantIdentityKey(record.firstName, record.lastName, record.email)
      )
    );

    return selectedSessionConfirmedParticipants.filter(
      (participant) =>
        !seenCheckIns.has(buildParticipantIdentityKey(participant.firstName, participant.lastName, participant.email))
    );
  }, [selectedCheckInSession, selectedSessionConfirmedParticipants]);
  const selectedSessionIncompleteCheckIns = useMemo(() => {
    if (!selectedCheckInSession) {
      return [];
    }

    return selectedCheckInSession.checkIns
      .map((record) => {
        const missingItems: string[] = [];

        if (record.imageConsent !== 'accepted' && record.imageConsent !== 'refused') {
          missingItems.push('consentement image');
        }
        if (!record.signatureDataUrl) {
          missingItems.push('signature');
        }
        if (!hasRequiredCheckInAnswers(record.fiapStartAnswers, ['completed'])) {
          missingItems.push('objectifs début');
        }
        if (!hasRequiredCheckInAnswers(record.preTestAnswers, ['completed'])) {
          missingItems.push('pré-test');
        }
        if (!hasRequiredCheckInAnswers(record.postTestAnswers, ['completed'])) {
          missingItems.push('post-test');
        }
        if (!hasRequiredCheckInAnswers(record.fiapEndAnswers, ['completed'])) {
          missingItems.push('bilan objectifs');
        }
        if (!isNonTechnicalCompetencyGridComplete(record)) {
          missingItems.push('CNT');
        }
        if (!hasRequiredCheckInAnswers(record.satisfactionAnswers, ['completed'])) {
          missingItems.push('satisfaction');
        }

        return {
          record,
          missingItems,
        };
      })
      .filter((entry) => entry.missingItems.length > 0);
  }, [hasRequiredCheckInAnswers, isNonTechnicalCompetencyGridComplete, selectedCheckInSession]);
  const selectedCheckInSessionGeneratedDocuments = useMemo(
    () => Array.from(selectedCheckInSessionGeneratedDocumentMap.values()),
    [selectedCheckInSessionGeneratedDocumentMap]
  );
  const selectedCheckInSessionArchivedDocumentCount = useMemo(
    () => selectedCheckInSessionGeneratedDocuments.filter((document) => document.status === 'archived').length,
    [selectedCheckInSessionGeneratedDocuments]
  );
  const selectedCheckInSessionReadyDocumentCount = useMemo(
    () =>
      selectedCheckInSessionGeneratedDocuments.filter((document) =>
        ['generated', 'queued', 'sent'].includes(document.status)
      ).length,
    [selectedCheckInSessionGeneratedDocuments]
  );
  const sessionValidationItems = useMemo(() => {
    const expectedCount = selectedSessionConfirmedParticipants.length;
    const checkInCount = selectedCheckInSession?.checkIns.length ?? 0;
    const documentsReady =
      Boolean(selectedCheckInSessionAttendanceSheetDocument) &&
      selectedCheckInSessionGeneratedSummary.candidateBundlesMissing === 0 &&
      selectedCheckInSessionGeneratedSummary.certificatesMissing === 0;

    return [
      {
        label: 'Inscriptions confirmées',
        value:
          expectedCount > 0
            ? `${expectedCount} candidat${expectedCount > 1 ? 's' : ''} attendu${expectedCount > 1 ? 's' : ''}`
            : 'Aucun candidat confirmé',
        ok: expectedCount > 0,
      },
      {
        label: 'Parcours candidats',
        value:
          expectedCount > 0
            ? `${checkInCount}/${expectedCount} émargé${expectedCount > 1 ? 's' : ''}`
            : `${checkInCount} passage${checkInCount > 1 ? 's' : ''} saisi${checkInCount > 1 ? 's' : ''}`,
        ok: selectedSessionMissingCheckInParticipants.length === 0 && selectedSessionIncompleteCheckIns.length === 0,
      },
      {
        label: 'Émargement formateurs',
        value: isTrainerAttendanceLoading
          ? 'Chargement...'
          : `${trainerAttendanceCount} formateur${trainerAttendanceCount > 1 ? 's' : ''} signé${trainerAttendanceCount > 1 ? 's' : ''}`,
        ok: trainerAttendanceCount > 0,
      },
      {
        label: 'Documents de session',
        value: `${selectedCheckInSessionReadyDocumentCount} prêt(s), ${selectedCheckInSessionArchivedDocumentCount} archivé(s)`,
        ok: documentsReady,
      },
      {
        label: 'Clôture de session',
        value: selectedCheckInSession?.status ? 'Session marquée comme traitée' : 'Session encore ouverte',
        ok: Boolean(selectedCheckInSession?.status),
      },
    ];
  }, [
    isTrainerAttendanceLoading,
    selectedCheckInSession,
    selectedCheckInSessionArchivedDocumentCount,
    selectedCheckInSessionAttendanceSheetDocument,
    selectedCheckInSessionGeneratedSummary.candidateBundlesMissing,
    selectedCheckInSessionGeneratedSummary.certificatesMissing,
    selectedCheckInSessionReadyDocumentCount,
    selectedSessionConfirmedParticipants.length,
    selectedSessionIncompleteCheckIns.length,
    selectedSessionMissingCheckInParticipants.length,
    trainerAttendanceCount,
  ]);

  useEffect(() => {
    let cancelled = false;

    if (!selectedCheckInSession) {
      setTrainerAttendanceCount(0);
      setIsTrainerAttendanceLoading(false);
      return undefined;
    }

    setIsTrainerAttendanceLoading(true);
    void fetchCheckInTrainerAttendance(selectedCheckInSession.session.id)
      .then((records) => {
        if (!cancelled) {
          setTrainerAttendanceCount(records.length);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsTrainerAttendanceLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCheckInSession]);

  useEffect(() => {
    if (!sessionConfirmationRow) {
      return;
    }

    const nextAvailableKeys = sessionConfirmationCandidates.map(
      (candidate) => `${candidate.registrationId}:${candidate.participantIndex}`
    );
    setSelectedConfirmationKeys((current) => current.filter((key) => nextAvailableKeys.includes(key)));
  }, [sessionConfirmationCandidates, sessionConfirmationRow]);

  const filteredDocumentTimelineEntries = useMemo(() => {
    const normalizedSearchTerm = journalSearchTerm.trim().toLocaleLowerCase('fr');

    return documentTimelineEntries.filter((entry) => {
      if (normalizedSearchTerm) {
        const haystack = [
          entry.program.title,
          entry.session.site,
          entry.session.room,
          entry.document.title,
          entry.timingLabel,
          DOCUMENT_STAGE_LABELS[entry.assignment.stage],
        ]
          .join(' ')
          .toLocaleLowerCase('fr');

        if (!haystack.includes(normalizedSearchTerm)) {
          return false;
        }
      }

      if (journalChannelFilter !== 'all') {
        const hasMatchingChannel = Object.values(entry.channelStatuses).some(
          (status) => status && status.channel === journalChannelFilter
        );
        if (!hasMatchingChannel) {
          return false;
        }
      }

      if (journalStatusFilter !== 'all') {
        const hasMatchingStatus = Object.values(entry.channelStatuses).some((status) => {
          if (!status) {
            return false;
          }

          if (journalStatusFilter === 'planned') {
            return status.source === 'planned' || status.status === 'planned';
          }

          return status.status === journalStatusFilter;
        });

        if (!hasMatchingStatus) {
          return false;
        }
      }

      if (journalTimingFilter !== 'all') {
        const targetDate = entry.targetDate ? new Date(entry.targetDate) : null;
        const targetDateKey = targetDate ? targetDate.toISOString().slice(0, 10) : '';

        if (journalTimingFilter === 'today' && targetDateKey !== todayIsoDate) {
          return false;
        }

        if (journalTimingFilter === 'past_due' && (!targetDateKey || targetDateKey >= todayIsoDate)) {
          return false;
        }

        if (journalTimingFilter === 'upcoming' && (!targetDateKey || targetDateKey <= todayIsoDate)) {
          return false;
        }
      }

      return true;
    });
  }, [documentTimelineEntries, journalChannelFilter, journalSearchTerm, journalStatusFilter, journalTimingFilter, todayIsoDate]);
  const journeyRanks = useMemo(
    () =>
      Array.from(
        {
          length: Math.max(1, journeyProgramForm.checkInJourneySteps.length + 1) },
        (_, index) => ({
          value: String(index + 1),
          label: `Rang ${index + 1}` })
      ),
    [journeyProgramForm.checkInJourneySteps.length]
  );
  const missingFixedJourneySteps = useMemo(
    () =>
      ([
        'emargement',
        'fiap-debut',
        'pre-test',
        'post-test',
        'fiap-fin',
        'competences-non-tech',
        'satisfaction',
      ] as CheckInJourneyFixedStep[]).filter(
        (step) =>
          !journeyProgramForm.checkInJourneySteps.some(
            (item) => item.kind === 'fixed' && item.fixedStep === step
          )
      ),
    [journeyProgramForm.checkInJourneySteps]
  );
  const availableJourneyCustomDocuments = useMemo(
    () =>
      journeyCustomDocuments.filter(
        (document) =>
          !journeyProgramForm.checkInJourneySteps.some(
            (item) => item.kind === 'custom' && item.documentId === document.id
          )
      ),
    [journeyCustomDocuments, journeyProgramForm.checkInJourneySteps]
  );

  const openSessionConfirmationModal = (row: RegistrationSessionRow) => {
    const defaultKeys = row.registrations
      .filter((registration) => registration.workflowStatus !== 'confirmed')
      .flatMap((registration) =>
        getActiveParticipantEntries(registration).map(({ index }) => `${registration.id}:${index}`)
      );

    if (defaultKeys.length === 0) {
      setFeedback({
        tone: 'success',
        message: 'Toutes les demandes de cette session sont déjà confirmées.',
      });
      return;
    }

    setSessionConfirmationRow(row);
    setSelectedConfirmationKeys(defaultKeys);
  };

  const closeSessionConfirmationModal = (force = false) => {
    if (isSubmittingSessionConfirmation && !force) {
      return;
    }

    setSessionConfirmationRow(null);
    setSelectedConfirmationKeys([]);
  };

  const toggleSessionConfirmationCandidate = (key: string, checked: boolean) => {
    setSelectedConfirmationKeys((current) =>
      checked ? Array.from(new Set([...current, key])) : current.filter((item) => item !== key)
    );
  };

  const handleSessionConfirmationSubmit = async () => {
    if (!sessionConfirmationRow) {
      return;
    }

    const selectionsByRegistration = new Map<string, number[]>();
    selectedConfirmationKeys.forEach((key) => {
      const [registrationId, participantIndexRaw] = key.split(':');
      const participantIndex = Number.parseInt(participantIndexRaw ?? '', 10);
      if (!registrationId || !Number.isInteger(participantIndex) || participantIndex < 0) {
        return;
      }

      const existing = selectionsByRegistration.get(registrationId) ?? [];
      existing.push(participantIndex);
      selectionsByRegistration.set(registrationId, existing);
    });

    const selections = Array.from(selectionsByRegistration.entries()).map(([registrationId, participantIndexes]) => ({
      registrationId,
      participantIndexes: participantIndexes.sort((left, right) => left - right),
    }));

    if (selections.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Merci de cocher au moins un candidat à confirmer.',
      });
      return;
    }

    setIsSubmittingSessionConfirmation(true);
    const confirmed = await confirmSessionRegistrations(sessionConfirmationRow, selections);
    setIsSubmittingSessionConfirmation(false);
    if (confirmed) {
      closeSessionConfirmationModal(true);
    }
  };

  if (!showRegistrationsView) {
    return null;
  }

  const workspaceTitle = showRegistrationJourneyView
    ? isConferencesSite
      ? 'Parcours participant'
      : 'Déroulé du Jour J'
    : showRegistrationCntView
      ? 'CNT'
    : showRegistrationCheckInsView
      ? 'Check-in'
      : showRegistrationRequestsView
        ? 'Demandes d’inscription'
      : showRegistrationPendingView
        ? 'Inscriptions en attente'
      : showRegistrationComplaintsView
        ? 'Réclamations'
      : showRegistrationEnrolledView
        ? 'Inscrits confirmés'
      : showRegistrationSessionsView
        ? 'Sessions'
        : showRegistrationJournalView
          ? 'Journal documentaire'
          : isPresencesSection
            ? 'Check-in'
            : isDashboardSection
              ? 'Pilotage des inscriptions'
      : 'Inscriptions';

  const registrationOverviewButtons = [
    { view: 'registration_requests' as const, label: 'Demandes', value: registrations.length },
    { view: 'registration_pending' as const, label: 'En attente', value: validationQueue.length },
    { view: 'registration_complaints' as const, label: 'Réclamations', value: complaintRows.length },
    { view: 'registration_enrolled' as const, label: 'Inscrits', value: totalActiveRegisteredParticipants },
  ];

  const registrationTabItems: Array<{ value: 'overview' | 'sessions'; label: string }> = [
    ...(canAccessRegistrationsLandingView ? [{ value: 'overview' as const, label: 'Vue d’ensemble' }] : []),
    ...(canAccessRegistrationSessionsView ? [{ value: 'sessions' as const, label: 'Sessions' }] : []),
  ];

  const presenceTabItems: Array<{ value: 'checkins' | 'journey' | 'cnt' | 'journal'; label: string }> = [
    ...(canAccessRegistrationCheckInsView ? [{ value: 'checkins' as const, label: 'Check-in' }] : []),
    ...(canAccessRegistrationJourneyView
      ? [{ value: 'journey' as const, label: isConferencesSite ? 'Parcours participant' : 'Déroulé du Jour J' }]
      : []),
    ...(canAccessRegistrationCntView ? [{ value: 'cnt' as const, label: 'CNT' }] : []),
    ...(canAccessRegistrationJournalView ? [{ value: 'journal' as const, label: 'Journal documentaire' }] : []),
  ];

  const sharedTabItems: Array<{ value: 'overview' | 'sessions' | 'checkins' | 'journey' | 'cnt' | 'journal'; label: string }> = [
    ...(canAccessRegistrationsLandingView ? [{ value: 'overview' as const, label: 'Vue d’ensemble' }] : []),
    ...(canAccessRegistrationSessionsView ? [{ value: 'sessions' as const, label: 'Sessions' }] : []),
    ...(canAccessRegistrationJournalView ? [{ value: 'journal' as const, label: 'Journal documentaire' }] : []),
    ...(canAccessRegistrationCheckInsView ? [{ value: 'checkins' as const, label: 'Check-in' }] : []),
    ...(canAccessRegistrationJourneyView
      ? [{ value: 'journey' as const, label: isConferencesSite ? 'Parcours participant' : 'Déroulé du Jour J' }]
      : []),
    ...(canAccessRegistrationCntView ? [{ value: 'cnt' as const, label: 'CNT' }] : []),
  ];

  const registrationShellClassName = isPresencesSection
    ? 'registration-checkin-admin-shell'
    : 'registration-operations-admin-shell';

  return (
    <section className={`mt-8 space-y-8 ${registrationShellClassName}`}>
      <AdminSectionTabs
        items={
          isRegistrationsSection
            ? registrationTabItems
            : isPresencesSection
              ? presenceTabItems
              : sharedTabItems
        }
        activeValue={
          showRegistrationJournalView
            ? 'journal'
            : showRegistrationCheckInsView
                ? 'checkins'
                : showRegistrationCntView
                  ? 'cnt'
                : showRegistrationJourneyView
                  ? 'journey'
                  : showRegistrationSessionsView
                    ? 'sessions'
                  : 'overview'
        }
        onChange={(value) => {
          if (value === 'sessions') {
            setAdminView('registration_sessions');
            return;
          }

          if (value === 'journal') {
            setAdminView('registration_journal');
            return;
          }

          if (value === 'checkins') {
            setAdminView('registration_checkins');
            return;
          }

          if (value === 'cnt') {
            setAdminView('registration_cnt');
            return;
          }

          if (value === 'journey') {
            setAdminView('registration_journey');
            return;
          }

          setAdminView('registrations');
        }}
      />

      <section className="zone-panel zone-panel-emerald">
        {!(isRegistrationsSection && showRegistrationSessionsView) && (
          <>
            <WorkspaceHeader
              eyebrow="Pilotage"
              title={workspaceTitle}
              icon={<UsersRound className="h-5 w-5" />}
              tone="emerald"
              actions={!showRegistrationCheckInsView && !showRegistrationJourneyView && !showRegistrationCntView ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={exportRegistrations}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
                  >
                    <Download className="h-4 w-4" />
                    Exporter les inscriptions
                  </button>
                  {adminSession?.role === 'admin' && (
                    <Link
                      to="/admin/utilisateurs"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
                    >
                      <UserCog className="h-4 w-4" />
                      Comptes utilisateurs
                    </Link>
                  )}
                </div>
              ) : undefined}
            />

            {isRegistrationsSection && (
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {registrationOverviewButtons.map((item) => {
                  const isActive = adminViewMatchesOverviewButton(
                    item.view,
                    showRegistrationRequestsView,
                    showRegistrationPendingView,
                    showRegistrationComplaintsView,
                    showRegistrationEnrolledView
                  );

                  return (
                    <button
                      key={item.view}
                      type="button"
                      onClick={() => setAdminView(item.view)}
                      className={`rounded-[1.2rem] border px-4 py-4 text-left transition ${
                        isActive
                          ? 'border-emerald-400/28 bg-[var(--badge-ok-bg)] shadow-sm ring-1 ring-inset ring-emerald-400/18'
                          : 'border-[var(--bd)] bg-[var(--bg-surface)] hover:border-emerald-400/24 hover:bg-[var(--bg-raised)]'
                      }`}
                    >
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">{item.label}</p>
                      <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{item.value}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {showRegistrationJourneyView && (
          <div className="mt-6 space-y-6">
            <section className="inset-card">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_auto] lg:items-end">
                <SelectField
                  label="Formation à configurer"
                  value={journeyProgramForm.id ?? programs[0]?.id ?? ''}
                  onChange={(value) => selectJourneyProgram(value)}
                  options={programs.map((program) => ({
                    value: program.id,
                    label: program.title }))}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void saveJourneyProgramConfiguration()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400"
                  >
                    <Save className="h-4 w-4" />
                    Enregistrer le déroulé
                  </button>
                </div>
              </div>

              <div className="mt-5 rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                <div className="grid gap-3 md:grid-cols-[5rem_minmax(0,1.1fr)_minmax(0,1.1fr)_auto]">
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-1)]">Rang</div>
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-1)]">Étape</div>
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-1)]">Fonction</div>
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-1)]">Actions</div>
                </div>

                <div className="mt-4 space-y-3">
                  {journeyProgramForm.checkInJourneySteps.map((step, index) => {
                    const isFixed = step.kind === 'fixed' && Boolean(step.fixedStep);
                    const stepLabel = isFixed
                      ? getFixedJourneyStepLabel(step.fixedStep!)
                      : availableJourneyCustomDocuments
                          .concat(journeyCustomDocuments)
                          .find((document) => document.id === step.documentId)?.title ??
                        'Document de parcours';
                    const stepFunction = isFixed
                      ? getFixedJourneyStepFunction(step.fixedStep!)
                      : step.adminFunction?.trim() || 'Étape documentaire personnalisée.';

                    return (
                      <div
                        key={step.id}
                        className="grid gap-3 rounded-[1.2rem] border border-[var(--bd)] bg-white/[0.04] p-4 md:grid-cols-[5rem_minmax(0,1.1fr)_minmax(0,1.1fr)_auto] md:items-center"
                      >
                        <div className="inline-flex h-10 items-center justify-center rounded-xl bg-cyan-500/12 text-sm font-bold text-[var(--accent)] ring-1 ring-inset ring-cyan-400/20">
                          {index + 1}
                        </div>
                        <div>
                          <p className="font-semibold text-[var(--tx-1)]">{stepLabel}</p>
                          {!isFixed ? (
                            <p className="mt-1 text-xs text-[var(--tx-1)]">Document du parcours Jour J</p>
                          ) : null}
                        </div>
                        <div>
                          {isFixed ? (
                            <p className="text-sm font-semibold leading-6 text-[var(--tx-1)]">{stepFunction}</p>
                          ) : (
                            <Field
                              label="Fonction personnalisée"
                              value={step.adminFunction ?? ''}
                              onChange={(value) => updateProgramJourneyCustomFunction(step.id, value)}
                            />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 md:justify-end">
                          <button
                            type="button"
                            onClick={() => moveProgramJourneyStep(step.id, 'up')}
                            disabled={index === 0}
                            className="inline-flex items-center justify-center rounded-lg border border-[var(--bd)] bg-white/[0.05] p-2 text-[var(--tx-2)] transition hover:bg-white/[0.09] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveProgramJourneyStep(step.id, 'down')}
                            disabled={index === journeyProgramForm.checkInJourneySteps.length - 1}
                            className="inline-flex items-center justify-center rounded-lg border border-[var(--bd)] bg-white/[0.05] p-2 text-[var(--tx-2)] transition hover:bg-white/[0.09] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeProgramJourneyStep(step.id)}
                            className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 bg-[var(--badge-err-bg)] px-3 py-2 text-sm text-red-200 transition hover:bg-[var(--badge-err-bg)]"
                          >
                            <Trash2 className="h-4 w-4" />
                            {isFixed ? 'Retirer' : 'Supprimer'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="inset-card">
              <div className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                  <p className="text-sm font-semibold text-[var(--tx-1)]">Ajouter une étape prédéfinie</p>
                  <p className="mt-1 text-sm text-[var(--tx-1)]">
                    Réactive une étape standard si elle a été retirée du parcours de cette formation.
                  </p>
                  <div className="mt-4 grid gap-3">
                    <SelectField
                      label="Étape disponible"
                      value={journeyFixedStepToAdd}
                      onChange={setJourneyFixedStepToAdd}
                      options={[
                        { value: '', label: 'Choisir une étape' },
                        ...missingFixedJourneySteps.map((step) => ({
                          value: step,
                          label: getFixedJourneyStepLabel(step) })),
                      ]}
                    />
                    <SelectField
                      label="Placer au rang"
                      value={journeyInsertionRank}
                      onChange={setJourneyInsertionRank}
                      options={journeyRanks}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!journeyFixedStepToAdd) {
                          return;
                        }

                        addProgramJourneyFixedStep(
                          journeyFixedStepToAdd as CheckInJourneyFixedStep,
                          Number(journeyInsertionRank) || 1
                        );
                        setJourneyFixedStepToAdd('');
                      }}
                      disabled={!journeyFixedStepToAdd}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Plus className="h-4 w-4" />
                      Ajouter l’étape
                    </button>
                  </div>
                </div>

                <div className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                  <p className="text-sm font-semibold text-[var(--tx-1)]">Ajouter un document de parcours</p>
                  <p className="mt-1 text-sm text-[var(--tx-1)]">
                    Choisissez un document pédagogique ou administratif du parcours et placez-le au rang souhaité.
                  </p>
                  <div className="mt-4 grid gap-3">
                    <SelectField
                      label="Document du parcours"
                      value={journeyCustomDocumentId}
                      onChange={setJourneyCustomDocumentId}
                      options={[
                        { value: '', label: 'Choisir un document' },
                        ...availableJourneyCustomDocuments.map((document) => ({
                          value: document.id,
                          label: document.title })),
                      ]}
                    />
                    <SelectField
                      label="Placer au rang"
                      value={journeyInsertionRank}
                      onChange={setJourneyInsertionRank}
                      options={journeyRanks}
                    />
                    <Field
                      label="Fonction affichée dans le back-office (optionnel)"
                      value={journeyCustomFunction}
                      onChange={setJourneyCustomFunction}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!journeyCustomDocumentId) {
                          return;
                        }

                        addProgramJourneyCustomStep(
                          journeyCustomDocumentId,
                          Number(journeyInsertionRank) || 1,
                          journeyCustomFunction
                        );
                        setJourneyCustomDocumentId('');
                        setJourneyCustomFunction('');
                      }}
                      disabled={!journeyCustomDocumentId}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Plus className="h-4 w-4" />
                      Ajouter au déroulé
                    </button>
                  </div>
                </div>

              </div>
            </section>
          </div>
        )}

        {showRegistrationCntView && (
          <div className="mt-6 space-y-6">
            <section className="inset-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--tx-1)]">
                    Compétences non techniques affichées sur tablette
                  </p>
                  <p className="mt-1 text-sm text-[var(--tx-2)]">
                    Ajoutez, retirez ou renommez les compétences évaluées pendant le parcours candidat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void saveCheckInNonTechnicalCompetencies()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400"
                >
                  <Save className="h-4 w-4" />
                  Enregistrer la grille
                </button>
              </div>

              <div className="mt-5 space-y-3">
                {checkInNonTechnicalCompetencies.map((competency, index) => (
                  <div
                    key={competency.id}
                    className="grid gap-3 rounded-[1.05rem] border border-[var(--bd)] bg-white/[0.04] p-3 md:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:items-end"
                  >
                    <div className="inline-flex h-11 items-center justify-center rounded-xl bg-cyan-500/12 text-sm font-bold text-[var(--accent)] ring-1 ring-inset ring-cyan-400/20">
                      {index + 1}
                    </div>
                    <Field
                      label="Intitulé affiché sur tablette"
                      value={competency.label}
                      onChange={(value) => updateCheckInNonTechnicalCompetency(competency.id, value)}
                    />
                    <button
                      type="button"
                      onClick={() => removeCheckInNonTechnicalCompetency(competency.id)}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 bg-[var(--badge-err-bg)] px-3 py-2 text-sm text-red-200 transition hover:bg-[var(--badge-err-bg)]"
                    >
                      <Trash2 className="h-4 w-4" />
                      Supprimer
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addCheckInNonTechnicalCompetency}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-white/[0.1]"
              >
                <Plus className="h-4 w-4" />
                Ajouter une compétence
              </button>
            </section>
          </div>
        )}

        {showRegistrationRequestsView && (
          <section className="inset-card mt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[var(--tx-1)]">Demandes d’inscription</h3>
                <p className="mt-1 text-sm text-[var(--tx-2)]">
                  Une ligne par demande, avec le demandeur, la session visée et le nombre de participants concernés.
                </p>
              </div>
              <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                {registrations.length} demande(s)
              </span>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--bd)]">
              <table className="min-w-full divide-y divide-[var(--bd)] text-sm">
                <thead className="bg-[var(--card-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Demandeur</th>
                    <th className="px-3 py-3">Formation / session</th>
                    <th className="px-3 py-3">Participants</th>
                    <th className="px-3 py-3">Statut</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
                  {registrations
                    .slice()
                    .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt))
                    .map((registration) => {
                      const sessionInfo = registrationSessionLookup.get(`${registration.programId}:${registration.sessionId}`);
                      const sessionRow =
                        registrationSessionRows.find((row) => row.program.id === registration.programId && row.session.id === registration.sessionId) ??
                        null;

                      return (
                        <tr key={registration.id} className="align-top">
                          <td className="px-3 py-3 text-[var(--tx-2)]">{formatDateTimeLabel(registration.submittedAt)}</td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-[var(--tx-1)]">{registration.requesterName}</p>
                            <p className="mt-1 text-xs text-[var(--tx-3)]">{registration.requesterEmail}</p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-[var(--tx-1)]">{sessionInfo?.programTitle || 'Formation'}</p>
                            <p className="mt-1 text-xs text-[var(--tx-3)]">
                              {sessionInfo ? `${formatDateLabel(sessionInfo.sessionDate)} · ${sessionInfo.site}` : 'Session non retrouvée'}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-[var(--tx-2)]">{countActiveRegistrationParticipants(registration)}</td>
                          <td className="px-3 py-3">
                            <span className="inline-flex rounded-full border border-[var(--bd)] bg-[var(--bg-raised)] px-2.5 py-1 text-xs font-semibold text-[var(--tx-2)]">
                              {registration.workflowStatus}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            {sessionRow ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRegistrationSessionKey(sessionRow.key);
                                  setAdminView('registration_sessions');
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="inline-flex items-center rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                              >
                                Ouvrir la session
                              </button>
                            ) : (
                              <span className="text-xs text-[var(--tx-4)]">Session indisponible</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {showRegistrationPendingView && (
          <section className="inset-card mt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[var(--tx-1)]">Inscriptions en attente</h3>
                <p className="mt-1 text-sm text-[var(--tx-2)]">
                  Validations en attente du cadre ou du responsable, avec accès direct à la session concernée.
                </p>
              </div>
              <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                {validationQueue.length} en attente
              </span>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--bd)]">
              <table className="min-w-full divide-y divide-[var(--bd)] text-sm">
                <thead className="bg-[var(--card-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    <th className="px-3 py-3">Demandeur</th>
                    <th className="px-3 py-3">Formation / session</th>
                    <th className="px-3 py-3">Participants</th>
                    <th className="px-3 py-3">Action attendue</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
                  {validationQueue.map((item) => {
                    const sessionRow =
                      registrationSessionRows.find(
                        (row) => row.program.id === item.program.id && row.session.id === item.session.id
                      ) ?? null;

                    return (
                      <tr key={item.registration.id} className="align-top">
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[var(--tx-1)]">{item.registration.requesterName}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">{item.registration.requesterEmail}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[var(--tx-1)]">{item.program.title}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">
                            {formatDateLabel(item.session.date)} · {item.session.site}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{item.candidateCount}</td>
                        <td className="px-3 py-3">
                          <span className="inline-flex rounded-full border border-amber-400/20 bg-[var(--badge-warn-bg)] px-2.5 py-1 text-xs font-semibold text-amber-200">
                            {item.requiredActionLabel}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {sessionRow ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRegistrationSessionKey(sessionRow.key);
                                setAdminView('registration_sessions');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="inline-flex items-center rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                            >
                              Traiter la session
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--tx-4)]">Session indisponible</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {showRegistrationComplaintsView && (
          <section className="inset-card mt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[var(--tx-1)]">Réclamations</h3>
                <p className="mt-1 text-sm text-[var(--tx-2)]">
                  Historique des réclamations envoyées depuis l’espace utilisateur, à partir des traces serveur.
                </p>
              </div>
              <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                {complaintRows.length} réclamation(s)
              </span>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--bd)]">
              <table className="min-w-full divide-y divide-[var(--bd)] text-sm">
                <thead className="bg-[var(--card-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Utilisateur</th>
                    <th className="px-3 py-3">Objet</th>
                    <th className="px-3 py-3">Catégorie</th>
                    <th className="px-3 py-3">Formation liée</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
                  {complaintRows.map((complaint) => (
                    <tr key={complaint.id} className="align-top">
                      <td className="px-3 py-3 text-[var(--tx-2)]">{formatDateTimeLabel(complaint.submittedAt)}</td>
                      <td className="px-3 py-3 font-semibold text-[var(--tx-1)]">{complaint.actorLabel}</td>
                      <td className="px-3 py-3 text-[var(--tx-1)]">{complaint.subject}</td>
                      <td className="px-3 py-3 text-[var(--tx-2)]">{complaint.category}</td>
                      <td className="px-3 py-3 text-[var(--tx-2)]">
                        {complaint.relatedRegistrationLabel || 'Réclamation générale'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {complaintRows.length === 0 && (
              <p className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-6 text-center text-sm text-[var(--tx-3)]">
                Aucune réclamation n’a encore été enregistrée.
              </p>
            )}
          </section>
        )}

        {showRegistrationEnrolledView && (
          <section className="inset-card mt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[var(--tx-1)]">Inscrits confirmés</h3>
                <p className="mt-1 text-sm text-[var(--tx-2)]">
                  Un inscrit par ligne, avec son statut professionnel et la session à laquelle il est rattaché.
                </p>
              </div>
              <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                {enrolledRows.length} inscrit(s)
              </span>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--bd)]">
              <table className="min-w-full divide-y divide-[var(--bd)] text-sm">
                <thead className="bg-[var(--card-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    <th className="px-3 py-3">Nom / prénom</th>
                    <th className="px-3 py-3">Statut professionnel</th>
                    <th className="px-3 py-3">Service</th>
                    <th className="px-3 py-3">Site</th>
                    <th className="px-3 py-3">Session inscrite</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
                  {enrolledRows.map((row) => (
                    <tr key={row.key} className="align-top">
                      <td className="px-3 py-3 font-semibold text-[var(--tx-1)]">{row.fullName}</td>
                      <td className="px-3 py-3 text-[var(--tx-2)]">{row.role}</td>
                      <td className="px-3 py-3 text-[var(--tx-2)]">{row.service}</td>
                      <td className="px-3 py-3 text-[var(--tx-2)]">{row.site}</td>
                      <td className="px-3 py-3 text-[var(--tx-2)]">{row.sessionLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {(showRegistrationsLandingView || showRegistrationCheckInsView) && (
          <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
            {showOperationalDashboardPanel && (
              <section className="inset-card xl:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-[var(--tx-1)]">Tableau de bord opérationnel</h3>
                  </div>
                  <div className="badge badge-ok px-3 py-1 text-xs font-semibold">
                    Taux moyen de remplissage : {dashboardInsights.averageFillRate}%
                  </div>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                  <DashboardCard label="Sessions à venir" value={dashboardInsights.totalUpcomingSessions} tone="blue" />
                  <DashboardCard label="Sessions passées" value={dashboardInsights.totalPastSessions} tone="violet" />
                  <DashboardCard label="Candidats" value={dashboardInsights.totalCandidates} tone="emerald" />
                  <DashboardCard
                    label="Validations en attente"
                    value={dashboardInsights.totalPendingValidations}
                    tone="amber"
                  />
                  <DashboardCard label="Taux moyen" value={`${dashboardInsights.averageFillRate}%`} tone="slate" />
                </div>

                <div className="mt-5 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
                  <div className="inset-card">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Session du jour</p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          Vue rapide des sessions planifiées aujourd’hui pour passer plus vite vers le check-in ou les inscriptions.
                        </p>
                      </div>
                      <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-1 text-xs font-semibold text-[var(--tx-1)]">
                        {todaysRegistrationSessions.length} session(s)
                      </span>
                    </div>

                    {todaysRegistrationSessions.length > 0 ? (
                      <div className="mt-4 space-y-3">
                        {todaysRegistrationSessions.slice(0, 3).map((row) => {
                          const linkedCheckInSession =
                            todaysCheckInSessions.find((item) => item.session.id === row.session.id) ?? null;

                          return (
                            <div
                              key={row.key}
                              className="rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] px-4 py-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="font-semibold text-[var(--tx-1)]">{row.program.title}</p>
                                  <p className="mt-1 text-xs text-[var(--tx-3)]">
                                    {formatDateLabel(row.session.date)} · {row.session.site} · {row.session.room}
                                  </p>
                                  <p className="mt-2 text-xs text-[var(--tx-2)]">
                                    {row.registrations.length} demande(s) · {row.confirmedCount} confirmé(s)
                                    {linkedCheckInSession ? ` · ${linkedCheckInSession.checkIns.length} check-in(s)` : ''}
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedRegistrationSessionKey(row.key);
                                      setAdminView('registration_sessions');
                                      window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                                  >
                                    Ouvrir inscriptions
                                  </button>
                                  {linkedCheckInSession ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedCheckInSessionKey(linkedCheckInSession.key);
                                        setAdminView('registration_checkins');
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                      className="rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-violet-500/16"
                                    >
                                      Ouvrir check-in
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.04] px-4 py-5 text-sm text-[var(--tx-2)]">
                        Aucune session n’est programmée aujourd’hui.
                      </p>
                    )}
                  </div>

                  <div className="inset-card">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">Check-in du jour</p>
                    <div className="mt-4 grid gap-3">
                      <div className="flex items-center justify-between rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-3 text-sm">
                        <span className="text-[var(--tx-2)]">Sessions check-in aujourd’hui</span>
                        <span className="font-semibold text-[var(--tx-1)]">{todaysCheckInSessions.length}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-3 text-sm">
                        <span className="text-[var(--tx-2)]">Candidats déjà passés</span>
                        <span className="font-semibold text-[var(--tx-1)]">
                          {todaysCheckInSessions.reduce((total, row) => total + row.checkIns.length, 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-3 text-sm">
                        <span className="text-[var(--tx-2)]">Sessions clôturées</span>
                        <span className="font-semibold text-[var(--tx-1)]">
                          {todaysCheckInSessions.filter((row) => Boolean(row.status)).length}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                  <div className="inset-card">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">
                      {isConferencesSite ? 'Conférences les plus sollicitées' : 'Formations les plus sollicitées'}
                    </p>
                    <div className="mt-3 space-y-3">
                      {dashboardInsights.topPrograms.map((item, index) => (
                        <div
                          key={item.programId}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[var(--tx-1)]">
                              {index + 1}. {item.title}
                            </p>
                            <p className="mt-1 text-xs text-[var(--tx-3)]">
                              {item.registrations} demande(s) · {item.candidates} candidat(s)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const program = programs.find((entry) => entry.id === item.programId);
                              if (!program) {
                                return;
                              }
                              exportProgramRegistrations(program);
                              setFeedback({
                                tone: 'success',
                                message: `Export CSV généré pour ${
                                  isConferencesSite ? 'la conférence' : 'la formation'
                                } ${program.title}.` });
                            }}
                            className="rounded-md border border-[var(--bd)] px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)]"
                          >
                            Export CSV
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="inset-card">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">Statut réel des diffusions</p>
                    <div className="mt-3 grid gap-2">
                      {(Object.entries(dashboardInsights.deliveryStatusCounts) as Array<
                        [keyof typeof dashboardInsights.deliveryStatusCounts, number]
                      >).map(([status, count]) => (
                        <div
                          key={status}
                          className="flex items-center justify-between rounded-lg border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-2 text-sm"
                        >
                          <span className="text-[var(--tx-2)]">{DOCUMENT_DELIVERY_STATUS_LABELS[status]}</span>
                          <span className="font-semibold text-[var(--tx-1)]">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {showActivityAndMailPanels && (
                  <div className="inset-card mt-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Activité récente du serveur</p>
                        <p className="mt-1 text-xs text-[var(--tx-2)]">
                          Dernières actions enregistrées sur les comptes, les inscriptions, le Jour J et le back-office.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 h-[10rem] overflow-x-auto overflow-y-auto rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]">
                      <table className="min-w-full divide-y divide-white/10 text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase tracking-wide text-[var(--tx-3)]">
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold">Date</th>
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold">Acteur</th>
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold text-[var(--accent)]/90">Action</th>
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold">Cible</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/6">
                          {recentActivityLogs.map((log) => (
                            <tr key={log.id} className="align-top transition hover:bg-white/[0.03]">
                              <td className="px-3 py-3 text-[var(--tx-2)]">{formatDateTimeLabel(log.occurredAt)}</td>
                              <td className="px-3 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${activityRoleTone(log.actorRole)}`}>
                                    {log.actorRole}
                                  </span>
                                  <span className="text-[var(--tx-1)]">{log.actorLabel || 'Acteur non renseigné'}</span>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <span className="inline-flex rounded-full border border-cyan-400/20 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">
                                  {ACTIVITY_LOG_ACTION_LABELS[log.actionKey] ?? log.actionKey}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-[var(--tx-1)]">
                                <p className="font-medium text-[var(--tx-1)]">{log.targetLabel || 'Cible non renseignée'}</p>
                                {log.targetType && <p className="mt-1 text-xs text-[var(--tx-3)]">{log.targetType}</p>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {recentActivityLogs.length === 0 && (
                      <p className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.04] px-4 py-6 text-center text-sm text-[var(--tx-2)]">
                        Aucune activité serveur n&apos;a encore été enregistrée.
                      </p>
                    )}
                  </div>
                )}

                {showActivityAndMailPanels && (
                  <div className="inset-card mt-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--tx-1)]">File des mails serveur</p>
                        <p className="mt-1 text-xs text-[var(--tx-2)]">
                          Demandes de mails préparées côté serveur, avec leur statut réel d envoi.
                        </p>
                      </div>
                      <span className="rounded-full border border-[var(--bd)] bg-white/[0.04] px-3 py-1 text-xs font-semibold text-[var(--tx-1)]">
                        {recentMailJobs.length} visible(s)
                      </span>
                    </div>

                    <div className="mt-4 h-[11rem] overflow-x-auto overflow-y-auto rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]">
                      <table className="min-w-full divide-y divide-white/10 text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase tracking-wide text-[var(--tx-3)]">
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold">Date</th>
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold">Destinataire</th>
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold">Objet</th>
                            <th className="sticky top-0 z-10 bg-[var(--bg-surface)] px-3 py-2 font-semibold text-emerald-200/90">Statut</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/6">
                          {recentMailJobs.map((job) => (
                            <tr key={job.id} className="align-top transition hover:bg-white/[0.03]">
                              <td className="px-3 py-3 text-[var(--tx-2)]">{formatDateTimeLabel(job.updatedAt)}</td>
                              <td className="px-3 py-3 text-[var(--tx-1)]">
                                <p className="font-medium text-[var(--tx-1)]">{job.recipientName || 'Destinataire'}</p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">{job.recipientEmail}</p>
                              </td>
                              <td className="px-3 py-3 text-[var(--tx-1)]">
                                <p className="font-medium text-[var(--tx-1)]">{job.subject}</p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  {job.jobKind === 'password_reset'
                                    ? 'Réinitialisation mot de passe'
                                    : job.jobKind === 'document_delivery'
                                      ? 'Envoi documentaire'
                                      : job.jobKind === 'pre_test_correction'
                                        ? 'Correction pré-test'
                                        : job.jobKind === 'post_test_correction'
                                          ? 'Correction post-test'
                                          : 'Envoi manuel'}
                                </p>
                                {(typeof job.metadata.documentTitle === 'string' || getMailJobTimingLabel(job)) && (
                                  <p className="mt-1 text-xs text-[var(--tx-3)]">
                                    {[
                                      typeof job.metadata.documentTitle === 'string' ? job.metadata.documentTitle : '',
                                      getMailJobTimingLabel(job),
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                    {typeof job.metadata.targetDate === 'string' && job.metadata.targetDate
                                      ? ` · ${formatDateLabel(job.metadata.targetDate)}`
                                      : ''}
                                  </p>
                                )}
                              </td>
                              <td className="px-3 py-3">
                                <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${mailJobStatusTone(job.status)}`}>
                                  {MAIL_JOB_STATUS_LABELS[job.status]}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {recentMailJobs.length === 0 && (
                      <p className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.04] px-4 py-6 text-center text-sm text-[var(--tx-2)]">
                        Aucune demande de mail serveur n&apos;a encore été enregistrée.
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}

            {showCheckInsLandingPanel && (
              <section
                id="checkins-jour-j"
                className="rounded-2xl border border-violet-500/12 bg-[var(--bg-surface)] p-5 shadow-[0_16px_40px_rgba(2,6,23,0.24)] xl:col-span-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-[var(--tx-1)]">
                      {isConferencesSite ? 'Présences, check-ins et émargements' : 'Check-ins et émargements Jour J'}
                    </h3>
                  </div>
                  <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-[var(--tx-1)] ring-1 ring-inset ring-violet-400/10">
                    Suivi documentaire
                  </span>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4 ring-1 ring-inset ring-white/6">
                    <p className="text-sm font-semibold uppercase tracking-wide text-[var(--tx-1)]">
                      {isConferencesSite ? 'Session à contrôler' : 'Session Jour J à contrôler'}
                    </p>
                    <SelectField
                      label="Choix de la session"
                      value={selectedCheckInSession?.key ?? ''}
                      onChange={setSelectedCheckInSessionKey}
                      options={
                        checkInSessionRows.length > 0
                          ? checkInSessionRows.map((row) => ({
                              value: row.key,
                              label: `${formatDateLabel(row.session.date)} · ${row.program.title} · ${row.session.site} (${row.checkIns.length} check-in${row.checkIns.length > 1 ? 's' : ''})` }))
                          : [{ value: '', label: 'Aucune session disponible' }]
                      }
                    />

                    {selectedCheckInSession ? (
                      <div className="mt-4 space-y-4">
                        <div className="rounded-xl border border-violet-400/22 bg-violet-500/[0.14] px-4 py-3">
                          <p className="font-semibold text-[var(--tx-1)]">{selectedCheckInSession.program.title}</p>
                          <p className="mt-1 text-sm font-medium !text-[var(--tx-1)]">
                            {formatDateLabel(selectedCheckInSession.session.date)} · {selectedCheckInSession.session.site} ·{' '}
                            {selectedCheckInSession.session.room}
                          </p>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                          <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Inscrits attendus</p>
                            <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">{selectedSessionConfirmedParticipants.length}</p>
                            <p className="mt-1 text-xs text-[var(--tx-3)]">
                              {selectedSessionPendingParticipants.length} en attente de validation
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Passages</p>
                            <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">{selectedCheckInSession.checkIns.length}</p>
                          </div>
                          <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Dossiers traités</p>
                            <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">{selectedCheckInSession.completedCount}</p>
                          </div>
                          <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Session</p>
                            <p className="mt-1 text-sm font-bold text-[var(--tx-1)]">
                              {selectedCheckInSession.status ? 'Traitée' : 'En cours'}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Formateurs</p>
                            <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">
                              {isTrainerAttendanceLoading ? '...' : trainerAttendanceCount}
                            </p>
                            <p className="mt-1 text-xs text-[var(--tx-3)]">émargements saisis</p>
                          </div>
                        </div>

                        <div className="rounded-lg border border-violet-400/22 bg-violet-500/[0.14] px-4 py-3 text-sm font-medium !text-[var(--tx-1)]">
                          {selectedCheckInSession.status ? (
                            <>
                              Session traitée le {formatDateTimeLabel(selectedCheckInSession.status.completedAt)} par{' '}
                              {selectedCheckInSession.status.completedByLabel || selectedCheckInSession.status.completedByRole}. Les
                              questionnaires à distance seront ensuite diffusés par lien public, sans connexion
                              utilisateur obligatoire.
                            </>
                          ) : (
                            <>
                              {isConferencesSite
                                ? 'Session non traitée. Le détail des documents générés, archivés ou envoyés se suit dans les jalons de la session. Marquez la session comme traitée quand toute la chaîne de clôture est réalisée.'
                                : 'Session non traitée. Le détail des documents générés, archivés ou envoyés se suit dans les jalons de la session. Marquez la session comme traitée quand toute la chaîne Jour J est réalisée.'}
                            </>
                          )}
                        </div>

                        <div className="grid gap-3 xl:grid-cols-[1.2fr_0.8fr]">
                          <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4 ring-1 ring-inset ring-white/6">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-[var(--tx-1)]">Contrôle avant clôture</p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  Vue opérationnelle du flux réel avant de traiter définitivement la session.
                                </p>
                              </div>
                              <span className="rounded-full border border-[var(--bd)] bg-white/[0.04] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                                {selectedSessionMissingCheckInParticipants.length} absent{selectedSessionMissingCheckInParticipants.length > 1 ? 's' : ''}{' '}
                                · {selectedSessionIncompleteCheckIns.length} dossier{selectedSessionIncompleteCheckIns.length > 1 ? 's' : ''} incomplet{selectedSessionIncompleteCheckIns.length > 1 ? 's' : ''}
                              </span>
                            </div>

                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                              <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                                  Candidats confirmés non émargés
                                </p>
                                {selectedSessionMissingCheckInParticipants.length > 0 ? (
                                  <div className="mt-3 space-y-2 text-sm text-[var(--tx-2)]">
                                    {selectedSessionMissingCheckInParticipants.slice(0, 5).map((participant) => (
                                      <div
                                        key={buildParticipantIdentityKey(participant.firstName, participant.lastName, participant.email)}
                                        className="rounded-lg border border-amber-400/18 bg-[var(--badge-warn-bg)] px-3 py-2"
                                      >
                                        <p className="font-semibold text-[var(--tx-1)]">
                                          {participant.firstName} {participant.lastName}
                                        </p>
                                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                                          {participant.role} · {participant.site}
                                        </p>
                                      </div>
                                    ))}
                                    {selectedSessionMissingCheckInParticipants.length > 5 ? (
                                      <p className="text-xs text-[var(--tx-3)]">
                                        +{selectedSessionMissingCheckInParticipants.length - 5} autre(s) candidat(s) à émarger
                                      </p>
                                    ) : null}
                                  </div>
                                ) : (
                                  <p className="mt-3 text-sm text-[var(--tx-2)]">
                                    {isConferencesSite
                                      ? 'Tous les participants confirmés attendus ont un passage saisi.'
                                      : 'Tous les candidats confirmés attendus ont un passage Jour J saisi.'}
                                  </p>
                                )}
                              </div>

                              <div className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                                  Dossiers candidats à compléter
                                </p>
                                {selectedSessionIncompleteCheckIns.length > 0 ? (
                                  <div className="mt-3 space-y-2 text-sm text-[var(--tx-2)]">
                                    {selectedSessionIncompleteCheckIns.slice(0, 5).map(({ record, missingItems }) => (
                                      <div
                                        key={record.id}
                                        className="rounded-lg border border-red-400/18 bg-[var(--badge-err-bg)] px-3 py-2"
                                      >
                                        <p className="font-semibold text-[var(--tx-1)]">
                                          {record.firstName} {record.lastName}
                                        </p>
                                        <p className="mt-1 text-xs text-[var(--tx-3)]">{missingItems.join(' · ')}</p>
                                      </div>
                                    ))}
                                    {selectedSessionIncompleteCheckIns.length > 5 ? (
                                      <p className="text-xs text-[var(--tx-3)]">
                                        +{selectedSessionIncompleteCheckIns.length - 5} autre(s) dossier(s) à finaliser
                                      </p>
                                    ) : null}
                                  </div>
                                ) : (
                                  <p className="mt-3 text-sm text-[var(--tx-2)]">
                                    Tous les passages saisis sont complets sur le plan opérationnel.
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-4">
                            <p className="text-sm font-semibold text-[var(--badge-info-tx)]">Validation terrain du flux réel</p>
                            <div className="mt-4 space-y-2">
                              {sessionValidationItems.map((item) => (
                                <div
                                  key={item.label}
                                  className={`rounded-lg border px-3 py-2 ${
                                    item.ok
                                      ? 'border-[var(--badge-ok-bd)] bg-[var(--bg-surface)] shadow-[inset_0_0_0_1px_rgba(16,185,129,0.08)] text-[var(--tx-1)]'
                                      : 'border-[var(--badge-warn-bd)] bg-[var(--bg-surface)] shadow-[inset_0_0_0_1px_rgba(245,158,11,0.08)] text-[var(--tx-1)]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm font-semibold">{item.label}</p>
                                    <span
                                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
                                        item.ok
                                          ? 'border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
                                          : 'border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)]'
                                      }`}
                                    >
                                      {item.ok ? 'OK' : 'À vérifier'}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs text-[var(--tx-2)]">{item.value}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
                          <div className="rounded-xl border border-[var(--bd)] bg-white/[0.04] px-4 py-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-[var(--tx-1)]">Documents de clôture</p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  Vérification serveur de l émargement général, des dossiers candidats et des attestations.
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSessionDocumentGeneration('all')}
                                  className="rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-violet-500/15"
                                >
                                  Générer tous les documents
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSessionDocumentGeneration('missing')}
                                  className="rounded-md border border-amber-400/20 bg-[var(--badge-warn-bg)] px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-[var(--badge-warn-bg)]"
                                >
                                  Générer les manquants
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSessionDocumentZipDownload}
                                  className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold !text-[var(--accent)] hover:bg-cyan-500/16"
                                >
                                  <Download className="mr-1 inline h-3.5 w-3.5" />
                                  Télécharger le ZIP
                                </button>
                              </div>
                            </div>

                            <div className="mt-4 grid gap-3 sm:grid-cols-3">
                              <div className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-3 ring-1 ring-inset ring-white/6">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                                  Feuille d émargement
                                </p>
                                <p className="mt-2 text-sm font-semibold text-[var(--tx-1)]">
                                  {selectedCheckInSessionAttendanceSheetDocument
                                    ? SESSION_GENERATED_DOCUMENT_STATUS_LABELS[selectedCheckInSessionAttendanceSheetDocument.status]
                                    : 'Non générée'}
                                </p>
                                {selectedCheckInSessionAttendanceSheetDocument?.assetUrl ? (
                                  <a
                                    href={selectedCheckInSessionAttendanceSheetDocument.assetUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-flex text-xs font-semibold text-[var(--accent)] hover:text-[var(--accent)]"
                                  >
                                    Télécharger le PDF
                                  </a>
                                ) : null}
                              </div>

                              <div className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-3 ring-1 ring-inset ring-white/6">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                                  Dossiers candidats
                                </p>
                                <p className="mt-2 text-sm font-semibold text-[var(--tx-1)]">
                                  {selectedCheckInSessionGeneratedSummary.candidateBundlesReady} prêt(s)
                                </p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  {selectedCheckInSessionGeneratedSummary.candidateBundlesMissing} manquant(s) ou en échec
                                </p>
                              </div>

                              <div className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-3 ring-1 ring-inset ring-white/6">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                                  Attestations
                                </p>
                                <p className="mt-2 text-sm font-semibold text-[var(--tx-1)]">
                                  {selectedCheckInSessionGeneratedSummary.certificatesReady} préparée(s)
                                </p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  {selectedCheckInSessionGeneratedSummary.certificatesMissing} en attente ou bloquée(s)
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={handleSessionDocumentArchive}
                                className="rounded-md border border-slate-400/20 bg-slate-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-slate-500/16"
                              >
                                Archiver les documents
                              </button>
                              <button
                                type="button"
                                onClick={handleSessionDocumentArchivePurge}
                                className="rounded-md border border-red-400/20 bg-[var(--badge-err-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)]"
                              >
                                Purger les archives
                              </button>
                              <span className="self-center text-xs text-[var(--tx-3)]">
                                {selectedCheckInSessionArchivedDocumentCount} document(s) déjà archivé(s)
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl border border-violet-500/12 bg-violet-500/[0.06] px-4 py-4">
                            <p className="text-sm font-semibold text-[var(--tx-1)]">Actions de session</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Link
                                to={`/admin/session/${selectedCheckInSession.program.id}/${selectedCheckInSession.session.id}?section=jalons`}
                                className="rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-violet-500/15"
                              >
                                Ouvrir la session
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleSessionDocumentGeneration('attendance_only')}
                                className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold !text-[var(--accent)] hover:bg-cyan-500/16"
                              >
                                Régénérer l émargement
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCheckInSessionStatus(!selectedCheckInSession.status)}
                                disabled={selectedCheckInSession.checkIns.length === 0}
                                className="rounded-md border border-emerald-400/20 bg-[var(--badge-ok-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-ok-tx)] hover:bg-[var(--badge-ok-bg)] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {selectedCheckInSession.status ? 'Rouvrir la session' : 'Marquer la session comme traitée'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.04] px-4 py-5 text-sm text-[var(--tx-2)]">
                        {isConferencesSite ? 'Aucune session disponible pour le suivi des présences.' : 'Aucune session disponible pour le suivi Jour J.'}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] p-4">
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-semibold text-[var(--badge-info-tx)]">
                        {isConferencesSite ? 'Procédure de clôture de session' : 'Procédure de fin de Jour J'}
                      </p>
                      <p className="text-xs text-[var(--badge-info-tx)]/85">
                        {isConferencesSite
                          ? 'Checklist rapide pour vérifier les présences, générer les documents et clôturer la session.'
                          : 'Checklist rapide pour vérifier le check-out, générer les documents et clôturer la session.'}
                      </p>
                    </div>

                    <div className="mt-4 grid gap-4 xl:grid-cols-2">
                      <div className="rounded-lg border border-[var(--badge-info-bd)] bg-[var(--card-bg)]/55 px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--badge-info-tx)]">
                          {isConferencesSite ? 'Contrôle des participants' : 'Contrôle des candidats'}
                        </p>
                        <ol className="mt-3 space-y-2 text-sm text-[var(--tx-2)]">
                          <li>
                            1. {isConferencesSite
                              ? 'Choisir la session puis vérifier les contrôles de présence et de dossier de chaque participant.'
                              : 'Choisir la session puis vérifier les contrôles Jour J de chaque candidat.'}
                          </li>
                          <li>2. S’assurer que signature, FIAP début/fin, pré-test, post-test, CNT et satisfaction sont complets.</li>
                          <li>3. Si besoin, cliquer sur <span className="font-medium text-[var(--tx-1)]">Dossier candidat traité</span>.</li>
                          <li>4. Contrôler, pour chaque candidat, le statut du <span className="font-medium text-[var(--tx-1)]">Dossier candidat</span> et de l’<span className="font-medium text-[var(--tx-1)]">Attestation</span>.</li>
                        </ol>
                      </div>

                      <div className="rounded-lg border border-[var(--badge-info-bd)] bg-[var(--card-bg)]/55 px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--badge-info-tx)]">
                          Clôture de session
                        </p>
                        <ol className="mt-3 space-y-2 text-sm text-[var(--tx-2)]">
                          <li>5. Vérifier que la <span className="font-medium text-[var(--tx-1)]">Feuille d’émargement</span> est bien générée.</li>
                          <li>6. Utiliser au besoin <span className="font-medium text-[var(--tx-1)]">Générer tous les documents</span> ou <span className="font-medium text-[var(--tx-1)]">Générer les manquants</span>.</li>
                          <li>7. Cliquer sur <span className="font-medium text-[var(--tx-1)]">Marquer la session comme traitée</span> quand toute la chaîne {isConferencesSite ? 'de clôture' : 'Jour J'} est terminée.</li>
                          <li>8. Finir par un contrôle du <span className="font-medium text-[var(--tx-1)]">Journal documentaire</span> si un document est manquant ou en échec.</li>
                        </ol>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4 ring-1 ring-inset ring-white/6">
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Liste des candidats check-in</p>
                      </div>
                      {selectedCheckInSession && (
                        <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-[var(--tx-1)]">
                          {selectedCheckInSession.checkIns.length} candidat{selectedCheckInSession.checkIns.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    {selectedCheckInSession && selectedCheckInSession.checkIns.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full table-fixed divide-y divide-white/10 text-sm">
                          <thead className="bg-[var(--bg-raised)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                            <tr>
                              <th className="w-[18%] px-3 py-3">Participant</th>
                              <th className="w-[16%] px-3 py-3">Profil</th>
                              <th className="w-[26%] px-3 py-3">Contrôles Jour J</th>
                              <th className="w-[12%] px-3 py-3">Validé le</th>
                              <th className="w-[16%] px-3 py-3">Clôture documentaire</th>
                              <th className="w-[12%] px-3 py-3">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/6">
                            {selectedCheckInSession.checkIns.map((record) => {
                              const bundleDocument =
                                selectedCheckInSessionGeneratedDocumentMap.get(`candidate_bundle:${record.id}`) ?? null;
                              const certificateDocument =
                                selectedCheckInSessionGeneratedDocumentMap.get(`attendance_certificate:${record.id}`) ?? null;

                              return (
                                <tr key={record.id} className="transition hover:bg-white/[0.03]">
                                  <td className="break-words px-3 py-3 align-top">
                                    <p className="font-medium text-[var(--tx-1)]">
                                      {record.firstName} {record.lastName}
                                    </p>
                                    <p className="mt-1 text-xs text-[var(--tx-3)]">{record.email}</p>
                                  </td>
                                  <td className="break-words px-3 py-3 align-top text-[var(--tx-1)]">
                                    <p>{record.role}</p>
                                    <p className="mt-1 text-xs text-[var(--tx-3)]">
                                      {record.site} · {record.service}
                                    </p>
                                  </td>
                                  <td className="min-w-0 px-3 py-3 align-top">
                                    <div className="grid grid-cols-2 gap-1 text-[10px] leading-4 xl:grid-cols-4">
                                      <CompactStatusItem label="Image" tone={record.imageConsent === 'accepted' ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="Sign." tone={record.signatureDataUrl ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="Obj. début" tone={hasRequiredCheckInAnswers(record.fiapStartAnswers, ['completed']) ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="Pré-test" tone={hasRequiredCheckInAnswers(record.preTestAnswers, ['completed']) ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="Post-test" tone={hasRequiredCheckInAnswers(record.postTestAnswers, ['completed']) ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="Obj. fin" tone={hasRequiredCheckInAnswers(record.fiapEndAnswers, ['completed']) ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="CNT" tone={isNonTechnicalCompetencyGridComplete(record) ? 'ok' : 'warn'} />
                                      <CompactStatusItem label="Sat." tone={hasRequiredCheckInAnswers(record.satisfactionAnswers, ['completed']) ? 'ok' : 'warn'} />
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 align-top text-[var(--tx-2)]">{formatDateTimeLabel(record.submittedAt)}</td>
                                  <td className="px-3 py-3 align-top">
                                    <div className="space-y-2">
                                      <div>
                                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Dossier candidat</p>
                                        <p className="mt-1 text-sm font-medium text-[var(--tx-1)]">
                                          {bundleDocument ? SESSION_GENERATED_DOCUMENT_STATUS_LABELS[bundleDocument.status] : 'Non généré'}
                                        </p>
                                        {bundleDocument?.assetUrl ? (
                                          <a
                                            href={bundleDocument.assetUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="mt-1 inline-flex text-xs font-semibold text-[var(--accent)] hover:text-[var(--accent)]"
                                          >
                                            Ouvrir le PDF
                                          </a>
                                        ) : null}
                                        {bundleDocument?.errorMessage ? (
                                          <p className="mt-1 text-[11px] text-[var(--badge-warn-tx)]">{bundleDocument.errorMessage}</p>
                                        ) : null}
                                      </div>

                                      <div className="border-t border-dashed border-[var(--bd)] pt-2">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Attestation</p>
                                        <p className="mt-1 text-sm font-medium text-[var(--tx-1)]">
                                          {certificateDocument ? SESSION_GENERATED_DOCUMENT_STATUS_LABELS[certificateDocument.status] : 'Non préparée'}
                                        </p>
                                        {certificateDocument?.assetUrl ? (
                                          <a
                                            href={certificateDocument.assetUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="mt-1 inline-flex text-xs font-semibold text-[var(--accent)] hover:text-[var(--accent)]"
                                          >
                                            Ouvrir le PDF
                                          </a>
                                        ) : null}
                                        {certificateDocument?.errorMessage ? (
                                          <p className="mt-1 text-[11px] text-[var(--badge-warn-tx)]">{certificateDocument.errorMessage}</p>
                                        ) : null}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 align-top">
                                    <div className="flex flex-col gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleCheckInDocumentGeneration(record.id, 'bundle_only')}
                                        className="rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-violet-500/15"
                                      >
                                        Régénérer le dossier
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleCheckInDocumentGeneration(record.id, 'certificate_only')}
                                        className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                                      >
                                        Régénérer l attestation
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleCheckInParticipantCheckOut(record, !record.checkedOutAt)}
                                        className={`rounded-md px-3 py-2 text-xs font-semibold ${
                                          record.checkedOutAt
                                            ? 'border border-amber-400/20 bg-[var(--badge-warn-bg)] text-amber-100 hover:bg-[var(--badge-warn-bg)]'
                                            : 'border border-emerald-400/20 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)] hover:bg-[var(--badge-ok-bg)]'
                                        }`}
                                      >
                                        {record.checkedOutAt ? 'Marquer comme non traité' : 'Dossier candidat traité'}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.04] px-4 py-5 text-sm text-[var(--tx-2)]">
                        {selectedCheckInSession
                          ? 'Aucun check-in enregistré pour cette session pour le moment.'
                          : 'Aucune session Jour J à afficher.'}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {showValidationQueuePanel && (
              <section className="rounded-2xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] p-5 xl:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-[var(--badge-info-tx)]">File des demandes a valider</h3>
                  </div>
                  <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                    {validationQueue.length} demande(s) en attente
                  </span>
                </div>

                <div className="mt-5 grid gap-4 lg:grid-cols-2">
                  {[
                    {
                      title: 'Validation cadre',
                      items: pendingManagerQueue,
                      empty: 'Aucune demande en attente du cadre.',
                      chip: 'badge-warn' },
                    {
                      title: 'Validation medicale',
                      items: pendingHeadQueue,
                      empty: 'Aucune demande en attente medicale.',
                      chip: 'bg-[var(--accent-subtle)] text-[var(--accent)]' },
                  ].map((column) => (
                    <div key={column.title} className="rounded-xl bg-[var(--card-bg)] p-4 shadow-sm ring-1 ring-inset ring-[var(--badge-info-bd)]">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-semibold text-[var(--tx-1)]">{column.title}</p>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${column.chip}`}>
                          {column.items.length}
                        </span>
                      </div>

                      <div className="mt-4 space-y-3">
                        {column.items.slice(0, 6).map((item) => (
                          <div key={item.registration.id} className="rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] p-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold text-[var(--tx-1)]">{item.program.title}</p>
                                <p className="mt-1 text-sm text-[var(--tx-3)]">
                                  {formatDateLabel(item.session.date)} · {item.session.site} · {item.candidateCount} candidat(s)
                                </p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  Demandeur : {item.registration.requesterName} · {item.requiredActionLabel}
                                </p>
                              </div>
                              <Link
                                to={`/admin/session/${item.program.id}/${item.session.id}?section=inscrits`}
                                className="rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                              >
                                Ouvrir
                              </Link>
                            </div>
                            {item.duplicateRisks.length > 0 && (
                              <p className="mt-3 rounded-md border border-red-100 bg-[var(--badge-err-bg)] px-3 py-2 text-xs font-medium text-red-700">
                                Risque de doublon detecte : {item.duplicateRisks.map((risk) => risk.participantLabel).join(', ')}
                              </p>
                            )}
                          </div>
                        ))}

                        {column.items.length === 0 && (
                          <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-4 py-5 text-sm text-[var(--tx-3)]">
                            {column.empty}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {showRegistrationSessionsView && (
          <section className="space-y-6">
            <div className="inset-card mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-xl font-bold text-[var(--tx-1)]">Sessions et détails des inscrits</h3>
                <p className="mt-1 text-sm font-medium !text-[var(--tx-1)]">
                  Vue dédiée aux sessions à venir ou passées, avec accès à leur détail complet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdminView('registrations');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.05] px-4 py-2 text-sm font-semibold text-[var(--tx-1)] transition hover:border-cyan-400/40 hover:bg-white/[0.08] hover:text-[var(--accent)]"
              >
                Retour aux inscriptions
              </button>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {[
                { value: 'upcoming' as const, label: 'Sessions a venir' },
                { value: 'past' as const, label: 'Sessions passees' },
                { value: 'all' as const, label: 'Toutes les sessions' },
              ].map((scope) => (
                <button
                  key={scope.value}
                  type="button"
                  onClick={() => setRegistrationSessionScope(scope.value)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${
                    registrationSessionScope === scope.value
                      ? 'bg-cyan-500 text-[var(--tx-1)]'
                      : 'border border-[var(--bd-hi)] bg-white/[0.05] text-[var(--tx-2)] hover:bg-white/[0.08] hover:text-[var(--tx-1)]'
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>

            <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]">
              <table className="min-w-full divide-y divide-white/10 text-sm">
                <thead className="bg-[var(--bg-raised)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    <th className="px-3 py-3">Formation</th>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Inscriptions</th>
                    <th className="px-3 py-3">Places par profil</th>
                    <th className="px-3 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 bg-[var(--bg-surface)]">
                  {registrationSessionRows.map((row) => {
                    const totalCandidates = row.confirmedCount + row.pendingCount;
                    const selected = selectedRegistrationSession?.key === row.key;

                    return (
                      <tr key={row.key} className={selected ? 'bg-cyan-500/[0.08]' : 'transition hover:bg-white/[0.03]'}>
                        <td className="min-w-[220px] px-3 py-4 align-top">
                          <p className="font-semibold text-[var(--tx-1)]">{row.program.title}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">
                            {row.session.site} · {row.session.room}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 align-top text-[var(--tx-1)]">
                          {formatDateLabel(row.session.date)}
                          {row.isPast && <p className="mt-1 text-xs font-semibold text-amber-200">Session passee</p>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 align-top">
                          <Link
                            to={`/admin/session/${row.program.id}/${row.session.id}?section=inscrits`}
                            className="rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                          >
                            {row.registrations.length} demande(s) · {totalCandidates} candidat(s)
                          </Link>
                          {row.pendingCount > 0 && (
                            <p className="mt-2 text-xs font-medium text-amber-200">
                              {row.pendingCount} candidat(s) en attente
                            </p>
                          )}
                          {row.registrations.some((registration) => (duplicateRiskMap.get(registration.id) ?? []).length > 0) && (
                            <p className="mt-2 text-xs font-medium text-red-200">
                              Risque de doublon a verifier sur cette session
                            </p>
                          )}
                        </td>
                        <td className="min-w-[260px] px-3 py-4 align-top">
                          <div className="grid gap-2 sm:grid-cols-2">
                            {VISITOR_CATEGORY_ORDER.map((category) => {
                              const seat = row.session.seats[category];
                              return (
                                <div
                                  key={`${row.key}-${category}`}
                                  className="rounded-lg border border-[var(--bd)] bg-white/[0.04] px-3 py-2 ring-1 ring-inset ring-white/6"
                                >
                                  <p className="text-xs font-semibold text-[var(--tx-2)]">{CATEGORY_LABELS[category]}</p>
                                  <p className="mt-1 text-sm font-bold text-[var(--tx-1)]">
                                    {seat.available}/{seat.total}
                                  </p>
                                  <p className="text-xs text-[var(--tx-3)]">
                                    {row.registeredByCategory[category]} candidat(s)
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-4 align-top">
                          <div className="registration-session-actions flex min-w-[150px] flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedRegistrationSessionKey(row.key)}
                              className={`session-action-btn session-action-btn--detail rounded-md px-3 py-2 text-xs font-semibold ${
                                selected
                                  ? 'session-action-btn--detail-active border border-cyan-400/20 bg-cyan-500 text-[var(--tx-1)]'
                                  : 'border border-blue-400/20 bg-blue-500/10 text-blue-100 hover:bg-blue-500/16'
                              }`}
                            >
                              {selected ? 'Detail affiche' : 'Afficher le detail'}
                            </button>
                            <Link
                              to={`/admin/session/${row.program.id}/${row.session.id}?section=inscrits`}
                              className="session-action-btn session-action-btn--inscrits rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                            >
                              Voir les inscrits
                            </Link>
                            <Link
                              to={`/admin/session/${row.program.id}/${row.session.id}?section=jalons`}
                              className="session-action-btn session-action-btn--jalons rounded-md border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/16"
                            >
                              Jalons documents ({row.documentMilestoneCount})
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                exportSessionRegistrations(row);
                                setFeedback({
                                  tone: 'success',
                                  message: `Export CSV généré pour la session du ${formatDateLabel(row.session.date)}.` });
                              }}
                              className="session-action-btn session-action-btn--export-session rounded-md border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-[var(--badge-ok-tx)] hover:bg-emerald-500/16"
                            >
                              Export CSV session
                            </button>
                            {row.pendingCount > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  openSessionConfirmationModal(row);
                                }}
                                className="session-action-btn rounded-md border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/16"
                              >
                                Confirmer les demandes
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                exportProgramRegistrations(row.program);
                                setFeedback({
                                  tone: 'success',
                                  message: `Export CSV généré pour la formation ${row.program.title}.` });
                              }}
                              className="session-action-btn session-action-btn--export-program rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-violet-500/16"
                            >
                              Export CSV formation
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {registrationSessionRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-sm text-[var(--tx-3)]">
                        Aucune session ne correspond au filtre selectionne.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {showRegistrationJournalView && (
          <section className="space-y-6">
            <div className="inset-card mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-xl font-bold text-[var(--tx-1)]">Journal documentaire et e-mails prévus</h3>
                <p className="mt-1 text-sm font-medium !text-[var(--tx-1)]">
                  Vue dédiée au suivi transversal des documents, PDF, mails et ouvertures tablette.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdminView('registrations');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.05] px-4 py-2 text-sm font-semibold text-[var(--tx-1)] transition hover:border-cyan-400/40 hover:bg-white/[0.08] hover:text-[var(--accent)]"
              >
                Retour aux inscriptions
              </button>
            </div>

            <section className="zone-panel zone-panel-amber mt-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h3 className="text-xl font-bold text-[var(--tx-1)]">Journal documentaire et e-mails prevus</h3>
                  <p className="mt-1 text-sm font-medium !text-[var(--tx-1)]">
                    Vision transversale des generations PDF, affichages tablette et envois mails planifies autour des sessions.
                  </p>
                </div>
                <span className="rounded-full border border-[var(--bd)] bg-white/[0.05] px-3 py-1 text-xs font-semibold text-[var(--tx-1)] ring-1 ring-inset ring-white/10">
                  {filteredDocumentTimelineEntries.length} jalon(s) visible(s)
                </span>
              </div>

              <div className="mt-5 grid gap-3 xl:grid-cols-[1.2fr_0.7fr_0.7fr_0.7fr]">
                <Field label="Recherche rapide">
                  <input
                    type="text"
                    value={journalSearchTerm}
                    onChange={(event) => setJournalSearchTerm(event.target.value)}
                    placeholder="Formation, document, site..."
                    className="w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-sm text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)]"
                  />
                </Field>
                <SelectField
                  label="Canal"
                  value={journalChannelFilter}
                  onChange={(value) => setJournalChannelFilter(value as typeof journalChannelFilter)}
                  options={[
                    { value: 'all', label: 'Tous les canaux' },
                    { value: 'email', label: 'E-mail' },
                    { value: 'pdf', label: 'PDF' },
                    { value: 'tablet', label: 'Tablette' },
                  ]}
                />
                <SelectField
                  label="Statut"
                  value={journalStatusFilter}
                  onChange={(value) => setJournalStatusFilter(value as typeof journalStatusFilter)}
                  options={[
                    { value: 'all', label: 'Tous les statuts' },
                    { value: 'planned', label: 'Prévu' },
                    { value: 'generated', label: 'Généré' },
                    { value: 'sent', label: 'Envoyé' },
                    { value: 'opened', label: 'Ouvert' },
                    { value: 'failed', label: 'Échec' },
                  ]}
                />
                <SelectField
                  label="Échéance"
                  value={journalTimingFilter}
                  onChange={(value) => setJournalTimingFilter(value as typeof journalTimingFilter)}
                  options={[
                    { value: 'all', label: 'Toutes les échéances' },
                    { value: 'today', label: 'Aujourd’hui' },
                    { value: 'past_due', label: 'En retard' },
                    { value: 'upcoming', label: 'À venir' },
                  ]}
                />
              </div>

              <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]">
                <table className="min-w-full divide-y divide-white/10 text-sm">
                  <thead className="bg-[var(--bg-surface)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                    <tr>
                      <th className="px-3 py-3">Formation / session</th>
                      <th className="px-3 py-3">Document</th>
                      <th className="px-3 py-3">Jalon</th>
                      <th className="px-3 py-3">Cible</th>
                      <th className="px-3 py-3">Destinataires</th>
                      <th className="px-3 py-3">Statut réel</th>
                      <th className="px-3 py-3">Action rapide</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 bg-[var(--bg-surface)]">
                    {filteredDocumentTimelineEntries.map((entry) => (
                      <tr key={entry.id} className="align-top transition hover:bg-white/[0.03]">
                        <td className="min-w-[220px] px-3 py-4 align-top">
                          <p className="font-semibold text-[var(--tx-1)]">{entry.program.title}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">
                            {formatDateLabel(entry.session.date)} · {entry.session.site} · {entry.session.room}
                          </p>
                        </td>
                        <td className="min-w-[220px] px-3 py-4 align-top">
                          <p className="font-semibold text-[var(--tx-1)]">{entry.document.title}</p>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs">
                            {entry.assignment.generatePdf && (
                              <span className="rounded-full bg-[var(--badge-info-bg)] px-3 py-1 font-semibold text-blue-200">PDF</span>
                            )}
                            {entry.assignment.sendByEmail && (
                              <span className="rounded-full bg-[var(--badge-warn-bg)] px-3 py-1 font-semibold text-amber-200">Mail</span>
                            )}
                            {entry.assignment.displayOnTablet && (
                              <span className="rounded-full bg-violet-500/12 px-3 py-1 font-semibold text-violet-200">Tablette</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-4 align-top text-[var(--tx-1)]">
                          <p className="font-semibold text-[var(--tx-1)]">{entry.timingLabel}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">
                            {DOCUMENT_STAGE_LABELS[entry.assignment.stage]} · {DOCUMENT_CATEGORY_LABELS[entry.document.category]}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 align-top text-[var(--tx-1)]">{entry.targetDateLabel}</td>
                        <td className="px-3 py-4 align-top text-[var(--tx-1)]">
                          <p className="font-semibold text-[var(--tx-1)]">{entry.recipients.allEmails.length} adresse(s)</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">
                            {entry.registrationCount} demande(s) · {entry.candidateCount} candidat(s)
                          </p>
                        </td>
                        <td className="min-w-[240px] px-3 py-4 align-top">
                          <div className="flex flex-wrap gap-2">
                            {Object.values(entry.channelStatuses)
                              .filter(Boolean)
                              .map((channelStatus) => (
                                <span
                                  key={`${entry.id}-${channelStatus.channel}`}
                                  className={`rounded-full px-3 py-1 text-xs font-semibold ${channelStatus.toneClassName}`}
                                >
                                  {channelStatus.label} · {channelStatus.status}
                                  {channelStatus.updatedAtLabel ? ` · ${channelStatus.updatedAtLabel}` : ''}
                                </span>
                              ))}
                          </div>
                          <p className="mt-2 text-xs text-[var(--tx-3)]">{entry.statusLabel}</p>
                        </td>
                        <td className="min-w-[220px] px-3 py-4 align-top">
                          <div className="flex flex-wrap gap-2">
                            {entry.assignment.sendByEmail && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void queueDocumentDeliveryMail({
                                      document: entry.document,
                                      program: entry.program,
                                      session: entry.session,
                                      recipients: entry.recipients.allEmails,
                                      stage: entry.assignment.stage,
                                      timing: entry.timing,
                                      recipientCount: entry.recipients.allEmails.length || entry.candidateCount })
                                  }
                                  className="rounded-md border border-emerald-400/20 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-[var(--badge-ok-bg)]"
                                >
                                  File serveur
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void markDocumentDeliveryStatus({
                                      entry,
                                      channel: 'email',
                                      status: 'sent',
                                      note: 'Marqué envoyé depuis le journal admin.' })
                                  }
                                  className="rounded-md border border-amber-400/20 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-[var(--badge-warn-bg)]"
                                >
                                  Mail envoyé
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void markDocumentDeliveryStatus({
                                      entry,
                                      channel: 'email',
                                      status: 'failed',
                                      note: 'Échec signalé depuis le journal admin.' })
                                  }
                                  className="rounded-md border border-red-400/20 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-[var(--badge-err-bg)]"
                                >
                                  Échec mail
                                </button>
                              </>
                            )}
                            {entry.assignment.generatePdf && (
                              <button
                                type="button"
                                onClick={() =>
                                  void markDocumentDeliveryStatus({
                                    entry,
                                    channel: 'pdf',
                                    status: 'generated',
                                    note: 'PDF généré ou exporté depuis le journal admin.' })
                                }
                                className="rounded-md border border-blue-400/20 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-[var(--badge-info-bg)]"
                              >
                                PDF généré
                              </button>
                            )}
                            {entry.assignment.displayOnTablet && (
                              <button
                                type="button"
                                onClick={() =>
                                  void markDocumentDeliveryStatus({
                                    entry,
                                    channel: 'tablet',
                                    status: 'opened',
                                    note: 'Ouverture tablette confirmée depuis le journal admin.' })
                                }
                                className="rounded-md border border-violet-400/20 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/10"
                              >
                                Tablette ouverte
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredDocumentTimelineEntries.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-sm text-[var(--tx-3)]">
                          Aucun jalon documentaire ne correspond aux filtres actuels.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        )}

        {showRegistrationSessionsView && (
          <section className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="zone-panel zone-panel-cyan">
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Details de la session selectionnee</h3>
              {selectedRegistrationSession ? (
                <div className="mt-4 space-y-4">
                  <div className="inset-card">
                    <p className="font-semibold text-[var(--tx-1)]">{selectedRegistrationSession.program.title}</p>
                    <p className="mt-1 text-sm text-[var(--tx-1)]">
                      {formatDateLabel(selectedRegistrationSession.session.date)} · {selectedRegistrationSession.session.site} · {selectedRegistrationSession.session.room}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="inset-card rounded-lg px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Demandes</p>
                      <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">{selectedRegistrationSession.registrations.length}</p>
                    </div>
                    <div className="inset-card rounded-lg px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Candidats</p>
                        <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">
                          {selectedRegistrationSession.registrations.reduce(
                          (total, registration) => total + countActiveRegistrationParticipants(registration),
                          0
                        )}
                      </p>
                    </div>
                    <div className="inset-card rounded-lg px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Jalons docs</p>
                      <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">{selectedRegistrationSessionTimelineEntries.length}</p>
                    </div>
                    <div className="inset-card rounded-lg px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Jour J</p>
                      <p className="mt-1 text-2xl font-bold text-[var(--tx-1)]">{selectedRegistrationSessionCheckIns.length}</p>
                    </div>
                  </div>

                  <div className="inset-card">
                    <p className="font-semibold text-[var(--tx-1)]">Accès rapides pour cette session</p>
                    <p className="mt-1 text-sm text-[var(--tx-1)]">
                      Ouvre les écrans détaillés de la session et les jalons documentaires associés.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link
                        to={`/admin/session/${selectedRegistrationSession.program.id}/${selectedRegistrationSession.session.id}?section=inscrits`}
                        className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                      >
                        Voir les inscrits
                      </Link>
                      <Link
                        to={`/admin/session/${selectedRegistrationSession.program.id}/${selectedRegistrationSession.session.id}?section=jalons`}
                        className="rounded-md border border-amber-400/20 bg-[var(--badge-warn-bg)] px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-[var(--badge-warn-bg)]"
                      >
                        Ouvrir les jalons
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          exportSessionRegistrations(selectedRegistrationSession);
                          setFeedback({
                            tone: 'success',
                            message: `Export CSV généré pour la session du ${formatDateLabel(selectedRegistrationSession.session.date)}.` });
                        }}
                        className="rounded-md border border-emerald-400/20 bg-[var(--badge-ok-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-ok-tx)] hover:bg-[var(--badge-ok-bg)]"
                      >
                        Export CSV session
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportSessionRegistrations(selectedRegistrationSession, 'confirmed');
                          setFeedback({
                            tone: 'success',
                            message: `Export CSV des inscriptions confirmées généré pour la session du ${formatDateLabel(selectedRegistrationSession.session.date)}.` });
                        }}
                        className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-cyan-500/16"
                      >
                        Export confirmés
                      </button>
                      {selectedRegistrationSession.pendingCount > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              exportSessionRegistrations(selectedRegistrationSession, 'pending');
                              setFeedback({
                                tone: 'success',
                                message: `Export CSV des demandes en attente généré pour la session du ${formatDateLabel(selectedRegistrationSession.session.date)}.` });
                            }}
                            className="rounded-md border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/16"
                          >
                            Export en attente
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              openSessionConfirmationModal(selectedRegistrationSession);
                            }}
                            className="rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-violet-500/16"
                          >
                            Confirmer les demandes
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {selectedSessionCancellationRequests.length > 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-[var(--badge-warn-bg)] px-4 py-4 text-sm text-[var(--badge-warn-tx)]">
                      <p className="font-semibold">Demandes d’annulation en attente</p>
                      <p className="mt-1">
                        {selectedSessionCancellationRequests.length} participant
                        {selectedSessionCancellationRequests.length > 1 ? 's' : ''} attendent une décision.
                      </p>
                      <Link
                        to={`/admin/session/${selectedRegistrationSession.program.id}/${selectedRegistrationSession.session.id}?section=inscrits`}
                        className="mt-3 inline-flex rounded-md border border-amber-300/60 bg-white/20 px-3 py-2 text-xs font-semibold text-[var(--badge-warn-tx)] hover:bg-white/30"
                      >
                        Ouvrir les inscrits
                      </Link>
                    </div>
                  ) : null}

                  <div className="inset-card">
                    <p className="font-semibold text-[var(--tx-1)]">Derniers participants Jour J</p>
                    {selectedRegistrationSessionCheckIns.length > 0 ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        {selectedRegistrationSessionCheckIns.slice(0, 4).map((record) => (
                          <div key={record.id} className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] p-3 text-sm shadow-sm ring-1 ring-inset ring-white/6">
                            <p className="font-semibold text-[var(--tx-1)]">
                              {record.firstName} {record.lastName}
                            </p>
                            <p className="mt-1 text-[var(--tx-2)]">{record.email || 'E-mail non renseigne'}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-[var(--tx-1)]">
                        Aucun parcours Jour J validé n&apos;a encore été enregistré pour cette session.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.04] px-4 py-6 text-sm text-[var(--tx-2)]">
                  Choisissez d abord une session dans le tableau ci-dessus via <span className="font-semibold">Afficher le detail</span> pour voir son résumé.
                </p>
              )}
            </div>

            <div className="zone-panel zone-panel-emerald">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h3 className="text-xl font-bold text-[var(--tx-1)]">Comptes utilisateurs du site</h3>
                  <p className="mt-1 text-sm text-[var(--tx-2)]">
                    Distinct du répertoire des inscrits : ici, on gère uniquement les comptes de connexion du site.
                  </p>
                </div>
                {adminSession?.role === 'admin' && (
                  <Link
                    to="/admin/utilisateurs"
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
                  >
                    <UserCog className="h-4 w-4" />
                    Ouvrir l&apos;espace utilisateurs
                  </Link>
                )}
              </div>
              <div className="mt-4 rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-4 text-sm text-[var(--badge-info-tx)]">
                <p>{userAccounts.length} compte(s) utilisateur actuellement enregistrés.</p>
                <p className="mt-1 text-xs text-[var(--accent)]">
                  Le répertoire des inscrits mélange les personnes inscrites aux sessions et les participants Jour J. La suppression d&apos;un compte se fait uniquement dans la vue dédiée.
                </p>
              </div>
            </div>
          </section>
        )}

        {sessionConfirmationRow && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm">
            <div className="max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-[1.5rem] border border-[var(--bd-hi)] bg-[var(--bg-surface)] shadow-2xl">
              <div className="border-b border-[var(--bd)] px-6 py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">
                      Confirmation sélective
                    </p>
                    <h3 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">Confirmer des candidats en attente</h3>
                    <p className="mt-2 text-sm text-[var(--tx-2)]">
                      {sessionConfirmationRow.program.title} · {formatDateLabel(sessionConfirmationRow.session.date)} ·{' '}
                      {sessionConfirmationRow.session.site}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeSessionConfirmationModal}
                    disabled={isSubmittingSessionConfirmation}
                    className="rounded-xl border border-[var(--bd)] bg-[var(--bg-raised)] px-3 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Fermer
                  </button>
                </div>
              </div>

              <div className="max-h-[60vh] overflow-y-auto px-6 py-5">
                <div className="mb-4 rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--badge-info-tx)]">
                  Coche les candidats à confirmer maintenant. Les candidats non cochés resteront en attente dans la demande.
                </div>

                <div className="space-y-4">
                  {sessionConfirmationRow.registrations
                    .filter((registration) => registration.workflowStatus !== 'confirmed')
                    .map((registration) => {
                      const participantEntries = getActiveParticipantEntries(registration);
                      if (participantEntries.length === 0) {
                        return null;
                      }

                      return (
                        <div key={registration.id} className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[var(--tx-1)]">
                                {registration.requesterName || registration.requesterEmail || 'Demandeur'}
                              </p>
                              <p className="mt-1 text-xs text-[var(--tx-3)]">
                                {registration.requesterEmail || 'E-mail non renseigné'} · {participantEntries.length} candidat
                                {participantEntries.length > 1 ? 's' : ''} en attente
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedConfirmationKeys((current) => {
                                  const registrationKeys = participantEntries.map(
                                    ({ index }) => `${registration.id}:${index}`
                                  );
                                  const allSelected = registrationKeys.every((key) => current.includes(key));
                                  if (allSelected) {
                                    return current.filter((key) => !registrationKeys.includes(key));
                                  }
                                  return Array.from(new Set([...current, ...registrationKeys]));
                                })
                              }
                              className="rounded-md border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)]"
                            >
                              Tout cocher / décocher
                            </button>
                          </div>

                          <div className="mt-4 grid gap-3 md:grid-cols-2">
                            {participantEntries.map(({ participant, index }) => {
                              const participantKey = `${registration.id}:${index}`;
                              const checked = selectedConfirmationKeys.includes(participantKey);
                              return (
                                <label
                                  key={participantKey}
                                  className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${
                                    checked
                                      ? 'border-emerald-400/28 bg-[var(--badge-ok-bg)]'
                                      : 'border-[var(--bd)] bg-[var(--bg-surface)] hover:bg-[var(--card-bg)]'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(event) =>
                                      toggleSessionConfirmationCandidate(participantKey, event.target.checked)
                                    }
                                    className="mt-1 h-4 w-4 rounded border-[var(--bd)] bg-[var(--bg-surface)] text-emerald-500 focus:ring-emerald-500/30"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[var(--tx-1)]">
                                      {getRegistrationParticipantLabel(participant)}
                                    </p>
                                    <p className="mt-1 text-xs text-[var(--tx-3)]">
                                      {participant.role || 'Non renseigné'} · {participant.service || 'Service non renseigné'} ·{' '}
                                      {participant.site || 'Site non renseigné'}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--bd)] px-6 py-4">
                <p className="text-sm text-[var(--tx-2)]">
                  {selectedConfirmationKeys.length} candidat{selectedConfirmationKeys.length > 1 ? 's' : ''} sélectionné
                  {selectedConfirmationKeys.length > 1 ? 's' : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={closeSessionConfirmationModal}
                    disabled={isSubmittingSessionConfirmation}
                    className="rounded-xl border border-[var(--bd)] bg-[var(--bg-raised)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSessionConfirmationSubmit()}
                    disabled={isSubmittingSessionConfirmation || selectedConfirmationKeys.length === 0}
                    className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmittingSessionConfirmation ? 'Confirmation...' : 'Confirmer la sélection'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}
