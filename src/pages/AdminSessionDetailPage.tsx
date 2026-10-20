import { format, isValid, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ArrowLeft, Download, FileText, Mail, Save, Trash2, UsersRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import FloatingToast from '../components/FloatingToast';
import {
  buildDocumentTimelineEntries,
  buildDuplicateRiskMap,
  collectRecipientInfo,
  countRegistrationParticipants,
} from '../lib/adminInsights';
import { downloadCsvFile, downloadTextFile } from '../lib/storage';
import {
  getActiveRegistrationParticipants,
  getRegistrationParticipantCancellationStatus,
  getRegistrationParticipantLabel,
  getRequestedRegistrationParticipants,
} from '../lib/registrationParticipants';
import {
  AdminSession,
  AdminTemplates,
  CATEGORY_LABELS,
  DocumentDeliveryChannel,
  DocumentDeliveryLog,
  DocumentTemplate,
  DOCUMENT_DELIVERY_STATUS_LABELS,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_STAGE_LABELS,
  RegistrationRecord,
  TrainingProgram,
  TrainingSession,
  VisitorCategory,
  WORKFLOW_LABELS,
} from '../types';

interface AdminSessionDetailPageProps {
  adminSession: AdminSession | null;
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  templates: AdminTemplates;
  documentDeliveryLogs: DocumentDeliveryLog[];
  onRegistrationConfirm: (registrationId: string) => void;
  onRegistrationDelete: (registrationId: string) => void;
  onCancellationDecision: (
    registrationId: string,
    participantIndex: number,
    decision: 'approved' | 'refused'
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onDocumentDeliveryLogUpdate: (
    input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string }
  ) => void;
}

const VISITOR_CATEGORY_ORDER: VisitorCategory[] = [
  'ghef_medical',
  'ghef_paramedical',
  'external_medical',
  'external_paramedical',
];

export default function AdminSessionDetailPage({
  adminSession,
  programs,
  registrations,
  templates,
  documentDeliveryLogs,
  onRegistrationConfirm,
  onRegistrationDelete,
  onCancellationDecision,
  onDocumentDeliveryLogUpdate,
}: AdminSessionDetailPageProps) {
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const exportMenuRef = useRef<HTMLDetailsElement | null>(null);
  const { programId = '', sessionId = '' } = useParams<{ programId: string; sessionId: string }>();
  const [searchParams] = useSearchParams();
  const activeSection = searchParams.get('section') === 'jalons' ? 'jalons' : 'inscrits';
  const program = programs.find((item) => item.id === programId) ?? null;
  const session = program?.sessions.find((item) => item.id === sessionId) ?? null;
  const sessionRegistrations = registrations
    .filter((registration) => registration.programId === programId && registration.sessionId === sessionId)
    .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));
  const recipientInfo = collectRecipientInfo(sessionRegistrations);
  const duplicateRiskMap = buildDuplicateRiskMap(sessionRegistrations);
  const sessionTimelineEntries = buildDocumentTimelineEntries(
    program ? [program] : [],
    sessionRegistrations,
    templates,
    documentDeliveryLogs
  ).filter((entry) => entry.session.id === session?.id);
  const distinctSessionDocuments = new Set(sessionTimelineEntries.map((entry) => entry.document.id)).size;
  const totalCandidates = sessionRegistrations.reduce(
    (total, registration) => total + countRegistrationParticipants(registration),
    0
  );
  const confirmedCandidates = sessionRegistrations
    .filter((registration) => registration.workflowStatus === 'confirmed')
    .reduce((total, registration) => total + countRegistrationParticipants(registration), 0);
  const pendingCandidates = totalCandidates - confirmedCandidates;
  const pendingCancellationCount = sessionRegistrations.reduce(
    (total, registration) => total + getRequestedRegistrationParticipants(registration).length,
    0
  );
  const duplicateParticipants = Array.from(
    new Set(
      sessionRegistrations.flatMap((registration) =>
        (duplicateRiskMap.get(registration.id) ?? []).map((risk) => risk.participantLabel)
      )
    )
  );

  const markDeliveryStatus = ({
    entryId,
    channel,
    status,
    note,
  }: {
    entryId: string;
    channel: DocumentDeliveryChannel;
    status: DocumentDeliveryLog['status'];
    note?: string;
  }) => {
    const entry = sessionTimelineEntries.find((item) => item.id === entryId);
    if (!entry) {
      return;
    }

    onDocumentDeliveryLogUpdate({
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
    setFeedback({
      tone: status === 'failed' ? 'error' : 'success',
      message: `${entry.document.title} : ${DOCUMENT_DELIVERY_STATUS_LABELS[status]}.`,
    });
  };

  const exportSessionRegistrations = () => {
    downloadCsvFile(
      `session-${program?.slug ?? 'session'}-${session?.date ?? 'date'}.csv`,
      sessionRegistrations.flatMap((registration) =>
        registration.participants.map((participant) => ({
          formation: program?.title ?? '',
          date_session: session?.date ?? '',
          horaire: session ? `${session.startTime} - ${session.endTime}` : '',
          demandeur: registration.requesterName,
          email_demandeur: registration.requesterEmail,
          telephone_demandeur: registration.requesterPhone,
          statut: WORKFLOW_LABELS[registration.workflowStatus],
          candidat_prenom: participant.firstName,
          candidat_nom: participant.lastName,
          candidat_email: participant.email,
          candidat_fonction: participant.role,
          candidat_site: participant.site,
          candidat_service: participant.service,
          candidat_statut_annulation: participant.cancellationStatus ?? '',
        }))
      )
    );
    setFeedback({
      tone: 'success',
      message: 'Export CSV session généré.',
    });
  };

  const exportProgramRegistrations = () => {
    if (!program) {
      return;
    }

    downloadCsvFile(
      `formation-${program.slug}.csv`,
      registrations
        .filter((registration) => registration.programId === program.id)
        .flatMap((registration) => {
          const registrationSession = program.sessions.find((item) => item.id === registration.sessionId);
          return registration.participants.map((participant) => ({
            formation: program.title,
            date_session: registrationSession?.date ?? '',
            horaire: registrationSession
              ? `${registrationSession.startTime} - ${registrationSession.endTime}`
              : '',
            demandeur: registration.requesterName,
            statut: WORKFLOW_LABELS[registration.workflowStatus],
            candidat_prenom: participant.firstName,
            candidat_nom: participant.lastName,
            candidat_email: participant.email,
            candidat_fonction: participant.role,
            candidat_site: participant.site,
            candidat_service: participant.service,
            candidat_statut_annulation: participant.cancellationStatus ?? '',
          }));
        })
    );
    setFeedback({
      tone: 'success',
      message: `Export CSV formation généré pour ${program.title}.`,
    });
  };

  useEffect(() => {
    if (!feedback) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setFeedback(null);
    }, 3000);

    return () => window.clearTimeout(timeoutId);
  }, [feedback]);

  useEffect(() => {
    const closeExportMenuOnOutsideClick = (event: PointerEvent) => {
      const exportMenu = exportMenuRef.current;
      if (exportMenu?.open && !exportMenu.contains(event.target as Node)) {
        exportMenu.open = false;
      }
    };

    document.addEventListener('pointerdown', closeExportMenuOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeExportMenuOnOutsideClick);
  }, []);

  const closeExportMenu = () => {
    if (exportMenuRef.current) {
      exportMenuRef.current.open = false;
    }
  };

  if (!adminSession) {
    return (
      <main className="container mx-auto px-4 py-8">
        <section className="rounded-2xl p-6 border border-[var(--bd)] bg-[var(--bg-surface)] text-center shadow-lg">
          <h1 className="text-2xl font-bold text-[var(--tx-1)]">Connexion admin requise</h1>
          <Link to="/admin" className="mt-4 inline-flex rounded-md bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-text)]">
            Aller a la connexion admin
          </Link>
        </section>
      </main>
    );
  }

  if (!program || !session) {
    return (
      <main className="container mx-auto px-4 py-8">
        <section className="rounded-2xl p-6 border border-[var(--bd)] bg-[var(--bg-surface)] shadow-lg">
          <Link to="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
            <ArrowLeft className="h-4 w-4" />
            Retour admin
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-[var(--tx-1)]">Session introuvable</h1>
          <p className="mt-2 text-[var(--tx-3)]">La formation ou la session demandee n existe plus.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="container mx-auto px-4 py-8">
      {feedback && (
        <FloatingToast
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Action validée' : 'Action à corriger'}
          message={feedback.message}
        />
      )}
      <section className="rounded-2xl p-6 border border-[var(--bd)] bg-[var(--bg-surface)] shadow-lg md:p-8">
        <Link to="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
          <ArrowLeft className="h-4 w-4" />
          Retour a la gestion admin
        </Link>

        <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">Session de formation</p>
            <h1 className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{program.title}</h1>
            <p className="mt-2 text-[var(--tx-3)]">
              {formatDateLabel(session.date)} · {session.startTime} - {session.endTime} · {session.site} · {session.room}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {VISITOR_CATEGORY_ORDER.map((category) => {
              const seat = session.seats[category];
              return (
                <div key={category} className="rounded-xl bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--accent)]">
                  <p className="font-semibold">{CATEGORY_LABELS[category]}</p>
                  <p className="mt-1 text-lg font-bold">
                    {seat.available}/{seat.total}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid gap-3 xl:grid-cols-4">
          <div className="rounded-xl bg-[var(--badge-info-bg)] px-4 py-4 text-sm text-[var(--accent)]">
            <p className="font-semibold">Candidats confirmes</p>
            <p className="mt-2 text-2xl font-bold">{confirmedCandidates}</p>
          </div>
          <div className="rounded-xl bg-[var(--badge-warn-bg)] px-4 py-4 text-sm text-[var(--badge-warn-tx)]">
            <p className="font-semibold">Candidats en attente</p>
            <p className="mt-2 text-2xl font-bold">{pendingCandidates}</p>
          </div>
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-4 py-4 text-sm text-[var(--tx-1)]">
            <p className="font-semibold">Destinataires e-mail</p>
            <p className="mt-2 text-2xl font-bold">{recipientInfo.allEmails.length}</p>
          </div>
          <div className="rounded-xl bg-[var(--badge-err-bg)] px-4 py-4 text-sm text-[var(--badge-err-tx)]">
            <p className="font-semibold">Doublons a verifier</p>
            <p className="mt-2 text-2xl font-bold">{duplicateParticipants.length}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <details ref={exportMenuRef} className="relative">
            <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-md border border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:border-[var(--accent)] hover:text-[var(--accent)]">
              <Download className="h-4 w-4" /> Exporter
            </summary>
            <div className="absolute left-0 z-20 mt-2 w-60 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-2 shadow-xl">
              <button type="button" onClick={() => { exportSessionRegistrations(); closeExportMenu(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-[var(--tx-2)] hover:bg-[var(--badge-info-bg)]">CSV de la session</button>
              <button type="button" onClick={() => { exportProgramRegistrations(); closeExportMenu(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-[var(--tx-2)] hover:bg-[var(--badge-info-bg)]">CSV de la formation</button>
              <button type="button" onClick={() => { downloadTextFile(`session-${program.id}-${session.id}-inscriptions.json`, JSON.stringify(sessionRegistrations, null, 2), 'application/json'); closeExportMenu(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-[var(--tx-2)] hover:bg-[var(--badge-info-bg)]">JSON de la session</button>
              <button type="button" onClick={() => { downloadCsvFile(`session-${program.id}-${session.id}-destinataires.csv`, [...recipientInfo.requesterEmails.map((email) => ({ type: 'demandeur', email })), ...recipientInfo.participantEmails.map((email) => ({ type: 'participant', email }))]); closeExportMenu(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-[var(--tx-2)] hover:bg-[var(--badge-info-bg)]">Destinataires e-mail</button>
            </div>
          </details>
        </div>

        {duplicateParticipants.length > 0 && (
          <div className="mt-6 rounded-xl border border-red-100 bg-[var(--badge-err-bg)] px-4 py-4 text-sm text-[var(--badge-err-tx)]">
            <p className="font-semibold">Alertes de doublons sur cette session</p>
            <p className="mt-2">
              Participants concernes : {duplicateParticipants.join(', ')}
            </p>
          </div>
        )}

        {pendingCancellationCount > 0 && (
          <div className="mt-6 rounded-xl border border-amber-200 bg-[var(--badge-warn-bg)] px-4 py-4 text-sm text-[var(--badge-warn-tx)]">
            <p className="font-semibold">Demandes d’annulation en attente</p>
            <p className="mt-2">
              {pendingCancellationCount} participant{pendingCancellationCount > 1 ? 's' : ''} attendent une validation
              du secrétariat ou de l’administrateur.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            to={`/admin/session/${program.id}/${session.id}?section=inscrits`}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              activeSection === 'inscrits' ? 'bg-[var(--accent)] text-[var(--accent-text)]' : 'bg-[var(--bg-raised)] text-[var(--tx-2)] hover:bg-gray-200'
            }`}
          >
            Inscrits ({sessionRegistrations.length})
          </Link>
          <Link
            to={`/admin/session/${program.id}/${session.id}?section=jalons`}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              activeSection === 'jalons' ? 'bg-[var(--accent)] text-[var(--accent-text)]' : 'bg-[var(--bg-raised)] text-[var(--tx-2)] hover:bg-gray-200'
            }`}
          >
            Jalons documentaires ({sessionTimelineEntries.length})
          </Link>
        </div>
      </section>

      {activeSection === 'inscrits' ? (
        <section className="mt-8 rounded-2xl p-6 border border-[var(--bd)] bg-[var(--bg-surface)] shadow-lg">
          <div className="flex items-center gap-3">
            <UsersRound className="h-6 w-6 text-[var(--accent)]" />
            <div>
              <h2 className="text-2xl font-bold text-[var(--tx-1)]">Inscrits de la session</h2>
              <p className="mt-1 text-sm text-[var(--tx-3)]">Demandes, participants, statuts et actions administrateur.</p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {sessionRegistrations.map((registration) => (
              <RegistrationDetailCard
                key={registration.id}
                registration={registration}
                canManage={adminSession.role === 'admin'}
                canProcessCancellations={Boolean(adminSession)}
                duplicateRisks={duplicateRiskMap.get(registration.id) ?? []}
                onConfirm={() => {
                  onRegistrationConfirm(registration.id);
                  setFeedback({
                    tone: 'success',
                    message: 'Inscription validée. Les places restantes ont été actualisées.',
                  });
                }}
                onDelete={() => {
                  onRegistrationDelete(registration.id);
                  setFeedback({
                    tone: 'success',
                    message: 'Inscription supprimée. Les places ont été recréditées si nécessaire.',
                  });
                }}
                onCancellationDecision={async (participantIndex, decision) => {
                  const result = await onCancellationDecision(registration.id, participantIndex, decision);
                  setFeedback({
                    tone: result.ok ? 'success' : 'error',
                    message: result.message,
                  });
                }}
              />
            ))}

            {sessionRegistrations.length === 0 && (
              <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-4 py-8 text-center text-sm text-[var(--tx-3)]">
                Aucun inscrit pour cette session pour le moment.
              </p>
            )}
          </div>
        </section>
      ) : (
        <section className="mt-8 rounded-2xl p-6 border border-[var(--bd)] bg-[var(--bg-surface)] shadow-lg">
          <div className="flex items-center gap-3">
            <FileText className="h-6 w-6 text-amber-600" />
            <div>
              <h2 className="text-2xl font-bold text-[var(--tx-1)]">Jalons documentaires</h2>
              <p className="mt-1 text-sm text-[var(--tx-3)]">
                Suivi réel des diffusions : préparation mail, génération PDF, affichage tablette et archivage.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4">
            {sessionTimelineEntries.length > 0 && (
              <div className="rounded-xl border border-[var(--accent-subtle)] rounded-xl p-4 border border-[var(--bd)] bg-[var(--accent-subtle)]">
                <p className="font-semibold text-[var(--accent)]">Synthese operationnelle</p>
                <p className="mt-1 text-sm text-[var(--badge-info-tx)]">
                  {sessionTimelineEntries.length} jalon(s) documentaires pour {recipientInfo.allEmails.length} destinataire(s) et{' '}
                  {distinctSessionDocuments} document(s) source.
                </p>
              </div>
            )}

            {sessionTimelineEntries.map((entry) => (
              <DocumentMilestoneCard
                key={entry.id}
                entry={entry}
                recipientEmails={recipientInfo.allEmails}
                templates={templates}
                onStatusChange={markDeliveryStatus}
              />
            ))}

            {sessionTimelineEntries.length === 0 && (
              <p className="rounded-lg border border-dashed border-amber-200 bg-[var(--badge-warn-bg)] px-4 py-8 text-center text-sm text-[var(--badge-warn-tx)]">
                Aucun document n est encore relie a cette fiche formation.
              </p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

function RegistrationDetailCard({
  registration,
  canManage,
  canProcessCancellations,
  duplicateRisks,
  onConfirm,
  onDelete,
  onCancellationDecision,
}: {
  registration: RegistrationRecord;
  canManage: boolean;
  canProcessCancellations: boolean;
  duplicateRisks: Array<{ participantLabel: string }>;
  onConfirm: () => void;
  onDelete: () => void;
  onCancellationDecision: (participantIndex: number, decision: 'approved' | 'refused') => Promise<void>;
}) {
  const activeParticipants = getActiveRegistrationParticipants(registration);
  const approvedParticipantsCount = Math.max(registration.participants.length - activeParticipants.length, 0);

  return (
    <article className="rounded-xl border border-[var(--bd)] bg-[var(--bg-raised)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-[var(--tx-1)]">{registration.requesterName || 'Demandeur non renseigne'}</p>
          <p className="mt-1 text-sm text-[var(--tx-3)]">Inscription saisie le {formatDateTimeLabel(registration.submittedAt)}</p>
          <p className="mt-1 text-sm text-[var(--tx-3)]">
            {registration.requesterEmail || 'E-mail non renseigne'} · {registration.requesterPhone || 'Telephone non renseigne'}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusTone(registration.workflowStatus)}`}>
          {WORKFLOW_LABELS[registration.workflowStatus]}
        </span>
      </div>

      <p className="mt-3 text-sm text-[var(--tx-3)]">
        {activeParticipants.length} participant(s) actif(s)
        {approvedParticipantsCount > 0 ? ` · ${approvedParticipantsCount} annulation(s) approuvée(s)` : ''}
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {registration.participants.map((participant, participantIndex) => {
          const participantCancellationStatus = getRegistrationParticipantCancellationStatus(participant);
          const participantStatusLabel =
            participantCancellationStatus === 'requested'
              ? 'Annulation demandée'
              : participantCancellationStatus === 'approved'
                ? 'Annulation approuvée'
                : participantCancellationStatus === 'refused'
                  ? 'Annulation refusée'
                  : 'Actif';
          const participantStatusTone =
            participantCancellationStatus === 'requested'
              ? 'bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)]'
              : participantCancellationStatus === 'approved'
                ? 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
                : participantCancellationStatus === 'refused'
                  ? 'bg-[var(--badge-info-bg)] text-[var(--badge-info-tx)]'
                  : 'bg-[var(--bg-surface)] text-[var(--tx-2)]';

          return (
            <div
              key={`${registration.id}-${participant.email}-${participant.lastName}-${participantIndex}`}
              className="rounded-lg bg-[var(--card-bg)] p-3 text-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[var(--tx-1)]">{getRegistrationParticipantLabel(participant)}</p>
                  <p className="mt-1 text-[var(--tx-3)]">{participant.role || 'Fonction non renseignée'}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${participantStatusTone}`}>
                  {participantStatusLabel}
                </span>
              </div>
              <p className="mt-1 text-[var(--tx-3)]">
                {participant.site || 'Site non renseigné'} · {participant.service || 'Service non renseigné'}
              </p>
              <p className="mt-1 text-[var(--tx-3)]">{participant.email || 'E-mail candidat non renseigné'}</p>
              {participant.cancellationReason && participantCancellationStatus === 'requested' ? (
                <p className="mt-2 text-xs text-[var(--tx-3)]">
                  Motif : {participant.cancellationReason}
                </p>
              ) : null}
              {canProcessCancellations && participantCancellationStatus === 'requested' ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void onCancellationDecision(participantIndex, 'approved')}
                    className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Approuver l’annulation
                  </button>
                  <button
                    type="button"
                    onClick={() => void onCancellationDecision(participantIndex, 'refused')}
                    className="inline-flex items-center gap-2 rounded-md border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--tx-1)] hover:bg-[var(--bg-input)]"
                  >
                    Refuser
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {registration.managerEmail && (
        <p className="mt-3 text-sm text-[var(--tx-3)]">
          Cadre / demandeur referent : {registration.managerName || registration.requesterName} · {registration.managerEmail}
        </p>
      )}

      {duplicateRisks.length > 0 && (
        <div className="mt-3 rounded-lg border border-red-100 bg-[var(--badge-err-bg)] px-3 py-3 text-sm text-[var(--badge-err-tx)]">
          <p className="font-semibold">Risque de doublon</p>
          <p className="mt-1 text-xs">
            Participants concernes : {duplicateRisks.map((risk) => risk.participantLabel).join(', ')}
          </p>
        </div>
      )}

      {canManage && (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {registration.workflowStatus !== 'confirmed' && (
            <button
              type="button"
              onClick={onConfirm}
              className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-[var(--tx-1)] hover:bg-green-700"
            >
              <Save className="h-4 w-4" />
              Valider la demande
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Supprimer definitivement cette inscription ? Les places seront recréditees si besoin.")) {
                onDelete();
              }
            }}
            className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-red-700 hover:bg-[var(--badge-err-bg)]"
          >
            <Trash2 className="h-4 w-4" />
            Supprimer l'inscription
          </button>
        </div>
      )}
    </article>
  );
}

function DocumentMilestoneCard({
  entry,
  recipientEmails,
  templates,
  onStatusChange,
}: {
  entry: ReturnType<typeof buildDocumentTimelineEntries>[number];
  recipientEmails: string[];
  templates: AdminTemplates;
  onStatusChange: (input: {
    entryId: string;
    channel: DocumentDeliveryChannel;
    status: DocumentDeliveryLog['status'];
    note?: string;
  }) => void;
}) {
  return (
    <article className="rounded-xl border border-[var(--bd)] bg-[var(--bg-raised)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-[var(--tx-1)]">{entry.document.title}</p>
          <p className="mt-1 text-sm text-[var(--tx-3)]">
            {entry.timingLabel} · {DOCUMENT_STAGE_LABELS[entry.assignment.stage]} ·{' '}
            {DOCUMENT_CATEGORY_LABELS[entry.document.category]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {entry.assignment.generatePdf && <StatusChip label="A generer" className="bg-[var(--badge-info-bg)] text-[var(--accent)]" />}
          {entry.assignment.sendByEmail && <StatusChip label="A envoyer" className="badge-warn" />}
          {entry.assignment.displayOnTablet && (
            <StatusChip label="Tablette Jour J" className="border border-violet-500/20 bg-violet-500/10 text-violet-300" />
          )}
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold text-[var(--tx-1)]">{entry.timingLabel}</p>
            <p className="text-xs text-[var(--tx-3)]">
              {entry.targetDateLabel} · {entry.registrationCount} demande(s) · {entry.candidateCount} candidat(s)
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${entry.statusClassName}`}>{entry.statusLabel}</span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          {Object.values(entry.channelStatuses)
            .filter(Boolean)
            .map((channelStatus) => (
              <span
                key={`${entry.id}-${channelStatus.channel}`}
                className={`rounded-full px-3 py-1 font-semibold ${channelStatus.toneClassName}`}
              >
                {channelStatus.label} · {channelStatus.status}
                {channelStatus.updatedAtLabel ? ` · ${channelStatus.updatedAtLabel}` : ''}
              </span>
            ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {entry.assignment.sendByEmail && (
            <>
              <button
                type="button"
                onClick={() =>
                  onStatusChange({
                    entryId: entry.id,
                    channel: 'email',
                    status: 'sent',
                    note: 'Mail marqué envoyé depuis le détail session.',
                  })
                }
                className="rounded-md border border-amber-200 bg-[var(--badge-warn-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-warn-tx)] hover:bg-amber-100"
              >
                Marquer mail envoyé
              </button>
              <button
                type="button"
                onClick={() =>
                  onStatusChange({
                    entryId: entry.id,
                    channel: 'email',
                    status: 'failed',
                    note: 'Échec mail signalé depuis le détail session.',
                  })
                }
                className="rounded-md border border-red-200 bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-red-700 hover:bg-[var(--badge-err-bg)]"
              >
                Marquer échec
              </button>
            </>
          )}
          {entry.assignment.generatePdf && (
            <>
              <button
                type="button"
                onClick={() =>
                  onStatusChange({
                    entryId: entry.id,
                    channel: 'pdf',
                    status: 'generated',
                    note: 'PDF généré depuis le détail session.',
                  })
                }
                className="rounded-md border border-[var(--accent-border)] bg-[var(--badge-info-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)]"
              >
                Marquer PDF généré
              </button>
              <button
                type="button"
                onClick={() =>
                  onStatusChange({
                    entryId: entry.id,
                    channel: 'pdf',
                    status: 'archived',
                    note: 'PDF archivé depuis le détail session.',
                  })
                }
                className="rounded-md border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)]"
              >
                Marquer archivé
              </button>
            </>
          )}
          {entry.assignment.displayOnTablet && (
            <button
              type="button"
              onClick={() =>
                onStatusChange({
                  entryId: entry.id,
                  channel: 'tablet',
                  status: 'opened',
                  note: 'Ouverture tablette confirmée depuis le détail session.',
                })
              }
              className="rounded-md border border-violet-200 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-300 hover:bg-violet-100"
            >
              Marquer ouvert sur tablette
            </button>
          )}
        </div>
      </div>

      {entry.assignment.sendByEmail && recipientEmails.length > 0 && (
        <a
          href={buildMailtoLink(entry.document, entry.program, entry.session, recipientEmails, templates)}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-amber-200 bg-[var(--card-bg)] px-3 py-2 text-sm font-semibold text-[var(--badge-warn-tx)] hover:bg-[var(--badge-warn-bg)]"
        >
          <Mail className="h-4 w-4" />
          Preparer le mail manuel
        </a>
      )}
    </article>
  );
}

function StatusChip({ label, className }: { label: string; className: string }) {
  return <span className={`rounded-full px-3 py-1 font-semibold ${className}`}>{label}</span>;
}

function statusTone(status: RegistrationRecord['workflowStatus']) {
  if (status === 'confirmed') {
    return 'badge-ok';
  }
  if (status === 'pending_manager_approval') {
    return 'badge badge-warn';
  }
  return 'bg-[var(--accent-subtle)] text-[var(--accent)]';
}

function formatDateLabel(date: string | Date) {
  if (typeof date === 'string' && !date) {
    return 'Date a renseigner';
  }

  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) {
    return 'Date a renseigner';
  }

  return format(parsedDate, 'd MMMM yyyy', { locale: fr });
}

function formatDateTimeLabel(date: string) {
  if (!date) {
    return 'Date inconnue';
  }

  const parsedDate = parseISO(date);
  if (!isValid(parsedDate)) {
    return 'Date inconnue';
  }

  return format(parsedDate, 'd MMMM yyyy HH:mm', { locale: fr });
}

function formatDateInput(date: Date | string) {
  if (typeof date === 'string' && !date) {
    return 'Date a renseigner';
  }

  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) {
    return 'Date a renseigner';
  }

  return format(parsedDate, 'dd/MM/yyyy', { locale: fr });
}

function applyTemplateTokens(template: string, replacements: Record<string, string>) {
  return template.replace(/\{\{([^}]+)\}\}/g, (_, rawKey: string) => {
    const key = rawKey.trim();
    return replacements[key] ?? `{{${key}}}`;
  });
}

function buildSessionReplacements(program: TrainingProgram, session: TrainingSession, templates?: AdminTemplates) {
  return {
    formation_title: program.title,
    session_date: formatDateLabel(session.date),
    session_site: session.site,
    session_room: session.room,
    session_start: session.startTime,
    session_end: session.endTime,
    today_date: formatDateInput(new Date()),
    certificate_reference: templates?.certificateReference ?? '[reference attestation]',
    signatory_name: templates?.signatoryName ?? '[signataire]',
    signatory_title: templates?.signatoryTitle ?? '[fonction du signataire]',
  };
}

function buildMailtoLink(
  document: DocumentTemplate,
  program: TrainingProgram,
  session: TrainingSession,
  recipients: string[],
  templates?: AdminTemplates
) {
  const subject = `[SIMGHEF] ${document.title} - ${program.title} - ${formatDateLabel(session.date)}`;
  const bodyLines = [applyTemplateTokens(document.content, buildSessionReplacements(program, session, templates))];

  if (document.externalUrl) {
    bodyLines.push(`Lien : ${document.externalUrl}`);
  }

  const body = bodyLines.filter(Boolean).join('\n\n');

  return `mailto:?bcc=${encodeURIComponent(recipients.join(','))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
