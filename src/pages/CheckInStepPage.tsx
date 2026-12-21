import ThemeToggle from '../components/ThemeToggle';
import SyncStatusPill, { SyncStatusTone } from '../components/SyncStatusPill';
import CandidateQuestionnaireBlock from '../components/CandidateQuestionnaireBlock';
import PrivacyNoticePanel from '../components/PrivacyNoticePanel';
import { useTheme } from '../lib/useTheme';
import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookCheck,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  FileBadge2,
  FileImage,
  FilePenLine,
  FileText,
  Link2,
  LocateFixed,
  Mail,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import CheckInLiveMediaOverlay from '../components/CheckInLiveMediaOverlay';
import SignaturePad from '../components/SignaturePad';
import {
  deleteServerCheckInDraft,
  fetchCheckInSessionCandidateRoster,
  fetchServerCheckInDraft,
  saveServerCheckInDraft,
} from '../lib/api';
import { createClientId } from '../lib/id';
import {
  buildCheckInJourney,
  FixedJourneyStep,
  getJourneyRoutePath,
  JourneyStepDescriptor,
} from '../lib/checkInJourney';
import {
  buildQuestionnaireAnswersPayload,
  filterQuestionnaireDefinitionForDiscipline,
} from '../lib/questionnaires';
import { getRoleOptions, SITE_OPTIONS } from '../lib/options';
import { buildSessionCandidateOptions, SessionCandidateOption } from '../lib/sessionCandidates';
import { clearCheckInDraft, getCheckInDraft as getLocalCheckInDraft, saveCheckInDraft as saveLocalCheckInDraft } from '../lib/storage';
import {
  AdminTemplates,
  CheckInDraft,
  CheckInRecord,
  DocumentTemplate,
  FiapEndAnswers,
  FiapObjectiveStatus,
  FiapStartAnswers,
  QUESTIONNAIRE_STAGE_LABELS,
  RegistrationRecord,
  SessionCandidateRosterEntry,
  TrainingProgram,
  VisitorDiscipline,
} from '../types';

interface CheckInStepPageProps {
  step?: FixedJourneyStep;
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  templates: AdminTemplates;
  onSubmit: (
    record: CheckInRecord
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
}

const NON_TECH_COMPETENCY_OPTIONS = [
  { value: 'acquired', label: 'Acquis' },
  { value: 'to_reinforce', label: 'À renforcer' },
  { value: 'not_observed', label: 'Non observé' },
];

const FIAP_OBJECTIVE_STATUS_OPTIONS: Array<{ value: FiapObjectiveStatus; label: string }> = [
  { value: 'achieved', label: 'Atteint' },
  { value: 'partially_achieved', label: 'Partiellement atteint' },
  { value: 'not_achieved', label: 'Non atteint' },
];

const STEP_ICONS = {
  emargement: UserRound,
  'fiap-debut': FilePenLine,
  'pre-test': ClipboardCheck,
  'post-test': BookCheck,
  'fiap-fin': FileBadge2,
  'competences-non-tech': Users,
  satisfaction: Sparkles,
} as const;

function createEmptyFiapStartAnswers(): FiapStartAnswers {
  return {
    programObjectives: [],
    personalObjectives: [],
  };
}

function createEmptyFiapEndAnswers(): FiapEndAnswers {
  return {
    programObjectiveResults: [],
    personalObjectiveResults: [],
  };
}

function normalizeObjectiveList(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean);
}

