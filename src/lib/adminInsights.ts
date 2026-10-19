import { addDays, format, isValid, parseISO, subDays, subMonths } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  AdminTemplates,
  CheckInRecord,
  DocumentDeliveryChannel,
  DocumentDeliveryTiming,
  DocumentDeliveryLog,
  DocumentTemplate,
  DOCUMENT_DELIVERY_CHANNEL_LABELS,
  DOCUMENT_DELIVERY_LABELS,
  DOCUMENT_DELIVERY_STATUS_LABELS,
  DOCUMENT_STAGE_LABELS,
  ProgramDocumentAssignment,
  RegistrationParticipant,
  RegistrationRecord,
  TrainingProgram,
  TrainingSession,
  UserAccountDetails,
  VisitorCategory,
  WORKFLOW_LABELS,
} from '../types';
import { countActiveRegistrationParticipants, getActiveRegistrationParticipants } from './registrationParticipants';
import { buildVisitorCategory } from './storage';

export interface RecipientInfo {
  requesterEmails: string[];
  participantEmails: string[];
  allEmails: string[];
}

export interface DuplicateRisk {
  key: string;
  programId: string;
  sessionId: string;
  participantLabel: string;
  registrationIds: string[];
  reason: 'email' | 'identity';
}

export interface ValidationQueueItem {
  registration: RegistrationRecord;
  program: TrainingProgram;
  session: TrainingSession;
  candidateCount: number;
  requiredActionLabel: string;
  duplicateRisks: DuplicateRisk[];
}

export interface DocumentTimelineEntry {
  id: string;
  key: string;
  program: TrainingProgram;
  session: TrainingSession;
  document: DocumentTemplate;
  assignment: ProgramDocumentAssignment;
  timing?: DocumentDeliveryTiming;
  timingLabel: string;
  targetDate: Date | null;
  targetDateLabel: string;
  statusLabel: string;
  statusClassName: string;
  candidateCount: number;
  registrationCount: number;
  recipients: RecipientInfo;
  channelStatuses: Partial<Record<DocumentDeliveryChannel, DeliveryChannelStatus>>;
}

export interface DeliveryChannelStatus {
  channel: DocumentDeliveryChannel;
  label: string;
  status: string;
  toneClassName: string;
  updatedAt?: string;
  updatedAtLabel?: string;
  source: 'actual' | 'planned';
}

export interface ProductionReadinessItem {
  id: string;
  title: string;
  status: 'ready' | 'in_progress' | 'missing';
  description: string;
  action: string;
}

export interface DashboardInsight {
  totalUpcomingSessions: number;
  totalPastSessions: number;
  totalCandidates: number;
  totalPendingValidations: number;
  averageFillRate: number;
  topPrograms: Array<{
    programId: string;
    title: string;
    registrations: number;
    candidates: number;
  }>;
  deliveryStatusCounts: Record<DocumentDeliveryLog['status'], number>;
}

function normalizeValue(value: string | undefined | null) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

function getParticipantFullName(participant: RegistrationParticipant) {
  return `${participant.firstName} ${participant.lastName}`.trim().replace(/\s+/g, ' ');
}

function getParticipantLabel(participant: RegistrationParticipant) {
  const fullName = getParticipantFullName(participant);
  return fullName || participant.email.trim() || 'Participant non renseigne';
}

function getParticipantIdentityKeys(participant: RegistrationParticipant) {
  const email = normalizeValue(participant.email);
  const fullName = normalizeValue(getParticipantFullName(participant));
  const role = normalizeValue(participant.role);
  const keys: Array<{ key: string; reason: 'email' | 'identity' }> = [];

  if (email) {
    keys.push({ key: `email:${email}`, reason: 'email' });
  }

  if (fullName) {
    keys.push({
      key: role ? `identity:${fullName}|${role}` : `identity:${fullName}`,
      reason: 'identity',
    });
  }

  return keys;
}

export function countRegistrationParticipants(registration: RegistrationRecord) {
  return countActiveRegistrationParticipants(registration);
}

