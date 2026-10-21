import { format } from 'date-fns';
import { useMemo } from 'react';
import {
  buildDashboardInsights,
  buildDocumentTimelineEntries,
  buildDuplicateRiskMap,
  buildValidationQueueItems,
} from '../../lib/adminInsights';
import {
  buildQualiopiEvidenceSuggestions,
  buildQualiopiQualityActionSuggestions,
} from '../../lib/qualiopiSuggestions';
import { parseMultipleChoiceAnswer } from '../../lib/questionnaires';
import { getActiveRegistrationParticipants } from '../../lib/registrationParticipants';
import { buildVisitorCategory, getSessionTotals } from '../../lib/storage';
import { QUALIOPI_CRITERIA, QUALIOPI_INDICATORS_BY_CRITERION, QUALIOPI_SCOPE_OPTIONS } from '../../data/qualiopi';
import {
  ActivityLog,
  AdminTemplates,
  CheckInRecord,
  CheckInSessionStatus,
  DocumentCategory,
  DocumentDeliveryLog,
  MailJobRecord,
  QUALIOPI_SCOPE_LABELS,
  QualiopiEvidenceItem,
  RegistrationRecord,
  SessionGeneratedDocument,
  TrainingProgram,
  TRAINING_CATEGORY_LABELS,
  UserAccountDetails,
  VisitorCategory,
  VisitorProfile,
  TRAINING_SUBCATEGORY_LABELS,
} from '../../types';
import {
  DocumentFormState,
  RegisteredPeopleSortKey,
  RegisteredPeopleYearFilter,
  RegisteredPersonEnrollment,
  RegisteredPersonRow,
  RegistrationSessionScope,
  SortDirection,
} from './adminTypes';
import {
  countRegistrationParticipants,
  createPlanningSessionKey,
  DOCUMENT_FAMILY_OPTIONS,
  DOCUMENT_SUBCATEGORY_OPTIONS,
  getRegisteredPeopleSortValue,
  getRegisteredPersonKey,
  inferProfileFromCheckIn,
  QUALIOPI_STATUS_OPTIONS,
  VISITOR_CATEGORY_ORDER,
} from './adminPageUtils';

interface UseAdminComputedDataInput {
  activityLogs: ActivityLog[];
  mailJobs: MailJobRecord[];
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  checkInSessionStatuses: CheckInSessionStatus[];
  sessionGeneratedDocuments: SessionGeneratedDocument[];
  templatesDraft: AdminTemplates;
  qualiopiDraftItems: QualiopiEvidenceItem[];
  documentDeliveryLogs: DocumentDeliveryLog[];
  userAccounts: UserAccountDetails[];
  documentForm: DocumentFormState;
  programSearch: string;
  registrationSessionScope: RegistrationSessionScope;
  registeredPeopleYear: RegisteredPeopleYearFilter;
  registeredPeopleSort: {
    key: RegisteredPeopleSortKey;
    direction: SortDirection;
  };
  selectedRegistrationSessionKey: string;
  selectedCheckInSessionKey: string;
  selectedPlanningSessionId: string;
  selectedDocumentFamily: string;
  selectedDocumentSubcategory: string;
  hiddenQualiopiSuggestionKeys: string[];
  hiddenQualityActionKeys: string[];
}

function extractYear(value: string | undefined) {
  if (typeof value !== 'string') {
    return null;
  }

  const candidate = value.slice(0, 4);
  return /^\d{4}$/.test(candidate) ? candidate : null;
}

function hasFilledAnswers(answers: Record<string, string>) {
  return Object.values(answers).some((value) => String(value ?? '').trim().length > 0);
}

function roundToSingleDecimal(value: number) {
  return Math.round(value * 10) / 10;
}

export function filterProgramsForAdminSearch(
  programs: TrainingProgram[],
  programSearch: string
): TrainingProgram[] {
  const normalizedSearch = programSearch.trim().toLowerCase();
  if (!normalizedSearch) {
    return programs;
  }

  return programs.filter((program) => {
    const haystack = [
      program.title,
      program.reference,
      program.shortDescription,
      TRAINING_CATEGORY_LABELS[program.category],
      QUALIOPI_SCOPE_LABELS[program.qualiopiScope],
      ...program.subcategories.map(
        (subcategory) => TRAINING_SUBCATEGORY_LABELS[subcategory] ?? subcategory
      ),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedSearch);
  });
}

const LEGACY_SATISFACTION_RATING_IDS = [
  'topics_quality',
  'topics_relevance',
  'duration_quality',
  'breaks_quality',
  'trainers_expertise',
  'animation_quality',
  'learning_pace',
  'transferability',
  'overall',
] as const;