function normalizeCandidateMatchValue(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function findRegisteredSessionCandidateMatch(
  candidates: SessionCandidateOption[],
  draft: Pick<CheckInDraft, 'firstName' | 'lastName' | 'email' | 'role' | 'site' | 'service'>
) {
  const normalizedEmail = normalizeCandidateMatchValue(draft.email);
  const normalizedFirstName = normalizeCandidateMatchValue(draft.firstName);
  const normalizedLastName = normalizeCandidateMatchValue(draft.lastName);
  const normalizedRole = normalizeCandidateMatchValue(draft.role);
  const normalizedSite = normalizeCandidateMatchValue(draft.site);
  const normalizedService = normalizeCandidateMatchValue(draft.service);

  return (
    candidates.find((candidate) => {
      if (normalizedEmail) {
        return normalizeCandidateMatchValue(candidate.email) === normalizedEmail;
      }

      return (
        normalizeCandidateMatchValue(candidate.firstName) === normalizedFirstName &&
        normalizeCandidateMatchValue(candidate.lastName) === normalizedLastName &&
        normalizeCandidateMatchValue(candidate.role) === normalizedRole &&
        normalizeCandidateMatchValue(candidate.site) === normalizedSite &&
        normalizeCandidateMatchValue(candidate.service) === normalizedService
      );
    }) ?? null
  );
}

function RadioPill({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <label
      className={`inline-flex w-full items-start gap-3 rounded-[1.2rem] border px-4 py-3 text-sm shadow-sm transition sm:w-auto sm:items-center ${
        checked
          ? 'border-blue-300 bg-[var(--badge-info-bg)] text-[var(--badge-info-tx)]'
          : 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)] hover:border-[var(--accent-border)] hover:bg-[var(--badge-info-bg)]/40'
      }`}
    >
      <input type="radio" checked={checked} onChange={onChange} className="mt-0.5 sm:mt-0" />
      {label}
    </label>
  );
}

function getQuestionnaireStageForFixedStep(step: FixedJourneyStep | undefined) {
  if (step === 'pre-test') {
    return 'pre_test' as const;
  }

  if (step === 'post-test') {
    return 'post_test' as const;
  }

  if (step === 'satisfaction') {
    return 'satisfaction' as const;
  }

  return null;
}

function resolveEffectiveQuestionnaireDefinition(
  program: TrainingProgram | undefined,
  templates: AdminTemplates,
  stage: 'pre_test' | 'post_test' | 'satisfaction',
  discipline?: VisitorDiscipline
) {
  const applyAudienceFilter = (
    definition: AdminTemplates['candidateQuestionnaires'][keyof AdminTemplates['candidateQuestionnaires']] | null
  ) => (definition ? filterQuestionnaireDefinitionForDiscipline(definition, discipline) : null);

  if (stage === 'pre_test' || stage === 'post_test') {
    const override = program?.questionnaireOverrides?.[stage];
    if (override?.isActive === false) {
      return null;
    }

    if (override?.sourceMode === 'url') {
      return null;
    }

    if (override?.definition && Array.isArray(override.definition.questions) && override.definition.questions.length > 0) {
      return applyAudienceFilter(override.definition);
    }
  }

  return templates.candidateQuestionnaires[stage].enabled === false
    ? null
    : applyAudienceFilter(templates.candidateQuestionnaires[stage]);
}

function createQuestionnaireUrlDocument(
  stage: 'pre_test' | 'post_test',
  externalUrl: string,
  title?: string,
  description?: string
): DocumentTemplate {
  return {
    id: `program-questionnaire-${stage}-url`,
    title: title || QUESTIONNAIRE_STAGE_LABELS[stage],
    category: 'questionnaire_link',
    family: 'pedagogical',
    subcategory: stage === 'pre_test' ? 'pre_test' : 'post_test',
    description:
      description ||
      (stage === 'pre_test'
        ? 'Répondez à ce formulaire externe puis revenez dans le parcours pour poursuivre la session.'
        : 'Complétez ce formulaire externe de fin de session puis revenez dans le parcours.'),
    content: '',
    externalUrl,
    questionnaireStage: stage,
  };
}

function getQuestionnaireAnswersByStage(
  draft: CheckInDraft,
  stage: keyof AdminTemplates['candidateQuestionnaires']
) {
  if (stage === 'pre_test') {
    return draft.preTestAnswers;
  }

  if (stage === 'post_test') {
    return draft.postTestAnswers;
  }

  return draft.satisfactionAnswers;
}

function withQuestionnaireAnswers(
  draft: CheckInDraft,
  stage: keyof AdminTemplates['candidateQuestionnaires'],
  answers: Record<string, string>
) {
  if (stage === 'pre_test') {
    return {
      ...draft,
      preTestAnswers: answers,
    };
  }

  if (stage === 'post_test') {
    return {
      ...draft,
      postTestAnswers: answers,
    };
  }

  return {
    ...draft,
    satisfactionAnswers: answers,
  };
}

export default function CheckInStepPage({
  step,
  programs,
  registrations,
  templates,
  onSubmit,
}: CheckInStepPageProps) {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get('draft')?.trim() ?? '';
  const [draft, setDraft] = useState<CheckInDraft>({
    draftId: '',
    sessionId: '',
    discipline: 'paramedical',
    firstName: '',
    lastName: '',
    role: '',
    site: '',
    service: '',
    email: '',
    signatureDataUrl: '',
    imageConsent: 'accepted',
    fiapStartAnswers: createEmptyFiapStartAnswers(),
    preTestAnswers: {},
    postTestAnswers: {},
    fiapEndAnswers: createEmptyFiapEndAnswers(),
    nonTechnicalCompetencyAnswers: {},
    satisfactionAnswers: {},
    completionConfirmed: false,
  });
  const [isDraftHydrated, setIsDraftHydrated] = useState(false);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedCandidateOptionId, setSelectedCandidateOptionId] = useState('__other__');
  const [sessionCandidateRoster, setSessionCandidateRoster] = useState<SessionCandidateRosterEntry[]>([]);
  const [syncState, setSyncState] = useState<SyncStatusTone>('saved');
  const [syncDetail, setSyncDetail] = useState('');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [isPhoneViewport, setIsPhoneViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false
  );
  const [fiapPersonalObjectiveInputs, setFiapPersonalObjectiveInputs] = useState<string[]>(['']);
  const lastLocalPersistedDraftRef = useRef('');
  const lastServerPersistedDraftRef = useRef('');

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(max-width: 639px)');
    const handleChange = () => setIsPhoneViewport(mediaQuery.matches);
    handleChange();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (!draftId) {
      setIsDraftHydrated(true);
      return;
    }
    let isMounted = true;
    setIsDraftHydrated(false);

    void fetchServerCheckInDraft(draftId).then((serverDraft) => {
      if (!isMounted) {
        return;
      }

      if (!serverDraft) {
        const localDraft = getLocalCheckInDraft();
        if (localDraft.draftId === draftId && localDraft.sessionId) {
          const serializedLocalDraft = JSON.stringify(localDraft);
          setDraft(localDraft);
          lastLocalPersistedDraftRef.current = serializedLocalDraft;
          setSyncState(isOnline ? 'local' : 'offline');
          setSyncDetail('Brouillon repris depuis cet appareil');
        }
        setIsDraftHydrated(true);
        return;
      }

      const serializedServerDraft = JSON.stringify(serverDraft);
      setDraft(serverDraft);
      saveLocalCheckInDraft(serverDraft);
      lastLocalPersistedDraftRef.current = serializedServerDraft;
      lastServerPersistedDraftRef.current = serializedServerDraft;
      setSyncState('saved');
      setSyncDetail('Brouillon synchronisé');
      setIsDraftHydrated(true);
    });

    return () => {
      isMounted = false;
    };
  }, [draftId, isOnline]);

  useEffect(() => {
    if (!isDraftHydrated || !draft.draftId || !draft.sessionId) {
      return;
    }

    const serializedDraft = JSON.stringify(draft);

    if (lastLocalPersistedDraftRef.current !== serializedDraft) {
      saveLocalCheckInDraft(draft);
      lastLocalPersistedDraftRef.current = serializedDraft;
    }

    if (!isOnline) {
      setSyncState('offline');
      setSyncDetail('Connexion absente, reprise locale active');
      return;
    }

    if (lastServerPersistedDraftRef.current === serializedDraft) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setSyncState('saving');
      setSyncDetail('Synchronisation du brouillon...');

      void saveServerCheckInDraft(draft).then((serverDraft) => {
        if (!serverDraft) {
          setSyncState('local');
          setSyncDetail('Le brouillon reste disponible sur cet appareil');
          return;
        }

        const serializedServerDraft = JSON.stringify(serverDraft);
        saveLocalCheckInDraft(serverDraft);
        lastLocalPersistedDraftRef.current = serializedServerDraft;
        lastServerPersistedDraftRef.current = serializedServerDraft;
        setDraft((currentDraft) =>
          JSON.stringify(currentDraft) === serializedServerDraft ? currentDraft : serverDraft
        );
        setSyncState('saved');
        setSyncDetail('Brouillon synchronisé');
      });
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [draft, isDraftHydrated, isOnline]);

  const selectedBundle = useMemo(() => {
    return programs
      .flatMap((program) =>
        program.sessions.map((session) => ({
          program,
          session,
        }))
      )
      .find((entry) => entry.session.id === draft.sessionId);
  }, [draft.sessionId, programs]);

  const selectedProgram = selectedBundle?.program;
  useEffect(() => {
    if (!draft.sessionId) {
      setSessionCandidateRoster([]);
      return;
    }

    let isMounted = true;
    void fetchCheckInSessionCandidateRoster(draft.sessionId).then((records) => {
      if (!isMounted) {
        return;
      }

      setSessionCandidateRoster(records);
    });

    return () => {
      isMounted = false;
    };
  }, [draft.sessionId]);

  const journey = useMemo(
    () => buildCheckInJourney(selectedBundle?.program, selectedBundle?.session, templates),
    [selectedBundle, templates]
  );
  const currentStep = useMemo(() => {
    if (step) {
      return journey.find((entry) => entry.kind === 'fixed' && entry.fixedStep === step) ?? null;
    }

    const customStepId = params.stepId ? decodeURIComponent(params.stepId) : '';
    if (!customStepId) {
      return null;
    }

    return journey.find((entry) => entry.kind === 'custom' && entry.document?.id === customStepId) ?? null;
  }, [journey, params.stepId, step]);
  const currentFixedStep = currentStep?.kind === 'fixed' ? currentStep.fixedStep : undefined;
  const currentStepIndex = currentStep ? journey.findIndex((entry) => entry.key === currentStep.key) : -1;
  const nextStep = currentStepIndex >= 0 ? journey[currentStepIndex + 1] : undefined;
  const previousStep = currentStepIndex >= 0 ? journey[currentStepIndex - 1] : undefined;
  const progressPercent = currentStepIndex >= 0 ? ((currentStepIndex + 1) / journey.length) * 100 : 0;
  const currentStepNumber = currentStepIndex + 1;
  const currentQuestionnaireStage = getQuestionnaireStageForFixedStep(currentFixedStep);
  const currentQuestionnaireDefinition = currentQuestionnaireStage
    ? resolveEffectiveQuestionnaireDefinition(selectedProgram, templates, currentQuestionnaireStage, draft.discipline)
    : null;
  const currentQuestionnaireAnswers = currentQuestionnaireStage
    ? getQuestionnaireAnswersByStage(draft, currentQuestionnaireStage)
    : {};
  const hasIntegratedQuestionnaire =
    Boolean(currentQuestionnaireDefinition?.enabled) &&
    Boolean(currentQuestionnaireDefinition && currentQuestionnaireDefinition.questions.length > 0);
  const sessionDateLabel = new Date(selectedBundle?.session.date ?? '').toLocaleDateString('fr-FR');
  const sessionLocationLabel = [selectedBundle?.session.site, selectedBundle?.session.room].filter(Boolean).join(' · ');
  const participantSummary =
    [draft.firstName, draft.lastName].filter((value) => value.trim().length > 0).join(' ') ||
    draft.email ||
    'Participant non renseigné';
  const linkedStepDocument = useMemo(() => {
    if (!selectedBundle || currentFixedStep === 'emargement') {
      return null;
    }

    if (currentStep?.kind === 'custom') {
      return currentStep.document ?? null;
    }

    if (currentFixedStep === 'fiap-debut' || currentFixedStep === 'fiap-fin') {
      return null;
    }

    const expectedQuestionnaireStage = getQuestionnaireStageForFixedStep(currentFixedStep);

    if (!expectedQuestionnaireStage) {
      return null;
    }

    if (expectedQuestionnaireStage === 'pre_test' || expectedQuestionnaireStage === 'post_test') {
      const questionnaireConfig = selectedBundle.program.questionnaireOverrides?.[expectedQuestionnaireStage];
      if (questionnaireConfig?.isActive === false) {
        return null;
      }

      if (questionnaireConfig?.sourceMode === 'url' && questionnaireConfig.externalUrl) {
        return createQuestionnaireUrlDocument(
          expectedQuestionnaireStage,
          questionnaireConfig.externalUrl,
          questionnaireConfig.definition?.title,
          questionnaireConfig.definition?.description
        );
      }
    }

    const documentsById = new Map(templates.documents.map((document) => [document.id, document]));
    return (
      selectedBundle.program.documentAssignments
        .filter((assignment) => assignment.audience !== 'trainer' && assignment.displayOnTablet)
        .map((assignment) => documentsById.get(assignment.documentId))
        .find((document) => document?.questionnaireStage === expectedQuestionnaireStage) ?? null
    );
  }, [currentFixedStep, currentStep, selectedBundle, templates.documents]);
  const registeredSessionCandidates = useMemo(() => {
    return buildSessionCandidateOptions(draft.sessionId, registrations, sessionCandidateRoster);
  }, [draft.sessionId, registrations, sessionCandidateRoster]);

  const roleOptions = useMemo(() => {
    const baseOptions = getRoleOptions(draft.discipline).map((option) => ({ value: option, label: option }));
    const normalizedCurrentRole = normalizeCandidateMatchValue(draft.role);

    if (!normalizedCurrentRole) {
      return baseOptions;
    }

    if (baseOptions.some((option) => normalizeCandidateMatchValue(option.value) === normalizedCurrentRole)) {
      return baseOptions;
    }

    return [{ value: draft.role, label: `${draft.role} (valeur importée)` }, ...baseOptions];
  }, [draft.discipline, draft.role]);

  const siteOptions = useMemo(() => {
    const baseOptions = SITE_OPTIONS.map((option) => ({ value: option, label: option }));
    const normalizedCurrentSite = normalizeCandidateMatchValue(draft.site);

    if (!normalizedCurrentSite) {
      return baseOptions;
    }

    if (baseOptions.some((option) => normalizeCandidateMatchValue(option.value) === normalizedCurrentSite)) {
      return baseOptions;
    }

    return [{ value: draft.site, label: `${draft.site} (valeur importée)` }, ...baseOptions];
  }, [draft.site]);

  useEffect(() => {
    const matchedCandidate = findRegisteredSessionCandidateMatch(registeredSessionCandidates, {
      firstName: draft.firstName,
      lastName: draft.lastName,
      email: draft.email,
      role: draft.role,
      site: draft.site,
      service: draft.service,
    });
    setSelectedCandidateOptionId(matchedCandidate?.optionId ?? '__other__');
  }, [
    registeredSessionCandidates,
    draft.firstName,
    draft.lastName,
    draft.email,
    draft.role,
    draft.site,
    draft.service,
  ]);

  useEffect(() => {
    if (!isDraftHydrated || currentFixedStep !== 'fiap-debut') {
      return;
    }

    setFiapPersonalObjectiveInputs(
      draft.fiapStartAnswers.personalObjectives.length > 0 ? draft.fiapStartAnswers.personalObjectives : ['']
    );
  }, [currentFixedStep, draft.fiapStartAnswers.personalObjectives, isDraftHydrated]);

  if (!draftId) {
    return <Navigate to="/jour-j" replace />;
  }

  if (!isDraftHydrated) {
    return (
      <main className="checkin-shell container mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-8">
      <div className="fixed right-4 top-4 z-50 print:hidden"><ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" /></div>
        <section className="rounded-lg bg-[var(--card-bg)] p-5 shadow-lg sm:p-8">
          <h1 className="text-2xl font-bold text-[var(--tx-1)]">Préparation de votre parcours de formation</h1>
          <p className="mt-3 text-[var(--tx-3)]">
            Quelques instants suffisent pour retrouver votre parcours et vous permettre de reprendre sereinement.
          </p>
        </section>
      </main>
    );
  }

  if (!draft.sessionId || !selectedProgram || !selectedBundle) {
    return <Navigate to="/jour-j" replace />;
  }

  if (!currentStep) {
    return <Navigate to="/jour-j" replace />;
  }

  const formationObjectives = normalizeObjectiveList(selectedProgram.objectives);
  const fiapProgramObjectives =
    draft.fiapStartAnswers.programObjectives.length > 0
      ? normalizeObjectiveList(draft.fiapStartAnswers.programObjectives)
      : formationObjectives;
  const fiapPersonalObjectives = normalizeObjectiveList(draft.fiapStartAnswers.personalObjectives);
  const fiapProgramResults = draft.fiapEndAnswers.programObjectiveResults;
  const fiapPersonalResults = draft.fiapEndAnswers.personalObjectiveResults;

  const updateFiapPersonalObjectiveInput = (index: number, value: string) => {
    setFiapPersonalObjectiveInputs((current) => {
      const nextValues = [...current];
      nextValues[index] = value;
      return nextValues;
    });
  };

  const addFiapPersonalObjectiveInput = () => {
    setFiapPersonalObjectiveInputs((current) => [...current, '']);
  };

  const removeFiapPersonalObjectiveInput = (index: number) => {
    setFiapPersonalObjectiveInputs((current) => {
      const nextValues = current.filter((_, currentIndex) => currentIndex !== index);
      return nextValues.length > 0 ? nextValues : [''];
    });
  };

  const getFiapObjectiveStatus = (
    section: 'programObjectiveResults' | 'personalObjectiveResults',
    label: string
  ): FiapObjectiveStatus | '' => {
    const candidates = section === 'programObjectiveResults' ? fiapProgramResults : fiapPersonalResults;
    return candidates.find((item) => item.label === label)?.status ?? '';
  };

  const updateFiapObjectiveStatus = (
    section: 'programObjectiveResults' | 'personalObjectiveResults',
    label: string,
    status: FiapObjectiveStatus
  ) => {
    const currentResults = section === 'programObjectiveResults' ? fiapProgramResults : fiapPersonalResults;
    const nextResults = [
      ...currentResults.filter((item) => item.label !== label),
      {
        label,
        status,
      },
    ].sort((left, right) => {
      const source = section === 'programObjectiveResults' ? fiapProgramObjectives : fiapPersonalObjectives;
      return source.indexOf(left.label) - source.indexOf(right.label);
    });

    const nextFiapEndAnswers: FiapEndAnswers =
      section === 'programObjectiveResults'
        ? {
            ...draft.fiapEndAnswers,
            programObjectiveResults: nextResults,
          }
        : {
            ...draft.fiapEndAnswers,
            personalObjectiveResults: nextResults,
          };

    updateDraft({
      fiapEndAnswers: nextFiapEndAnswers,
    });
  };

  const updateDraft = (patch: Partial<CheckInDraft>) => {
    const nextDraft = { ...draft, ...patch };
    setDraft(nextDraft);
  };

  const updateQuestionnaireAnswer = (questionId: string, value: string) => {
    if (!currentQuestionnaireStage || !currentQuestionnaireDefinition) {
      return;
    }

    const nextAnswers = buildQuestionnaireAnswersPayload(
      currentQuestionnaireDefinition,
      {
        ...currentQuestionnaireAnswers,
        [questionId]: value,
      },
      currentQuestionnaireAnswers.completed === 'yes'
    );

    setDraft(withQuestionnaireAnswers(draft, currentQuestionnaireStage, nextAnswers));
  };

  const applyRegisteredCandidatePrefill = (optionId: string) => {
    setSelectedCandidateOptionId(optionId);

    if (optionId === '__other__') {
      return;
    }

    const candidate = registeredSessionCandidates.find((entry) => entry.optionId === optionId);
    if (!candidate) {
      return;
    }

    updateDraft({
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      email: candidate.email,
      role: candidate.role,
      site: candidate.site,
      service: candidate.service,
      discipline: candidate.sourceKind === 'registration' ? candidate.discipline : draft.discipline,
      signatureDataUrl: '',
    });
    setMessage('');
  };

  const persistDraft = async (nextDraft: CheckInDraft) => {
    setDraft(nextDraft);
    saveLocalCheckInDraft(nextDraft);
    lastLocalPersistedDraftRef.current = JSON.stringify(nextDraft);

    if (!isOnline) {
      setSyncState('offline');
      setSyncDetail('Brouillon conservé localement');
      return null;
    }

    setSyncState('saving');
    setSyncDetail('Synchronisation du brouillon...');
    const serverDraft = await saveServerCheckInDraft(nextDraft);
    if (serverDraft) {
      const serializedServerDraft = JSON.stringify(serverDraft);
      saveLocalCheckInDraft(serverDraft);
      lastLocalPersistedDraftRef.current = serializedServerDraft;
      lastServerPersistedDraftRef.current = serializedServerDraft;
      setDraft(serverDraft);
      setSyncState('saved');
      setSyncDetail('Brouillon synchronisé');
      return serverDraft;
    }

    setSyncState('local');
    setSyncDetail('Le brouillon reste disponible sur cet appareil');
    return null;
  };

  const navigateToStep = async (targetStep: JourneyStepDescriptor, nextDraft: CheckInDraft = draft) => {
    const serverDraft = await persistDraft(nextDraft);
    if (!serverDraft) {
      setMessage(
        "Connexion limitée : l'étape suivante s'ouvre quand même et votre progression reste enregistrée sur cet appareil."
      );
    }

    navigate(`${getJourneyRoutePath(targetStep)}?draft=${encodeURIComponent((serverDraft ?? nextDraft).draftId)}`);
    return true;
  };

  const submitFinalRecord = async (targetDraft: CheckInDraft) => {
    if (!targetDraft.completionConfirmed) {
      setMessage("Merci de confirmer la validation finale pour terminer votre parcours.");
      return;
    }

    const record: CheckInRecord = {
      id: createClientId(),
      programId: selectedProgram.id,
      sessionId: selectedBundle.session.id,
      submittedAt: new Date().toISOString(),
      discipline: targetDraft.discipline,
      firstName: targetDraft.firstName,
      lastName: targetDraft.lastName,
      role: targetDraft.role,
      site: targetDraft.site,
      service: targetDraft.service,
      email: targetDraft.email,
      signatureDataUrl: targetDraft.signatureDataUrl,
      imageConsent: targetDraft.imageConsent,
      fiapStartAnswers: targetDraft.fiapStartAnswers,
      preTestAnswers: targetDraft.preTestAnswers,
      postTestAnswers: targetDraft.postTestAnswers,
      fiapEndAnswers: targetDraft.fiapEndAnswers,
      nonTechnicalCompetencyAnswers: targetDraft.nonTechnicalCompetencyAnswers,
      satisfactionAnswers: targetDraft.satisfactionAnswers,
      completionConfirmed: targetDraft.completionConfirmed,
    };

    setIsSubmitting(true);
    const result = await onSubmit(record);
    setIsSubmitting(false);

    if (!result.ok) {
      setMessage(result.message);
      return;
    }

    await deleteServerCheckInDraft(targetDraft.draftId);
    clearCheckInDraft();
    lastLocalPersistedDraftRef.current = '';
    lastServerPersistedDraftRef.current = '';
    navigate('/jour-j/merci', { replace: true });
  };

  const submitIdentity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.signatureDataUrl) {
      setMessage('Merci de signer avant de poursuivre le parcours.');
      return;
    }

    if (!nextStep) {
      setMessage("Aucune étape suivante n'est disponible pour le moment.");
      return;
    }

    setMessage('');
    await navigateToStep(nextStep);
  };

  const submitQuestions = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');

    let nextDraft = draft;

    if (currentFixedStep === 'pre-test') {
      if (hasIntegratedQuestionnaire && currentQuestionnaireDefinition && currentQuestionnaireStage === 'pre_test') {
        const missingQuestion = currentQuestionnaireDefinition.questions.find(
          (question) => question.required && !currentQuestionnaireAnswers[question.id]?.trim()
        );

        if (missingQuestion) {
          setMessage(`Merci de répondre à la question : ${missingQuestion.prompt}`);
          return;
        }

        nextDraft = withQuestionnaireAnswers(
          draft,
          currentQuestionnaireStage,
          buildQuestionnaireAnswersPayload(currentQuestionnaireDefinition, currentQuestionnaireAnswers, true)
        );
      } else {
        nextDraft = {
          ...draft,
          preTestAnswers: {
            ...draft.preTestAnswers,
            completed: 'yes',
          },
        };
      }
      setDraft(nextDraft);
    }

    if (currentFixedStep === 'post-test') {
      if (hasIntegratedQuestionnaire && currentQuestionnaireDefinition && currentQuestionnaireStage === 'post_test') {
        const missingQuestion = currentQuestionnaireDefinition.questions.find(
          (question) => question.required && !currentQuestionnaireAnswers[question.id]?.trim()
        );

        if (missingQuestion) {
          setMessage(`Merci de répondre à la question : ${missingQuestion.prompt}`);
          return;
        }

        nextDraft = withQuestionnaireAnswers(
          nextDraft,
          currentQuestionnaireStage,
          buildQuestionnaireAnswersPayload(currentQuestionnaireDefinition, currentQuestionnaireAnswers, true)
        );
      } else {
        nextDraft = {
          ...nextDraft,
          postTestAnswers: {
            ...nextDraft.postTestAnswers,
            completed: 'yes',
          },
        };
      }
      setDraft(nextDraft);
    }

    if (currentFixedStep === 'satisfaction') {
      if (hasIntegratedQuestionnaire && currentQuestionnaireDefinition && currentQuestionnaireStage === 'satisfaction') {
        const missingQuestion = currentQuestionnaireDefinition.questions.find(
          (question) => question.required && !currentQuestionnaireAnswers[question.id]?.trim()
        );

        if (missingQuestion) {
          setMessage(`Merci de répondre à la question : ${missingQuestion.prompt}`);
          return;
        }

        nextDraft = withQuestionnaireAnswers(
          nextDraft,
          currentQuestionnaireStage,
          buildQuestionnaireAnswersPayload(currentQuestionnaireDefinition, currentQuestionnaireAnswers, true)
        );
      } else {
        nextDraft = {
          ...nextDraft,
          satisfactionAnswers: {
            ...nextDraft.satisfactionAnswers,
            completed: 'yes',
          },
        };
      }
      setDraft(nextDraft);
    }

    if (nextStep) {
      await navigateToStep(nextStep, nextDraft);
      return;
    }

    await submitFinalRecord(nextDraft);
  };

  return (
    <main className="checkin-shell site-page-enter container mx-auto max-w-7xl px-2 py-2 sm:px-4 sm:py-8">
      <div className="fixed right-4 top-4 z-50 print:hidden"><ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" /></div>
      <CheckInLiveMediaOverlay
        sessionId={draft.sessionId}
        participantEmail={draft.email}
        participantDiscipline={draft.discipline}
      />
      <section className="overflow-hidden rounded-[1.4rem] bg-[var(--card-bg)] shadow-[0_24px_60px_rgba(15,23,42,0.10)] sm:rounded-[2rem]">
        <div className="border-b border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4 sm:hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                Étape {currentStepNumber} sur {journey.length}
              </p>
              <h1 className="mt-2 text-xl font-bold leading-tight text-[var(--tx-1)]">{currentStep.label}</h1>
              <p className="mt-2 text-xs leading-5 text-[var(--tx-3)]">{selectedProgram.title}</p>
              <p className="mt-1 text-xs leading-5 text-[var(--tx-3)]">
                {sessionDateLabel}
                {sessionLocationLabel ? ` · ${sessionLocationLabel}` : ''}
              </p>
            </div>
            <div className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-1 text-sm font-semibold text-[var(--accent)]">
              {Math.round(progressPercent)}%
            </div>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--bg-input)]">
            <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${progressPercent}%` }} />
          </div>

          <div className="mt-3 grid gap-2">
            <CompactMobileMeta label="Participant" value={participantSummary} />
            <SyncStatusPill
              state={isOnline ? syncState : 'offline'}
              detail={isOnline ? syncDetail : 'Connexion absente, reprise locale active'}
            />
          </div>

          <Link
            to="/jour-j"
            className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Revenir à l&apos;accès formation
          </Link>
        </div>

        <div className="hidden checkin-journey-hero checkin-hero-panel p-4 text-white sm:block sm:p-5 xl:hidden">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium hero-body-text backdrop-blur">
            <ClipboardCheck className="h-4 w-4" />
            Votre parcours de formation
          </div>

          <h1 className="mt-4 text-2xl font-bold leading-tight">{currentStep.label}</h1>
          <p className="mt-2 text-sm leading-6 checkin-hero-text opacity-90">{selectedProgram.title}</p>
          <p className="mt-1 text-sm checkin-hero-text opacity-80">
            {sessionDateLabel} · {selectedBundle.session.site} · {selectedBundle.session.room}
          </p>

          <div className="mt-4 rounded-[1.25rem] border border-white/12 bg-white/10 p-4 backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-2)]">Progression</p>
                <p className="mt-1 text-base font-bold text-white">
                  Étape {currentStepNumber} sur {journey.length}
                </p>
              </div>
              <div className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-sm font-semibold text-white checkin-hero-text">
                {Math.round(progressPercent)}%
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-cyan-300 transition-all" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto pb-1">
            <div className="flex min-w-max gap-2">
              {journey.map((item, index) => {
                const Icon = getJourneyStepIcon(item);
                const isActive = item.key === currentStep.key;
                const isCompleted = index < currentStepIndex;

                return (
                  <div
                    key={item.key}
                    className={`min-w-[180px] rounded-[1.1rem] border px-3 py-3 text-sm transition ${
                      isActive
                        ? 'border-white/15 bg-[var(--card-bg)] text-[var(--accent)]'
                        : isCompleted
                          ? 'border-white/10 bg-white/10 text-white'
                          : 'border-white/10 bg-white/5 checkin-hero-text opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full ${
                          isActive
                            ? 'bg-[var(--accent-subtle)] text-[var(--accent)]'
                            : isCompleted
                              ? 'bg-emerald-400/20 text-emerald-100'
                              : 'bg-white/10 checkin-hero-text opacity-80'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${isActive ? 'text-[var(--accent)]' : 'text-current/80'}`}>
                          Étape {index + 1}
                        </p>
                        <p className="mt-0.5 truncate font-semibold">{item.label}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <Link
            to="/jour-j"
            className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white underline-offset-4 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Revenir à l&apos;accès formation
          </Link>

          <div className="mt-4">
            <SyncStatusPill
              state={isOnline ? syncState : 'offline'}
              detail={isOnline ? syncDetail : 'Connexion absente, reprise locale active'}
            />
          </div>
        </div>

        <div className="xl:grid xl:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="hidden checkin-journey-hero checkin-hero-panel p-5 text-white sm:p-7 xl:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium hero-body-text backdrop-blur">
              <ClipboardCheck className="h-4 w-4" />
              Votre parcours de formation
            </div>

            <h1 className="mt-5 text-3xl font-bold leading-tight">{currentStep.label}</h1>
            <p className="mt-3 text-sm leading-7 checkin-hero-text opacity-90">{selectedProgram.title}</p>
            <p className="mt-2 text-sm checkin-hero-text opacity-80">
              {sessionDateLabel} · {selectedBundle.session.site} · {selectedBundle.session.room}
            </p>

            <div className="mt-6 rounded-[1.35rem] border border-white/12 bg-white/10 p-4 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-2)]">Progression</p>
                  <p className="mt-1 text-lg font-bold text-white">
                    Étape {currentStepNumber} sur {journey.length}
                  </p>
                </div>
                <div className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-sm font-semibold text-white checkin-hero-text">
                  {Math.round(progressPercent)}%
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-cyan-300 transition-all" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>

            <div className="mt-6 rounded-[1.35rem] border border-white/12 bg-white/10 p-4 backdrop-blur">
              <div className="mb-4">
                <SyncStatusPill
                  state={isOnline ? syncState : 'offline'}
                  detail={isOnline ? syncDetail : 'Connexion absente, reprise locale active'}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <SidebarInfo icon={<UserRound className="h-4 w-4" />} label="Participant" value={participantSummary} />
                <SidebarInfo icon={<Mail className="h-4 w-4" />} label="E-mail" value={draft.email || 'À renseigner'} />
                <SidebarInfo icon={<LocateFixed className="h-4 w-4" />} label="Session" value={selectedBundle.session.site} />
              </div>
            </div>

            <div className="mt-6 space-y-2">
              {journey.map((item, index) => {
                const Icon = getJourneyStepIcon(item);
                const isActive = item.key === currentStep.key;
                const isCompleted = index < currentStepIndex;

                return (
                  <div
                    key={item.key}
                    className={`flex items-center gap-3 rounded-[1.2rem] border px-3.5 py-3 text-sm transition ${
                      isActive
                        ? 'border-white/15 bg-[var(--card-bg)] text-[var(--accent)]'
                        : isCompleted
                          ? 'border-white/10 bg-white/10 text-white'
                          : 'border-white/10 bg-white/5 checkin-hero-text opacity-80'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-full ${
                        isActive ? 'bg-[var(--accent-subtle)] text-[var(--accent)]' : isCompleted ? 'bg-emerald-400/20 text-emerald-100' : 'bg-white/10 checkin-hero-text opacity-80'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold uppercase tracking-[0.16em] ${isActive ? 'text-[var(--accent)]' : 'text-current/80'}`}>
                        Étape {index + 1}
                      </p>
                      <p className="mt-0.5 font-semibold">{item.label}</p>
                    </div>
                    {isCompleted && <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-200" />}
                    {isActive && <CircleDot className="ml-auto h-4 w-4 shrink-0 text-[var(--accent)]" />}
                  </div>
                );
              })}
            </div>

            <Link
              to="/jour-j"
              className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-white underline-offset-4 hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Revenir à l&apos;accès formation
            </Link>
          </aside>

          <div className="bg-[var(--bg-input)] p-4 sm:p-6 md:p-8">
            <div className="mb-6 hidden gap-4 sm:grid md:grid-cols-3">
              <TopContextCard
                icon={<CalendarDays className="h-4 w-4 text-[var(--accent)]" />}
                label="Date de session"
                value={sessionDateLabel}
              />
              <TopContextCard
                icon={<LocateFixed className="h-4 w-4 text-[var(--accent)]" />}
                label="Lieu"
                value={sessionLocationLabel}
              />
              <TopContextCard
                icon={<UserRound className="h-4 w-4 text-[var(--accent)]" />}
                label="Participant"
                value={participantSummary}
              />
            </div>

            <div key={currentStep.key} className="site-content-swap">
              {currentFixedStep === 'emargement' && (
                <form
                  onSubmit={submitIdentity}
                  className="space-y-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.8rem] sm:p-6 md:p-7"
                >
                  <StepHeader
                    eyebrow="Identité et présence"
                    title="Émargement et identification"
                    description="Vérifiez tranquillement vos informations, indiquez votre choix pour le droit à l'image puis signez pour commencer la session."
                  />

                  <section className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-4 sm:rounded-[1.35rem] sm:p-5">
                    <h2 className="text-lg font-bold text-[var(--tx-1)]">Participant attendu</h2>
                    <p className="mt-2 text-sm leading-6 text-[var(--tx-3)] sm:hidden">
                      Choisissez votre identité si elle est déjà présente dans la liste.
                    </p>
                    <p className="mt-2 hidden text-sm leading-7 text-[var(--tx-3)] sm:block">
                      {registeredSessionCandidates.length > 0
                        ? 'Sélectionnez votre identité dans la liste de session pour préremplir les champs, puis ajustez si besoin.'
                        : "Aucun candidat prérempli n'a été trouvé pour cette session. Vous pouvez continuer avec l'option libre."}
                    </p>
                    <div className="mt-4">
                      <Select
                        label="Liste des candidats"
                        value={selectedCandidateOptionId}
                        onChange={applyRegisteredCandidatePrefill}
                        options={[
                          ...registeredSessionCandidates.map((candidate) => ({
                            value: candidate.optionId,
                            label: `${candidate.lastName} ${candidate.firstName}${
                              candidate.role ? ` · ${candidate.role}` : ''
                            }${candidate.sourceKind === 'spreadsheet' ? ' · liste session' : ''}`,
                          })),
                          { value: '__other__', label: 'Autre' },
                        ]}
                      />
                    </div>
                  </section>

                  <section className="grid gap-4 md:grid-cols-2">
                    <Input label="Prénom" value={draft.firstName} onChange={(value) => updateDraft({ firstName: value })} required />
                    <Input label="Nom" value={draft.lastName} onChange={(value) => updateDraft({ lastName: value })} required />

                    <Select
                      label="Catégorie professionnelle"
                      value={draft.discipline}
                      onChange={(value) => updateDraft({ discipline: value as VisitorDiscipline, role: '' })}
                      options={[
                        { value: 'medical', label: 'Médical' },
                        { value: 'paramedical', label: 'Paramédical' },
                      ]}
                      required
                    />

                    <Select
                      label="Fonction"
                      value={draft.role}
                      onChange={(value) => updateDraft({ role: value })}
                      options={roleOptions}
                      required
                    />

                    <Select
                      label="Site d'exercice"
                      value={draft.site}
                      onChange={(value) => updateDraft({ site: value })}
                      options={siteOptions}
                      required
                    />

                    <Input label="Service" value={draft.service} onChange={(value) => updateDraft({ service: value })} required />
                    <Input label="E-mail" type="email" value={draft.email} onChange={(value) => updateDraft({ email: value })} required />
                  </section>

                  <section className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-4 sm:rounded-[1.35rem] sm:p-5">
                    <h2 className="text-lg font-bold text-[var(--tx-1)]">Droit à l&apos;image</h2>
                    <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
                      Merci d&apos;indiquer la mention qui doit être conservée dans votre dossier.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <RadioPill
                        checked={draft.imageConsent === 'accepted'}
                        label="J'accepte l'utilisation de mon image"
                        onChange={() => updateDraft({ imageConsent: 'accepted' })}
                      />
                      <RadioPill
                        checked={draft.imageConsent === 'refused'}
                        label="Je refuse l'utilisation de mon image"
                        onChange={() => updateDraft({ imageConsent: 'refused' })}
                      />
                    </div>
                  </section>

                  <SignaturePad value={draft.signatureDataUrl} onChange={(value) => updateDraft({ signatureDataUrl: value })} />

                  <PrivacyNoticePanel variant="check_in" templates={templates} />

                  {message && <InfoMessage message={message} tone="warning" />}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="hidden sm:block" />
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-white hover:bg-[var(--accent-hover)] sm:w-auto"
                    >
                      Poursuivre vers vos objectifs de session
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {currentFixedStep === 'fiap-debut' && (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setMessage('');
                    const nextFiapStartAnswers: FiapStartAnswers = {
                      completed: 'yes',
                      programObjectives: formationObjectives,
                      personalObjectives: normalizeObjectiveList(fiapPersonalObjectiveInputs),
                    };
                    const nextDraft = {
                      ...draft,
                      fiapStartAnswers: nextFiapStartAnswers,
                      fiapEndAnswers: createEmptyFiapEndAnswers(),
                    };
                    if (!nextStep) {
                      setMessage("Aucune étape suivante n'est disponible pour le moment.");
                      return;
                    }

                    await navigateToStep(nextStep, nextDraft);
                  }}
                  className="space-y-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.8rem] sm:p-6 md:p-7"
                >
                  <StepHeader
                    eyebrow="Repères pédagogiques"
                    title="Objectifs de début de session"
                    description="Retrouvez ici les objectifs pédagogiques de votre formation. Vous pouvez aussi ajouter vos objectifs personnels afin qu'ils soient repris dans votre fiche individuelle d'aide à la progression finale."
                  />

                  <section className="rounded-[1.2rem] border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)]/70 p-4 shadow-sm sm:rounded-[1.35rem] sm:p-5">
                    <h3 className="text-lg font-bold text-[var(--tx-1)]">Objectifs pédagogiques de la formation</h3>
                    <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
                      Ces objectifs proviennent directement de la fiche de formation préparée par SIMGHEF. Ils seront repris dans votre bilan de fin de session.
                    </p>
                    {fiapProgramObjectives.length > 0 ? (
                      <ObjectiveListPanel
                        items={fiapProgramObjectives}
                        className="mt-4"
                        itemClassName="border-[var(--accent-subtle)] bg-[var(--bg-surface)] text-[var(--tx-1)]"
                      />
                    ) : (
                      <div className="mt-4 rounded-[1.1rem] border border-dashed border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-4 text-sm leading-7 text-[var(--badge-warn-tx)]">
                        Aucun objectif pédagogique n&apos;est encore configuré pour cette session. Vous pouvez tout de même ajouter vos objectifs personnels ci-dessous.
                      </div>
                    )}
                  </section>

                  <section className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.35rem] sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-[var(--tx-1)]">Vos objectifs personnels</h3>
                        <p className="mt-2 max-w-3xl text-sm leading-7 text-[var(--tx-3)]">
                          Vous pouvez préciser un ou plusieurs objectifs supplémentaires que vous souhaitez particulièrement travailler pendant cette session.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={addFiapPersonalObjectiveInput}
                        className="inline-flex items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:border-blue-300 hover:bg-[var(--badge-info-bg)]"
                      >
                        Ajouter un objectif
                      </button>
                    </div>

                    <div className="mt-4 space-y-3">
                      {fiapPersonalObjectiveInputs.map((objective, index) => (
                        <div
                          key={`fiap-personal-objective-${index}`}
                          className="flex flex-col gap-3 rounded-[1.15rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:flex-row sm:items-start"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--badge-info-bg)] text-sm font-bold text-[var(--accent)]">
                            {index + 1}
                          </div>
                          <div className="min-w-0 flex-1">
                            <label className="text-sm font-medium text-[var(--tx-2)]">
                              Objectif personnel {index + 1}
                              <input
                                type="text"
                                value={objective}
                                onChange={(event) => updateFiapPersonalObjectiveInput(index, event.target.value)}
                                placeholder="Exemple : renforcer la communication en situation critique"
                                className="mt-2 block w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-3.5 py-2.5 text-[var(--tx-1)] shadow-sm transition-all focus:border-[var(--bd-input-focus)] focus:bg-[var(--bg-input-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-subtle)]"
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFiapPersonalObjectiveInput(index)}
                            disabled={fiapPersonalObjectiveInputs.length === 1 && !objective.trim()}
                            className="inline-flex items-center justify-center rounded-xl border border-[var(--bd)] px-3 py-2 text-sm font-semibold text-[var(--tx-3)] hover:border-red-200 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Retirer
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>

                  {message && <InfoMessage message={message} tone="warning" />}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => previousStep && void navigateToStep(previousStep)}
                      disabled={!previousStep}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] px-4 py-3 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)] sm:w-auto"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Retour
                    </button>
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-white hover:bg-[var(--accent-hover)] sm:w-auto"
                    >
                      {nextStep ? `Continuer vers ${nextStep.label.toLowerCase()}` : 'Poursuivre'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {(currentFixedStep === 'pre-test' ||
                currentFixedStep === 'post-test' ||
                currentFixedStep === 'satisfaction') &&
                selectedProgram && (
                <form
                  onSubmit={submitQuestions}
                  className="space-y-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.8rem] sm:p-6 md:p-7"
                >
                  <StepHeader
                    eyebrow="Questionnaire"
                    title={currentStep.label}
                    description="Prenez le temps de compléter cette étape. Le contenu est affiché ici de façon simple pour rester confortable à lire sur smartphone comme sur tablette."
                  />

                  {hasIntegratedQuestionnaire && currentQuestionnaireDefinition ? (
                    <CandidateQuestionnaireBlock
                      definition={currentQuestionnaireDefinition}
                      answers={currentQuestionnaireAnswers}
                      onAnswerChange={updateQuestionnaireAnswer}
                    />
                  ) : null}

                  {linkedStepDocument ? (
                    <QuestionBlock
                      title={hasIntegratedQuestionnaire ? 'Support complémentaire' : currentStep.label}
                      linkedDocument={linkedStepDocument}
                      autoOpenViewer={!isPhoneViewport}
                    />
                  ) : null}

                  {!hasIntegratedQuestionnaire && !linkedStepDocument && (
                    <section className="rounded-[1.35rem] border border-dashed border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-4 text-sm leading-7 text-[var(--tx-3)]">
                      Aucun questionnaire intégré ni document complémentaire n&apos;est prévu pour cette étape. Vous
                      pouvez simplement poursuivre le parcours.
                    </section>
                  )}

                  <PrivacyNoticePanel variant="questionnaire" templates={templates} />

                  {!nextStep && (
                    <section className="rounded-[1.35rem] border border-green-200 bg-[var(--badge-ok-bg)] px-4 py-4">
                      <label className="flex items-start gap-3 text-sm text-[var(--badge-ok-tx)]">
                        <input
                          type="checkbox"
                          checked={draft.completionConfirmed}
                          onChange={(event) => updateDraft({ completionConfirmed: event.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-green-300 text-green-700 focus:ring-green-600"
                        />
                        <span>
                          <span className="block font-semibold">Validation finale du parcours</span>
                          <span className="mt-1 block text-[var(--badge-ok-tx)]">
                            Je confirme avoir terminé mon parcours de formation et j&apos;autorise l&apos;enregistrement de mes réponses.
                          </span>
                        </span>
                      </label>
                    </section>
                  )}

                  {message && <InfoMessage message={message} tone="warning" />}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    {previousStep ? (
                      <button
                        type="button"
                        onClick={() => void navigateToStep(previousStep)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] px-4 py-3 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)] sm:w-auto"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Retour
                      </button>
                    ) : (
                      <div className="hidden sm:block" />
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {nextStep
                        ? `Continuer vers ${nextStep.label.toLowerCase()}`
                        : isSubmitting
                          ? 'Finalisation en cours...'
                          : 'Terminer mon parcours'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {currentFixedStep === 'fiap-fin' && (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setMessage('');
                    const missingProgramObjective = fiapProgramObjectives.find(
                      (objective) => !getFiapObjectiveStatus('programObjectiveResults', objective)
                    );
                    if (missingProgramObjective) {
                      setMessage("Merci d'indiquer le niveau d'atteinte pour chaque objectif pédagogique.");
                      return;
                    }

                    const missingPersonalObjective = fiapPersonalObjectives.find(
                      (objective) => !getFiapObjectiveStatus('personalObjectiveResults', objective)
                    );
                    if (missingPersonalObjective) {
                      setMessage("Merci d'indiquer le niveau d'atteinte pour chacun de vos objectifs personnels.");
                      return;
                    }

                    const nextDraft = {
                      ...draft,
                      fiapEndAnswers: {
                        ...draft.fiapEndAnswers,
                        completed: 'yes',
                        programObjectiveResults: fiapProgramObjectives.map((label) => ({
                          label,
                          status: getFiapObjectiveStatus('programObjectiveResults', label) as FiapObjectiveStatus,
                        })),
                        personalObjectiveResults: fiapPersonalObjectives.map((label) => ({
                          label,
                          status: getFiapObjectiveStatus('personalObjectiveResults', label) as FiapObjectiveStatus,
                        })),
                      },
                    };
                    if (!nextStep) {
                      await submitFinalRecord(nextDraft);
                      return;
                    }

                    await navigateToStep(nextStep, nextDraft);
                  }}
                  className="space-y-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.8rem] sm:p-6 md:p-7"
                >
                  <StepHeader
                    eyebrow="Synthèse de fin de session"
                    title="Bilan des objectifs"
                    description="Indiquez dans quelle mesure chaque objectif a été atteint. Ce bilan alimentera automatiquement votre fiche individuelle d'aide à la progression finale."
                  />

                  <section className="space-y-5 rounded-[1.2rem] border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)]/70 p-4 shadow-sm sm:rounded-[1.35rem] sm:p-5">
                    <div>
                      <h3 className="text-lg font-bold text-[var(--tx-1)]">Objectifs pédagogiques de la formation</h3>
                      <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
                        Merci de préciser votre niveau d&apos;atteinte pour chaque objectif pédagogique de la session.
                      </p>
                    </div>
                    {fiapProgramObjectives.length > 0 ? (
                      <div className="space-y-4">
                        {fiapProgramObjectives.map((objective, index) => (
                          <ObjectiveStatusField
                            key={`fiap-program-objective-${objective}-${index}`}
                            index={index + 1}
                            label={objective}
                            value={getFiapObjectiveStatus('programObjectiveResults', objective)}
                            onChange={(status) => updateFiapObjectiveStatus('programObjectiveResults', objective, status)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-[1.1rem] border border-dashed border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-4 text-sm leading-7 text-[var(--badge-warn-tx)]">
                        Aucun objectif pédagogique n&apos;a été configuré pour cette formation.
                      </div>
                    )}
                  </section>

                  <section className="space-y-5 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-4 sm:rounded-[1.35rem] sm:p-5">
                    <div>
                      <h3 className="text-lg font-bold text-[var(--tx-1)]">Vos objectifs personnels</h3>
                      <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
                        Retrouvez ici les objectifs personnels saisis en début de session et indiquez, pour chacun, le niveau d&apos;atteinte en fin de parcours.
                      </p>
                    </div>
                    {fiapPersonalObjectives.length > 0 ? (
                      <div className="space-y-4">
                        {fiapPersonalObjectives.map((objective, index) => (
                          <ObjectiveStatusField
                            key={`fiap-personal-objective-result-${objective}-${index}`}
                            index={index + 1}
                            label={objective}
                            value={getFiapObjectiveStatus('personalObjectiveResults', objective)}
                            onChange={(status) => updateFiapObjectiveStatus('personalObjectiveResults', objective, status)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-[1.1rem] border border-dashed border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-4 text-sm leading-7 text-[var(--tx-3)]">
                        Aucun objectif personnel n&apos;a été ajouté en début de session.
                      </div>
                    )}
                  </section>

                  <label className="block rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 text-sm font-medium text-[var(--tx-2)] shadow-sm sm:rounded-[1.35rem] sm:p-5">
                    Commentaire complémentaire (optionnel)
                    <textarea
                      value={draft.fiapEndAnswers.comments ?? ''}
                      onChange={(event) =>
                        updateDraft({
                          fiapEndAnswers: {
                            ...draft.fiapEndAnswers,
                            comments: event.target.value,
                          },
                        })
                      }
                      rows={5}
                      placeholder="Vous pouvez préciser ici un point fort, un axe de vigilance ou un besoin de consolidation."
                      className="mt-2 block w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-3.5 py-2.5 text-[var(--tx-1)] shadow-sm transition-all focus:border-[var(--bd-input-focus)] focus:bg-[var(--bg-input-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-subtle)]"
                    />
                  </label>

                  {message && <InfoMessage message={message} tone="warning" />}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => previousStep && void navigateToStep(previousStep)}
                      disabled={!previousStep}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] px-4 py-3 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)] sm:w-auto"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Retour
                    </button>
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-white hover:bg-[var(--accent-hover)] sm:w-auto"
                    >
                      {nextStep ? `Continuer vers ${nextStep.label.toLowerCase()}` : 'Poursuivre'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {currentFixedStep === 'competences-non-tech' && (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setMessage('');
                    if (!nextStep) {
                      await submitFinalRecord(draft);
                      return;
                    }

                    await navigateToStep(nextStep);
                  }}
                  className="space-y-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.8rem] sm:p-6 md:p-7"
                >
                  <StepHeader
                    eyebrow="Évaluation"
                    title="Compétences non techniques"
                    description="Renseignez calmement les principales dimensions observées pendant la simulation."
                  />

                  <section className="grid gap-4 md:grid-cols-2">
                    {templates.checkInNonTechnicalCompetencies.map(({ id, label }) => (
                      <Select
                        key={id}
                        label={label}
                        value={draft.nonTechnicalCompetencyAnswers[id] ?? ''}
                        onChange={(value) =>
                          updateDraft({
                            nonTechnicalCompetencyAnswers: {
                              ...draft.nonTechnicalCompetencyAnswers,
                              [id]: value,
                            },
                          })
                        }
                        options={NON_TECH_COMPETENCY_OPTIONS}
                        required
                      />
                    ))}
                  </section>

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => previousStep && void navigateToStep(previousStep)}
                      disabled={!previousStep}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] px-4 py-3 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)] sm:w-auto"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Retour
                    </button>
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-white hover:bg-[var(--accent-hover)] sm:w-auto"
                    >
                      {nextStep ? `Continuer vers ${nextStep.label.toLowerCase()}` : 'Poursuivre'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {currentStep.kind === 'custom' && (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setMessage('');

                    if (nextStep) {
                      await navigateToStep(nextStep);
                      return;
                    }

                    await submitFinalRecord(draft);
                  }}
                  className="space-y-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.8rem] sm:p-6 md:p-7"
                >
                  <StepHeader
                    eyebrow={getCustomStepEyebrow(currentStep.document)}
                    title={currentStep.document?.title || currentStep.label}
                    description={buildCustomStepDescription(currentStep.document)}
                  />

                  <QuestionBlock
                    title={currentStep.document?.title || currentStep.label}
                    linkedDocument={linkedStepDocument}
                    autoOpenViewer={!isPhoneViewport}
                  />

                  {!nextStep && (
                    <section className="rounded-[1.35rem] border border-green-200 bg-[var(--badge-ok-bg)] px-4 py-4">
                      <label className="flex items-start gap-3 text-sm text-[var(--badge-ok-tx)]">
                        <input
                          type="checkbox"
                          checked={draft.completionConfirmed}
                          onChange={(event) => updateDraft({ completionConfirmed: event.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-green-300 text-green-700 focus:ring-green-600"
                        />
                        <span>
                          <span className="block font-semibold">Validation finale du parcours</span>
                          <span className="mt-1 block text-[var(--badge-ok-tx)]">
                            Je confirme avoir terminé mon parcours de formation et j&apos;autorise l&apos;enregistrement de mes réponses.
                          </span>
                        </span>
                      </label>
                    </section>
                  )}

                  {message && <InfoMessage message={message} tone="warning" />}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    {previousStep ? (
                      <button
                        type="button"
                        onClick={() => void navigateToStep(previousStep)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] px-4 py-3 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)] sm:w-auto"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Retour
                      </button>
                    ) : (
                      <div className="hidden sm:block" />
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {nextStep
                        ? `Continuer vers ${nextStep.label.toLowerCase()}`
                        : isSubmitting
                          ? 'Finalisation en cours...'
                          : 'Terminer mon parcours'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function StepHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)] sm:text-sm sm:tracking-[0.22em]">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-2xl font-bold text-[var(--tx-1)] sm:mt-3 sm:text-4xl">{title}</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--tx-3)] sm:mt-3 sm:text-base sm:leading-7">
        {description}
      </p>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="text-sm font-semibold text-[var(--tx-1)]">
      <span className="mb-1.5 block">{label}</span>
      <input
        type={type}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 block w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-3.5 py-2.5 text-[var(--tx-1)] shadow-sm transition-all focus:border-[var(--bd-input-focus)] focus:bg-[var(--bg-input-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-subtle)]"
      />
    </label>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  required?: boolean;
}) {
  return (
    <label className="text-sm font-semibold text-[var(--tx-1)]">
      <span className="mb-1.5 block">{label}</span>
      <select
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 block w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-3.5 py-2.5 text-[var(--tx-1)] shadow-sm transition-all focus:border-[var(--bd-input-focus)] focus:bg-[var(--bg-input-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-subtle)]"
      >
        <option value="">Sélectionnez</option>
        {options.map((option) => (
          <option key={`${label}-${option.value}`} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ObjectiveListPanel({
  items,
  className = '',
  itemClassName = 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-1)]',
}: {
  items: string[];
  className?: string;
  itemClassName?: string;
}) {
  return (
    <div className={`space-y-3 ${className}`.trim()}>
      {items.map((item, index) => (
        <div
          key={`objective-list-item-${index}-${item}`}
          className={`flex items-start gap-3 rounded-[1.15rem] border p-4 shadow-sm ${itemClassName}`}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--badge-info-bg)] text-sm font-bold text-[var(--accent)]">
            {index + 1}
          </div>
          <p className="min-w-0 text-sm leading-7">{item}</p>
        </div>
      ))}
    </div>
  );
}

function ObjectiveStatusField({
  index,
  label,
  value,
  onChange,
}: {
  index: number;
  label: string;
  value: FiapObjectiveStatus | '';
  onChange: (status: FiapObjectiveStatus) => void;
}) {

  return (
    <div className="checkin-shell rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--badge-info-bg)] text-sm font-bold text-[var(--accent)]">
          {index}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--tx-1)]">{label}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {FIAP_OBJECTIVE_STATUS_OPTIONS.map((option) => (
              <RadioPill
                key={`${label}-${option.value}`}
                checked={value === option.value}
                label={option.label}
                onChange={() => onChange(option.value)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function getDocumentDisplayMode(document: DocumentTemplate | null) {
  if (!document) {
    return 'empty' as const;
  }

  const displayUrl = document.externalUrl ?? document.sourceFile?.url ?? '';
  const mimeType = document.sourceFile?.mimeType?.toLowerCase() ?? '';

  if (document.externalUrl) {
    return 'external' as const;
  }

  if (mimeType.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/i.test(displayUrl)) {
    return 'image' as const;
  }

  if (mimeType === 'application/pdf' || /\.pdf(\?|#|$)/i.test(displayUrl)) {
    return 'pdf' as const;
  }

  return 'download' as const;
}

function getJourneyStepIcon(step: JourneyStepDescriptor) {
  if (step.kind === 'fixed' && step.fixedStep) {
    return STEP_ICONS[step.fixedStep];
  }

  switch (getDocumentDisplayMode(step.document ?? null)) {
    case 'external':
      return Link2;
    case 'image':
      return FileImage;
    case 'pdf':
    case 'download':
    default:
      return FileText;
  }
}

function getCustomStepEyebrow(document: DocumentTemplate | undefined) {
  switch (getDocumentDisplayMode(document ?? null)) {
    case 'external':
      return 'Formulaire';
    case 'image':
      return 'Visuel à consulter';
    case 'pdf':
      return document?.sourceFile?.kind === 'fillable_pdf' ? 'Document à compléter' : 'Document à consulter';
    case 'download':
    default:
      return document?.sourceFile?.kind === 'fillable_pdf' ? 'Document à compléter' : 'Support complémentaire';
  }
}

function buildCustomStepDescription(document: DocumentTemplate | undefined) {
  if (!document) {
    return "Prenez connaissance de cette étape complémentaire avant de poursuivre votre parcours de formation.";
  }

  if (document.description.trim().length > 0) {
    return document.description;
  }

  switch (getDocumentDisplayMode(document)) {
    case 'external':
      return 'Ouvrez ce formulaire externe puis revenez ici lorsque vous êtes prêt à poursuivre.';
    case 'image':
      return 'Consultez cette illustration ou ce support visuel avant de passer à l’étape suivante.';
    case 'pdf':
      return document.sourceFile?.kind === 'fillable_pdf'
        ? 'Consultez ce document avec champs de fusion puis poursuivez votre parcours lorsque vous êtes prêt.'
        : 'Prenez connaissance de ce document puis poursuivez votre parcours lorsque vous êtes prêt.';
    case 'download':
    default:
      return 'Ouvrez ce document complémentaire puis poursuivez votre parcours lorsque vous êtes prêt.';
  }
}

function QuestionBlock({
  title,
  linkedDocument,
  autoOpenViewer = true,
}: {
  title: string;
  linkedDocument: DocumentTemplate | null;
  autoOpenViewer?: boolean;
}) {
  const displayUrl = linkedDocument?.externalUrl ?? linkedDocument?.sourceFile?.url ?? null;
  const displayMode = getDocumentDisplayMode(linkedDocument);
  const actionLabel =
    displayMode === 'external'
      ? 'Ouvrir le formulaire'
      : displayMode === 'image'
        ? "Ouvrir l'image"
        : displayMode === 'download'
          ? 'Ouvrir le document'
          : 'Ouvrir le document';
  const supportsFullscreenViewer = Boolean(displayUrl);
  const [isFullscreenViewerOpen, setIsFullscreenViewerOpen] = useState(supportsFullscreenViewer && autoOpenViewer);

  useEffect(() => {
    setIsFullscreenViewerOpen(supportsFullscreenViewer && autoOpenViewer);
  }, [autoOpenViewer, linkedDocument?.id, supportsFullscreenViewer]);

  return (
    <section className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--card-bg)]/60 p-4 shadow-sm sm:p-5">
      {supportsFullscreenViewer && isFullscreenViewerOpen && (
        <div className="fixed inset-0 z-[80] bg-[var(--bg)]">
          <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] bg-[var(--card-bg)]/95 px-3 py-3 backdrop-blur sm:px-4">
            <button
              type="button"
              onClick={() => setIsFullscreenViewerOpen(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--tx-1)] hover:bg-[var(--card-bg)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Retour au parcours
            </button>

            <div className="min-w-0 flex-1 text-right">
              <p className="truncate text-sm font-semibold text-[var(--tx-1)]">{linkedDocument?.title || title}</p>
              <p className="text-xs text-[var(--tx-3)]">{getCustomStepEyebrow(linkedDocument ?? undefined)}</p>
            </div>

            {displayUrl ? (
              <a
                href={displayUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                {actionLabel}
              </a>
            ) : null}
          </div>

          <div className="absolute inset-0 pt-[5.25rem]">
            {displayMode === 'image' && displayUrl ? (
              <div className="h-full w-full bg-black/25">
                <img src={displayUrl} alt={linkedDocument?.title || title} className="h-full w-full object-contain" />
              </div>
            ) : displayUrl ? (
              <iframe
                src={displayUrl}
                title={linkedDocument?.title || title}
                className="h-full w-full border-0 bg-[var(--card-bg)]"
              />
            ) : null}
          </div>

          {(displayMode === 'external' || displayMode === 'download') && displayUrl ? (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 w-[min(92vw,42rem)] -translate-x-1/2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)]/92 px-4 py-3 text-center text-sm text-[var(--tx-2)] backdrop-blur">
              Si ce contenu refuse l’intégration sur cet appareil, utilisez <span className="font-semibold text-[var(--tx-1)]">{actionLabel}</span>.
            </div>
          ) : null}
        </div>
      )}

      <h3 className="text-lg font-bold text-[var(--tx-1)]">{title}</h3>
      {linkedDocument && (
        <div className="mt-4 rounded-[1.25rem] border border-violet-100 bg-violet-500/10 p-4">
          <p className="font-semibold text-violet-300">{linkedDocument.title}</p>
          {linkedDocument.content && <p className="mt-2 text-sm leading-7 text-violet-300">{linkedDocument.content}</p>}
          {displayUrl && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setIsFullscreenViewerOpen(true)}
                  className="inline-flex items-center justify-center rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
                >
                  Afficher en plein écran
                </button>
                <a
                  href={displayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-xl border border-violet-300/40 bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-violet-200 hover:bg-violet-500/10"
                >
                  {actionLabel}
                </a>
              </div>
              <div className="rounded-[1.2rem] border border-violet-200 bg-[var(--card-bg)] px-4 py-4 text-sm leading-7 text-violet-300">
                Ce support s&apos;affiche maintenant en plein écran sur cet appareil. Utilisez <span className="font-semibold text-violet-200">Retour au parcours</span> pour revenir dans l&apos;application.
              </div>
            </div>
          )}
        </div>
      )}
      {!linkedDocument && (
        <div className="mt-4 rounded-[1.2rem] border border-dashed border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-4 text-sm leading-7 text-[var(--tx-3)]">
          Aucun document n&apos;est prévu pour cette étape. Vous pouvez simplement poursuivre le parcours.
        </div>
      )}
    </section>
  );
}

function CompactMobileMeta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">{label}</p>
      <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">{value}</p>
    </div>
  );
}

function InfoMessage({ message, tone }: { message: string; tone: 'warning' | 'success' }) {
  return (
    <div
      className={`rounded-[1.15rem] border px-4 py-3 text-sm ${
        tone === 'success'
          ? 'border-green-200 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
          : 'border-amber-200 badge-warn'
      }`}
    >
      {message}
    </div>
  );
}

function SidebarInfo({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {

  return (
    <div className="checkin-shell site-lift-card rounded-[1.15rem] border border-white/10 bg-white/8 px-3.5 py-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-2)]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

function TopContextCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {

  return (
    <div className="checkin-shell site-lift-card rounded-[1.25rem] border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-sm font-semibold leading-6 text-[var(--tx-1)]">{value}</p>
    </div>
  );
}
