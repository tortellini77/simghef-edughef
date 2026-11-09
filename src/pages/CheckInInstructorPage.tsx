import ThemeToggle from '../components/ThemeToggle';
import SyncStatusPill, { SyncStatusTone } from '../components/SyncStatusPill';
import SignaturePad from '../components/SignaturePad';
import { useTheme } from '../lib/useTheme';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  ExternalLink,
  FileUp,
  LogOut,
  MonitorPlay,
  Plus,
  Send,
  Trash2,
  UsersRound,
  Video,
} from 'lucide-react';
import {
  fetchCheckInTrainerAttendance,
  fetchTrainerMissions,
  fetchCheckInSessionCandidateRoster,
  clearCheckInLiveMedia,
  fetchCheckInLiveMedia,
  publishCheckInLiveMedia,
  saveCheckInTrainerAttendance,
  saveCheckInSessionCandidateRoster,
  type UploadedCheckInLiveMediaAsset,
  uploadCheckInLiveMediaAsset,
} from '../lib/api';
import { parseSessionCandidateImportFile } from '../lib/sessionCandidateImport';
import { buildSessionCandidateOptions } from '../lib/sessionCandidates';
import { readLocalJsonValue, writeLocalJsonValue } from '../lib/storage';
import {
  AdminSession,
  CheckInLiveMedia,
  RegistrationRecord,
  SessionCandidateRosterEntry,
  TrainerMission,
  TrainerSession,
  TrainingProgram,
  UserSession,
  VisitorDiscipline,
} from '../types';

interface CheckInInstructorPageProps {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  userSession: UserSession | null;
  adminSession: AdminSession | null;
  trainerSession: TrainerSession | null;
  onTrainerLogin: (login: string, password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  onAdminSessionChange: (session: AdminSession | null) => void;
  onTrainerSessionChange: (session: TrainerSession | null) => void;
}

type BroadcastSourceMode = 'file' | 'url';
type BroadcastAudienceMode = CheckInLiveMedia['audience']['mode'];

interface SelectedSourceFile {
  file: File;
  fileName: string;
  mimeType?: string;
  size?: number;
  inferredMediaType: CheckInLiveMedia['mediaType'];
}

interface TrainerAttendanceFormEntry {
  id: string;
  firstName: string;
  lastName: string;
  signatureDataUrl: string;
}

interface TrainerBroadcastHistoryEntry {
  id: string;
  sessionId: string;
  title: string;
  mediaType: CheckInLiveMedia['mediaType'];
  audience: CheckInLiveMedia['audience'];
  uploadedAssetId?: string;
  assetUrl?: string;
  sourceUrl?: string;
  mimeType?: string;
  fileName?: string;
  updatedAt: string;
}

interface PersistedTrainerConsoleState {
  sessionScope: 'today' | 'all';
  selectedSessionId: string;
  title: string;
  sourceMode: BroadcastSourceMode;
  audienceMode: BroadcastAudienceMode;
  audienceDiscipline: VisitorDiscipline;
  audienceParticipantEmails: string[];
  sourceUrl: string;
  urlMediaType: CheckInLiveMedia['mediaType'];
  trainerAttendances: TrainerAttendanceFormEntry[];
  isTrainerAttendanceValidated: boolean;
  activeStep: 'attendance' | 'broadcast';
  autoClearAfterSeconds: number;
  history: TrainerBroadcastHistoryEntry[];
}

type PersistedTrainerConsoleStateInput = Omit<PersistedTrainerConsoleState, 'audienceParticipantEmails'> & {
  audienceParticipantEmails?: unknown;
  audienceParticipantEmail?: unknown;
};

const TRAINER_CONSOLE_STATE_KEY = 'simuweb_checkin_trainer_console_state_v1';
const EMPTY_TRAINER_CONSOLE_STATE: PersistedTrainerConsoleState = {
  sessionScope: 'today',
  selectedSessionId: '',
  title: '',
  sourceMode: 'file',
  audienceMode: 'all',
  audienceDiscipline: 'paramedical',
  audienceParticipantEmails: [],
  sourceUrl: '',
  urlMediaType: 'link',
  trainerAttendances: [createTrainerAttendanceEntry()],
  isTrainerAttendanceValidated: false,
  activeStep: 'attendance',
  autoClearAfterSeconds: 0,
  history: [],
};

function normalizeAudienceValue(value: string) {
  return value.trim().toLocaleLowerCase('fr');
}

function normalizePersistedTrainerConsoleState(value: PersistedTrainerConsoleStateInput): PersistedTrainerConsoleState {
  const legacyAudienceParticipantEmail =
    typeof value.audienceParticipantEmail === 'string' ? value.audienceParticipantEmail.trim() : '';

  return {
    sessionScope: value.sessionScope === 'all' ? 'all' : 'today',
    selectedSessionId: typeof value.selectedSessionId === 'string' ? value.selectedSessionId : '',
    title: typeof value.title === 'string' ? value.title : '',
    sourceMode: value.sourceMode === 'url' ? 'url' : 'file',
    audienceMode:
      value.audienceMode === 'discipline' || value.audienceMode === 'participant' || value.audienceMode === 'all'
        ? value.audienceMode
        : 'all',
    audienceDiscipline: value.audienceDiscipline === 'medical' ? 'medical' : 'paramedical',
    audienceParticipantEmails: Array.isArray(value.audienceParticipantEmails)
      ? value.audienceParticipantEmails.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
      : legacyAudienceParticipantEmail
        ? [legacyAudienceParticipantEmail]
        : [],
    sourceUrl: typeof value.sourceUrl === 'string' ? value.sourceUrl : '',
    urlMediaType:
      value.urlMediaType === 'pdf' ||
      value.urlMediaType === 'image' ||
      value.urlMediaType === 'video' ||
      value.urlMediaType === 'document' ||
      value.urlMediaType === 'link'
        ? value.urlMediaType
        : 'link',
    trainerAttendances:
      Array.isArray(value.trainerAttendances) && value.trainerAttendances.length > 0
        ? value.trainerAttendances
        : [createTrainerAttendanceEntry()],
    isTrainerAttendanceValidated: value.isTrainerAttendanceValidated === true,
    activeStep: value.activeStep === 'broadcast' ? 'broadcast' : 'attendance',
    autoClearAfterSeconds:
      typeof value.autoClearAfterSeconds === 'number' && Number.isFinite(value.autoClearAfterSeconds)
        ? Math.max(0, Math.round(value.autoClearAfterSeconds))
        : 0,
    history: Array.isArray(value.history)
      ? value.history.map((entry) => ({
          ...entry,
          audience:
            entry?.audience && typeof entry.audience === 'object'
              ? {
                  mode:
                    entry.audience.mode === 'discipline' ||
                    entry.audience.mode === 'participant' ||
                    entry.audience.mode === 'all'
                      ? entry.audience.mode
                      : 'all',
                  discipline:
                    entry.audience.discipline === 'medical' || entry.audience.discipline === 'paramedical'
                      ? entry.audience.discipline
                      : undefined,
                  participantEmail:
                    typeof entry.audience.participantEmail === 'string' ? entry.audience.participantEmail : undefined,
                  participantLabel:
                    typeof entry.audience.participantLabel === 'string' ? entry.audience.participantLabel : undefined,
                  participantEmails: Array.isArray(entry.audience.participantEmails)
                    ? entry.audience.participantEmails.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
                    : typeof entry.audience.participantEmail === 'string' && entry.audience.participantEmail.trim()
                      ? [entry.audience.participantEmail.trim()]
                      : [],
                  participantLabels: Array.isArray(entry.audience.participantLabels)
                    ? entry.audience.participantLabels.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
                    : typeof entry.audience.participantLabel === 'string' && entry.audience.participantLabel.trim()
                      ? [entry.audience.participantLabel.trim()]
                      : [],
                }
              : { mode: 'all' },
        }))
      : [],
  };
}

function formatAudienceLabel(audience: CheckInLiveMedia['audience']) {
  if (audience.mode === 'discipline') {
    return audience.discipline === 'medical' ? 'Candidats médicaux' : 'Candidats paramédicaux';
  }

  if (audience.mode === 'participant') {
    const labels =
      audience.participantLabels && audience.participantLabels.length > 0
        ? audience.participantLabels
        : audience.participantLabel
          ? [audience.participantLabel]
          : audience.participantEmails && audience.participantEmails.length > 0
            ? audience.participantEmails
            : audience.participantEmail
              ? [audience.participantEmail]
              : [];

    if (labels.length <= 1) {
      return labels[0] || 'Candidat ciblé';
    }

    return `${labels.length} candidats ciblés`;
  }

  return 'Toutes les tablettes';
}

function createTrainerAttendanceEntry(): TrainerAttendanceFormEntry {
  return {
    id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    firstName: '',
    lastName: '',
    signatureDataUrl: '',
  };
}

function getParisTodayIsoDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
}