export function collectRecipientInfo(sessionRegistrations: RegistrationRecord[]): RecipientInfo {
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
}

export function buildDuplicateRiskMap(registrations: RegistrationRecord[]) {
  const risks = new Map<string, DuplicateRisk[]>();
  const buckets = new Map<string, { risk: DuplicateRisk; registrationIds: Set<string> }>();

  registrations
    .filter((registration) => registration.cancellationStatus !== 'approved')
    .forEach((registration) => {
      const sessionKey = `${registration.programId}:${registration.sessionId}`;

      getActiveRegistrationParticipants(registration).forEach((participant) => {
        getParticipantIdentityKeys(participant).forEach((identity) => {
          const compositeKey = `${sessionKey}:${identity.key}`;
          const existing = buckets.get(compositeKey);

          if (existing) {
            existing.registrationIds.add(registration.id);
            return;
          }

          buckets.set(compositeKey, {
            risk: {
              key: compositeKey,
              programId: registration.programId,
              sessionId: registration.sessionId,
              participantLabel: getParticipantLabel(participant),
              registrationIds: [],
              reason: identity.reason,
            },
            registrationIds: new Set([registration.id]),
          });
        });
      });
    });

  Array.from(buckets.values())
    .map(({ risk, registrationIds }) => ({
      ...risk,
      registrationIds: Array.from(registrationIds),
    }))
    .filter((risk) => risk.registrationIds.length > 1)
    .forEach((risk) => {
      risk.registrationIds.forEach((registrationId) => {
        const existing = risks.get(registrationId) ?? [];
        existing.push(risk);
        risks.set(registrationId, existing);
      });
    });

  return risks;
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

export function createDeliveryLogCompositeKey(input: {
  programId: string;
  sessionId: string;
  documentId: string;
  stage: ProgramDocumentAssignment['stage'];
  timing?: DocumentDeliveryTiming;
  channel: DocumentDeliveryChannel;
}) {
  return [
    input.programId,
    input.sessionId,
    input.documentId,
    input.stage,
    input.timing ?? 'none',
    input.channel,
  ].join(':');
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

export function formatDateTimeLabel(date: string) {
  if (!date) {
    return 'Date inconnue';
  }

  const parsedDate = parseISO(date);
  if (!isValid(parsedDate)) {
    return 'Date inconnue';
  }

  return format(parsedDate, 'd MMMM yyyy HH:mm', { locale: fr });
}

function getDeliveryStatusTone(status: DocumentDeliveryLog['status']) {
  switch (status) {
    case 'sent':
    case 'opened':
    case 'downloaded':
    case 'generated':
    case 'archived':
      return 'border border-emerald-400/20 bg-[var(--badge-ok-bg)] text-emerald-100';
    case 'failed':
      return 'border border-red-400/20 bg-[var(--badge-err-bg)] text-red-100';
    default:
      return 'border border-cyan-400/20 bg-cyan-500/10 text-cyan-100';
  }
}

function getPlannedTone(channel: DocumentDeliveryChannel) {
  switch (channel) {
    case 'email':
      return 'border border-amber-400/20 bg-[var(--badge-warn-bg)] text-amber-100';
    case 'pdf':
      return 'border border-cyan-400/20 bg-cyan-500/10 text-cyan-100';
    case 'tablet':
      return 'border border-violet-400/20 bg-violet-500/10 text-violet-100';
    default:
      return 'border border-white/12 bg-white/[0.05] text-white/82';
  }
}

function buildChannelStatus(
  channel: DocumentDeliveryChannel,
  log: DocumentDeliveryLog | undefined
): DeliveryChannelStatus {
  if (!log) {
    return {
      channel,
      label: DOCUMENT_DELIVERY_CHANNEL_LABELS[channel],
      status: 'Prévu',
      toneClassName: getPlannedTone(channel),
      source: 'planned',
    };
  }

  return {
    channel,
    label: DOCUMENT_DELIVERY_CHANNEL_LABELS[channel],
    status: DOCUMENT_DELIVERY_STATUS_LABELS[log.status],
    toneClassName: getDeliveryStatusTone(log.status),
    updatedAt: log.updatedAt,
    updatedAtLabel: formatDateTimeLabel(log.updatedAt),
    source: 'actual',
  };
}

export function formatDateInput(date: Date | string | null) {
  if (!date || (typeof date === 'string' && !date)) {
    return 'Date a renseigner';
  }

  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) {
    return 'Date a renseigner';
  }

  return format(parsedDate, 'dd/MM/yyyy', { locale: fr });
}

export function getMilestoneStatus(targetDate: Date | null, timing?: DocumentDeliveryTiming) {
  if (timing === 'on_registration') {
    return {
      label: "Declenche a l'inscription",
      className: 'border border-cyan-400/20 bg-cyan-500/10 text-cyan-100',
    };
  }

  if (!targetDate || !isValid(targetDate)) {
    return {
      label: 'Sans date cible',
      className: 'border border-white/12 bg-white/[0.05] text-white/82',
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(targetDate);
  target.setHours(0, 0, 0, 0);
  const deltaDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (deltaDays < 0) {
    return {
      label: 'A traiter / date depassee',
      className: 'border border-red-400/20 bg-[var(--badge-err-bg)] text-red-100',
    };
  }

  if (deltaDays === 0) {
    return {
      label: 'A traiter aujourd hui',
      className: 'border border-amber-400/20 bg-[var(--badge-warn-bg)] text-amber-100',
    };
  }

  if (deltaDays <= 7) {
    return {
      label: `A venir sous ${deltaDays} jour(s)`,
      className: 'border border-cyan-400/20 bg-cyan-500/10 text-cyan-100',
    };
  }

  return {
    label: 'Planifie',
    className: 'border border-emerald-400/20 bg-[var(--badge-ok-bg)] text-emerald-100',
  };
}

function getFallbackMilestoneLabel(assignment: ProgramDocumentAssignment, document: DocumentTemplate) {
  if (assignment.stage === 'day_of_training') {
    return document.systemKind === 'attendance_certificate'
      ? 'Jour J - envoi automatique prevu a 17h'
      : 'Jour J - generation ou affichage tablette';
  }

  return DOCUMENT_STAGE_LABELS[assignment.stage];
}

export function buildDocumentTimelineEntries(
  programs: TrainingProgram[],
  registrations: RegistrationRecord[],
  templates: AdminTemplates,
  deliveryLogs: DocumentDeliveryLog[] = []
): DocumentTimelineEntry[] {
  const documentMap = new Map(templates.documents.map((document) => [document.id, document]));
  const deliveryLogMap = new Map(
    deliveryLogs.map((log) => [
      createDeliveryLogCompositeKey({
        programId: log.programId,
        sessionId: log.sessionId,
        documentId: log.documentId,
        stage: log.stage,
        timing: log.timing,
        channel: log.channel,
      }),
      log,
    ])
  );

  return programs
    .flatMap<DocumentTimelineEntry>((program) =>
      program.sessions.flatMap<DocumentTimelineEntry>((session) => {
        const sessionRegistrations = registrations.filter(
          (registration) => registration.programId === program.id && registration.sessionId === session.id
        );
        const recipients = collectRecipientInfo(sessionRegistrations);
        const candidateCount = sessionRegistrations.reduce(
          (total, registration) => total + countRegistrationParticipants(registration),
          0
        );

        return program.documentAssignments.flatMap<DocumentTimelineEntry>((assignment) => {
          const document = documentMap.get(assignment.documentId);
          if (!document) {
            return [];
          }

          if (assignment.deliveryTimings.length === 0) {
            const targetDate = assignment.stage === 'day_of_training' ? parseISO(session.date) : null;
            const status = getMilestoneStatus(targetDate);
            const channelStatuses = {
              ...(assignment.sendByEmail
                ? {
                    email: buildChannelStatus(
                      'email',
                      deliveryLogMap.get(
                        createDeliveryLogCompositeKey({
                          programId: program.id,
                          sessionId: session.id,
                          documentId: document.id,
                          stage: assignment.stage,
                          channel: 'email',
                        })
                      )
                    ),
                  }
                : {}),
              ...(assignment.generatePdf
                ? {
                    pdf: buildChannelStatus(
                      'pdf',
                      deliveryLogMap.get(
                        createDeliveryLogCompositeKey({
                          programId: program.id,
                          sessionId: session.id,
                          documentId: document.id,
                          stage: assignment.stage,
                          channel: 'pdf',
                        })
                      )
                    ),
                  }
                : {}),
              ...(assignment.displayOnTablet
                ? {
                    tablet: buildChannelStatus(
                      'tablet',
                      deliveryLogMap.get(
                        createDeliveryLogCompositeKey({
                          programId: program.id,
                          sessionId: session.id,
                          documentId: document.id,
                          stage: assignment.stage,
                          channel: 'tablet',
                        })
                      )
                    ),
                  }
                : {}),
            };
            return [
              {
                id: `${program.id}-${session.id}-${document.id}-${assignment.stage}`,
                key: `${program.id}:${session.id}`,
                program,
                session,
                document,
                assignment,
                timingLabel: getFallbackMilestoneLabel(assignment, document),
                targetDate,
                targetDateLabel: formatDateInput(targetDate),
                statusLabel: status.label,
                statusClassName: status.className,
                candidateCount,
                registrationCount: sessionRegistrations.length,
                recipients,
                channelStatuses,
              } satisfies DocumentTimelineEntry,
            ];
          }

          return assignment.deliveryTimings.map<DocumentTimelineEntry>((timing) => {
            const targetDate = getDeliveryDate(timing, session.date);
            const status = getMilestoneStatus(targetDate, timing);
            const channelStatuses = {
              ...(assignment.sendByEmail
                ? {
                    email: buildChannelStatus(
                      'email',
                      deliveryLogMap.get(
                        createDeliveryLogCompositeKey({
                          programId: program.id,
                          sessionId: session.id,
                          documentId: document.id,
                          stage: assignment.stage,
                          timing,
                          channel: 'email',
                        })
                      )
                    ),
                  }
                : {}),
              ...(assignment.generatePdf
                ? {
                    pdf: buildChannelStatus(
                      'pdf',
                      deliveryLogMap.get(
                        createDeliveryLogCompositeKey({
                          programId: program.id,
                          sessionId: session.id,
                          documentId: document.id,
                          stage: assignment.stage,
                          timing,
                          channel: 'pdf',
                        })
                      )
                    ),
                  }
                : {}),
              ...(assignment.displayOnTablet
                ? {
                    tablet: buildChannelStatus(
                      'tablet',
                      deliveryLogMap.get(
                        createDeliveryLogCompositeKey({
                          programId: program.id,
                          sessionId: session.id,
                          documentId: document.id,
                          stage: assignment.stage,
                          timing,
                          channel: 'tablet',
                        })
                      )
                    ),
                  }
                : {}),
            };

            return {
              id: `${program.id}-${session.id}-${document.id}-${timing}`,
              key: `${program.id}:${session.id}`,
              program,
              session,
              document,
              assignment,
              timing,
              timingLabel: DOCUMENT_DELIVERY_LABELS[timing],
              targetDate,
              targetDateLabel: targetDate
                ? formatDateInput(targetDate)
                : "Declenche a la confirmation de l'inscription",
              statusLabel: status.label,
              statusClassName: status.className,
              candidateCount,
              registrationCount: sessionRegistrations.length,
              recipients,
              channelStatuses,
            } satisfies DocumentTimelineEntry;
          });
        });
      })
    )
    .sort((left, right) => {
      const leftDate = left.targetDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const rightDate = right.targetDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (leftDate !== rightDate) {
        return leftDate - rightDate;
      }

      return left.session.date.localeCompare(right.session.date) || left.document.title.localeCompare(right.document.title);
    });
}

export function buildDashboardInsights(
  programs: TrainingProgram[],
  registrations: RegistrationRecord[],
  deliveryLogs: DocumentDeliveryLog[]
): DashboardInsight {
  const today = format(new Date(), 'yyyy-MM-dd');
  const sessionSummaries = programs.flatMap((program) =>
    program.sessions.map((session) => ({
      program,
      session,
      registrations: registrations.filter(
        (registration) => registration.programId === program.id && registration.sessionId === session.id
      ),
    }))
  );
  const upcomingSessions = sessionSummaries.filter((item) => item.session.date >= today);
  const pastSessions = sessionSummaries.filter((item) => item.session.date < today);
  const totalCandidates = registrations.reduce((total, registration) => total + countRegistrationParticipants(registration), 0);
  const totalPendingValidations = registrations.filter((registration) => registration.workflowStatus !== 'confirmed').length;
  const fillRates = upcomingSessions.map((item) => {
    const totalSeats = Object.values(item.session.seats).reduce((sum, seat) => sum + seat.total, 0);
    const occupiedSeats = Object.values(item.session.seats).reduce((sum, seat) => sum + (seat.total - seat.available), 0);
    return totalSeats > 0 ? occupiedSeats / totalSeats : 0;
  });
  const averageFillRate =
    fillRates.length > 0 ? Math.round((fillRates.reduce((sum, value) => sum + value, 0) / fillRates.length) * 100) : 0;

  const topPrograms = programs
    .map((program) => {
      const programRegistrations = registrations.filter((registration) => registration.programId === program.id);
      return {
        programId: program.id,
        title: program.title,
        registrations: programRegistrations.length,
        candidates: programRegistrations.reduce(
          (total, registration) => total + countRegistrationParticipants(registration),
          0
        ),
      };
    })
    .sort((left, right) => right.candidates - left.candidates || right.registrations - left.registrations)
    .slice(0, 5);

  const deliveryStatusCounts = deliveryLogs.reduce(
    (accumulator, log) => ({
      ...accumulator,
      [log.status]: (accumulator[log.status] ?? 0) + 1,
    }),
    {
      scheduled: 0,
      generated: 0,
      sent: 0,
      opened: 0,
      downloaded: 0,
      failed: 0,
      archived: 0,
    } as Record<DocumentDeliveryLog['status'], number>
  );

  return {
    totalUpcomingSessions: upcomingSessions.length,
    totalPastSessions: pastSessions.length,
    totalCandidates,
    totalPendingValidations,
    averageFillRate,
    topPrograms,
    deliveryStatusCounts,
  };
}

export function buildValidationQueueItems(programs: TrainingProgram[], registrations: RegistrationRecord[]) {
  const duplicateRiskMap = buildDuplicateRiskMap(registrations);

  return registrations
    .filter((registration) => registration.workflowStatus !== 'confirmed')
    .map((registration) => {
      const program = programs.find((item) => item.id === registration.programId) ?? null;
      const session = program?.sessions.find((item) => item.id === registration.sessionId) ?? null;

      if (!program || !session) {
        return null;
      }

      return {
        registration,
        program,
        session,
        candidateCount: countRegistrationParticipants(registration),
        requiredActionLabel:
          registration.workflowStatus === 'pending_manager_approval'
            ? 'Validation cadre requise'
            : 'Validation medicale requise',
        duplicateRisks: duplicateRiskMap.get(registration.id) ?? [],
      } satisfies ValidationQueueItem;
    })
    .filter((item): item is ValidationQueueItem => Boolean(item))
    .sort((left, right) => left.session.date.localeCompare(right.session.date) || right.registration.submittedAt.localeCompare(left.registration.submittedAt));
}

export function buildProductionReadinessChecklist(params: {
  programs: TrainingProgram[];
  templates: AdminTemplates;
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  userAccounts: UserAccountDetails[];
}) {
  const { programs, templates, registrations, checkIns, userAccounts } = params;
  const assignedDocumentCount = programs.reduce(
    (total, program) => total + program.documentAssignments.length,
    0
  );
  const emailEnabledAssignments = programs.reduce(
    (total, program) => total + program.documentAssignments.filter((assignment) => assignment.sendByEmail).length,
    0
  );
  const upcomingSessions = programs.flatMap((program) => program.sessions).filter((session) => session.date >= format(new Date(), 'yyyy-MM-dd'));

  return [
    {
      id: 'catalog',
      title: 'Catalogue et sessions',
      status: programs.length > 0 && upcomingSessions.length > 0 ? 'ready' : programs.length > 0 ? 'in_progress' : 'missing',
      description: `${programs.length} fiche(s) active(s), ${upcomingSessions.length} session(s) a venir.`,
      action: 'Verifier que les vraies sessions de formation sont bien toutes programmees.',
    },
    {
      id: 'documents',
      title: 'Base documentaire et jalons',
      status:
        templates.documents.length > 0 && assignedDocumentCount > 0
          ? 'ready'
          : templates.documents.length > 0
            ? 'in_progress'
            : 'missing',
      description: `${templates.documents.length} document(s) source, ${assignedDocumentCount} rattachement(s) fiche-document.`,
      action: 'Completer les documents manquants et verifier les jalons avant / jour J / apres formation.',
    },
    {
      id: 'users',
      title: 'Comptes, inscriptions et validations',
      status:
        userAccounts.length > 0 && registrations.length > 0
          ? 'ready'
          : userAccounts.length > 0 || registrations.length > 0
            ? 'in_progress'
            : 'missing',
      description: `${userAccounts.length} compte(s) utilisateur, ${registrations.length} demande(s) enregistree(s).`,
      action: 'Tester tous les profils d inscription et les circuits de validation cadre / medical.',
    },
    {
      id: 'day-of-training',
      title: 'Parcours Jour J et PDF',
      status: checkIns.length > 0 ? 'ready' : templates.documents.some((document) => document.sourceFile?.kind === 'tablet_candidate_pdf') ? 'in_progress' : 'missing',
      description: `${checkIns.length} saisie(s) Jour J deja archivee(s).`,
      action: 'Verifier la generation des PDF, les signatures et le retour des formulaires candidat.',
    },
    {
      id: 'mail',
      title: 'Serveur mail et automatisations',
      status: emailEnabledAssignments > 0 ? 'in_progress' : 'missing',
      description: `${emailEnabledAssignments} jalon(s) marques pour envoi mail.`,
      action: 'Brancher SMTP, historiser les envois reels et tester les relances automatiques.',
    },
    {
      id: 'security',
      title: 'HTTPS, sauvegardes et reprise',
      status: 'in_progress',
      description: 'Architecture self-hosted prete, mais securisation finale et test de restauration encore a valider.',
      action: 'Verifier HTTPS, tester une restauration PostgreSQL et documenter la reprise apres incident.',
    },
  ] satisfies ProductionReadinessItem[];
}

export function getStatusTone(status: RegistrationRecord['workflowStatus']) {
  if (status === 'confirmed') {
    return 'badge-ok';
  }
  if (status === 'pending_manager_approval') {
    return 'bg-amber-100 text-amber-700';
  }
  return 'bg-[var(--accent-subtle)] text-[var(--accent)]';
}

export function getCategoryRegisteredCounts(session: TrainingSession, sessionRegistrations: RegistrationRecord[]) {
  const registeredByCategory = ([
    'ghef_medical',
    'ghef_paramedical',
    'external_medical',
    'external_paramedical',
  ] as VisitorCategory[]).reduce(
    (accumulator, category) => ({ ...accumulator, [category]: 0 }),
    {} as Record<VisitorCategory, number>
  );

  sessionRegistrations.forEach((registration) => {
    const category = buildVisitorCategory(registration.profile);
    if (category) {
      registeredByCategory[category] += countRegistrationParticipants(registration);
    }
  });

  return registeredByCategory;
}

export function getValidationSummaryLabel(registration: RegistrationRecord) {
  return registration.workflowStatus === 'pending_manager_approval'
    ? 'En attente du cadre'
    : registration.workflowStatus === 'pending_head_validation'
      ? 'En attente du chef de service / pole'
      : WORKFLOW_LABELS[registration.workflowStatus];
}
