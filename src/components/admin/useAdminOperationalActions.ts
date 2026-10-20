import { downloadCsvFile } from '../../lib/storage';
import { countActiveRegistrationParticipants, getActiveRegistrationParticipants } from '../../lib/registrationParticipants';
import { getSiteVariantConfig } from '../../lib/siteVariant';
import {
  AdminSession,
  CheckInRecord,
  DocumentDeliveryChannel,
  DocumentDeliveryLog,
  DocumentDeliveryTiming,
  DocumentLifecycleStage,
  DocumentTemplate,
  RegistrationRecord,
  TrainingProgram,
  TrainingSession,
  WORKFLOW_LABELS,
} from '../../types';
import { FeedbackState, RegisteredPeopleYearFilter, RegisteredPersonRow } from './adminTypes';
import { buildMailDraft, slugify } from './adminPageUtils';

interface RegistrationSessionRow {
  program: TrainingProgram;
  session: TrainingSession;
  registrations: RegistrationRecord[];
}

interface SelectedCheckInSession {
  session: TrainingSession;
  checkIns: CheckInRecord[];
}

interface DocumentTimelineEntry {
  program: TrainingProgram;
  session: TrainingSession;
  document: DocumentTemplate;
  assignment: { stage: DocumentLifecycleStage };
  timing?: DocumentDeliveryTiming;
  recipients: { allEmails: string[] };
  candidateCount: number;
}

interface UseAdminOperationalActionsInput {
  adminSession: AdminSession | null;
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  sortedRegisteredPeopleRows: RegisteredPersonRow[];
  registeredPeopleYear: RegisteredPeopleYearFilter;
  selectedCheckInSession: SelectedCheckInSession | null;
  templatesDraft: Parameters<typeof buildMailDraft>[3];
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
  }) => Promise<{ ok: true; jobs: unknown[]; message: string } | { ok: false; message: string }>;
  setFeedback: (feedback: FeedbackState | null) => void;
}