function inferMediaTypeFromFile(file: File): CheckInLiveMedia['mediaType'] {
  const mimeType = file.type.toLowerCase();
  const lowerName = file.name.toLowerCase();

  if (mimeType.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(lowerName)) {
    return 'image';
  }

  if (mimeType.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/.test(lowerName)) {
    return 'video';
  }

  if (mimeType === 'application/pdf' || /\.pdf$/.test(lowerName)) {
    return 'pdf';
  }

  if (/\.(doc|docx|odt|ppt|pptx|xls|xlsx)$/.test(lowerName)) {
    return 'document';
  }

  return 'document';
}

function formatSessionLabel(
  program: Pick<TrainingProgram, 'title'>,
  session: Pick<TrainingProgram['sessions'][number], 'date' | 'site' | 'room'>
) {
  return `${program.title} · ${new Date(session.date).toLocaleDateString('fr-FR')} · ${session.site}${
    session.room ? ` · ${session.room}` : ''
  }`;
}

export default function CheckInInstructorPage({
  programs,
  registrations,
  userSession,
  adminSession,
  trainerSession,
  onTrainerLogin,
  onAdminSessionChange,
  onTrainerSessionChange,
}: CheckInInstructorPageProps) {
  const { theme, toggleTheme } = useTheme();
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [sessionScope, setSessionScope] = useState<'today' | 'all'>('today');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const revealPassword = () => setIsPasswordVisible(true);
  const hidePassword = () => setIsPasswordVisible(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [trainerChoice, setTrainerChoice] = useState<'choose' | 'day_j'>('choose');
  const [sessionSelection, setSelectedSessionId] = useState('');
  const [missionResult, setMissionResult] = useState<{ userId: string; missions: TrainerMission[] | null }>();
  const [searchParams] = useSearchParams();
  const [title, setTitle] = useState('');
  const [sourceMode, setSourceMode] = useState<BroadcastSourceMode>('file');
  const [audienceMode, setAudienceMode] = useState<BroadcastAudienceMode>('all');
  const [audienceDiscipline, setAudienceDiscipline] = useState<VisitorDiscipline>('paramedical');
  const [audienceParticipantEmails, setAudienceParticipantEmails] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<SelectedSourceFile | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [urlMediaType, setUrlMediaType] = useState<CheckInLiveMedia['mediaType']>('link');
  const [currentMedia, setCurrentMedia] = useState<CheckInLiveMedia | null>(null);
  const [sessionCandidateRoster, setSessionCandidateRoster] = useState<SessionCandidateRosterEntry[]>([]);
  const [candidateRosterMessage, setCandidateRosterMessage] = useState('');
  const [candidateRosterError, setCandidateRosterError] = useState('');
  const [isSavingCandidateRoster, setIsSavingCandidateRoster] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [trainerAttendances, setTrainerAttendances] = useState<TrainerAttendanceFormEntry[]>([createTrainerAttendanceEntry()]);
  const [trainerAttendanceMessage, setTrainerAttendanceMessage] = useState('');
  const [trainerAttendanceError, setTrainerAttendanceError] = useState('');
  const [isSavingTrainerAttendance, setIsSavingTrainerAttendance] = useState(false);
  const [isTrainerAttendanceValidated, setIsTrainerAttendanceValidated] = useState(false);
  const [activeStep, setActiveStep] = useState<'attendance' | 'broadcast'>('attendance');
  const [autoClearAfterSeconds, setAutoClearAfterSeconds] = useState(0);
  const [broadcastHistory, setBroadcastHistory] = useState<TrainerBroadcastHistoryEntry[]>([]);
  const [syncState, setSyncState] = useState<SyncStatusTone>('local');
  const [syncDetail, setSyncDetail] = useState('Console mémorisée sur cette tablette');
  const autoClearTimeoutRef = useRef<number | null>(null);
  const candidateImportInputRef = useRef<HTMLInputElement | null>(null);

  const today = getParisTodayIsoDate();
  const allSessionOptions = useMemo(
    () =>
      programs.flatMap((program) =>
        program.sessions.map((session) => ({
          program,
          session,
        }))
      ),
    [programs]
  );
  const individualTrainerId = !adminSession && !trainerSession && userSession?.accountRole === 'trainer'
    ? userSession.userId
    : undefined;
  const currentMissionResult = missionResult?.userId === individualTrainerId ? missionResult : undefined;
  const assignedTrainerSessionOptions = useMemo(
    () => (currentMissionResult?.missions ?? []).map((mission) => ({
      program: { title: mission.program?.title || 'Formation' },
      session: { id: mission.sessionId, date: mission.date, endDate:mission.endDate, site: mission.site, room: mission.room },
    })),
    [currentMissionResult]
  );
  const hasAssignedSessionToday = assignedTrainerSessionOptions.some(({ session }) => session.date <= today && (session.endDate || session.date) >= today);

  useEffect(() => {
    if (!individualTrainerId) return;
    const controller = new AbortController();
    void fetchTrainerMissions(controller.signal).then((missions) => {
      if (!controller.signal.aborted) setMissionResult({ userId: individualTrainerId, missions });
    });
    return () => controller.abort();
  }, [individualTrainerId]);

  const sessionOptions = useMemo(() => {
    const source = adminSession || trainerSession ? allSessionOptions : assignedTrainerSessionOptions;
    return sessionScope === 'all' ? source : source.filter(({ session }) => session.date <= today && (session.endDate || session.date) >= today);
  }, [adminSession, trainerSession, allSessionOptions, assignedTrainerSessionOptions, sessionScope, today]);
  const selectedSessionId = individualTrainerId
    ? (trainerChoice === 'day_j' && hasAssignedSessionToday
        ? (sessionOptions.find(({ session }) => session.id === sessionSelection) ?? sessionOptions[0])?.session.id ?? ''
        : '')
    : sessionSelection;
  const selectedSessionOption = useMemo(
    () => sessionOptions.find(({ session }) => session.id === selectedSessionId) ?? null,
    [selectedSessionId, sessionOptions]
  );
  const selectedSessionCandidateOptions = useMemo(
    () => buildSessionCandidateOptions(selectedSessionId, registrations, sessionCandidateRoster),
    [registrations, selectedSessionId, sessionCandidateRoster]
  );
  const selectedSessionParticipantOptions = useMemo(
    () =>
      selectedSessionCandidateOptions
        .filter((participant) => participant.email)
        .map((participant) => ({
          optionId: participant.optionId,
          label: `${participant.lastName.toUpperCase()} ${participant.firstName} · ${participant.email}`,
          email: participant.email,
          discipline: participant.discipline,
        })),
    [selectedSessionCandidateOptions]
  );
  const selectedAudienceParticipants = useMemo(
    () =>
      selectedSessionParticipantOptions.filter((participant) =>
        audienceParticipantEmails.some(
          (email) => normalizeAudienceValue(participant.email) === normalizeAudienceValue(email)
        )
      ),
    [audienceParticipantEmails, selectedSessionParticipantOptions]
  );
  const importedRosterFileName = useMemo(
    () => sessionCandidateRoster.find((entry) => entry.sourceFileName)?.sourceFileName ?? '',
    [sessionCandidateRoster]
  );
  const importedCandidateCount = sessionCandidateRoster.length;
  const mergedCandidateCount = selectedSessionCandidateOptions.length;
  const importedCandidatesWithoutEmailCount = useMemo(
    () =>
      selectedSessionCandidateOptions.filter(
        (candidate) => candidate.sourceKind === 'spreadsheet' && !candidate.email.trim()
      ).length,
    [selectedSessionCandidateOptions]
  );
  const activeConsoleSession = useMemo(
    () =>
      adminSession
        ? { kind: 'admin' as const, username: adminSession.username, displayName: adminSession.username }
        : trainerSession
          ? { kind: 'trainer' as const, username: trainerSession.username, displayName: trainerSession.displayName }
          : userSession?.accountRole === 'trainer' && trainerChoice === 'day_j' && hasAssignedSessionToday
            ? { kind: 'assigned_trainer' as const, username: userSession.login, displayName: userSession.fullName }
          : null,
    [adminSession, hasAssignedSessionToday, trainerChoice, trainerSession, userSession]
  );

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
    const persisted = normalizePersistedTrainerConsoleState(
      readLocalJsonValue<PersistedTrainerConsoleStateInput>(
        TRAINER_CONSOLE_STATE_KEY,
        EMPTY_TRAINER_CONSOLE_STATE
      )
    );

    setSessionScope(persisted.sessionScope);
    setSelectedSessionId(persisted.selectedSessionId);
    setTitle(persisted.title);
    setSourceMode(persisted.sourceMode);
    setAudienceMode(persisted.audienceMode);
    setAudienceDiscipline(persisted.audienceDiscipline);
    setAudienceParticipantEmails(persisted.audienceParticipantEmails);
    setSourceUrl(persisted.sourceUrl);
    setUrlMediaType(persisted.urlMediaType);
    setTrainerAttendances(
      persisted.trainerAttendances.length > 0 ? persisted.trainerAttendances : [createTrainerAttendanceEntry()]
    );
    setIsTrainerAttendanceValidated(persisted.isTrainerAttendanceValidated);
    setActiveStep(persisted.activeStep);
    setAutoClearAfterSeconds(persisted.autoClearAfterSeconds);
    setBroadcastHistory(persisted.history);
  }, []);

  useEffect(() => {
    return () => {
      if (autoClearTimeoutRef.current) {
        window.clearTimeout(autoClearTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    writeLocalJsonValue<PersistedTrainerConsoleState>(TRAINER_CONSOLE_STATE_KEY, {
      sessionScope,
      selectedSessionId: sessionSelection,
      title,
      sourceMode,
      audienceMode,
      audienceDiscipline,
      audienceParticipantEmails,
      sourceUrl,
      urlMediaType,
      trainerAttendances,
      isTrainerAttendanceValidated,
      activeStep,
      autoClearAfterSeconds,
      history: broadcastHistory,
    });
  }, [
    activeStep,
    autoClearAfterSeconds,
    audienceDiscipline,
    audienceMode,
    audienceParticipantEmails,
    broadcastHistory,
    isTrainerAttendanceValidated,
    sessionSelection,
    sessionScope,
    sourceMode,
    sourceUrl,
    title,
    trainerAttendances,
    urlMediaType,
  ]);

  useEffect(() => {
    if (audienceMode !== 'participant') {
      return;
    }

    const validEmails = audienceParticipantEmails.filter((email) =>
      selectedSessionParticipantOptions.some(
        (participant) => normalizeAudienceValue(participant.email) === normalizeAudienceValue(email)
      )
    );

    if (validEmails.length !== audienceParticipantEmails.length) {
      setAudienceParticipantEmails(validEmails);
    }
  }, [audienceMode, audienceParticipantEmails, selectedSessionParticipantOptions]);

  useEffect(() => {
    if (individualTrainerId || selectedSessionId || sessionOptions.length === 0) {
      return;
    }

    setSelectedSessionId(sessionOptions[0].session.id);
  }, [individualTrainerId, selectedSessionId, sessionOptions]);

  useEffect(() => {
    if (!activeConsoleSession) {
      return;
    }

    if (!selectedSessionId) {
      setCurrentMedia(null);
      return;
    }

    let isMounted = true;
    void fetchCheckInLiveMedia(selectedSessionId).then((media) => {
      if (isMounted) {
        setCurrentMedia(media);
        if (media) {
          setSyncState('saved');
          setSyncDetail('Dernière diffusion synchronisée');
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [activeConsoleSession, selectedSessionId]);

  useEffect(() => {
    if (!selectedSessionId) {
      setSessionCandidateRoster([]);
      setCandidateRosterError('');
      setCandidateRosterMessage('');
      return;
    }

    let isMounted = true;
    setCandidateRosterError('');
    setCandidateRosterMessage('');

    void fetchCheckInSessionCandidateRoster(selectedSessionId).then((records) => {
      if (!isMounted) {
        return;
      }

      setSessionCandidateRoster(records);
    });

    return () => {
      isMounted = false;
    };
  }, [selectedSessionId]);

  useEffect(() => {
    if (!activeConsoleSession) {
      return;
    }

    if (!selectedSessionId) {
      setTrainerAttendanceMessage('');
      setTrainerAttendanceError('');
      return;
    }

    let isMounted = true;
    setTrainerAttendanceMessage('');
    setTrainerAttendanceError('');
    setIsTrainerAttendanceValidated(false);
    setActiveStep('attendance');

    void fetchCheckInTrainerAttendance(selectedSessionId).then((records) => {
      if (!isMounted) {
        return;
      }

      const nextEntries =
        records.length > 0
          ? records.map((record) => ({
              id: record.id,
              firstName: record.firstName,
              lastName: record.lastName,
              signatureDataUrl: record.signatureDataUrl,
            }))
          : activeConsoleSession?.kind === 'assigned_trainer'
            ? [
                {
                  ...createTrainerAttendanceEntry(),
                  firstName: activeConsoleSession.displayName.trim().split(/\s+/)[0] ?? '',
                  lastName: activeConsoleSession.displayName.trim().split(/\s+/).slice(1).join(' '),
                },
              ]
            : [createTrainerAttendanceEntry()];

      setTrainerAttendances(nextEntries);
      setIsTrainerAttendanceValidated(records.length > 0);
    });

    return () => {
      isMounted = false;
    };
  }, [activeConsoleSession, selectedSessionId]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    const result = await onTrainerLogin(username, password);
    setIsLoggingIn(false);

    if (!result.ok) {
      setLoginError(result.message);
      return;
    }

    setUsername('');
    setPassword('');
  };

  const handleFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const inferredMediaType = inferMediaTypeFromFile(file);
    setSelectedFile({
      file,
      fileName: file.name,
      mimeType: file.type || undefined,
      size: file.size,
      inferredMediaType,
    });
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    setError('');
    setMessage('');
  };

  const handleCandidateRosterImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';

    if (!file) {
      return;
    }

    if (!selectedSessionId) {
      setCandidateRosterError("Choisissez d'abord une session avant d'importer une liste candidats.");
      return;
    }

    setIsSavingCandidateRoster(true);
    setCandidateRosterError('');
    setCandidateRosterMessage('');

    try {
      const parsedEntries = await parseSessionCandidateImportFile(file);
      const result = await saveCheckInSessionCandidateRoster(
        selectedSessionId,
        parsedEntries.map((entry, index) => ({
          id: '',
          firstName: entry.firstName,
          lastName: entry.lastName,
          role: entry.role,
          site: entry.site,
          service: entry.service,
          sourceFileName: file.name,
          sortOrder: Number.isFinite(entry.sortOrder) ? entry.sortOrder : index,
        }))
      );

      if (!result.ok) {
        setCandidateRosterError(result.message);
        setSyncState(isOnline ? 'error' : 'offline');
        setSyncDetail(
          isOnline ? "La liste candidats n'a pas pu être enregistrée" : 'Connexion absente, import non synchronisé'
        );
        return;
      }

      setSessionCandidateRoster(result.records);
      setCandidateRosterMessage(result.message);
      setSyncState('saved');
      setSyncDetail('Liste candidats synchronisée');
    } catch (error) {
      setCandidateRosterError(
        error instanceof Error ? error.message : "Le fichier Excel n'a pas pu être importé."
      );
    } finally {
      setIsSavingCandidateRoster(false);
    }
  };

  const handleClearCandidateRoster = async () => {
    if (!selectedSessionId) {
      setCandidateRosterError("Choisissez d'abord une session avant de vider la liste candidats.");
      return;
    }

    setIsSavingCandidateRoster(true);
    setCandidateRosterError('');
    setCandidateRosterMessage('');
    const result = await saveCheckInSessionCandidateRoster(selectedSessionId, []);
    setIsSavingCandidateRoster(false);

    if (!result.ok) {
      setCandidateRosterError(result.message);
      setSyncState(isOnline ? 'error' : 'offline');
      setSyncDetail(
        isOnline ? "La liste candidats n'a pas pu être supprimée" : 'Connexion absente, suppression non synchronisée'
      );
      return;
    }

    setSessionCandidateRoster([]);
    setCandidateRosterMessage(result.message);
    setSyncState('saved');
    setSyncDetail('Liste candidats synchronisée');
  };

  const updateTrainerAttendanceEntry = (
    entryId: string,
    field: keyof TrainerAttendanceFormEntry,
    value: string
  ) => {
    setTrainerAttendances((current) =>
      current.map((entry) => (entry.id === entryId ? { ...entry, [field]: value } : entry))
    );
    setIsTrainerAttendanceValidated(false);
    setTrainerAttendanceError('');
    setTrainerAttendanceMessage('');
  };

  const addTrainerAttendanceEntry = () => {
    setTrainerAttendances((current) => [...current, createTrainerAttendanceEntry()]);
    setIsTrainerAttendanceValidated(false);
    setTrainerAttendanceError('');
    setTrainerAttendanceMessage('');
  };

  const removeTrainerAttendanceEntry = (entryId: string) => {
    setTrainerAttendances((current) =>
      current.length > 1 ? current.filter((entry) => entry.id !== entryId) : current
    );
    setIsTrainerAttendanceValidated(false);
    setTrainerAttendanceError('');
    setTrainerAttendanceMessage('');
  };

  const normalizeTrainerAttendanceEntries = () => {
    const normalizedEntries = trainerAttendances
      .map((entry, index) => ({
        id: entry.id,
        firstName: entry.firstName.trim(),
        lastName: entry.lastName.trim(),
        signatureDataUrl: entry.signatureDataUrl,
        sortOrder: index,
      }))
      .filter((entry) => entry.firstName || entry.lastName || entry.signatureDataUrl);

    const partiallyCompletedEntry = normalizedEntries.find(
      (entry) => !entry.firstName || !entry.lastName || !entry.signatureDataUrl
    );

    if (partiallyCompletedEntry) {
      return {
        ok: false as const,
        message: 'Chaque formateur ajouté doit avoir un nom, un prénom et une signature.',
      };
    }

    if (normalizedEntries.length === 0) {
      return {
        ok: false as const,
        message: 'Renseignez au moins un formateur avant de poursuivre.',
      };
    }

    return {
      ok: true as const,
      entries: normalizedEntries,
    };
  };

  const handleSaveTrainerAttendance = async () => {
    if (!selectedSessionId) {
      setTrainerAttendanceError('Choisissez une session avant de renseigner les formateurs.');
      return false;
    }

    const normalized = normalizeTrainerAttendanceEntries();
    if (!normalized.ok) {
      setTrainerAttendanceError(normalized.message);
      return false;
    }

    setIsSavingTrainerAttendance(true);
    setTrainerAttendanceError('');
    setTrainerAttendanceMessage('');
    const result = await saveCheckInTrainerAttendance(selectedSessionId, normalized.entries);
    setIsSavingTrainerAttendance(false);

    if (!result.ok) {
      setTrainerAttendanceError(result.message);
      setSyncState(isOnline ? 'error' : 'offline');
      setSyncDetail(isOnline ? "L'émargement n'a pas pu être envoyé" : 'Connexion absente, données conservées localement');
      return false;
    }

    setTrainerAttendances(
      result.records.length > 0
        ? result.records.map((record) => ({
            id: record.id,
            firstName: record.firstName,
            lastName: record.lastName,
            signatureDataUrl: record.signatureDataUrl,
          }))
        : [createTrainerAttendanceEntry()]
    );
    setIsTrainerAttendanceValidated(result.records.length > 0);
    setTrainerAttendanceMessage(result.message);
    setSyncState('saved');
    setSyncDetail("Émargement formateurs synchronisé");
    return true;
  };

  const handleContinueToBroadcast = () => {
    if (activeConsoleSession?.kind === 'assigned_trainer') {
      setTrainerAttendanceError('Votre émargement est enregistré. La diffusion reste réservée au compte formateur de session ou au back-office.');
      return;
    }
    if (!selectedSessionId) {
      setTrainerAttendanceError('Choisissez une session avant de poursuivre.');
      return;
    }

    if (!isTrainerAttendanceValidated) {
      setTrainerAttendanceError('Validez d’abord l’émargement des formateurs avant de passer à la diffusion.');
      return;
    }

    setActiveStep('broadcast');
  };

  const handlePublish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedSessionId) {
      setError('Choisissez une session avant de diffuser un support.');
      return;
    }

    const normalizedTitle = title.trim();
    if (!normalizedTitle) {
      setError('Renseignez un titre de support.');
      return;
    }

    if (sourceMode === 'file' && !selectedFile) {
      setError('Choisissez un fichier à diffuser.');
      return;
    }

    if (sourceMode === 'url' && !sourceUrl.trim()) {
      setError('Renseignez un lien à diffuser.');
      return;
    }

    if (audienceMode === 'participant' && audienceParticipantEmails.length === 0) {
      setError('Choisissez au moins un candidat à cibler avant de diffuser ce support.');
      return;
    }

    setIsPublishing(true);
    setError('');
    setMessage('');

    let uploadedSourceFile: UploadedCheckInLiveMediaAsset | undefined;

    if (sourceMode === 'file' && selectedFile) {
      const uploadResult = await uploadCheckInLiveMediaAsset(selectedFile.file);

      if (!uploadResult.ok) {
        setIsPublishing(false);
        setError(uploadResult.message);
        setSyncState(isOnline ? 'error' : 'offline');
        setSyncDetail(isOnline ? 'Le support n’a pas pu être préparé' : 'Connexion absente, brouillon conservé');
        return;
      }

      uploadedSourceFile = uploadResult.asset;
    }

    const result = await publishCheckInLiveMedia({
      sessionId: selectedSessionId,
      title: normalizedTitle,
      mediaType: sourceMode === 'file' ? selectedFile?.inferredMediaType ?? 'document' : urlMediaType,
      audience:
        audienceMode === 'discipline'
          ? { mode: 'discipline', discipline: audienceDiscipline }
          : audienceMode === 'participant'
            ? {
                mode: 'participant',
                participantEmail: audienceParticipantEmails[0]?.trim(),
                participantLabel: selectedAudienceParticipants[0]?.label,
                participantEmails: audienceParticipantEmails.map((item) => item.trim()).filter(Boolean),
                participantLabels: selectedAudienceParticipants.map((participant) => participant.label),
              }
            : { mode: 'all' },
      sourceUrl: sourceMode === 'url' ? sourceUrl.trim() : undefined,
      sourceFile: uploadedSourceFile,
    });

    setIsPublishing(false);

    if (!result.ok) {
      setError(result.message);
      setSyncState(isOnline ? 'error' : 'offline');
      setSyncDetail(isOnline ? 'La diffusion a échoué' : 'Connexion absente, brouillon conservé');
      return;
    }

    setCurrentMedia(result.media);
    setMessage(result.message);
    setSyncState('saved');
    setSyncDetail('Support diffusé et mémorisé');
    if (result.media) {
      const nextHistoryEntry: TrainerBroadcastHistoryEntry = {
        id: result.media.id,
        sessionId: result.media.sessionId,
        title: result.media.title,
        mediaType: result.media.mediaType,
        audience: result.media.audience,
        uploadedAssetId: result.media.uploadedAssetId,
        assetUrl: result.media.assetUrl,
        sourceUrl: result.media.sourceUrl,
        mimeType: result.media.mimeType,
        fileName: result.media.fileName,
        updatedAt: result.media.updatedAt,
      };

      setBroadcastHistory((current) =>
        [nextHistoryEntry, ...current.filter((entry) => entry.id !== nextHistoryEntry.id)].slice(0, 12)
      );
    }

    if (autoClearTimeoutRef.current) {
      window.clearTimeout(autoClearTimeoutRef.current);
      autoClearTimeoutRef.current = null;
    }
    if (autoClearAfterSeconds > 0) {
      autoClearTimeoutRef.current = window.setTimeout(() => {
        void clearCheckInLiveMedia(selectedSessionId).then((clearResult) => {
          if (clearResult.ok) {
            setCurrentMedia(null);
            setMessage(
              `Support retiré automatiquement après ${Math.round(autoClearAfterSeconds / 60)} minute(s).`
            );
            setSyncState('saved');
            setSyncDetail('Retrait automatique exécuté');
          }
        });
      }, autoClearAfterSeconds * 1000);
    }
  };

  const handleClear = async () => {
    if (!selectedSessionId) {
      return;
    }

    setIsClearing(true);
    setError('');
    setMessage('');
    const result = await clearCheckInLiveMedia(selectedSessionId);
    setIsClearing(false);

    if (!result.ok) {
      setError(result.message);
      setSyncState(isOnline ? 'error' : 'offline');
      setSyncDetail(isOnline ? 'Le retrait a échoué' : 'Connexion absente, état local conservé');
      return;
    }

    setCurrentMedia(null);
    setMessage(result.message);
    setSyncState('saved');
    setSyncDetail('Support retiré');
    if (autoClearTimeoutRef.current) {
      window.clearTimeout(autoClearTimeoutRef.current);
      autoClearTimeoutRef.current = null;
    }
  };

  const handleRepublishHistoryEntry = async (entry: TrainerBroadcastHistoryEntry) => {
    if (!selectedSessionId) {
      setError('Choisissez une session avant de réafficher un support.');
      return;
    }

    setError('');
    setMessage('');
    setIsPublishing(true);

    const result = await publishCheckInLiveMedia({
      sessionId: selectedSessionId,
      title: entry.title,
      mediaType: entry.mediaType,
      audience: entry.audience,
      sourceUrl: entry.uploadedAssetId ? undefined : entry.sourceUrl,
      sourceFile:
        entry.uploadedAssetId || entry.assetUrl
          ? {
              assetId: entry.uploadedAssetId ?? '',
              url: entry.assetUrl || entry.sourceUrl || '',
              fileName: entry.fileName || entry.title,
              mimeType: entry.mimeType,
            }
          : undefined,
    });

    setIsPublishing(false);

    if (!result.ok) {
      setError(result.message);
      setSyncState(isOnline ? 'error' : 'offline');
      setSyncDetail(isOnline ? 'Le réaffichage a échoué' : 'Connexion absente, historique conservé');
      return;
    }

    setCurrentMedia(result.media);
    setMessage(`Support « ${entry.title} » réaffiché sur les tablettes.`);
    setSyncState('saved');
    setSyncDetail('Support réaffiché depuis l’historique');
  };

  if (userSession?.accountRole === 'trainer' && !adminSession && !trainerSession && trainerChoice === 'choose') {
    const requestedSession = searchParams.get('session');
    const openDayJ = () => {
      if (assignedTrainerSessionOptions.some(({ session }) => session.id === requestedSession && session.date <= today && (session.endDate || session.date) >= today)) {
        setSessionScope('today');
        setSelectedSessionId(requestedSession ?? '');
      }
      setTrainerChoice('day_j');
    };
    return (
      <main className="checkin-shell site-page-enter mx-auto flex min-h-screen max-w-4xl items-center justify-center px-4 py-10">
        <section className="w-full rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-6 text-[var(--tx-1)] shadow-[0_16px_40px_rgba(15,23,42,0.12)] sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Tablette formateur</p>
          <h1 className="mt-3 text-3xl font-bold">Bonjour {userSession.fullName}</h1>
          <p className="mt-3 text-[var(--tx-3)]">Choisissez l’espace à ouvrir sur cette tablette.</p>
          <div className="mt-7 grid gap-4 md:grid-cols-2">
            <button type="button" onClick={openDayJ} disabled={!currentMissionResult?.missions} className="rounded-2xl border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] p-5 text-left hover:border-[var(--accent)]">
              <MonitorPlay className="h-6 w-6 text-[var(--accent)]" />
              <span className="mt-4 block text-lg font-bold">Parcours Jour J formateur</span>
              <span className="mt-2 block text-sm text-[var(--tx-3)]">{!currentMissionResult
                ? 'Chargement de vos affectations…'
                : !currentMissionResult.missions
                  ? 'Impossible de charger vos affectations. Rechargez la page pour réessayer.'
                  : hasAssignedSessionToday
                    ? 'Votre session du jour et votre émargement sont disponibles.'
                    : 'Aucune formation n’est prévue pour vous aujourd’hui.'}</span>
            </button>
            <Link to="/compte" className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5 hover:border-[var(--accent)]">
              <UsersRound className="h-6 w-6 text-[var(--accent)]" />
              <span className="mt-4 block text-lg font-bold">Mon compte formateur</span>
              <span className="mt-2 block text-sm text-[var(--tx-3)]">Consultez votre profil et vos interventions à venir.</span>
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (userSession?.accountRole === 'trainer' && trainerChoice === 'day_j' && !activeConsoleSession) {
    return (
      <main className="checkin-shell site-page-enter mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4 py-10">
        <section className="w-full rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-8 text-center text-[var(--tx-1)] shadow-[0_16px_40px_rgba(15,23,42,0.12)]">
          <MonitorPlay className="mx-auto h-8 w-8 text-[var(--accent)]" />
          <h1 className="mt-4 text-2xl font-bold">Pas de formation prévue ce jour</h1>
          <p className="mt-3 text-sm text-[var(--tx-3)]">Vous n’êtes affecté(e) à aucune session aujourd’hui. Votre compte formateur reste accessible.</p>
          <div className="mt-6 flex justify-center gap-3"><button type="button" onClick={() => setTrainerChoice('choose')} className="btn-secondary rounded-xl px-4 py-2">Retour</button><Link to="/compte" className="btn-primary rounded-xl px-4 py-2">Mon compte formateur</Link></div>
        </section>
      </main>
    );
  }

  if (!activeConsoleSession) {
    return (
      <main className="checkin-shell site-page-enter mx-auto flex min-h-screen max-w-6xl items-center justify-center px-4 py-10">
        <div className="fixed right-4 top-4 z-50 print:hidden">
          <ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" />
        </div>
        <section className="w-full max-w-lg rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-6 text-[var(--tx-1)] shadow-[0_16px_40px_rgba(15,23,42,0.12)] sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-4 py-2 text-sm font-semibold text-[var(--accent)]">
            <MonitorPlay className="h-4 w-4" />
            Parcours Jour J formateur
          </div>
          <h1 className="mt-5 text-3xl font-bold">Console de diffusion</h1>
          <p className="mt-3 text-sm leading-7 text-white/65">
            Connectez-vous avec le compte formateur générique pour afficher un support à l’ensemble des tablettes
            candidates pendant la session.
          </p>

          <form onSubmit={handleLogin} className="mt-8 space-y-5">
            <label className="block text-sm font-medium text-[var(--tx-1)]">
              Identifiant
              <input
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="mt-2 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)] focus:ring-2 focus:ring-[var(--accent-subtle)]"
                placeholder="Compte formateur"
                autoComplete="username"
              />
            </label>
            <label className="block text-sm font-medium text-[var(--tx-1)]">
              Mot de passe
              <div className="relative mt-2">
                <input
                  type={isPasswordVisible ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 pr-14 text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)] focus:ring-2 focus:ring-[var(--accent-subtle)]"
                  placeholder="Mot de passe"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onMouseDown={revealPassword}
                  onMouseUp={hidePassword}
                  onMouseLeave={hidePassword}
                  onTouchStart={revealPassword}
                  onTouchEnd={hidePassword}
                  onTouchCancel={hidePassword}
                  onBlur={hidePassword}
                  className="absolute inset-y-0 right-0 inline-flex items-center justify-center px-4 text-[var(--tx-3)] transition hover:text-[var(--tx-1)]"
                  aria-label={isPasswordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  title={isPasswordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {isPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {loginError ? (
              <p className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {loginError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-cyan-400 px-5 py-3.5 text-base font-bold text-[var(--tx-1)] hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-60"
            >
              {isLoggingIn ? 'Connexion...' : 'Ouvrir la console'}
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      </main>
    );
  }
  return (
    <main className="checkin-shell site-page-enter mx-auto min-h-screen max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="fixed right-4 top-4 z-50 print:hidden">
        <ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" />
      </div>
      <section className="overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] text-[var(--tx-1)] shadow-[0_16px_40px_rgba(15,23,42,0.12)]">
        <div className="checkin-hero-panel checkin-instructor-hero border-b border-white/8 px-5 py-5 sm:px-8 sm:py-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="hero-chip-text inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/10 px-4 py-2 text-sm font-semibold text-[var(--tx-2)]">
                <MonitorPlay className="h-4 w-4" />
                Parcours Jour J formateur
              </div>
              <h1 className="mt-4 text-3xl font-bold sm:text-4xl">Diffusion instantanée vers les tablettes</h1>
              <p className="hero-body-text mt-3 max-w-3xl text-sm leading-7 text-[var(--tx-2)] sm:text-base">
                Choisissez une session du jour, sélectionnez un support et affichez-le immédiatement sur les tablettes
                candidates. Chaque candidat peut fermer localement le support.
              </p>
              <div className="mt-4">
                <SyncStatusPill
                  state={isOnline ? syncState : 'offline'}
                  detail={isOnline ? syncDetail : 'Connexion absente, brouillon local actif'}
                />
              </div>
              <p className="hero-body-text mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/72">
                Connecté en mode {activeConsoleSession.kind === 'admin' ? 'back-office' : activeConsoleSession.kind === 'assigned_trainer' ? 'formateur affecté' : 'formateur'} ·{' '}
                {activeConsoleSession.displayName}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeConsoleSession.kind === 'admin' ? (
                <Link
                  to="/admin/presences"
                  className="btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
                >
                  Retour admin
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  if (activeConsoleSession.kind === 'admin') {
                    onAdminSessionChange(null);
                    return;
                  }

                  onTrainerSessionChange(null);
                }}
                className="checkin-instructor-signout inline-flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-500/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LogOut className="h-4 w-4" />
                {activeConsoleSession.kind === 'admin' ? 'Déconnexion admin' : 'Déconnexion formateur'}
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-8 xl:grid-cols-[1.05fr_0.95fr]">
          <section className="space-y-6 rounded-[1.7rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-5 sm:p-6">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">Session</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { value: 'today', label: 'Sessions du jour' },
                  { value: 'all', label: 'Toutes les sessions' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setSessionScope(option.value as 'today' | 'all');
                      setSelectedSessionId('');
                    }}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      sessionScope === option.value
                        ? 'bg-cyan-400 text-[var(--tx-1)]'
                        : 'border border-white/12 bg-white/6 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <select
                value={selectedSessionId}
                onChange={(event) => setSelectedSessionId(event.target.value)}
                className="dark-native-select mt-3 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition"
                style={{ colorScheme: 'dark' }}
              >
                <option value="">
                  {sessionScope === 'all' ? 'Choisissez une session' : 'Choisissez une session du jour'}
                </option>
                {sessionOptions.map(({ program, session }) => (
                  <option key={session.id} value={session.id}>
                    {formatSessionLabel(program, session)}
                  </option>
                ))}
              </select>
              {sessionOptions.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--tx-3)]">
                  {sessionScope === 'all'
                    ? 'Aucune session n’est disponible dans le catalogue pour le moment.'
                    : 'Aucune session du jour n’est disponible pour le moment.'}
                </p>
              ) : null}
            </div>

            <div className="rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-start gap-3">
                <div className="rounded-2xl bg-cyan-500/12 p-3 text-[var(--accent)]">
                  <UsersRound className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">
                    Liste candidats de session
                  </p>
                  <h2 className="mt-2 text-xl font-bold text-[var(--tx-1)]">Importer une base complémentaire</h2>
                  <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                    Ajoutez un fichier Excel `.xlsx` ou `.xls` pour compléter les inscrits avec des candidats présents
                    le Jour J. Le nouveau fichier remplace la liste importée précédente pour cette session.
                  </p>
                  <p className="mt-2 text-xs leading-6 text-[var(--tx-3)]">
                    Colonnes attendues : A Nom, B Prénom, C profession, D site, E service. Les colonnes peuvent être
                    vides ou partiellement remplies.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">
                    Liste importée
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{importedCandidateCount}</p>
                </div>
                <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">
                    Candidats visibles
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{mergedCandidateCount}</p>
                </div>
                <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">
                    Ciblage individuel
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                    {importedCandidatesWithoutEmailCount > 0
                      ? `${importedCandidatesWithoutEmailCount} candidat(s) importé(s) devront saisir leur e-mail pour être ciblables individuellement.`
                      : 'Les candidats avec e-mail connu pourront être ciblés individuellement.'}
                  </p>
                </div>
              </div>

              {importedRosterFileName ? (
                <div className="mt-4 rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3 text-sm text-[var(--tx-2)]">
                  Fichier actuellement appliqué :{' '}
                  <span className="font-semibold text-[var(--tx-1)]">{importedRosterFileName}</span>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-cyan-400 px-5 py-3 font-bold text-[var(--tx-1)] hover:bg-cyan-300">
                  <FileUp className="h-4 w-4" />
                  {isSavingCandidateRoster ? 'Import en cours...' : 'Importer ou remplacer un fichier Excel'}
                  <input
                    ref={candidateImportInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleCandidateRosterImport}
                    disabled={!selectedSessionId || isSavingCandidateRoster}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleClearCandidateRoster}
                  disabled={!selectedSessionId || isSavingCandidateRoster || importedCandidateCount === 0}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/6 px-5 py-3 font-semibold text-white/80 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                  Supprimer la liste importée
                </button>
              </div>

              {!selectedSessionId ? (
                <p className="mt-3 text-sm text-[var(--tx-3)]">
                  Choisissez une session pour rattacher la liste importée au bon Jour J.
                </p>
              ) : null}

              {candidateRosterError ? (
                <p className="mt-4 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {candidateRosterError}
                </p>
              ) : null}

              {candidateRosterMessage ? (
                <p className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                  {candidateRosterMessage}
                </p>
              ) : null}

              <div className="mt-4 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-[var(--tx-1)]">Aperçu de la liste fusionnée</p>
                  <p className="text-xs text-[var(--tx-3)]">
                    Inscriptions existantes + fichier importé, sans doublons visibles.
                  </p>
                </div>

                {selectedSessionCandidateOptions.length > 0 ? (
                  <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                    {selectedSessionCandidateOptions.map((candidate) => (
                      <div
                        key={candidate.optionId}
                        className="rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-[var(--tx-1)]">
                            {candidate.lastName.toUpperCase()} {candidate.firstName}
                          </p>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                              candidate.sourceKind === 'registration'
                                ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-100'
                                : 'border border-cyan-500/20 bg-cyan-500/10 text-cyan-100'
                            }`}
                          >
                            {candidate.sourceKind === 'registration' ? 'Inscription' : 'Excel session'}
                          </span>
                        </div>
                        <p className="mt-1 text-[var(--tx-2)]">
                          {[candidate.role, candidate.site, candidate.service].filter(Boolean).join(' · ') || 'Informations partielles'}
                        </p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {candidate.email ? candidate.email : "E-mail non renseigné dans la liste importée"}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-[var(--tx-3)]">
                    La liste de session apparaîtra ici dès qu’une inscription existe ou qu’un fichier Excel est importé.
                  </p>
                )}
              </div>
            </div>

            {activeStep === 'attendance' ? (
              <div className="space-y-6">
                <div className="rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">
                    Étape 1
                  </p>
                  <h2 className="mt-3 text-2xl font-bold text-[var(--tx-1)]">Émargement des formateurs</h2>
                  <p className="mt-3 text-sm leading-7 text-[var(--tx-2)]">
                    Avant la diffusion, renseignez les formateurs présents pour cette session. Leur émargement sera
                    ajouté automatiquement sous le tableau candidats dans la feuille d’émargement de session.
                  </p>
                  {selectedSessionOption ? (
                    <div className="mt-4 rounded-2xl border border-[var(--bd)] bg-white/5 px-4 py-3 text-sm text-[var(--tx-2)]">
                      Session sélectionnée :{' '}
                      <span className="font-semibold text-[var(--tx-1)]">
                        {formatSessionLabel(selectedSessionOption.program, selectedSessionOption.session)}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-4">
                  {trainerAttendances.map((entry, index) => (
                    <div key={entry.id} className="rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">
                          Formateur {index + 1}
                        </p>
                        {trainerAttendances.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeTrainerAttendanceEntry(entry.id)}
                            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-4 w-4" />
                            Retirer
                          </button>
                        ) : null}
                      </div>

                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <label className="block text-sm font-medium text-[var(--tx-1)]">
                          Nom
                          <input
                            type="text"
                            value={entry.lastName}
                            onChange={(event) => updateTrainerAttendanceEntry(entry.id, 'lastName', event.target.value)}
                            className="mt-2 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)] focus:ring-2 focus:ring-[var(--accent-subtle)]"
                            placeholder="Nom du formateur"
                          />
                        </label>
                        <label className="block text-sm font-medium text-[var(--tx-1)]">
                          Prénom
                          <input
                            type="text"
                            value={entry.firstName}
                            onChange={(event) => updateTrainerAttendanceEntry(entry.id, 'firstName', event.target.value)}
                            className="mt-2 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)] focus:ring-2 focus:ring-[var(--accent-subtle)]"
                            placeholder="Prénom du formateur"
                          />
                        </label>
                      </div>

                      <div className="mt-4">
                        <SignaturePad
                          value={entry.signatureDataUrl}
                          onChange={(value) => updateTrainerAttendanceEntry(entry.id, 'signatureDataUrl', value)}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {trainerAttendanceError ? (
                  <p className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {trainerAttendanceError}
                  </p>
                ) : null}

                {trainerAttendanceMessage ? (
                  <p className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                    {trainerAttendanceMessage}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={addTrainerAttendanceEntry}
                    className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/6 px-5 py-3 font-semibold text-white/80 hover:bg-white/10"
                  >
                    <Plus className="h-4 w-4" />
                    Ajouter un autre formateur
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleSaveTrainerAttendance();
                    }}
                    disabled={isSavingTrainerAttendance || !selectedSessionId}
                    className="inline-flex items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/12 px-5 py-3 font-semibold text-emerald-100 hover:bg-emerald-500/18 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    {isSavingTrainerAttendance ? 'Validation...' : 'Valider les formateurs'}
                  </button>
                  <button
                    type="button"
                    onClick={handleContinueToBroadcast}
                    disabled={isSavingTrainerAttendance || !selectedSessionId || !isTrainerAttendanceValidated}
                    className="inline-flex items-center gap-2 rounded-2xl bg-cyan-400 px-5 py-3 font-bold text-[var(--tx-1)] hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-60"
                  >
                    <ArrowRight className="h-4 w-4" />
                    Passer à la diffusion
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePublish} className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">
                      Étape 2
                    </p>
                    <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                      L’émargement formateurs est prêt pour cette session. Vous pouvez maintenant diffuser vos supports.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveStep('attendance')}
                    className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/6 px-4 py-2 text-sm font-semibold text-white/80 hover:bg-white/10"
                  >
                    Modifier l’émargement
                  </button>
                </div>

                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">Support à diffuser</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[
                      { value: 'file', label: 'Fichier local' },
                      { value: 'url', label: 'Lien / URL' },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setSourceMode(option.value as BroadcastSourceMode)}
                        className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                          sourceMode === option.value
                            ? 'bg-cyan-400 text-[var(--tx-1)]'
                            : 'border border-white/12 bg-white/6 text-white/70 hover:bg-white/10'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block text-sm font-medium text-[var(--tx-1)]">
                  Titre affiché
                  <input
                    type="text"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="mt-2 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)] focus:ring-2 focus:ring-[var(--accent-subtle)]"
                    placeholder="Ex. Algorithme ACR adulte"
                  />
                </label>

                <label className="block text-sm font-medium text-[var(--tx-1)]">
                  Retrait automatique
                  <select
                    value={String(autoClearAfterSeconds)}
                    onChange={(event) => setAutoClearAfterSeconds(Number(event.target.value) || 0)}
                    className="dark-native-select mt-2 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition"
                    style={{ colorScheme: 'dark' }}
                  >
                    <option value="0">Aucun retrait automatique</option>
                    <option value="120">Retirer après 2 minutes</option>
                    <option value="300">Retirer après 5 minutes</option>
                    <option value="600">Retirer après 10 minutes</option>
                  </select>
                </label>

                <div className="rounded-[1.3rem] border border-white/10 bg-[var(--bg-surface)] p-4">
                  <div className="flex items-start gap-3">
                    <div className="rounded-2xl bg-cyan-500/12 p-3 text-[var(--accent)]">
                      <UsersRound className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Audience de diffusion</p>
                      <p className="mt-1 text-sm leading-6 text-[var(--tx-2)]">
                        Choisissez si le support s’affiche sur toutes les tablettes, seulement un profil, ou un candidat précis.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {[
                      { value: 'all', label: 'Toutes les tablettes' },
                      { value: 'discipline', label: 'Par profil' },
                      { value: 'participant', label: 'Candidats ciblés' },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setAudienceMode(option.value as BroadcastAudienceMode)}
                        className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                          audienceMode === option.value
                            ? 'bg-cyan-400 text-[var(--tx-1)]'
                            : 'border border-white/12 bg-white/6 text-white/70 hover:bg-white/10'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  {audienceMode === 'discipline' ? (
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setAudienceDiscipline('medical')}
                        className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
                          audienceDiscipline === 'medical'
                            ? 'border-cyan-400/30 bg-cyan-500/12 text-cyan-100'
                            : 'border-white/12 bg-white/6 text-white/72 hover:bg-white/10'
                        }`}
                      >
                        Candidats médicaux
                      </button>
                      <button
                        type="button"
                        onClick={() => setAudienceDiscipline('paramedical')}
                        className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
                          audienceDiscipline === 'paramedical'
                            ? 'border-cyan-400/30 bg-cyan-500/12 text-cyan-100'
                            : 'border-white/12 bg-white/6 text-white/72 hover:bg-white/10'
                        }`}
                      >
                        Candidats paramédicaux
                      </button>
                    </div>
                  ) : null}

                  {audienceMode === 'participant' ? (
                    <div className="mt-4">
                      <p className="text-sm font-medium text-[var(--tx-1)]">Candidats ciblés</p>
                      {selectedSessionParticipantOptions.length > 0 ? (
                        <div className="mt-3 grid gap-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setAudienceParticipantEmails(
                                  selectedSessionParticipantOptions.map((participant) => participant.email)
                                )
                              }
                              className="rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-semibold text-white/80 transition hover:bg-white/10"
                            >
                              Tout sélectionner
                            </button>
                            <button
                              type="button"
                              onClick={() => setAudienceParticipantEmails([])}
                              className="rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-semibold text-white/80 transition hover:bg-white/10"
                            >
                              Tout retirer
                            </button>
                          </div>
                          <div className="grid gap-2 md:grid-cols-2">
                            {selectedSessionParticipantOptions.map((participant) => {
                              const isSelected = audienceParticipantEmails.some(
                                (email) => normalizeAudienceValue(email) === normalizeAudienceValue(participant.email)
                              );

                              return (
                                <label
                                  key={participant.optionId}
                                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-sm transition ${
                                    isSelected
                                      ? 'border-cyan-400/30 bg-cyan-500/12 text-cyan-50'
                                      : 'border-white/12 bg-white/6 text-white/78 hover:bg-white/10'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(event) =>
                                      setAudienceParticipantEmails((current) =>
                                        event.target.checked
                                          ? [...current, participant.email].filter(
                                              (email, index, array) =>
                                                array.findIndex(
                                                  (candidate) =>
                                                    normalizeAudienceValue(candidate) === normalizeAudienceValue(email)
                                                ) === index
                                            )
                                          : current.filter(
                                              (email) =>
                                                normalizeAudienceValue(email) !==
                                                normalizeAudienceValue(participant.email)
                                            )
                                      )
                                    }
                                    className="mt-1 h-4 w-4 rounded border-white/25 bg-[var(--bg-input)] text-cyan-400 focus:ring-cyan-400/35"
                                  />
                                  <span className="min-w-0 leading-6">{participant.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 rounded-2xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-[var(--tx-2)]">
                          Aucun candidat prérempli n’est disponible pour cette session.
                        </div>
                      )}
                      {selectedAudienceParticipants.length > 0 ? (
                        <p className="mt-3 text-xs text-[var(--tx-3)]">
                          {selectedAudienceParticipants.length} candidat(s) ciblé(s).
                        </p>
                      ) : null}
                      <p className="mt-2 text-xs text-[var(--tx-3)]">
                        Ce ciblage repose sur l’identité saisie dans l’émargement candidat. Il vise donc la tablette de chaque candidat concerné.
                      </p>
                    </div>
                  ) : null}
                </div>

                {sourceMode === 'file' ? (
                  <div className="rounded-[1.3rem] border border-dashed border-[var(--bd-hi)] bg-[var(--bg-raised)] p-4">
                    <label className="block text-sm font-medium text-[var(--tx-1)]">
                      Choisir un fichier
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.mp4,.webm,.mov,.m4v,.doc,.docx,.odt,.ppt,.pptx"
                        onChange={handleFileSelection}
                        className="mt-3 block w-full rounded-2xl border border-white/12 bg-white/5 px-4 py-3 text-sm text-white/75 file:mr-4 file:rounded-xl file:border-0 file:bg-cyan-400 file:px-4 file:py-2 file:font-semibold file:text-[var(--tx-1)] hover:file:bg-cyan-300"
                      />
                    </label>
                    {selectedFile ? (
                      <div className="mt-4 rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3 text-sm text-[var(--tx-2)]">
                        <div className="flex items-center gap-2 font-semibold text-[var(--tx-1)]">
                          <FileUp className="h-4 w-4 text-cyan-300" />
                          {selectedFile.fileName}
                        </div>
                        <p className="mt-1 text-white/55">Type détecté : {selectedFile.inferredMediaType}</p>
                      </div>
                    ) : null}
                    {!selectedFile ? (
                      <p className="mt-4 text-xs text-[var(--tx-3)]">
                        Le choix du fichier est mémorisé comme intention, mais un fichier local doit être reselectionné
                        après rechargement de la tablette.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-4 rounded-[1.3rem] border border-white/10 bg-[var(--bg-surface)] p-4">
                    <label className="block text-sm font-medium text-[var(--tx-1)]">
                      URL du support
                      <input
                        type="url"
                        value={sourceUrl}
                        onChange={(event) => setSourceUrl(event.target.value)}
                        className="mt-2 block w-full rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)] focus:ring-2 focus:ring-[var(--accent-subtle)]"
                        placeholder="https://..."
                      />
                    </label>

                    <label className="block text-sm font-medium text-[var(--tx-1)]">
                      Type d’affichage
                      <select
                        value={urlMediaType}
                        onChange={(event) => setUrlMediaType(event.target.value as CheckInLiveMedia['mediaType'])}
                        className="dark-native-select mt-2 block w-full rounded-2xl border border-white/12 px-4 py-3 text-white outline-none transition"
                        style={{ colorScheme: 'dark' }}
                      >
                        <option value="link">Lien</option>
                        <option value="pdf">PDF</option>
                        <option value="image">Image</option>
                        <option value="video">Vidéo</option>
                        <option value="document">Document</option>
                      </select>
                    </label>
                  </div>
                )}

                {error ? (
                  <p className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {error}
                  </p>
                ) : null}

                {message ? (
                  <p className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                    {message}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={isPublishing || !selectedSessionId || sessionOptions.length === 0}
                    className="inline-flex items-center gap-2 rounded-2xl bg-cyan-400 px-5 py-3 font-bold text-[var(--tx-1)] hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {isPublishing ? 'Diffusion...' : audienceMode === 'all' ? 'Afficher à tous' : 'Diffuser à l’audience choisie'}
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={isClearing || !selectedSessionId}
                    className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/6 px-5 py-3 font-semibold text-white/80 hover:bg-white/10 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4" />
                    {isClearing ? 'Retrait...' : 'Retirer de tous les écrans'}
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className="space-y-6">
            <div className="rounded-[1.7rem] border border-white/8 bg-white/4 p-5 sm:p-6">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">Diffusion active</p>
              {currentMedia ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-[1.25rem] border border-white/10 bg-[var(--bg-surface)] p-4">
                    <p className="text-lg font-bold text-white">{currentMedia.title}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-sm text-white/65">
                      <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-[var(--accent)]">
                        {currentMedia.mediaType}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1">
                        {formatAudienceLabel(currentMedia.audience)}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1">
                        Mise à jour {new Date(currentMedia.updatedAt).toLocaleTimeString('fr-FR')}
                      </span>
                    </div>
                    {(currentMedia.assetUrl || currentMedia.sourceUrl) && (
                      <a
                        href={currentMedia.assetUrl || currentMedia.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)] hover:text-[var(--tx-2)]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Ouvrir le support
                      </a>
                    )}
                  </div>

                  <div className="rounded-[1.25rem] border border-white/10 bg-[var(--bg-surface)] p-4 text-sm leading-7 text-white/65">
                    Les tablettes candidates reçoivent ce support immédiatement. Chaque participant peut le fermer
                    localement, sans interrompre la diffusion pour les autres.
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-[1.25rem] border border-white/10 bg-[var(--bg-surface)] p-4 text-sm leading-7 text-white/60">
                  Aucun support n’est actuellement affiché sur les tablettes candidates pour cette session.
                </div>
              )}
            </div>

            <div className="rounded-[1.7rem] border border-white/8 bg-white/4 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">
                    Historique récent
                  </p>
                  <p className="mt-2 text-sm leading-7 text-white/65">
                    Réaffichez rapidement un support déjà utilisé pendant la session, sans recharger tout le flux.
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1 text-xs font-semibold text-white/72">
                  {broadcastHistory.length} support(s)
                </span>
              </div>

              {broadcastHistory.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {broadcastHistory
                    .filter((entry) => !selectedSessionId || entry.sessionId === selectedSessionId)
                    .map((entry) => (
                      <div
                        key={`${entry.id}:${entry.updatedAt}`}
                        className="rounded-[1.15rem] border border-white/10 bg-[var(--bg-surface)] p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-white">{entry.title}</p>
                            <p className="mt-1 text-xs text-white/55">
                              {entry.mediaType} · {formatAudienceLabel(entry.audience)} · {new Date(entry.updatedAt).toLocaleString('fr-FR')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void handleRepublishHistoryEntry(entry);
                            }}
                            disabled={isPublishing || !selectedSessionId}
                            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/16 disabled:cursor-wait disabled:opacity-60"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Réafficher
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="mt-4 rounded-[1.25rem] border border-white/10 bg-[var(--bg-surface)] p-4 text-sm leading-7 text-white/60">
                  Aucun support n’a encore été mémorisé sur cette tablette pour l’instant.
                </div>
              )}
            </div>

            <div className="rounded-[1.7rem] border border-white/8 bg-white/4 p-5 sm:p-6">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/80">Formats conseillés</p>
              <div className="mt-4 space-y-3 text-sm leading-7 text-white/68">
                <p>
                  Les supports les plus fiables en diffusion plein écran sont les <span className="font-semibold text-white">PDF</span>,
                  les <span className="font-semibold text-white">images</span> et les <span className="font-semibold text-white">vidéos</span>.
                </p>
                <p>
                  Les documents Word restent possibles en V1, mais leur aperçu dépend davantage du navigateur. Si le rendu
                  n’est pas idéal, le candidat peut toujours utiliser <span className="font-semibold text-white">Ouvrir</span>.
                </p>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-3 py-1.5 text-white/72">
                  <Video className="h-4 w-4 text-cyan-300" />
                  Aucun transfert direct tablette à tablette : l’affichage est piloté par le serveur.
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
