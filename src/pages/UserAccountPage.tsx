import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Download, Eye, EyeOff, FileText, LockKeyhole, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import FloatingToast from '../components/FloatingToast';
import PrivacyNoticePanel from '../components/PrivacyNoticePanel';
import { buildDocumentTimelineEntries, formatDateLabel } from '../lib/adminInsights';
import type { DocumentTimelineEntry } from '../lib/adminInsights';
import { downloadUserDocument } from '../lib/documentDownloads';
import {
  countRequestedRegistrationParticipants,
  getActiveRegistrationParticipants,
  getRegistrationParticipantCancellationStatus,
  getRegistrationParticipantLabel,
} from '../lib/registrationParticipants';
import {
  PasswordResetRequestResult,
  PasswordResetResult,
  UserComplaintInput,
  UserComplaintResult,
  UserAccountInput,
  UserAccountUpdateInput,
  UserAccountUpdateResult,
  UserAuthResult,
} from '../lib/api';
import { isSoireesVariant } from '../lib/siteVariant';
import { getProfileLabel } from '../lib/storage';
import {
  AdminTemplates,
  CheckInRecord,
  DocumentDeliveryLog,
  RegistrationRecord,
  TrainingProgram,
  UserAccountDetails,
  UserSession,
  VisitorProfile,
  WORKFLOW_LABELS,
} from '../types';

interface UserAccountPageProps {
  userSession: UserSession | null;
  profile: VisitorProfile | null;
  programs: TrainingProgram[];
  templates: AdminTemplates;
  documentDeliveryLogs: DocumentDeliveryLog[];
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  onDocumentDeliveryLogUpdate: (
    input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string }
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onCreateAccount: (input: UserAccountInput) => UserAuthResult | Promise<UserAuthResult>;
  onLogin: (loginOrEmail: string, password: string) => UserAuthResult | Promise<UserAuthResult>;
  onLogout: () => void;
  onLoadAccount: () => Promise<UserAccountDetails | null>;
  onUpdateAccount: (input: UserAccountUpdateInput) => UserAccountUpdateResult | Promise<UserAccountUpdateResult>;
  onPasswordResetRequest: (email: string) => PasswordResetRequestResult | Promise<PasswordResetRequestResult>;
  onPasswordReset: (token: string, password: string) => PasswordResetResult | Promise<PasswordResetResult>;
  onComplaintSubmit: (input: UserComplaintInput) => UserComplaintResult | Promise<UserComplaintResult>;
  onCancellationRequest: (
    registrationId: string,
    reason: string,
    participantIndex?: number
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
}

type AccountMode = 'login' | 'create' | 'reset';
type FeedbackTone = 'success' | 'error';
type ToastState = { tone: FeedbackTone; title: string; message: string } | null;

interface AccountFormState {
  login: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  site: string;
  service: string;
  organization: 'ghef' | 'external';
  discipline: 'medical' | 'paramedical';
  isManager: boolean;
  isIntern: boolean;
  currentPassword: string;
  password: string;
  confirmPassword: string;
}

interface ComplaintFormState {
  relatedRegistrationId: string;
  category: string;
  subject: string;
  description: string;
  expectedResolution: string;
  consent: boolean;
}

interface UserCheckInSession {
  key: string;
  program: TrainingProgram | null;
  session: TrainingProgram['sessions'][number] | null;
  checkIns: CheckInRecord[];
  latestCheckIn: CheckInRecord;
}

interface UserDocumentSessionGroup {
  key: string;
  program: TrainingProgram;
  session: TrainingProgram['sessions'][number];
  entries: DocumentTimelineEntry[];
  hasRegistration: boolean;
  checkInCount: number;
}

function areProfilesEqual(left: VisitorProfile | null | undefined, right: VisitorProfile | null | undefined) {
  if (!left || !right) {
    return false;
  }

  return (
    left.organization === right.organization &&
    left.discipline === right.discipline &&
    left.isManager === right.isManager &&
    left.isIntern === right.isIntern
  );
}

function splitFullName(fullName: string) {
  const normalized = fullName.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { firstName: '', lastName: '' };
  }

  const [firstName, ...rest] = normalized.split(' ');
  return {
    firstName,
    lastName: rest.join(' '),
  };
}

function joinFullName(firstName: string, lastName: string) {
  return [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
}

function normalizeEmailValue(value: string | null | undefined) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

function buildSessionKey(programId: string, sessionId: string) {
  return `${programId}:${sessionId}`;
}

function resolveSafeReturnPath(rawValue: unknown) {
  if (typeof rawValue !== 'string') {
    return null;
  }

  const trimmed = rawValue.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/compte')) {
    return null;
  }

  return trimmed;
}