export function useAdminOperationalActions({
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
}: UseAdminOperationalActionsInput) {
  const siteConfig = getSiteVariantConfig();
  const isConferencesSite = siteConfig.variant === 'conferences';
  const programLabel = isConferencesSite ? 'conference' : 'formation';
  const sessionLabel = isConferencesSite ? 'session de conference' : 'session Jour J';
  const participantLabelSingular = isConferencesSite ? 'participant' : 'candidat';
  const filterRegistrationsByMode = (
    records: RegistrationRecord[],
    mode: 'all' | 'confirmed' | 'pending' = 'all'
  ) => {
    if (mode === 'confirmed') {
      return records.filter((registration) => registration.workflowStatus === 'confirmed');
    }

    if (mode === 'pending') {
      return records.filter((registration) => registration.workflowStatus !== 'confirmed');
    }

    return records;
  };

  const buildRegistrationCsvRows = (records: RegistrationRecord[]) =>
    records.flatMap((registration) =>
      getActiveRegistrationParticipants(registration).map((participant) => {
        const program = programs.find((item) => item.id === registration.programId);
        const session = program?.sessions.find((item) => item.id === registration.sessionId);

        return {
          [isConferencesSite ? 'conference' : 'formation']: program?.title ?? '',
          date_session: session?.date ?? '',
          horaire: session ? `${session.startTime} - ${session.endTime}` : '',
          site_session: session?.site ?? '',
          salle_session: session?.room ?? '',
          statut: WORKFLOW_LABELS[registration.workflowStatus],
          demandeur: registration.requesterName,
          email_demandeur: registration.requesterEmail,
          telephone_demandeur: registration.requesterPhone,
          [`${participantLabelSingular}_prenom`]: participant.firstName,
          [`${participantLabelSingular}_nom`]: participant.lastName,
          [`${participantLabelSingular}_email`]: participant.email,
          [`${participantLabelSingular}_fonction`]: participant.role,
          [`${participantLabelSingular}_site`]: participant.site,
          [`${participantLabelSingular}_service`]: participant.service,
          [`${participantLabelSingular}_statut_annulation`]: participant.cancellationStatus ?? '',
          organisme: registration.profile.organization === 'ghef' ? 'GHEF' : 'Hors GHEF',
          discipline: registration.profile.discipline === 'medical' ? 'Medical' : 'Paramedical',
          manager: registration.managerName ?? '',
          email_manager: registration.managerEmail ?? '',
          validation_medicale: registration.headValidationConfirmed ? 'Oui' : 'Non',
          statut_annulation: registration.cancellationStatus ?? '',
          demande_annulation_le: registration.cancellationRequestedAt ?? '',
          motif_annulation: registration.cancellationReason ?? '',
          nombre_participants_demande: countActiveRegistrationParticipants(registration),
          soumis_le: registration.submittedAt,
        };
      })
    );

  const buildRegisteredPeopleCsvRows = (rows: RegisteredPersonRow[]) => [
    ['Personne', 'E-mail', 'Profession', 'Statut', 'Appartenance', 'Site', 'Service', isConferencesSite ? 'Conferences' : 'Formations', 'Dates'],
    ...rows.map((row) => [
      row.fullName,
      row.email,
      row.role,
      row.profile.discipline === 'medical' ? 'Médical' : 'Paramédical',
      row.profile.organization === 'ghef' ? 'GHEF' : 'Hors GHEF',
      row.site,
      row.service,
      row.trainings
        .map((training) => {
          const sourceLabel =
            training.source === 'checkin'
              ? isConferencesSite
                ? 'Presence'
                : 'Jour J'
              : training.source === 'registration_and_checkin'
                ? isConferencesSite
                  ? 'Inscription + presence'
                  : 'Inscription + Jour J'
                : 'Inscription';
          return `${training.programTitle} (${sourceLabel})`;
        })
        .join(' | '),
      row.trainings.map((training) => training.sessionDate).join(' | '),
    ]),
  ];

  const exportRegistrations = (mode: 'all' | 'confirmed' | 'pending' = 'all') => {
    const filteredRegistrations = filterRegistrationsByMode(
      [...registrations].sort((left, right) => right.submittedAt.localeCompare(left.submittedAt)),
      mode
    );

    downloadCsvFile(
      `simuweb-inscriptions-${mode === 'all' ? 'global' : mode}.csv`,
      buildRegistrationCsvRows(filteredRegistrations)
    );
  };

  const exportRegisteredPeopleDirectory = () => {
    const yearSuffix = registeredPeopleYear === 'all' ? 'toutes-annees' : registeredPeopleYear;
    downloadCsvFile(
      `repertoire-inscrits-${yearSuffix}.csv`,
      buildRegisteredPeopleCsvRows(sortedRegisteredPeopleRows)
    );
  };

  const exportSessionRegistrations = (row: RegistrationSessionRow, mode: 'all' | 'confirmed' | 'pending' = 'all') => {
    downloadCsvFile(
      `session-${slugify(row.program.title)}-${row.session.date}-${mode}.csv`,
      buildRegistrationCsvRows(filterRegistrationsByMode(row.registrations, mode))
    );
  };

  const exportProgramRegistrations = (program: TrainingProgram, mode: 'all' | 'confirmed' | 'pending' = 'all') => {
    downloadCsvFile(
      `${programLabel}-${slugify(program.title)}-${mode}.csv`,
      buildRegistrationCsvRows(
        filterRegistrationsByMode(
          registrations.filter((registration) => registration.programId === program.id),
          mode
        )
      )
    );
  };

  const confirmSessionRegistrations = async (
    row: RegistrationSessionRow,
    selections?: Array<{ registrationId: string; participantIndexes?: number[] }>
  ) => {
    const pendingRegistrations = row.registrations.filter((registration) => registration.workflowStatus !== 'confirmed');

    if (pendingRegistrations.length === 0) {
      setFeedback({
        tone: 'success',
        message: 'Toutes les demandes de cette session sont déjà confirmées.',
      });
      return true;
    }

    const confirmedByUser = window.confirm(
      `Confirmer ${pendingRegistrations.length} demande(s) en attente pour la session du ${row.session.date} ?`
    );

    if (!confirmedByUser) {
      return false;
    }

    const confirmationTargets: Array<{ registrationId: string; participantIndexes?: number[] }> =
      Array.isArray(selections) && selections.length > 0
        ? selections
        : pendingRegistrations.map((registration) => ({ registrationId: registration.id }));

    const results = await Promise.all(
      confirmationTargets.map((target) => onRegistrationConfirm(target.registrationId, target.participantIndexes))
    );
    const failedResult = results.find((result) => !result.ok);

    if (failedResult && !failedResult.ok) {
      setFeedback({ tone: 'error', message: failedResult.message });
      return false;
    }

    setFeedback({
      tone: 'success',
      message:
        confirmationTargets.length === 1
          ? 'La sélection en attente a été confirmée.'
          : `${confirmationTargets.length} confirmations ont été enregistrées.`,
    });
    return true;
  };

  const handleCheckInParticipantCheckOut = async (record: CheckInRecord, checkedOut: boolean) => {
    const confirmationMessage = checkedOut
      ? `Marquer le dossier de ${record.firstName} ${record.lastName} comme traité ?`
      : `Marquer le dossier de ${record.firstName} ${record.lastName} comme non traité ?`;

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    const result = await onCheckInCheckOut(record.id, checkedOut);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleCheckInSessionStatus = async (completed: boolean) => {
    if (!selectedCheckInSession) {
      return;
    }

    const remainingParticipants = selectedCheckInSession.checkIns.filter((record) => !record.checkedOutAt).length;
    const confirmationMessage = completed
      ? remainingParticipants > 0
        ? `Il reste ${remainingParticipants} dossier(s) ${participantLabelSingular} non traités. Marquer quand même la session comme clôturée ?`
        : `Marquer cette ${sessionLabel} comme clôturée ?`
      : `Rouvrir cette ${sessionLabel} ?`;

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    const result = await onCheckInSessionCompletion(selectedCheckInSession.session.id, completed);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleSessionDocumentGeneration = async (
    mode: 'all' | 'missing' | 'attendance_only' | 'candidate_only' | 'certificate_only'
  ) => {
    if (!selectedCheckInSession) {
      return;
    }

    const result = await onSessionDocumentGeneration(selectedCheckInSession.session.id, mode);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleSessionDocumentArchive = async () => {
    if (!selectedCheckInSession) {
      return;
    }

    if (!window.confirm('Archiver tous les documents générés de cette session ?')) {
      return;
    }

    const result = await onSessionDocumentArchive(selectedCheckInSession.session.id);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleSessionDocumentArchivePurge = async () => {
    if (!selectedCheckInSession) {
      return;
    }

    if (
      !window.confirm(
        "Supprimer définitivement les documents déjà archivés de cette session ? Cette action retire aussi l'historique documentaire archivé correspondant."
      )
    ) {
      return;
    }

    const result = await onSessionDocumentArchivePurge(selectedCheckInSession.session.id);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleSessionDocumentZipDownload = async () => {
    if (!selectedCheckInSession) {
      return;
    }

    const result = await onSessionDocumentZipDownload(selectedCheckInSession.session.id);
    if (!result.ok) {
      setFeedback({
        tone: 'error',
        message: result.message,
      });
    }
  };

  const handleCheckInDocumentGeneration = async (
    checkInId: string,
    mode: 'all' | 'bundle_only' | 'certificate_only'
  ) => {
    const result = await onCheckInDocumentGeneration(checkInId, mode);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleRegisteredPeopleCheckInDelete = async (row: RegisteredPersonRow) => {
    if (row.checkInIds.length === 0 || row.trainings.some((training) => training.source !== 'checkin')) {
      return;
    }

    const confirmed = window.confirm(
      `Supprimer les ${row.checkInIds.length} enregistrement(s) ${isConferencesSite ? 'de présence' : 'Jour J'} de ${row.fullName} issus des tests tablette ?`
    );

    if (!confirmed) {
      return;
    }

    const results = await Promise.all(row.checkInIds.map((checkInId) => onCheckInDelete(checkInId)));
    const failedResult = results.find((result) => !result.ok);

    if (failedResult && !failedResult.ok) {
      setFeedback({ tone: 'error', message: failedResult.message });
      return;
    }

    setFeedback({
      tone: 'success',
      message:
        row.checkInIds.length === 1
          ? `Entrée ${isConferencesSite ? 'de présence' : 'Jour J'} de test supprimée.`
          : `${row.checkInIds.length} entrées ${isConferencesSite ? 'de présence' : 'Jour J'} de test supprimées.`,
    });
  };

  const markDocumentDeliveryStatus = async ({
    entry,
    channel,
    status,
    note,
  }: {
    entry: DocumentTimelineEntry;
    channel: DocumentDeliveryChannel;
    status: DocumentDeliveryLog['status'];
    note?: string;
  }) => {
    const result = await onDocumentDeliveryLogUpdate({
      programId: entry.program.id,
      sessionId: entry.session.id,
      documentId: entry.document.id,
      stage: entry.assignment.stage,
      timing: entry.timing,
      channel,
      status,
      actorRole: adminSession?.role === 'secretary' ? 'secretary' : 'admin',
      note,
      recipientCount: entry.recipients.allEmails.length || entry.candidateCount,
    });
    setFeedback(
      result.ok
        ? {
            tone: status === 'failed' ? 'error' : 'success',
            message: `${entry.document.title} : ${status === 'scheduled' ? 'Planifié' : status === 'sent' ? 'Envoyé' : status === 'failed' ? 'Échec' : status === 'generated' ? 'Généré' : status} (${channel === 'email' ? 'mail' : channel === 'pdf' ? 'PDF' : 'tablette'}).`,
          }
        : {
            tone: 'error',
            message: result.message,
          }
    );
  };

  const queueDocumentDeliveryMail = async ({
    document,
    program,
    session,
    recipients,
    stage,
    timing,
    recipientCount,
  }: {
    document: DocumentTemplate;
    program: TrainingProgram;
    session: TrainingSession;
    recipients: string[];
    stage: DocumentLifecycleStage;
    timing?: DocumentDeliveryTiming;
    recipientCount: number;
  }) => {
    if (recipients.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Aucun destinataire avec e-mail n est disponible pour ce document.',
      });
      return;
    }

    const { subject, body } = buildMailDraft(document, program, session, templatesDraft);
    const result = await onQueueServerMail({
      jobKind: 'document_delivery',
      recipients: recipients.map((email) => ({ email })),
      subject,
      bodyText: body,
      relatedProgramId: program.id,
      relatedSessionId: session.id,
      metadata: {
        documentId: document.id,
        documentTitle: document.title,
        stage,
        timing: timing ?? null,
      },
    });

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    const logResult = await onDocumentDeliveryLogUpdate({
      programId: program.id,
      sessionId: session.id,
      documentId: document.id,
      stage,
      timing,
      channel: 'email',
      status: 'scheduled',
      actorRole: adminSession?.role === 'secretary' ? 'secretary' : 'admin',
      note: 'Mail ajouté à la file serveur.',
      recipientCount,
    });
    setFeedback({
      tone: logResult.ok ? 'success' : 'error',
      message: logResult.ok ? result.message : logResult.message,
    });
  };

  return {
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
  };
}