const SATISFACTION_CONTENT_SCORE_IDS = [
  'objectives_expectations',
  'topics_match_needs',
  'scenario_count_fit',
  'training_duration_fit',
  'topics_quality',
  'topics_relevance',
  'duration_quality',
] as const;

const SATISFACTION_ANIMATION_SCORE_IDS = [
  'learning_pace',
  'group_dynamics',
  'breaks_quality',
  'trainers_available',
  'trainers_expertise',
  'animation_quality',
] as const;

const SATISFACTION_TRANSFER_SCORE_IDS = [
  'knowledge_reinforced',
  'knowledge_acquired',
  'transferability',
] as const;

const SATISFACTION_COMMENT_IDS = [
  'key_takeaways',
  'improvement_suggestions',
  'other_feedback',
  'comments',
  'most_appreciated',
  'improvements',
] as const;

export function useAdminComputedData({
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
}: UseAdminComputedDataInput) {
  const existingPrograms = useMemo(
    () => [...programs].sort((left, right) => left.title.localeCompare(right.title)),
    [programs]
  );

  const filteredPrograms = useMemo(
    () => filterProgramsForAdminSearch(existingPrograms, programSearch),
    [existingPrograms, programSearch]
  );

  const upcomingSessions = useMemo(
    () =>
      programs
        .flatMap((program) =>
          program.sessions.map((session) => ({
            program,
            session,
            totals: getSessionTotals(session),
          }))
        )
        .sort((left, right) => left.session.date.localeCompare(right.session.date)),
    [programs]
  );

  const registrationSessionRows = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd');

    return programs
      .flatMap((program) =>
        program.sessions
          .filter((session) => {
            if (registrationSessionScope === 'all') {
              return true;
            }

            if (registrationSessionScope === 'past') {
              return session.date < today;
            }

            return session.date >= today;
          })
          .map((session) => {
            const sessionRegistrations = registrations
              .filter(
                (registration) => registration.programId === program.id && registration.sessionId === session.id
              )
              .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));
            const confirmedRegistrations = sessionRegistrations.filter(
              (registration) => registration.workflowStatus === 'confirmed'
            );
            const pendingRegistrations = sessionRegistrations.filter(
              (registration) => registration.workflowStatus !== 'confirmed'
            );
            const registeredByCategory = VISITOR_CATEGORY_ORDER.reduce(
              (accumulator, category) => ({ ...accumulator, [category]: 0 }),
              {} as Record<VisitorCategory, number>
            );

            sessionRegistrations.forEach((registration) => {
              const category = buildVisitorCategory(registration.profile);
              if (category) {
                registeredByCategory[category] += countRegistrationParticipants(registration);
              }
            });

            return {
              key: createPlanningSessionKey(program.id, session.id),
              program,
              session,
              isPast: session.date < today,
              registrations: sessionRegistrations,
              documentMilestoneCount: program.documentAssignments.reduce(
                (total, assignment) =>
                  total +
                  Math.max(
                    assignment.deliveryTimings.length,
                    assignment.sendByEmail || assignment.generatePdf || assignment.displayOnTablet ? 1 : 0
                  ),
                0
              ),
              confirmedCount: confirmedRegistrations.reduce(
                (total, registration) => total + countRegistrationParticipants(registration),
                0
              ),
              pendingCount: pendingRegistrations.reduce(
                (total, registration) => total + countRegistrationParticipants(registration),
                0
              ),
              registeredByCategory,
            };
          })
      )
      .sort((left, right) =>
        registrationSessionScope === 'past'
          ? right.session.date.localeCompare(left.session.date)
          : left.session.date.localeCompare(right.session.date)
      );
  }, [programs, registrationSessionScope, registrations]);

  const selectedRegistrationSession = useMemo(
    () => registrationSessionRows.find((row) => row.key === selectedRegistrationSessionKey) ?? null,
    [registrationSessionRows, selectedRegistrationSessionKey]
  );

  const selectedRegistrationSessionCheckIns = useMemo(() => {
    if (!selectedRegistrationSession) {
      return [];
    }

    return checkIns
      .filter(
        (record) =>
          record.programId === selectedRegistrationSession.program.id &&
          record.sessionId === selectedRegistrationSession.session.id
      )
      .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));
  }, [checkIns, selectedRegistrationSession]);

  const checkInSessionStatusBySessionId = useMemo(
    () => new Map(checkInSessionStatuses.map((status) => [status.sessionId, status])),
    [checkInSessionStatuses]
  );

  const checkInSessionRows = useMemo(
    () =>
      programs
        .flatMap((program) =>
          program.sessions.map((session) => {
            const sessionCheckIns = checkIns
              .filter((record) => record.programId === program.id && record.sessionId === session.id)
              .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));

            const completedCount = sessionCheckIns.filter((record) => Boolean(record.checkedOutAt)).length;

            return {
              key: createPlanningSessionKey(program.id, session.id),
              program,
              session,
              checkIns: sessionCheckIns,
              completedCount,
              status: checkInSessionStatusBySessionId.get(session.id) ?? null,
            };
          })
        )
        .sort((left, right) => {
          if (right.checkIns.length !== left.checkIns.length) {
            return right.checkIns.length - left.checkIns.length;
          }

          return right.session.date.localeCompare(left.session.date);
        }),
    [checkInSessionStatusBySessionId, checkIns, programs]
  );

  const selectedCheckInSession = useMemo(
    () =>
      checkInSessionRows.find((row) => row.key === selectedCheckInSessionKey) ??
      checkInSessionRows.find((row) => row.checkIns.length > 0) ??
      checkInSessionRows[0] ??
      null,
    [checkInSessionRows, selectedCheckInSessionKey]
  );

  const selectedCheckInSessionGeneratedDocuments = useMemo(() => {
    if (!selectedCheckInSession) {
      return [];
    }

    return sessionGeneratedDocuments.filter((document) => document.sessionId === selectedCheckInSession.session.id);
  }, [selectedCheckInSession, sessionGeneratedDocuments]);

  const selectedCheckInSessionGeneratedDocumentMap = useMemo(
    () =>
      new Map(
        selectedCheckInSessionGeneratedDocuments.map((document) => [
          `${document.documentKind}:${document.checkInId ?? 'session'}`,
          document,
        ])
      ),
    [selectedCheckInSessionGeneratedDocuments]
  );

  const selectedCheckInSessionAttendanceSheetDocument =
    selectedCheckInSessionGeneratedDocumentMap.get('session_attendance_sheet:session') ?? null;

  const selectedCheckInSessionGeneratedSummary = useMemo(() => {
    const byKind = {
      candidateBundlesReady: 0,
      candidateBundlesMissing: 0,
      certificatesReady: 0,
      certificatesMissing: 0,
    };

    selectedCheckInSessionGeneratedDocuments.forEach((document) => {
      if (document.documentKind === 'candidate_bundle') {
        if (document.status === 'generated' || document.status === 'queued' || document.status === 'sent') {
          byKind.candidateBundlesReady += 1;
        } else if (document.status === 'missing' || document.status === 'failed') {
          byKind.candidateBundlesMissing += 1;
        }
      }

      if (document.documentKind === 'attendance_certificate') {
        if (document.status === 'generated' || document.status === 'queued' || document.status === 'sent') {
          byKind.certificatesReady += 1;
        } else if (document.status === 'missing' || document.status === 'failed') {
          byKind.certificatesMissing += 1;
        }
      }
    });

    return byKind;
  }, [selectedCheckInSessionGeneratedDocuments]);

  const duplicateRiskMap = useMemo(() => buildDuplicateRiskMap(registrations), [registrations]);
  const validationQueue = useMemo(() => buildValidationQueueItems(programs, registrations), [programs, registrations]);
  const dashboardInsights = useMemo(
    () => buildDashboardInsights(programs, registrations, documentDeliveryLogs),
    [documentDeliveryLogs, programs, registrations]
  );

  const recentActivityLogs = useMemo(() => activityLogs.slice(0, 80), [activityLogs]);
  const recentMailJobs = useMemo(() => mailJobs.slice(0, 12), [mailJobs]);

  const documentTimelineEntries = useMemo(
    () =>
      buildDocumentTimelineEntries(programs, registrations, templatesDraft, documentDeliveryLogs).filter((entry) => {
        if (registrationSessionScope === 'all') {
          return entry.registrationCount > 0;
        }

        const today = format(new Date(), 'yyyy-MM-dd');
        if (registrationSessionScope === 'past') {
          return entry.registrationCount > 0 && entry.session.date < today;
        }

        return entry.registrationCount > 0 && entry.session.date >= today;
      }),
    [documentDeliveryLogs, programs, registrationSessionScope, registrations, templatesDraft]
  );

  const selectedRegistrationSessionTimelineEntries = useMemo(() => {
    if (!selectedRegistrationSession) {
      return [];
    }

    return documentTimelineEntries.filter((entry) => entry.key === selectedRegistrationSession.key);
  }, [documentTimelineEntries, selectedRegistrationSession]);

  const registrationYearOptions = useMemo(() => {
    const years = Array.from(
      new Set(
        [
          ...registrations.map((registration) => extractYear(registration.submittedAt)),
          ...checkIns.map((checkIn) => extractYear(checkIn.submittedAt)),
          ...userAccounts.map((account) => extractYear(account.createdAt)),
        ].filter((year): year is string => Boolean(year))
      )
    ).sort((left, right) => right.localeCompare(left));

    return years;
  }, [checkIns, registrations, userAccounts]);

  const registeredPeopleSourceRegistrations = useMemo(() => {
    if (registeredPeopleYear === 'all') {
      return registrations;
    }

    const sessionDateByKey = new Map(
      programs.flatMap((program) => program.sessions.map((session) => [`${program.id}:${session.id}`, session.date] as const))
    );

    return registrations.filter((registration) => {
      const sessionDate = sessionDateByKey.get(`${registration.programId}:${registration.sessionId}`) ?? '';
      return sessionDate.startsWith(`${registeredPeopleYear}-`);
    });
  }, [programs, registeredPeopleYear, registrations]);

  const registeredPeopleSourceCheckIns = useMemo(() => {
    if (registeredPeopleYear === 'all') {
      return checkIns;
    }

    const sessionDateByKey = new Map(
      programs.flatMap((program) => program.sessions.map((session) => [`${program.id}:${session.id}`, session.date] as const))
    );

    return checkIns.filter((record) => {
      const sessionDate = sessionDateByKey.get(`${record.programId}:${record.sessionId}`) ?? '';
      return sessionDate.startsWith(`${registeredPeopleYear}-`);
    });
  }, [checkIns, programs, registeredPeopleYear]);

  const registeredPeopleRows = useMemo(() => {
    const rows = new Map<string, RegisteredPersonRow>();
    const programById = new Map(programs.map((program) => [program.id, program]));
    const userAccountByEmail = new Map(
      userAccounts
        .filter((account) => account.email.trim().length > 0)
        .map((account) => [account.email.trim().toLocaleLowerCase('fr-FR'), account])
    );

    const appendPerson = (params: {
      fullName: string;
      email?: string;
      role: string;
      site: string;
      service: string;
      profile: VisitorProfile;
      registration: RegistrationRecord;
      programTitle: string;
      sessionDate: string;
      source: RegisteredPersonEnrollment['source'];
    }) => {
      const key = getRegisteredPersonKey({
        email: params.email,
        fullName: params.fullName,
        role: params.role,
        discipline: params.profile.discipline,
        organization: params.profile.organization,
      });

      const existing = rows.get(key);
      const trainingEntry: RegisteredPersonEnrollment = {
        registrationId: params.registration.id,
        programId: params.registration.programId,
        programTitle: params.programTitle,
        sessionId: params.registration.sessionId,
        sessionDate: params.sessionDate,
        source: params.source,
        checkInId: params.source === 'checkin' ? params.registration.id.replace('checkin:', '') : undefined,
      };

      if (existing) {
        const hasTraining = existing.trainings.some(
          (item) => item.programId === trainingEntry.programId && item.sessionId === trainingEntry.sessionId
        );

        if (!hasTraining) {
          existing.trainings.push(trainingEntry);
          if (trainingEntry.checkInId && !existing.checkInIds.includes(trainingEntry.checkInId)) {
            existing.checkInIds.push(trainingEntry.checkInId);
          }
        } else {
          existing.trainings = existing.trainings.map((item) => {
            if (item.programId !== trainingEntry.programId || item.sessionId !== trainingEntry.sessionId) {
              return item;
            }

            if (item.source === trainingEntry.source) {
              return trainingEntry.checkInId && !item.checkInId ? { ...item, checkInId: trainingEntry.checkInId } : item;
            }

            return {
              ...item,
              source: 'registration_and_checkin',
              checkInId: item.checkInId ?? trainingEntry.checkInId,
            };
          });
        }

        if (!existing.linkedUserAccountId && params.email?.trim()) {
          existing.linkedUserAccountId =
            userAccountByEmail.get(params.email.trim().toLocaleLowerCase('fr-FR'))?.id ?? existing.linkedUserAccountId;
        }

        if ((!existing.email || existing.email === 'Non renseigné') && params.email) {
          existing.email = params.email;
        }

        if ((!existing.site || existing.site === 'Non renseigné') && params.site) {
          existing.site = params.site;
        }

        if ((!existing.service || existing.service === 'Non renseigné') && params.service) {
          existing.service = params.service;
        }

        if ((!existing.role || existing.role === 'Non renseigné') && params.role) {
          existing.role = params.role;
        }

        if (params.sessionDate > existing.latestSessionDate) {
          existing.latestSessionDate = params.sessionDate;
        }

        return;
      }

      rows.set(key, {
        key,
        linkedUserAccountId:
          params.email?.trim()
            ? userAccountByEmail.get(params.email.trim().toLocaleLowerCase('fr-FR'))?.id ?? null
            : null,
        fullName: params.fullName,
        email: params.email?.trim() || 'Non renseigné',
        role: params.role,
        profile: params.profile,
        site: params.site,
        service: params.service,
        trainings: [trainingEntry],
        latestSessionDate: params.sessionDate,
        checkInIds: trainingEntry.checkInId ? [trainingEntry.checkInId] : [],
      });
    };

    registeredPeopleSourceRegistrations.forEach((registration) => {
      const program = programById.get(registration.programId);
      const session = program?.sessions.find((candidate) => candidate.id === registration.sessionId);
      const programTitle = program?.title ?? 'Formation introuvable';
      const sessionDate = session?.date ?? '';

      const activeParticipants = getActiveRegistrationParticipants(registration);

      if (activeParticipants.length === 0) {
        appendPerson({
          fullName: registration.requesterName || 'Participant non renseigné',
          email: registration.requesterEmail,
          role: 'Non renseigné',
          site: registration.requesterSite || 'Non renseigné',
          service: registration.requesterService || 'Non renseigné',
          profile: registration.profile,
          registration,
          programTitle,
          sessionDate,
          source: 'registration',
        });
        return;
      }

      activeParticipants.forEach((participant) => {
        const fullName =
          `${participant.firstName} ${participant.lastName}`.trim() ||
          registration.requesterName ||
          'Participant non renseigné';

        appendPerson({
          fullName,
          email: participant.email?.trim() || undefined,
          role: participant.role.trim() || 'Non renseigné',
          site: participant.site.trim() || registration.requesterSite || 'Non renseigné',
          service: participant.service.trim() || registration.requesterService || 'Non renseigné',
          profile: registration.profile,
          registration,
          programTitle,
          sessionDate,
          source: 'registration',
        });
      });
    });

    registeredPeopleSourceCheckIns.forEach((record) => {
      const program = programById.get(record.programId);
      const session = program?.sessions.find((candidate) => candidate.id === record.sessionId);
      if (!program || !session) {
        return;
      }

      appendPerson({
        fullName: `${record.firstName} ${record.lastName}`.trim() || 'Participant Jour J non renseigné',
        email: record.email,
        role: record.role.trim() || 'Non renseigné',
        site: record.site.trim() || 'Non renseigné',
        service: record.service.trim() || 'Non renseigné',
        profile: inferProfileFromCheckIn(record),
        registration: {
          id: `checkin:${record.id}`,
          programId: record.programId,
          sessionId: record.sessionId,
          submittedAt: record.submittedAt,
          profile: inferProfileFromCheckIn(record),
          requesterName: `${record.firstName} ${record.lastName}`.trim() || 'Participant Jour J',
          requesterEmail: record.email,
          requesterPhone: '',
          requesterService: record.service,
          requesterSite: record.site,
          participants: [
            {
              firstName: record.firstName,
              lastName: record.lastName,
              email: record.email,
              role: record.role,
              site: record.site,
              service: record.service,
            },
          ],
          workflowStatus: 'confirmed',
        },
        programTitle: program.title,
        sessionDate: session.date,
        source: 'checkin',
      });
    });

    return Array.from(rows.values()).map((row) => ({
      ...row,
      trainings: [...row.trainings].sort(
        (left, right) =>
          right.sessionDate.localeCompare(left.sessionDate) ||
          left.programTitle.localeCompare(right.programTitle, 'fr-FR')
      ),
    }));
  }, [programs, registeredPeopleSourceCheckIns, registeredPeopleSourceRegistrations, userAccounts]);

  const sortedRegisteredPeopleRows = useMemo(() => {
    const directionMultiplier = registeredPeopleSort.direction === 'asc' ? 1 : -1;

    return [...registeredPeopleRows].sort((left, right) => {
      const leftValue = getRegisteredPeopleSortValue(left, registeredPeopleSort.key);
      const rightValue = getRegisteredPeopleSortValue(right, registeredPeopleSort.key);
      const primaryComparison = leftValue.localeCompare(rightValue, 'fr-FR', { numeric: true });

      if (primaryComparison !== 0) {
        return primaryComparison * directionMultiplier;
      }

      return left.fullName.localeCompare(right.fullName, 'fr-FR') * directionMultiplier;
    });
  }, [registeredPeopleRows, registeredPeopleSort]);

  const qualiopiScopeSummaries = useMemo(
    () =>
      QUALIOPI_SCOPE_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
        count: programs.filter((program) => program.qualiopiScope === option.value).length,
      })),
    [programs]
  );

  const qualiopiEvidenceStats = useMemo(
    () =>
      QUALIOPI_STATUS_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
        count: qualiopiDraftItems.filter((item) => item.status === option.value).length,
      })),
    [qualiopiDraftItems]
  );

  const qualiopiCriterionById = useMemo(() => new Map(QUALIOPI_CRITERIA.map((criterion) => [criterion.id, criterion])), []);
  const qualiopiIndicatorById = useMemo(
    () => new Map(Object.values(QUALIOPI_INDICATORS_BY_CRITERION).flat().map((indicator) => [indicator.id, indicator])),
    []
  );

  const qualiopiAutoSuggestions = useMemo(
    () =>
      buildQualiopiEvidenceSuggestions({
        programs,
        registrations,
        checkIns,
        templates: templatesDraft,
        documentDeliveryLogs,
        sessionGeneratedDocuments,
        existingItems: qualiopiDraftItems,
      }),
    [checkIns, documentDeliveryLogs, programs, qualiopiDraftItems, registrations, sessionGeneratedDocuments, templatesDraft]
  );

  const visibleQualiopiAutoSuggestions = useMemo(
    () => qualiopiAutoSuggestions.filter((suggestion) => !hiddenQualiopiSuggestionKeys.includes(suggestion.proposalKey)),
    [hiddenQualiopiSuggestionKeys, qualiopiAutoSuggestions]
  );

  const qualityActionSuggestions = useMemo(
    () =>
      buildQualiopiQualityActionSuggestions({
        programs,
        registrations,
        checkIns,
        templates: templatesDraft,
        documentDeliveryLogs,
        sessionGeneratedDocuments,
        existingItems: qualiopiDraftItems,
      }),
    [checkIns, documentDeliveryLogs, programs, qualiopiDraftItems, registrations, sessionGeneratedDocuments, templatesDraft]
  );

  const visibleQualityActionSuggestions = useMemo(
    () => qualityActionSuggestions.filter((suggestion) => !hiddenQualityActionKeys.includes(suggestion.proposalKey)),
    [hiddenQualityActionKeys, qualityActionSuggestions]
  );

  const qualiopiProgramCoverageByProgramId = useMemo(() => {
    const coverage = new Map<
      string,
      {
        indicatorNumbers: number[];
        evidenceCount: number;
        suggestionCount: number;
        evidenceTitles: string[];
        suggestionTitles: string[];
      }
    >();

    existingPrograms.forEach((program) => {
      const directItems = qualiopiDraftItems.filter((item) => item.relatedProgramId === program.id);
      const suggestedItems = visibleQualiopiAutoSuggestions.filter((item) => item.relatedProgramId === program.id);
      const indicatorNumbers = Array.from(
        new Set(
          [...directItems.map((item) => qualiopiIndicatorById.get(item.indicatorId)?.number), ...suggestedItems.map((item) => qualiopiIndicatorById.get(item.indicatorId)?.number)]
            .filter((value): value is number => typeof value === 'number')
            .sort((left, right) => left - right)
        )
      );

      coverage.set(program.id, {
        indicatorNumbers,
        evidenceCount: directItems.length,
        suggestionCount: suggestedItems.length,
        evidenceTitles: directItems.map((item) => item.title).sort((left, right) => left.localeCompare(right, 'fr')),
        suggestionTitles: suggestedItems.map((item) => item.title).sort((left, right) => left.localeCompare(right, 'fr')),
      });
    });

    return coverage;
  }, [existingPrograms, qualiopiDraftItems, qualiopiIndicatorById, visibleQualiopiAutoSuggestions]);

  const annualSatisfactionSummaries = useMemo(() => {
    const sessionMetaById = new Map(
      programs.flatMap((program) =>
        program.sessions.map((session) => [
          session.id,
          {
            sessionDate: session.date,
            programId: program.id,
            programTitle: program.title,
          },
        ] as const)
      )
    );

    const satisfactionQuestionsById = new Map(
      templatesDraft.candidateQuestionnaires.satisfaction.questions.map((question) => [question.id, question] as const)
    );
    const ratingQuestionIds = Array.from(
      new Set([
        ...templatesDraft.candidateQuestionnaires.satisfaction.questions
          .filter((question) => question.kind === 'single_choice' || question.kind === 'multiple_choice')
          .map((question) => question.id),
        ...LEGACY_SATISFACTION_RATING_IDS,
      ])
    );
    const overallMaxScore = Math.max(
      1,
      ...templatesDraft.candidateQuestionnaires.satisfaction.questions
        .flatMap((question) => question.options.map((option) => option.score))
        .filter((score) => Number.isFinite(score))
    );
    const positiveScoreThreshold =
      overallMaxScore >= 5 ? overallMaxScore - 1 : Math.max(1, Math.ceil(overallMaxScore * 0.75));
    const readAnswerScore = (questionId: string, answers: Record<string, string>) => {
      const rawAnswer = answers[questionId];
      if (!rawAnswer) {
        return null;
      }

      const question = satisfactionQuestionsById.get(questionId);
      if (question?.kind === 'multiple_choice') {
        const selectedValues = parseMultipleChoiceAnswer(rawAnswer);
        if (selectedValues.length === 0) {
          return null;
        }

        const scoreMap = new Map(question.options.map((option) => [option.value, option.score] as const));
        const scores = selectedValues
          .map((value) => scoreMap.get(value))
          .filter((score): score is number => typeof score === 'number' && Number.isFinite(score));
        if (scores.length === 0) {
          return null;
        }
        return scores.reduce((sum, score) => sum + score, 0) / scores.length;
      }

      if (question?.kind === 'single_choice') {
        const matchedOption = question.options.find((option) => option.value === rawAnswer);
        if (matchedOption && Number.isFinite(matchedOption.score)) {
          return matchedOption.score;
        }
      }

      const suffixMatch = rawAnswer.match(/(?:^|_)(\d+)$/);
      if (!suffixMatch) {
        return null;
      }

      const parsedScore = Number(suffixMatch[1]);
      return Number.isFinite(parsedScore) ? parsedScore : null;
    };
    const readAverageScore = (questionIds: readonly string[], answers: Record<string, string>) => {
      const scores = questionIds
        .map((questionId) => readAnswerScore(questionId, answers))
        .filter((score): score is number => typeof score === 'number');
      if (scores.length === 0) {
        return null;
      }

      return scores.reduce((sum, score) => sum + score, 0) / scores.length;
    };

    const summaries = new Map<
      string,
      {
        year: string;
        eligibleCount: number;
        responseCount: number;
        overallAnsweredCount: number;
        positiveCount: number;
        commentsCount: number;
        totalOverallScore: number;
        totalContentScore: number;
        totalContentAnsweredCount: number;
        totalAnimationScore: number;
        totalAnimationAnsweredCount: number;
        totalTransferScore: number;
        totalTransferAnsweredCount: number;
        respondedSessionIds: Set<string>;
        respondedProgramIds: Set<string>;
      }
    >();

    checkIns.forEach((record) => {
      const sessionMeta = sessionMetaById.get(record.sessionId);
      const year =
        extractYear(sessionMeta?.sessionDate) ?? extractYear(record.submittedAt) ?? format(new Date(), 'yyyy');
      const currentSummary =
        summaries.get(year) ?? {
          year,
          eligibleCount: 0,
          responseCount: 0,
          overallAnsweredCount: 0,
          positiveCount: 0,
          commentsCount: 0,
          totalOverallScore: 0,
          totalContentScore: 0,
          totalContentAnsweredCount: 0,
          totalAnimationScore: 0,
          totalAnimationAnsweredCount: 0,
          totalTransferScore: 0,
          totalTransferAnsweredCount: 0,
          respondedSessionIds: new Set<string>(),
          respondedProgramIds: new Set<string>(),
        };

      currentSummary.eligibleCount += 1;

      const answers = record.satisfactionAnswers ?? {};
      const hasResponse = hasFilledAnswers(answers);
      if (!hasResponse) {
        summaries.set(year, currentSummary);
        return;
      }

      currentSummary.responseCount += 1;
      currentSummary.respondedSessionIds.add(record.sessionId);
      currentSummary.respondedProgramIds.add(record.programId);

      const overallScore = readAverageScore(ratingQuestionIds, answers);
      if (typeof overallScore === 'number') {
        currentSummary.totalOverallScore += overallScore;
        currentSummary.overallAnsweredCount += 1;
        if (overallScore >= positiveScoreThreshold) {
          currentSummary.positiveCount += 1;
        }
      }

      const contentScore = readAverageScore(SATISFACTION_CONTENT_SCORE_IDS, answers);
      if (typeof contentScore === 'number') {
        currentSummary.totalContentScore += contentScore;
        currentSummary.totalContentAnsweredCount += 1;
      }

      const animationScore = readAverageScore(SATISFACTION_ANIMATION_SCORE_IDS, answers);
      if (typeof animationScore === 'number') {
        currentSummary.totalAnimationScore += animationScore;
        currentSummary.totalAnimationAnsweredCount += 1;
      }

      const transferScore = readAverageScore(SATISFACTION_TRANSFER_SCORE_IDS, answers);
      if (typeof transferScore === 'number') {
        currentSummary.totalTransferScore += transferScore;
        currentSummary.totalTransferAnsweredCount += 1;
      }

      if (SATISFACTION_COMMENT_IDS.some((questionId) => String(answers[questionId] ?? '').trim().length > 0)) {
        currentSummary.commentsCount += 1;
      }

      summaries.set(year, currentSummary);
    });

    return Array.from(summaries.values())
      .map((summary) => ({
        year: summary.year,
        eligibleCount: summary.eligibleCount,
        responseCount: summary.responseCount,
        responseRate:
          summary.eligibleCount > 0 ? roundToSingleDecimal((summary.responseCount / summary.eligibleCount) * 100) : null,
        overallAnsweredCount: summary.overallAnsweredCount,
        positiveCount: summary.positiveCount,
        positiveRate:
          summary.overallAnsweredCount > 0
            ? roundToSingleDecimal((summary.positiveCount / summary.overallAnsweredCount) * 100)
            : null,
        averageOverallScore:
          summary.overallAnsweredCount > 0
            ? roundToSingleDecimal(summary.totalOverallScore / summary.overallAnsweredCount)
            : null,
        overallMaxScore,
        averageContentScore:
          summary.totalContentAnsweredCount > 0
            ? roundToSingleDecimal(summary.totalContentScore / summary.totalContentAnsweredCount)
            : null,
        averageAnimationScore:
          summary.totalAnimationAnsweredCount > 0
            ? roundToSingleDecimal(summary.totalAnimationScore / summary.totalAnimationAnsweredCount)
            : null,
        averageTransferScore:
          summary.totalTransferAnsweredCount > 0
            ? roundToSingleDecimal(summary.totalTransferScore / summary.totalTransferAnsweredCount)
            : null,
        commentsCount: summary.commentsCount,
        sessionCount: summary.respondedSessionIds.size,
        programCount: summary.respondedProgramIds.size,
      }))
      .sort((left, right) => right.year.localeCompare(left.year));
  }, [checkIns, programs, templatesDraft.candidateQuestionnaires.satisfaction.questions]);

  const documentUsage = useMemo(() => {
    const usage = new Map<string, string[]>();

    programs.forEach((program) => {
      program.documentAssignments.forEach((assignment) => {
        const existingTitles = usage.get(assignment.documentId) ?? [];
        usage.set(assignment.documentId, Array.from(new Set([...existingTitles, program.title])));
      });
    });

    return usage;
  }, [programs]);

  const groupedDocuments = useMemo(
    () =>
      DOCUMENT_FAMILY_OPTIONS.map((familyOption) => ({
        ...familyOption,
        documents: templatesDraft.documents
          .filter((document) => document.family === familyOption.value)
          .sort((left, right) => left.title.localeCompare(right.title)),
        subcategories: DOCUMENT_SUBCATEGORY_OPTIONS[familyOption.value].map((subcategoryOption) => ({
          ...subcategoryOption,
          documents: templatesDraft.documents
            .filter(
              (document) =>
                document.family === familyOption.value && document.subcategory === subcategoryOption.value
            )
            .sort((left, right) => left.title.localeCompare(right.title)),
        })),
      })),
    [templatesDraft.documents]
  );

  const selectedPlanningSession = useMemo(
    () =>
      upcomingSessions.find(
        ({ program, session }) => createPlanningSessionKey(program.id, session.id) === selectedPlanningSessionId
      ) ??
      upcomingSessions[0] ??
      null,
    [selectedPlanningSessionId, upcomingSessions]
  );

  const selectedDocumentFamilyGroup = useMemo(
    () => groupedDocuments.find((group) => group.value === selectedDocumentFamily) ?? null,
    [groupedDocuments, selectedDocumentFamily]
  );

  const selectedDocumentSubcategoryGroup = useMemo(
    () =>
      selectedDocumentFamilyGroup?.subcategories.find(
        (subcategory) => subcategory.value === selectedDocumentSubcategory
      ) ?? null,
    [selectedDocumentFamilyGroup, selectedDocumentSubcategory]
  );

  const documentCategoryById = useMemo(
    () => new Map<string, DocumentCategory>(templatesDraft.documents.map((document) => [document.id, document.category])),
    [templatesDraft.documents]
  );

  const documentMap = useMemo(
    () => new Map(templatesDraft.documents.map((document) => [document.id, document])),
    [templatesDraft.documents]
  );

  const editedDocument = useMemo(
    () => (documentForm.id ? documentMap.get(documentForm.id) ?? null : null),
    [documentForm.id, documentMap]
  );

  return {
    checkInSessionRows,
    checkInSessionStatusBySessionId,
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
    registeredPeopleRows,
    registeredPeopleSourceCheckIns,
    registeredPeopleSourceRegistrations,
    registrationSessionRows,
    registrationYearOptions,
    selectedCheckInSession,
    selectedCheckInSessionAttendanceSheetDocument,
    selectedCheckInSessionGeneratedDocumentMap,
    selectedCheckInSessionGeneratedDocuments,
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
  };
}