export default function UserAccountPage({
  userSession,
  profile,
  programs,
  templates,
  documentDeliveryLogs,
  registrations,
  checkIns,
  onDocumentDeliveryLogUpdate,
  onCreateAccount,
  onLogin,
  onLogout,
  onLoadAccount,
  onUpdateAccount,
  onPasswordResetRequest,
  onPasswordReset,
  onComplaintSubmit,
  onCancellationRequest,
}: UserAccountPageProps) {
  const isConferencesSite = isSoireesVariant();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<AccountMode>('login');
  const [feedback, setFeedback] = useState<{ tone: FeedbackTone; message: string } | null>(null);
  const [loginOrEmail, setLoginOrEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [createForm, setCreateForm] = useState({
    login: '',
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    site: '',
    service: '',
    password: '',
    confirmPassword: '',
  });
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [isLoadingAccount, setIsLoadingAccount] = useState(false);
  const [accountForm, setAccountForm] = useState<AccountFormState | null>(null);
  const [savedProfessionalProfile, setSavedProfessionalProfile] = useState<VisitorProfile | null>(null);
  const [accountRole, setAccountRole] = useState<'participant' | 'trainer'>('participant');
  const [complaintForm, setComplaintForm] = useState<ComplaintFormState>({
    relatedRegistrationId: '',
    category: 'organisation',
    subject: '',
    description: '',
    expectedResolution: '',
    consent: false,
  });
  const isGhefUser = profile?.organization === 'ghef';
  const returnToPath = useMemo(() => {
    const stateValue =
      location.state && typeof location.state === 'object' && 'returnTo' in location.state
        ? (location.state as { returnTo?: unknown }).returnTo
        : null;
    const fromState = resolveSafeReturnPath(stateValue);
    if (fromState) {
      return fromState;
    }

    const searchParams = new URLSearchParams(location.search);
    return resolveSafeReturnPath(searchParams.get('returnTo'));
  }, [location.search, location.state]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const requestedMode = searchParams.get('mode');
    const requestedToken = searchParams.get('token');

    if (requestedMode === 'reset') {
      setMode('reset');
    }

    if (requestedToken) {
      setResetToken(requestedToken);
    }
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeoutId = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [toast]);

  useEffect(() => {
    if (!userSession) {
      setAccountForm(null);
      setSavedProfessionalProfile(null);
      setAccountRole('participant');
      return;
    }

    let isMounted = true;
    setIsLoadingAccount(true);

    void onLoadAccount()
      .then((account) => {
        if (!isMounted) {
          return;
        }

        const professionalProfile = account?.professionalProfile ?? profile ?? null;
        const { firstName, lastName } = splitFullName(account?.fullName ?? userSession.fullName);
        const login = account?.login ?? userSession.login;
        const email = account?.email ?? userSession.email;
        setSavedProfessionalProfile(account?.professionalProfile ?? null);
        setAccountRole(account?.accountRole === 'trainer' ? 'trainer' : 'participant');
        setAccountForm({
          login,
          email,
          firstName,
          lastName,
          phone: account?.phone ?? '',
          site: account?.site ?? '',
          service: account?.service ?? '',
          organization: professionalProfile?.organization ?? 'external',
          discipline: professionalProfile?.discipline ?? 'paramedical',
          isManager: professionalProfile?.isManager ?? false,
          isIntern: professionalProfile?.isIntern ?? false,
          currentPassword: '',
          password: '',
          confirmPassword: '',
        });
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingAccount(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [onLoadAccount, profile, userSession]);

  const userRegistrations = useMemo(() => {
    if (!userSession) {
      return [];
    }

    const email = normalizeEmailValue(userSession.email);
    return registrations
      .filter(
        (registration) =>
          registration.requesterUserId === userSession.userId ||
          normalizeEmailValue(registration.requesterEmail) === email ||
          (registration.participants ?? []).some((participant) => normalizeEmailValue(participant.email) === email)
      )
      .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));
  }, [registrations, userSession]);

  const userRegistrationSessionKeys = useMemo(
    () => new Set(userRegistrations.map((registration) => buildSessionKey(registration.programId, registration.sessionId))),
    [userRegistrations]
  );

  const userCheckIns = useMemo(() => {
    if (!userSession) {
      return [];
    }

    const email = normalizeEmailValue(userSession.email);
    return checkIns
      .filter((record) => normalizeEmailValue(record.email) === email)
      .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt));
  }, [checkIns, userSession]);

  const userCheckInSessions = useMemo(() => {
    const groupedSessions = new Map<string, UserCheckInSession>();

    for (const record of userCheckIns) {
      const key = buildSessionKey(record.programId, record.sessionId);
      const current = groupedSessions.get(key);
      if (current) {
        current.checkIns.push(record);
        if (record.submittedAt > current.latestCheckIn.submittedAt) {
          current.latestCheckIn = record;
        }
        continue;
      }

      const program = programs.find((item) => item.id === record.programId) ?? null;
      const session = program?.sessions.find((item) => item.id === record.sessionId) ?? null;

      groupedSessions.set(key, {
        key,
        program,
        session,
        checkIns: [record],
        latestCheckIn: record,
      });
    }

    return Array.from(groupedSessions.values()).sort((left, right) => {
      const leftDate = left.session?.date ?? '';
      const rightDate = right.session?.date ?? '';
      return rightDate.localeCompare(leftDate) || right.latestCheckIn.submittedAt.localeCompare(left.latestCheckIn.submittedAt);
    });
  }, [programs, userCheckIns]);

  const checkInOnlySessions = useMemo(
    () => userCheckInSessions.filter((item) => !userRegistrationSessionKeys.has(item.key)),
    [userCheckInSessions, userRegistrationSessionKeys]
  );

  const userTimelineRegistrations = useMemo(() => {
    if (!userSession) {
      return [];
    }

    const fallbackProfile = savedProfessionalProfile ?? profile;
    const syntheticRegistrations = checkInOnlySessions.map(({ latestCheckIn }) => ({
      id: `check-in-session-${latestCheckIn.id}`,
      programId: latestCheckIn.programId,
      sessionId: latestCheckIn.sessionId,
      submittedAt: latestCheckIn.submittedAt,
      requesterUserId: userSession.userId,
      profile: {
        organization: fallbackProfile?.organization ?? 'external',
        discipline: fallbackProfile?.discipline ?? latestCheckIn.discipline,
        isManager: fallbackProfile?.isManager ?? false,
        isIntern: fallbackProfile?.isIntern ?? false,
      },
      requesterName: joinFullName(latestCheckIn.firstName, latestCheckIn.lastName) || latestCheckIn.email,
      requesterEmail: latestCheckIn.email,
      requesterPhone: '',
      requesterService: latestCheckIn.service,
      requesterSite: latestCheckIn.site,
      participants: [
        {
          firstName: latestCheckIn.firstName,
          lastName: latestCheckIn.lastName,
          email: latestCheckIn.email,
          role: latestCheckIn.role,
          site: latestCheckIn.site,
          service: latestCheckIn.service,
        },
      ],
      workflowStatus: 'confirmed',
    }) satisfies RegistrationRecord);

    return [...userRegistrations, ...syntheticRegistrations];
  }, [checkInOnlySessions, profile, savedProfessionalProfile, userRegistrations, userSession]);

  const userSessionKeySet = useMemo(
    () => new Set(userTimelineRegistrations.map((registration) => buildSessionKey(registration.programId, registration.sessionId))),
    [userTimelineRegistrations]
  );

  const userDocumentTimeline = useMemo(
    () =>
      buildDocumentTimelineEntries(programs, userTimelineRegistrations, templates, documentDeliveryLogs).filter(
        (entry) =>
          userSessionKeySet.has(entry.key) &&
          (entry.assignment.sendByEmail || entry.assignment.generatePdf || entry.assignment.displayOnTablet)
      ),
    [documentDeliveryLogs, programs, templates, userSessionKeySet, userTimelineRegistrations]
  );

  const userDocumentTimelineGroups = useMemo(() => {
    const checkInCountBySessionKey = new Map(userCheckInSessions.map((item) => [item.key, item.checkIns.length]));
    const groups = new Map<string, UserDocumentSessionGroup>();

    for (const entry of userDocumentTimeline) {
      const current = groups.get(entry.key);
      if (current) {
        current.entries.push(entry);
        continue;
      }

      groups.set(entry.key, {
        key: entry.key,
        program: entry.program,
        session: entry.session,
        entries: [entry],
        hasRegistration: userRegistrationSessionKeys.has(entry.key),
        checkInCount: checkInCountBySessionKey.get(entry.key) ?? 0,
      });
    }

    return Array.from(groups.values()).sort(
      (left, right) => right.session.date.localeCompare(left.session.date) || left.program.title.localeCompare(right.program.title, 'fr')
    );
  }, [userCheckInSessions, userDocumentTimeline, userRegistrationSessionKeys]);

  const profileMismatchMessage = useMemo(() => {
    if (!savedProfessionalProfile || !profile) {
      return null;
    }

    if (areProfilesEqual(savedProfessionalProfile, profile)) {
      return null;
    }

    return `Attention : le profil choisi sur le site (${getProfileLabel(profile)}) diffère du profil enregistré dans votre compte (${getProfileLabel(savedProfessionalProfile)}). L'inscription suivra le profil choisi sur le site tant qu'il n'est pas réinitialisé.`;
  }, [profile, savedProfessionalProfile]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const result = await onLogin(loginOrEmail, loginPassword);
      setFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.ok ? 'Connexion reussie.' : result.message,
      });
      if (result.ok) {
        setLoginPassword('');
        if (returnToPath) {
          navigate(returnToPath, { replace: true });
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createForm.password !== createForm.confirmPassword) {
      setFeedback({
        tone: 'error',
        message: 'Les deux mots de passe ne correspondent pas.',
      });
      setToast({
        tone: 'error',
        title: 'Action non validée',
        message: 'Les deux mots de passe ne correspondent pas.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const accountInput = isGhefUser
        ? {
            ...createForm,
            fullName: joinFullName(createForm.firstName, createForm.lastName),
          }
        : {
            ...createForm,
            fullName: joinFullName(createForm.firstName, createForm.lastName),
            site: createForm.site.trim(),
            service: createForm.service.trim(),
          };
      const result = await onCreateAccount(accountInput);
      setFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.ok ? result.message ?? 'Compte cree. Vous etes connecte.' : result.message,
      });
      if (result.ok) {
        setToast({
          tone: 'success',
          title: 'Action validée',
          message: result.message ?? 'Compte utilisateur créé avec succès.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const result = await onPasswordResetRequest(resetEmail);
      if (result.ok) {
        setResetToken(result.token ?? '');
        setFeedback({
          tone: 'success',
          message: result.token ? `${result.message} Code de demonstration : ${result.token}` : result.message,
        });
        return;
      }

      setFeedback({ tone: 'error', message: result.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const result = await onPasswordReset(resetToken, newPassword);
      setFeedback({ tone: result.ok ? 'success' : 'error', message: result.message });
      if (result.ok) {
        setMode('login');
        setNewPassword('');
        setResetToken('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAccountUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!userSession || !accountForm) {
      return;
    }

    if (accountForm.password !== accountForm.confirmPassword) {
      setFeedback({
        tone: 'error',
        message: 'Les deux mots de passe ne correspondent pas.',
      });
      setToast({
        tone: 'error',
        title: 'Action non validée',
        message: 'Les deux mots de passe ne correspondent pas.',
      });
      return;
    }

    if (accountForm.password && !accountForm.currentPassword) {
      setFeedback({
        tone: 'error',
        message: 'Merci de renseigner votre mot de passe actuel pour choisir un nouveau mot de passe.',
      });
      setToast({
        tone: 'error',
        title: 'Action non validée',
        message: 'Merci de renseigner votre mot de passe actuel pour choisir un nouveau mot de passe.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const professionalProfile: VisitorProfile = {
        organization: accountForm.organization,
        discipline: accountForm.discipline,
        isManager: accountForm.discipline === 'paramedical' ? accountForm.isManager : false,
        isIntern: accountForm.discipline === 'medical' ? accountForm.isIntern : false,
      };

      const result = await onUpdateAccount({
        login: accountForm.login,
        email: accountForm.email,
        fullName: joinFullName(accountForm.firstName, accountForm.lastName),
        phone: accountForm.phone,
        site: accountForm.site,
        service: accountForm.service,
        professionalProfile,
        currentPassword: accountForm.currentPassword || undefined,
        password: accountForm.password || undefined,
      });

      setFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.ok ? 'Profil utilisateur mis à jour.' : result.message,
      });

      if (result.ok) {
        const { firstName, lastName } = splitFullName(result.account.fullName);
        setAccountForm({
          login: result.account.login,
          email: result.account.email,
          firstName,
          lastName,
          phone: result.account.phone,
          site: result.account.site,
          service: result.account.service,
          organization: result.account.professionalProfile?.organization ?? professionalProfile.organization,
          discipline: result.account.professionalProfile?.discipline ?? professionalProfile.discipline,
          isManager: result.account.professionalProfile?.isManager ?? professionalProfile.isManager,
          isIntern: result.account.professionalProfile?.isIntern ?? professionalProfile.isIntern,
          currentPassword: '',
          password: '',
          confirmPassword: '',
        });
        setSavedProfessionalProfile(result.account.professionalProfile ?? null);
        setAccountRole(result.account.accountRole);
        setToast({
          tone: 'success',
          title: 'Action validée',
          message: 'Compte utilisateur mis à jour avec succès.',
        });
      } else {
        setToast({
          tone: 'error',
          title: 'Action non validée',
          message: result.message,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleComplaintSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!complaintForm.consent) {
      setFeedback({
        tone: 'error',
        message: 'Merci de confirmer l exactitude des informations avant l envoi.',
      });
      setToast({
        tone: 'error',
        title: 'Action non validée',
        message: 'Merci de confirmer l exactitude des informations avant l envoi.',
      });
      return;
    }

    const relatedRegistration = userRegistrations.find((registration) => registration.id === complaintForm.relatedRegistrationId);
    const relatedProgram = relatedRegistration
      ? programs.find((program) => program.id === relatedRegistration.programId) ?? null
      : null;
    const relatedSession = relatedRegistration && relatedProgram
      ? relatedProgram.sessions.find((session) => session.id === relatedRegistration.sessionId) ?? null
      : null;
    const relatedRegistrationLabel = relatedRegistration
      ? [
          relatedProgram?.title ?? 'Formation',
          relatedSession ? formatDateLabel(relatedSession.date) : null,
          relatedSession?.site ?? null,
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

    setIsSubmitting(true);
    try {
      const result = await onComplaintSubmit({
        relatedRegistrationId: complaintForm.relatedRegistrationId || undefined,
        relatedRegistrationLabel: relatedRegistrationLabel || undefined,
        category: complaintForm.category,
        subject: complaintForm.subject,
        description: complaintForm.description,
        expectedResolution: complaintForm.expectedResolution,
        consent: complaintForm.consent,
      });

      setFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.message,
      });
      setToast({
        tone: result.ok ? 'success' : 'error',
        title: result.ok ? 'Réclamation transmise' : 'Envoi impossible',
        message: result.message,
      });

      if (result.ok) {
        setComplaintForm({
          relatedRegistrationId: '',
          category: 'organisation',
          subject: '',
          description: '',
          expectedResolution: '',
          consent: false,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (userSession) {
    const trainerSessions = programs.flatMap((program) =>
      program.sessions
        .filter((session) => session.trainerIds?.includes(userSession.userId))
        .map((session) => ({ program, session }))
    ).sort((left, right) => left.session.date.localeCompare(right.session.date));
    const trainerCategoryCounts = trainerSessions.reduce<Record<string, number>>((counts, item) => {
      counts[item.program.category] = (counts[item.program.category] ?? 0) + 1;
      return counts;
    }, {});
    const isGhefAccount = accountForm?.organization === 'ghef';
    const profileSummary =
      accountForm === null
        ? 'Chargement du profil professionnel...'
        : getProfileLabel({
            organization: accountForm.organization,
            discipline: accountForm.discipline,
            isManager: accountForm.discipline === 'paramedical' ? accountForm.isManager : false,
            isIntern: accountForm.discipline === 'medical' ? accountForm.isIntern : false,
          });

    return (
      <main className="container mx-auto px-4 py-8">
        {toast && <FloatingToast message={toast.message} title={toast.title} tone={toast.tone} />}
        <section className="rounded-2xl bg-[var(--card-bg)] p-6 shadow-lg md:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">Mon compte</p>
              <h1 className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{userSession.fullName}</h1>
              <p className="mt-2 text-[var(--tx-3)]">{userSession.email}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] px-4 py-2 text-sm font-medium text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
            >
              <LogOut className="h-4 w-4" />
              Se deconnecter
            </button>
          </div>

          {accountRole === 'trainer' && (
            <section className="mt-6 rounded-xl border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] p-5">
              <div className="flex items-start gap-3">
                <CalendarDays className="mt-1 h-5 w-5 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Espace formateur</p>
                  <h2 className="mt-1 text-xl font-bold text-[var(--tx-1)]">Vos prochaines interventions</h2>
                </div>
              </div>
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {trainerSessions.filter((item) => item.session.date >= new Date().toISOString().slice(0, 10)).slice(0, 6).map(({ program, session }) => (
                  <article key={session.id} className="rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] p-4">
                    <p className="font-semibold text-[var(--tx-1)]">{program.title}</p>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">{formatDateLabel(session.date)} · {session.startTime} - {session.endTime}</p>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">{session.site}{session.room ? ` · ${session.room}` : ''}</p>
                  </article>
                ))}
                {trainerSessions.length === 0 && <p className="text-sm text-[var(--tx-3)]">Aucune session formateur n’est actuellement planifiée.</p>}
              </div>
              {Object.keys(trainerCategoryCounts).length > 0 && (
                <p className="mt-4 text-sm text-[var(--tx-2)]">
                  Répartition : {Object.entries(trainerCategoryCounts).map(([category, count]) => `${count} ${category}`).join(' · ')}
                </p>
              )}
            </section>
          )}

          <section className="mt-8 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
            <div className="mb-5 flex flex-wrap gap-2 xl:sticky xl:top-16 xl:z-20 xl:rounded-xl xl:border xl:border-[var(--bd)] xl:bg-[var(--bg-surface)] xl:p-3 xl:shadow-lg">
              <a href="#compte-profil" className="rounded-full bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)] hover:bg-[var(--badge-info-bg)]">
                Profil
              </a>
              <a href="#compte-securite" className="rounded-full bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)] hover:bg-[var(--badge-info-bg)]">
                Securite
              </a>
              <a href="#compte-inscriptions" className="rounded-full bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)] hover:bg-[var(--badge-info-bg)]">
                Inscriptions et participations
              </a>
              <a href="#compte-documents" className="rounded-full bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)] hover:bg-[var(--badge-info-bg)]">
                Documents et jalons
              </a>
              <a href="#compte-reclamation" className="rounded-full bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)] hover:bg-[var(--badge-info-bg)]">
                Réclamation
              </a>
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">Profil utilisateur</h2>
                <p className="mt-2 text-sm text-[var(--tx-3)]">
                  Modifiez ici votre profil professionnel, vos coordonnées et votre mot de passe.
                </p>
              </div>
              <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                {profileSummary}
              </span>
            </div>

            {profileMismatchMessage && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-[var(--badge-warn-tx)]">
                {profileMismatchMessage}
              </div>
            )}

            {feedback && (
              <div
                className={`mt-4 rounded-lg px-4 py-3 text-sm ${
                  feedback.tone === 'success'
                    ? 'border border-green-100 bg-[var(--badge-ok-bg)] text-green-800'
                    : 'border border-red-100 badge-err'
                }`}
              >
                {feedback.message}
              </div>
            )}

            {isLoadingAccount || !accountForm ? (
              <p className="mt-6 rounded-lg bg-[var(--card-bg)] px-4 py-5 text-sm text-[var(--tx-3)]">
                Chargement des informations du compte...
              </p>
            ) : (
              <form onSubmit={handleAccountUpdate} className="mt-6 grid gap-5">
                <div id="compte-profil" className="grid gap-4 scroll-mt-24 md:grid-cols-2">
                  <Field
                    label="Prénom"
                    name="account_first_name"
                    autoComplete="given-name"
                    value={accountForm.firstName}
                    onChange={(value) => setAccountForm((current) => (current ? { ...current, firstName: value } : current))}
                    required
                  />
                  <Field
                    label="Nom"
                    name="account_last_name"
                    autoComplete="family-name"
                    value={accountForm.lastName}
                    onChange={(value) => setAccountForm((current) => (current ? { ...current, lastName: value } : current))}
                    required
                  />
                  <Field
                    label="Identifiant de connexion"
                    name="account_login"
                    autoComplete="username"
                    value={accountForm.login}
                    onChange={(value) => setAccountForm((current) => (current ? { ...current, login: value } : current))}
                    required
                  />
                  <Field
                    label="E-mail"
                    name="account_email"
                    autoComplete="email"
                    type="email"
                    value={accountForm.email}
                    onChange={(value) => setAccountForm((current) => (current ? { ...current, email: value } : current))}
                    required
                  />
                  <Field
                    label="Téléphone"
                    name="account_phone"
                    autoComplete="tel"
                    value={accountForm.phone}
                    onChange={(value) => setAccountForm((current) => (current ? { ...current, phone: value } : current))}
                  />
                </div>

                <div className="rounded-xl bg-[var(--card-bg)] p-4 ring-1 ring-inset ring-gray-200">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Profil professionnel</p>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <SelectField
                      label="Appartenance"
                      value={accountForm.organization}
                      onChange={(value) =>
                        setAccountForm((current) =>
                          current
                            ? {
                                ...current,
                                organization: value as 'ghef' | 'external',
                              }
                            : current
                        )
                      }
                      options={[
                        { value: 'ghef', label: 'Personnel du GHEF' },
                        { value: 'external', label: 'Personnel hors GHEF' },
                      ]}
                    />
                    <SelectField
                      label="Discipline"
                      value={accountForm.discipline}
                      onChange={(value) =>
                        setAccountForm((current) =>
                          current
                            ? {
                                ...current,
                                discipline: value as 'medical' | 'paramedical',
                                isIntern: value === 'medical' ? current.isIntern : false,
                                isManager: value === 'paramedical' ? current.isManager : false,
                              }
                            : current
                        )
                      }
                      options={[
                        { value: 'medical', label: 'Personnel médical' },
                        { value: 'paramedical', label: 'Personnel paramédical' },
                      ]}
                    />
                    <Field
                      label={isGhefAccount ? 'Site GHEF' : 'Site / établissement'}
                      value={accountForm.site}
                      onChange={(value) => setAccountForm((current) => (current ? { ...current, site: value } : current))}
                      required={isGhefAccount}
                    />
                    <Field
                      label={isGhefAccount ? 'Service GHEF' : 'Service / structure'}
                      value={accountForm.service}
                      onChange={(value) => setAccountForm((current) => (current ? { ...current, service: value } : current))}
                      required={isGhefAccount}
                    />
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {accountForm.discipline === 'medical' && (
                      <ToggleField
                        label="Je suis interne"
                        checked={accountForm.isIntern}
                        onChange={(checked) =>
                          setAccountForm((current) => (current ? { ...current, isIntern: checked } : current))
                        }
                      />
                    )}
                    {accountForm.discipline === 'paramedical' && (
                      <ToggleField
                        label="Je suis cadre"
                        checked={accountForm.isManager}
                        onChange={(checked) =>
                          setAccountForm((current) => (current ? { ...current, isManager: checked } : current))
                        }
                      />
                    )}
                  </div>
                </div>

                <div id="compte-securite" className="scroll-mt-24 rounded-xl bg-[var(--card-bg)] p-4 ring-1 ring-inset ring-gray-200">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Sécurité</p>
                  <div className="mt-4 grid gap-4 md:grid-cols-3">
                    <Field
                      label="Mot de passe actuel"
                      name="current_password"
                      autoComplete="current-password"
                      type="password"
                      value={accountForm.currentPassword}
                      onChange={(value) =>
                        setAccountForm((current) => (current ? { ...current, currentPassword: value } : current))
                      }
                      hint="Obligatoire uniquement si vous modifiez votre mot de passe."
                    />
                    <Field
                      label="Nouveau mot de passe"
                      name="updated_password"
                      autoComplete="new-password"
                      type="password"
                      value={accountForm.password}
                      onChange={(value) => setAccountForm((current) => (current ? { ...current, password: value } : current))}
                      hint="Laissez vide si vous ne voulez pas le modifier."
                    />
                    <Field
                      label="Confirmer le nouveau mot de passe"
                      name="confirm_updated_password"
                      autoComplete="new-password"
                      type="password"
                      value={accountForm.confirmPassword}
                      onChange={(value) =>
                        setAccountForm((current) => (current ? { ...current, confirmPassword: value } : current))
                      }
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:bg-blue-400"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {isSubmitting ? 'Enregistrement...' : 'Mettre à jour mon profil'}
                  </button>
                </div>
              </form>
            )}
          </section>

          <div className="mt-8 rounded-xl border border-amber-100 bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-[var(--badge-warn-tx)]">
            {isConferencesSite
              ? 'Les annulations peuvent etre demandees au plus tard 15 jours avant la date de conference. Au-dela, le bouton de demande est bloque.'
              : 'Les annulations peuvent etre demandees au plus tard 15 jours avant la date de formation. Au-dela, le bouton de demande est bloque.'}
          </div>

          <div id="compte-inscriptions" className="mt-8 scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold text-[var(--tx-1)]">Mes inscriptions et participations</h2>
            {userRegistrations.length === 0 && checkInOnlySessions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-4 py-6 text-sm text-[var(--tx-3)]">
                Aucune inscription ni participation Jour J rattachee a ce compte pour le moment.
              </p>
            ) : (
              <>
                {userRegistrations.map((registration) => (
                  <RegistrationCard
                    key={registration.id}
                    registration={registration}
                    program={programs.find((program) => program.id === registration.programId) ?? null}
                    isConferencesSite={isConferencesSite}
                    onCancellationRequest={async (reason, participantIndex) => {
                      const result = await onCancellationRequest(registration.id, reason, participantIndex);
                      setFeedback({ tone: result.ok ? 'success' : 'error', message: result.message });
                      setToast({
                        tone: result.ok ? 'success' : 'error',
                        title: result.ok ? 'Action validée' : 'Action à corriger',
                        message: result.message,
                      });
                    }}
                  />
                ))}

                {checkInOnlySessions.length > 0 ? (
                  <>
                    <div className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4 text-sm text-[var(--tx-3)]">
                      Certaines participations ont ete retrouvees uniquement a partir de l e-mail saisi pendant le Jour J.
                    </div>
                    {checkInOnlySessions.map((participation) => (
                      <CheckInParticipationCard key={participation.key} participation={participation} />
                    ))}
                  </>
                ) : null}
              </>
            )}
          </div>

          <div id="compte-documents" className="mt-8 scroll-mt-24 space-y-4">
            <div className="flex items-center gap-3">
              <FileText className="h-6 w-6 text-[var(--accent)]" />
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">Documents et jalons</h2>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  Vue des documents prevus pour vos sessions : envoi mail, generation PDF et affichage Jour J.
                </p>
              </div>
            </div>

            {userDocumentTimeline.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-4 py-6 text-sm text-[var(--tx-3)]">
                Aucun document ou jalon n est encore rattache a vos inscriptions ou participations.
              </p>
            ) : (
              userDocumentTimelineGroups.map((group) => (
                <article key={group.key} className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-[var(--tx-1)]">{group.program.title}</h3>
                      <p className="mt-1 flex items-center gap-2 text-sm text-[var(--tx-3)]">
                        <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
                        {formatDateLabel(group.session.date)} · {group.session.site}
                        {group.session.room ? ` · ${group.session.room}` : ''}
                      </p>
                      <p className="mt-2 text-sm text-[var(--tx-3)]">
                        {group.hasRegistration
                          ? 'Documents rattaches a votre inscription pour cette session.'
                          : `Session retrouvee via votre e-mail saisi au Jour J${group.checkInCount > 1 ? ` (${group.checkInCount} participations)` : ''}.`}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        group.hasRegistration
                          ? 'bg-[var(--badge-info-bg)] text-[var(--badge-info-tx)]'
                          : 'bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
                      }`}
                    >
                      {group.hasRegistration ? 'Inscription' : 'Participation Jour J'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3">
                    {group.entries.map((entry) => (
                      <div key={entry.id} className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                          <div>
                            <p className="font-semibold text-[var(--tx-1)]">{entry.document.title}</p>
                            <p className="mt-1 text-sm text-[var(--tx-3)]">{entry.timingLabel}</p>
                          </div>
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${entry.statusClassName}`}>
                            {entry.statusLabel}
                          </span>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2 text-xs">
                          {Object.values(entry.channelStatuses)
                            .filter(Boolean)
                            .map((channelStatus) => (
                              <span
                                key={`${entry.id}-${channelStatus.channel}`}
                                className={`rounded-full px-3 py-1 font-semibold ${channelStatus.toneClassName}`}
                              >
                                {channelStatus.label} : {channelStatus.status}
                              </span>
                            ))}
                        </div>

                        <p className="mt-3 text-sm text-[var(--tx-3)]">Date cible : {entry.targetDateLabel}</p>

                        <div className="mt-4 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const result = downloadUserDocument(entry.document, entry.program, entry.session);
                              const logResult = await onDocumentDeliveryLogUpdate({
                                programId: entry.program.id,
                                sessionId: entry.session.id,
                                documentId: entry.document.id,
                                stage: entry.assignment.stage,
                                timing: entry.timing,
                                channel: result.channel,
                                status: result.channel === 'tablet' ? 'opened' : 'downloaded',
                                actorRole: 'user',
                                recipientCount: 1,
                              });
                              setToast(
                                logResult.ok
                                  ? {
                                      tone: 'success',
                                      title: 'Document disponible',
                                      message: result.message,
                                    }
                                  : {
                                      tone: 'error',
                                      title: 'Action à corriger',
                                      message: logResult.message,
                                    }
                              );
                            }}
                            className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                          >
                            <Download className="h-4 w-4" />
                            Télécharger / ouvrir
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              ))
            )}
          </div>

          <div id="compte-reclamation" className="mt-8 scroll-mt-24 space-y-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-[var(--accent)]" />
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">Formulaire de réclamation</h2>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  Ce formulaire permet de signaler une difficulté ou une insatisfaction. Il est transmis immédiatement à
                  SIMGHEF à l adresse simghef@ghef.fr.
                </p>
              </div>
            </div>

            <form onSubmit={handleComplaintSubmit} className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <div className="grid gap-4 md:grid-cols-2">
                <SelectField
                  label="Formation ou inscription concernée"
                  value={complaintForm.relatedRegistrationId}
                  onChange={(value) =>
                    setComplaintForm((current) => ({
                      ...current,
                      relatedRegistrationId: value,
                    }))
                  }
                  options={[
                    {
                      value: '',
                      label: isConferencesSite
                        ? 'Aucune conférence précise / réclamation générale'
                        : 'Aucune formation précise / réclamation générale',
                    },
                    ...userRegistrations.map((registration) => {
                      const program = programs.find((item) => item.id === registration.programId);
                      const session = program?.sessions.find((item) => item.id === registration.sessionId);

                      return {
                        value: registration.id,
                        label: [
                          program?.title ?? 'Formation',
                          session ? formatDateLabel(session.date) : null,
                          session?.site ?? null,
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      };
                    }),
                  ]}
                />
                <SelectField
                  label="Catégorie"
                  value={complaintForm.category}
                  onChange={(value) =>
                    setComplaintForm((current) => ({
                      ...current,
                      category: value,
                    }))
                  }
                  options={[
                    { value: 'organisation', label: 'Organisation' },
                    { value: 'contenu_pedagogique', label: 'Contenu pédagogique' },
                    { value: 'documents', label: 'Documents et informations' },
                    { value: 'accessibilite', label: 'Accessibilité / accueil' },
                    { value: 'incident', label: 'Incident rencontré' },
                    { value: 'autre', label: 'Autre sujet' },
                  ]}
                />
                <Field
                  label="Objet de la réclamation"
                  value={complaintForm.subject}
                  onChange={(value) =>
                    setComplaintForm((current) => ({
                      ...current,
                      subject: value,
                    }))
                  }
                  required
                />
              </div>

              <div className="mt-4 grid gap-4">
                <TextareaAccountField
                  label="Description des faits"
                  value={complaintForm.description}
                  onChange={(value) =>
                    setComplaintForm((current) => ({
                      ...current,
                      description: value,
                    }))
                  }
                  rows={6}
                  required
                />
                <TextareaAccountField
                  label="Attente ou demande formulée"
                  value={complaintForm.expectedResolution}
                  onChange={(value) =>
                    setComplaintForm((current) => ({
                      ...current,
                      expectedResolution: value,
                    }))
                  }
                  rows={4}
                />
              </div>

              <PrivacyNoticePanel variant="complaint" templates={templates} className="mt-4" />

              <label className="mt-4 flex items-start gap-3 rounded-lg bg-[var(--card-bg)] px-4 py-3 text-sm text-[var(--tx-2)] ring-1 ring-inset ring-gray-200">
                <input
                  type="checkbox"
                  checked={complaintForm.consent}
                  onChange={(event) =>
                    setComplaintForm((current) => ({
                      ...current,
                      consent: event.target.checked,
                    }))
                  }
                  className="mt-1 rounded border-[var(--bd-hi)] text-[var(--accent)] focus:ring-blue-500"
                />
                <span>
                  Je confirme que les informations transmises sont exactes et j accepte qu elles soient traitées par
                  SIMGHEF dans le cadre du suivi de ma réclamation.
                </span>
              </label>

              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:bg-blue-400"
                >
                  <Mail className="h-4 w-4" />
                  {isSubmitting ? 'Envoi en cours...' : 'Envoyer la réclamation'}
                </button>
              </div>
            </form>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="container mx-auto px-4 py-8">
      {toast && <FloatingToast message={toast.message} title={toast.title} tone={toast.tone} />}
      <section className="mx-auto max-w-4xl rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)]/96 p-6 shadow-[0_28px_90px_rgba(2,8,23,0.45)] md:p-8">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">Espace utilisateur</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--tx-1)]">Connexion ou creation de compte</h1>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <ModeButton active={mode === 'login'} label="Se connecter" onClick={() => setMode('login')} dark />
          <ModeButton active={mode === 'create'} label="Creer un compte" onClick={() => setMode('create')} dark />
          <ModeButton active={mode === 'reset'} label="Mot de passe oublie" onClick={() => setMode('reset')} dark />
        </div>

        {feedback && (
          <div
            className={`mt-6 rounded-2xl px-4 py-3 text-sm ${
              feedback.tone === 'success'
                ? 'border border-green-200 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
                : 'border border-red-200 bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="mt-8 grid gap-4">
            <Field
              label="Identifiant ou e-mail"
              name="login_or_email"
              autoComplete="username"
              value={loginOrEmail}
              onChange={setLoginOrEmail}
              required
              dark
            />
            <Field
              label="Mot de passe"
              name="password"
              autoComplete="current-password"
              type="password"
              value={loginPassword}
              onChange={setLoginPassword}
              required
              dark
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:bg-[var(--accent)]/60"
            >
              <UserRound className="h-4 w-4" />
              {isSubmitting ? 'Connexion...' : 'Se connecter'}
            </button>
          </form>
        )}

        {mode === 'create' && (
          <form onSubmit={handleCreate} className="mt-8 grid gap-4 md:grid-cols-2">
            <Field
              label="Identifiant de connexion"
              hint="Cet identifiant sera affiché dans votre compte."
              name="login"
              autoComplete="username"
              value={createForm.login}
              onChange={(value) => setCreateForm((current) => ({ ...current, login: value }))}
              required
              dark
            />
            <Field
              label="E-mail"
              name="email"
              autoComplete="email"
              type="email"
              value={createForm.email}
              onChange={(value) => setCreateForm((current) => ({ ...current, email: value }))}
              required
              dark
            />
            <Field
              label="Prénom"
              name="first_name"
              autoComplete="given-name"
              value={createForm.firstName}
              onChange={(value) => setCreateForm((current) => ({ ...current, firstName: value }))}
              required
              dark
            />
            <Field
              label="Nom"
              name="last_name"
              autoComplete="family-name"
              value={createForm.lastName}
              onChange={(value) => setCreateForm((current) => ({ ...current, lastName: value }))}
              required
              dark
            />
            <Field
              label="Telephone"
              name="phone"
              autoComplete="tel"
              value={createForm.phone}
              onChange={(value) => setCreateForm((current) => ({ ...current, phone: value }))}
              dark
            />
            <Field
              label={isGhefUser ? 'Site GHEF' : 'Site / établissement'}
              hint={isGhefUser ? 'Requis pour le personnel GHEF.' : 'Optionnel pour les personnes hors GHEF.'}
              value={createForm.site}
              onChange={(value) => setCreateForm((current) => ({ ...current, site: value }))}
              required={isGhefUser}
              dark
            />
            <Field
              label={isGhefUser ? 'Service GHEF' : 'Service / structure'}
              hint={isGhefUser ? 'Requis pour le personnel GHEF.' : 'Optionnel pour les personnes hors GHEF.'}
              value={createForm.service}
              onChange={(value) => setCreateForm((current) => ({ ...current, service: value }))}
              required={isGhefUser}
              dark
            />
            {!profile && (
              <div className="rounded-2xl border border-cyan-500/20 bg-[var(--accent)]/10 px-4 py-3 text-sm text-cyan-50/92 md:col-span-2">
                Si vous choisissez votre profil avant de créer le compte, les champs GHEF / hors GHEF seront adaptés
                automatiquement.
              </div>
            )}
            <Field
              label="Mot de passe"
              name="new_password"
              autoComplete="new-password"
              type="password"
              value={createForm.password}
              onChange={(value) => setCreateForm((current) => ({ ...current, password: value }))}
              required
              dark
            />
            <Field
              label="Confirmer le mot de passe"
              name="confirm_new_password"
              autoComplete="new-password"
              type="password"
              value={createForm.confirmPassword}
              onChange={(value) => setCreateForm((current) => ({ ...current, confirmPassword: value }))}
              required
              dark
            />
            <PrivacyNoticePanel variant="account_creation" templates={templates} className="md:col-span-2" />
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:bg-[var(--accent)]/60 md:col-span-2"
            >
              <ShieldCheck className="h-4 w-4" />
              {isSubmitting ? 'Creation...' : 'Creer mon compte'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <form onSubmit={handleResetRequest} className="rounded-[1.6rem] border border-[var(--bd)] bg-white/[0.04] p-5">
              <h2 className="font-semibold text-[var(--tx-1)]">Recevoir un lien de reinitialisation</h2>
              <p className="mt-2 text-sm text-white/62">
                Le serveur enregistre la demande et prépare désormais le message. Tant que le SMTP réel n est pas branché,
                le code de démonstration reste affiché ici.
              </p>
              <Field label="E-mail du compte" type="email" value={resetEmail} onChange={setResetEmail} required className="mt-4" dark />
              <button type="submit" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)]">
                <Mail className="h-4 w-4" />
                Generer le lien
              </button>
            </form>

            <form onSubmit={handleResetPassword} className="rounded-[1.6rem] border border-[var(--bd)] bg-white/[0.04] p-5">
              <h2 className="font-semibold text-[var(--tx-1)]">Nouveau mot de passe</h2>
              <Field label="Code recu par mail" value={resetToken} onChange={setResetToken} required className="mt-4" dark />
              <Field label="Nouveau mot de passe" type="password" value={newPassword} onChange={setNewPassword} required dark />
              <button type="submit" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)]">
                <LockKeyhole className="h-4 w-4" />
                Reinitialiser
              </button>
            </form>
            <PrivacyNoticePanel variant="password_reset" templates={templates} className="md:col-span-2" />
          </div>
        )}
      </section>
    </main>
  );
}

function RegistrationCard({
  registration,
  program,
  isConferencesSite,
  onCancellationRequest,
}: {
  registration: RegistrationRecord;
  program: TrainingProgram | null;
  isConferencesSite: boolean;
  onCancellationRequest: (reason: string, participantIndex: number) => Promise<void>;
}) {
  const session = program?.sessions.find((item) => item.id === registration.sessionId) ?? null;
  const cancellationWindow = session ? getCancellationWindow(session.date) : null;
  const requestedParticipantsCount = countRequestedRegistrationParticipants(registration);
  const activeParticipants = getActiveRegistrationParticipants(registration);
  const approvedParticipantsCount = Math.max(registration.participants.length - activeParticipants.length, 0);
  const registrationStatusLabel =
    requestedParticipantsCount > 0
      ? `${requestedParticipantsCount} annulation(s) en attente`
      : approvedParticipantsCount === registration.participants.length && registration.participants.length > 0
        ? 'Inscription annulée'
        : approvedParticipantsCount > 0
          ? `${approvedParticipantsCount} annulation(s) approuvée(s)`
          : 'Inscription active';
  const registrationStatusTone =
    requestedParticipantsCount > 0
      ? 'bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)]'
      : approvedParticipantsCount === registration.participants.length && registration.participants.length > 0
        ? 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
        : approvedParticipantsCount > 0
          ? 'bg-[var(--badge-info-bg)] text-[var(--badge-info-tx)]'
          : 'bg-[var(--bg-surface)] text-[var(--tx-2)]';

  return (
    <article className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[var(--tx-1)]">{program?.title ?? registration.programId}</h3>
          <p className="mt-1 flex items-center gap-2 text-sm text-[var(--tx-3)]">
            <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
            {session
              ? `${new Date(session.date).toLocaleDateString('fr-FR')} · ${session.site} · ${session.room}`
              : 'Session non retrouvee'}
          </p>
          <p className="mt-2 text-sm text-[var(--tx-3)]">
            {activeParticipants.length} participant(s) actif(s)
            {approvedParticipantsCount > 0 ? ` · ${approvedParticipantsCount} annulé(s)` : ''}
            {' · '}
            {WORKFLOW_LABELS[registration.workflowStatus]}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${registrationStatusTone}`}>
          {registrationStatusLabel}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {registration.participants.map((participant, participantIndex) => {
          const participantCancellationStatus = getRegistrationParticipantCancellationStatus(participant);
          const canRequestParticipantCancellation =
            Boolean(cancellationWindow?.allowed) &&
            participantCancellationStatus !== 'requested' &&
            participantCancellationStatus !== 'approved';
          const participantStatusLabel =
            participantCancellationStatus === 'requested'
              ? 'Demande envoyée'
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
          const participantLabel = getRegistrationParticipantLabel(participant);

          return (
            <div
              key={`${registration.id}-${participant.email}-${participant.lastName}-${participantIndex}`}
              className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--tx-2)]"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="font-semibold text-[var(--tx-1)]">{participantLabel}</p>
                  <p className="mt-1 text-[var(--tx-3)]">{participant.role || 'Fonction non renseignée'}</p>
                  <p className="mt-1 text-[var(--tx-3)]">
                    {participant.site || 'Site non renseigné'} · {participant.service || 'Service non renseigné'}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-2 md:items-end">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${participantStatusTone}`}>
                    {participantStatusLabel}
                  </span>
                  <button
                    type="button"
                    disabled={!canRequestParticipantCancellation}
                    onClick={async () => {
                      const reason = window.prompt(
                        `Motif de la demande d'annulation pour ${participantLabel} ?`,
                        participant.cancellationReason ?? ''
                      );
                      if (reason === null) {
                        return;
                      }
                      await onCancellationRequest(reason, participantIndex);
                    }}
                    className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
                      canRequestParticipantCancellation
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'cursor-not-allowed bg-[var(--bg-input)] text-[var(--tx-2)] ring-1 ring-inset ring-[var(--bd)] opacity-75'
                    }`}
                  >
                    {participantCancellationStatus === 'requested'
                      ? 'Demande envoyée'
                      : participantCancellationStatus === 'approved'
                        ? 'Annulation validée'
                        : participantCancellationStatus === 'refused'
                          ? "Redemander l'annulation"
                          : "Demander l'annulation"}
                  </button>
                </div>
              </div>
              {participant.cancellationReason && participantCancellationStatus === 'requested' ? (
                <p className="mt-3 text-xs text-[var(--tx-3)]">
                  Motif transmis : {participant.cancellationReason}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <p className={`text-sm ${cancellationWindow?.allowed ? 'text-[var(--tx-3)]' : 'text-[var(--badge-warn-tx)]'}`}>
          {cancellationWindow?.message ??
            (isConferencesSite
              ? 'Date de conference non disponible pour calculer le delai d annulation.'
              : 'Date de formation non disponible pour calculer le delai d annulation.')}
        </p>
        {requestedParticipantsCount > 0 ? (
          <p className="text-xs text-[var(--tx-3)]">
            Le secrétariat ou l’administrateur doit maintenant valider ou refuser la demande pour chaque participant concerné.
          </p>
        ) : null}
      </div>
    </article>
  );
}

function CheckInParticipationCard({ participation }: { participation: UserCheckInSession }) {
  const leadRecord = participation.latestCheckIn;
  const participantLabel = joinFullName(leadRecord.firstName, leadRecord.lastName) || leadRecord.email || 'Participant';

  return (
    <article className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[var(--tx-1)]">
            {participation.program?.title ?? leadRecord.programId}
          </h3>
          <p className="mt-1 flex items-center gap-2 text-sm text-[var(--tx-3)]">
            <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
            {participation.session
              ? `${formatDateLabel(participation.session.date)} · ${participation.session.site}${participation.session.room ? ` · ${participation.session.room}` : ''}`
              : 'Session retrouvee via le Jour J'}
          </p>
          <p className="mt-2 text-sm text-[var(--tx-3)]">
            Participation enregistree sans inscription initiale. Cette session est rattachee a votre compte grace a l e-mail
            saisi lors de l emargement.
          </p>
        </div>
        <span className="rounded-full bg-[var(--badge-ok-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-ok-tx)]">
          Participation Jour J
        </span>
      </div>

      <div className="mt-4 rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--tx-2)]">
        <p className="font-semibold text-[var(--tx-1)]">{participantLabel}</p>
        <p className="mt-1 text-[var(--tx-3)]">{leadRecord.role || 'Fonction non renseignée'}</p>
        <p className="mt-1 text-[var(--tx-3)]">
          {leadRecord.site || 'Site non renseigné'} · {leadRecord.service || 'Service non renseigné'}
        </p>
        <p className="mt-2 text-xs text-[var(--tx-3)]">
          Présence enregistrée le {new Date(leadRecord.submittedAt).toLocaleDateString('fr-FR')}
          {participation.checkIns.length > 1 ? ` · ${participation.checkIns.length} saisies retrouvées` : ''}
        </p>
      </div>
    </article>
  );
}

function getCancellationWindow(sessionDate: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const formationDate = new Date(`${sessionDate}T00:00:00`);
  const daysBeforeTraining = Math.ceil((formationDate.getTime() - today.getTime()) / 86_400_000);
  const allowed = daysBeforeTraining >= 15;

  return {
    allowed,
    message: allowed
      ? `Annulation possible : il reste ${daysBeforeTraining} jour(s) avant ${
          isSoireesVariant() ? 'la conference' : 'la formation'
        }.`
      : `Annulation non disponible : le delai maximum est de 15 jours avant ${
          isSoireesVariant() ? 'la conference' : 'la formation'
        }.`,
  };
}

function ModeButton({
  active,
  label,
  onClick,
  dark = false,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  dark?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm font-semibold ${
        dark
          ? active
            ? 'bg-[var(--accent)] text-[var(--accent-text)] shadow-[0_18px_40px_rgba(34,211,238,0.18)]'
            : 'border border-[var(--bd-hi)] bg-white/[0.08] text-[var(--tx-1)] hover:bg-white/[0.12] hover:text-[var(--tx-1)]'
          : active
            ? 'bg-[var(--accent)] text-[var(--accent-text)]'
            : 'bg-[var(--bg-raised)] text-[var(--tx-2)] hover:bg-gray-200'
      }`}
    >
      {label}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  hint = '',
  className = '',
  name,
  autoComplete,
  dark = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  hint?: string;
  className?: string;
  name?: string;
  autoComplete?: string;
  dark?: boolean;
}) {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const effectiveType = type === 'password' ? (isPasswordVisible ? 'text' : 'password') : type;
  const revealPassword = () => setIsPasswordVisible(true);
  const hidePassword = () => setIsPasswordVisible(false);

  return (
    <label className={`block text-sm font-medium ${dark ? 'text-white/72' : 'text-[var(--tx-2)]'} ${className}`}>
      {label}
      {hint && <span className={`ml-2 text-xs font-normal ${dark ? 'text-white/42' : 'text-[var(--tx-3)]'}`}>{hint}</span>}
      <div className="relative mt-1">
        <input
          name={name}
          type={effectiveType}
          value={value}
          required={required}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
          className={
            `${dark ? 'rounded-xl px-3.5 py-2.5' : 'mt-1'} input ${type === 'password' ? 'pr-12' : ''}`
          }
          style={dark ? { WebkitTextFillColor: 'var(--tx-1)', caretColor: 'var(--tx-1)' } : undefined}
        />
        {type === 'password' ? (
          <button
            type="button"
            onMouseDown={revealPassword}
            onMouseUp={hidePassword}
            onMouseLeave={hidePassword}
            onTouchStart={revealPassword}
            onTouchEnd={hidePassword}
            onTouchCancel={hidePassword}
            onBlur={hidePassword}
            className="absolute inset-y-0 right-0 inline-flex items-center justify-center px-3 text-[var(--tx-3)] transition hover:text-[var(--tx-1)]"
            aria-label={isPasswordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            title={isPasswordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            {isPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        ) : null}
      </div>
    </label>
  );
}

function TextareaAccountField({
  label,
  value,
  onChange,
  rows = 4,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-medium text-[var(--tx-2)]">
      {label}
      <textarea
        value={value}
        rows={rows}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="input mt-1 min-h-[7rem] resize-y"
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block text-sm font-medium text-[var(--tx-2)]">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="input dark-native-select mt-1"
      >
        {options.map((option) => (
          <option key={`${label}-${option.value}`} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] p-4 text-sm text-[var(--tx-2)]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 rounded border-[var(--bd-hi)] text-[var(--accent)]"
      />
      <span className="font-medium text-[var(--tx-1)]">{label}</span>
    </label>
  );
}
