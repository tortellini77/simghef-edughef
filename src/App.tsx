import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppRoutes from './components/AppRoutes';
import FloatingToast from './components/FloatingToast';
import Header from './components/Header';
import RouteMetadata from './components/RouteMetadata';
import SiteFooter from './components/SiteFooter';
import VisitorProfileGate from './components/VisitorProfileGate';
import { useAdminPageBridge } from './hooks/useAdminPageBridge';
import { defaultAdminTemplates, seedPrograms } from './data/formations';
import { applyVariantCatalogTemplates, applyVariantPrograms } from './lib/siteVariantCatalog';
import { getSiteVariantConfig, isEdughefPortalVariant } from './lib/siteVariant';
import { applyVariantAdminTemplates } from './lib/siteVariantTemplates';
import {
  fetchActivityLogs,
  authenticateServerTrainer,
  clearServerVisitorProfile,
  createServerCheckIn,
  fetchCheckInSessionStatuses,
  fetchSessionGeneratedDocuments,
  fetchServerAdminAccessProfiles,
  fetchServerAdminAccounts,
  fetchServerClientContext,
  confirmServerRegistration,
  authenticateServerUser,
  createServerUserAccount,
  createRegistration,
  decideServerRegistrationCancellation,
  deleteServerRegistration,
  fetchCheckIns,
  fetchServerCurrentUserAccount,
  fetchDocumentDeliveryLogs,
  fetchServerMailJobs,
  fetchServerAdminTemplates,
  fetchServerFollowUpCampaigns,
  fetchServerQualiopiEvidenceItems,
  fetchServerUserAccounts,
  fetchRegistrations,
  fetchTrainingPrograms,
  requestServerRegistrationCancellation,
  requestServerUserPasswordReset,
  resetServerUserPassword,
  logoutTrainerSession,
  logoutServerSession,
  saveServerVisitorProfile,
  submitServerUserComplaint,
  updateServerCurrentUserAccount,
} from './lib/api';
import type { UserAccountUpdateInput } from './lib/api';
import {
  clearLegacyClientAccessState,
} from './lib/storage';
import {
  ActivityLog,
  AdminAccessProfile,
  AdminAccountDetails,
  AdminSession,
  AdminTemplates,
  CheckInRecord,
  CheckInSessionStatus,
  DocumentDeliveryLog,
  FollowUpQuestionnaireCampaign,
  MailJobRecord,
  QualiopiEvidenceItem,
  RegistrationRecord,
  SessionGeneratedDocument,
  TrainingProgram,
  UserAccountDetails,
  UserSession,
  VisitorProfile,
  TrainerSession,
} from './types';

function ScrollToHash() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const element = document.getElementById(location.hash.replace('#', ''));
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.hash, location.pathname]);

  return null;
}

const EMPTY_ADMIN_TEMPLATES: AdminTemplates = defaultAdminTemplates;
const LOCAL_DEMO_PROGRAMS = import.meta.env.DEV ? seedPrograms : null;

const SYSTEM_BACKOFFICE_ACCOUNT_FALLBACKS: Array<
  Pick<AdminAccountDetails, 'username' | 'email' | 'label' | 'description' | 'aliases' | 'role' | 'profileId'>
> = [
  {
    username: 'admin',
    email: 'admin@simghef.local',
    label: 'Administrateur',
    description: 'Acces complet : fiches, documents, exports et reinitialisation.',
    aliases: ['administrateur'],
    role: 'admin',
    profileId: 'profile-admin-full',
  },
  {
    username: 'secretaire',
    email: 'secretaire@simghef.local',
    label: 'Secretaire',
    description: 'Suivi des sessions, inscriptions, emargements et exports.',
    aliases: ['secrétaire', 'secretariat', 'secrétariat'],
    role: 'secretary',
    profileId: 'profile-secretary-standard',
  },
];

function withSystemBackOfficeAccounts(
  accounts: AdminAccountDetails[],
  profiles: AdminAccessProfile[]
): AdminAccountDetails[] {
  const merged = [...accounts];
  const existingUsernames = new Set(accounts.map((account) => account.username));

  for (const fallback of SYSTEM_BACKOFFICE_ACCOUNT_FALLBACKS) {
    if (existingUsernames.has(fallback.username)) {
      continue;
    }

    const linkedProfile =
      profiles.find((profile) => profile.id === fallback.profileId) ??
      profiles.find((profile) => profile.role === fallback.role) ??
      null;

    merged.push({
      username: fallback.username,
      email: fallback.email,
      label: fallback.label,
      description: fallback.description,
      aliases: fallback.aliases,
      role: fallback.role,
      profileId: linkedProfile?.id ?? fallback.profileId,
      profileLabel:
        linkedProfile?.label ??
        (fallback.role === 'admin' ? 'Administrateur complet' : 'Secrétariat standard'),
      permissions: linkedProfile?.permissions ?? { sections: [], views: [] },
      createdAt: '',
      updatedAt: '',
    });
  }

  return merged.sort((left, right) => left.label.localeCompare(right.label, 'fr'));
}

function App() {
  const siteConfig = getSiteVariantConfig();
  const isPortalVariant = isEdughefPortalVariant();
  const location = useLocation();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<VisitorProfile | null>(null);
  const [profileAccessConfirmed, setProfileAccessConfirmed] = useState(false);
  const [isProfileGateOpen, setIsProfileGateOpen] = useState(false);
  const [authBootstrapPending, setAuthBootstrapPending] = useState(true);
  const [appToast, setAppToast] = useState<{ tone: 'success' | 'error'; message: string; title?: string } | null>(
    null
  );
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>([]);
  const [checkInSessionStatuses, setCheckInSessionStatuses] = useState<CheckInSessionStatus[]>([]);
  const [sessionGeneratedDocuments, setSessionGeneratedDocuments] = useState<SessionGeneratedDocument[]>([]);
  const [documentDeliveryLogs, setDocumentDeliveryLogs] = useState<DocumentDeliveryLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [mailJobs, setMailJobs] = useState<MailJobRecord[]>([]);
  const [followUpCampaigns, setFollowUpCampaigns] = useState<FollowUpQuestionnaireCampaign[]>([]);
  const [templates, setTemplates] = useState<AdminTemplates>(EMPTY_ADMIN_TEMPLATES);
  const [qualiopiEvidenceItems, setQualiopiEvidenceItems] = useState<QualiopiEvidenceItem[]>([]);
  const [adminSession, setAdminSessionState] = useState<AdminSession | null>(null);
  const [trainerSession, setTrainerSessionState] = useState<TrainerSession | null>(null);
  const [userAccounts, setUserAccounts] = useState<UserAccountDetails[]>([]);
  const [adminAccessProfiles, setAdminAccessProfiles] = useState<AdminAccessProfile[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountDetails[]>([]);
  const [userSession, setUserSessionState] = useState<UserSession | null>(null);
  const resolvedPrograms = useMemo(() => applyVariantPrograms(programs), [programs]);
  const resolvedProgramIds = useMemo(() => new Set(resolvedPrograms.map((program) => program.id)), [resolvedPrograms]);
  const resolvedRegistrations = useMemo(
    () => registrations.filter((registration) => resolvedProgramIds.has(registration.programId)),
    [registrations, resolvedProgramIds]
  );
  const resolvedCheckIns = useMemo(
    () => checkIns.filter((checkIn) => resolvedProgramIds.has(checkIn.programId)),
    [checkIns, resolvedProgramIds]
  );
  const resolvedCheckInSessionStatuses = useMemo(
    () => checkInSessionStatuses.filter((status) => resolvedProgramIds.has(status.programId)),
    [checkInSessionStatuses, resolvedProgramIds]
  );
  const resolvedSessionGeneratedDocuments = useMemo(
    () => sessionGeneratedDocuments.filter((document) => resolvedProgramIds.has(document.programId)),
    [resolvedProgramIds, sessionGeneratedDocuments]
  );
  const resolvedDocumentDeliveryLogs = useMemo(
    () => documentDeliveryLogs.filter((log) => resolvedProgramIds.has(log.programId)),
    [documentDeliveryLogs, resolvedProgramIds]
  );
  const resolvedFollowUpCampaigns = useMemo(
    () => followUpCampaigns.filter((campaign) => resolvedProgramIds.has(campaign.programId)),
    [followUpCampaigns, resolvedProgramIds]
  );
  const resolvedTemplates = useMemo(
    () => applyVariantCatalogTemplates(applyVariantAdminTemplates(templates)),
    [templates]
  );
  const isProfileGateBypassed =
    isPortalVariant ||
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/jour-j') ||
    location.pathname.startsWith('/jour-j-formateur') ||
    location.pathname.startsWith('/compte') ||
    location.pathname.startsWith('/formateur');
  const isCheckInRoute =
    location.pathname.startsWith('/jour-j') || location.pathname.startsWith('/jour-j-formateur');
  const showAccessBootstrapScreen =
    !isPortalVariant &&
    authBootstrapPending &&
    (location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/compte') ||
      location.pathname.startsWith('/formateur') ||
      location.pathname.startsWith('/jour-j-formateur'));
  const showSiteFooter =
    !isPortalVariant &&
    !showAccessBootstrapScreen &&
    !isCheckInRoute &&
    !location.pathname.startsWith('/admin') &&
    !location.pathname.startsWith('/formateur') &&
    !location.pathname.startsWith('/questionnaire-distance');

  useEffect(() => {
    if (!adminSession || !userSession) {
      return;
    }

    if (location.pathname.startsWith('/admin')) {
      setUserSessionState(null);
      return;
    }

    setAdminSessionState(null);
  }, [adminSession, location.pathname, userSession]);

  useEffect(() => {
    if (isPortalVariant) {
      setAuthBootstrapPending(false);
      return;
    }

    clearLegacyClientAccessState();

    const controller = new AbortController();
    let isMounted = true;

    void fetchServerClientContext(controller.signal)
      .then((context) => {
        if (!isMounted || !context) {
          return;
        }

        const shouldDefaultToSimpleVisitor =
          !context.userSession &&
          !context.adminSession &&
          !context.trainerSession;

        if (shouldDefaultToSimpleVisitor) {
          if (context.visitorProfile || context.visitorProfileConfirmed) {
            void clearServerVisitorProfile();
          }

          setProfile(null);
          setProfileAccessConfirmed(true);
          setAdminSessionState(null);
          setTrainerSessionState(null);
          setUserSessionState(null);
          return;
        }

        const nextProfile = context.visitorProfile ?? null;
        const nextConfirmed = context.visitorProfileConfirmed || Boolean(nextProfile);
        setProfile(nextProfile);
        setProfileAccessConfirmed(nextConfirmed);
        setAdminSessionState(context.adminSession);
        setTrainerSessionState(context.trainerSession);
        setUserSessionState(context.userSession);
      })
      .finally(() => {
        if (isMounted) {
          setAuthBootstrapPending(false);
        }
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [isPortalVariant]);

  useEffect(() => {
    document.documentElement.setAttribute('data-site-variant', siteConfig.variant);
    document.body.setAttribute('data-site-variant', siteConfig.variant);

    return () => {
      document.documentElement.removeAttribute('data-site-variant');
      document.body.removeAttribute('data-site-variant');
    };
  }, [siteConfig.variant]);

  const applyServerCatalogState = useCallback(
    (input: {
      apiPrograms: TrainingProgram[] | null;
      apiRegistrations: RegistrationRecord[] | null;
      apiCheckIns: CheckInRecord[] | null;
      apiCheckInSessionStatuses: CheckInSessionStatus[] | null;
      apiSessionGeneratedDocuments: SessionGeneratedDocument[] | null;
      apiDocumentDeliveryLogs: DocumentDeliveryLog[] | null;
      apiActivityLogs: ActivityLog[] | null;
      apiMailJobs: MailJobRecord[] | null;
      apiFollowUpCampaigns: FollowUpQuestionnaireCampaign[] | null;
      apiTemplates: AdminTemplates | null;
      apiQualiopiEvidence: { items: QualiopiEvidenceItem[]; hasStoredState: boolean } | null;
      apiUserAccounts: UserAccountDetails[] | null;
    }) => {
      if (input.apiPrograms) {
        setPrograms(input.apiPrograms);
      }

      if (input.apiRegistrations) {
        setRegistrations(input.apiRegistrations);
      }

      if (input.apiCheckIns) {
        setCheckIns(input.apiCheckIns);
      }

      if (input.apiCheckInSessionStatuses) {
        setCheckInSessionStatuses(input.apiCheckInSessionStatuses);
      }

      if (input.apiSessionGeneratedDocuments) {
        setSessionGeneratedDocuments(input.apiSessionGeneratedDocuments);
      }

      if (input.apiDocumentDeliveryLogs) {
        setDocumentDeliveryLogs(input.apiDocumentDeliveryLogs);
      }

      if (input.apiActivityLogs) {
        setActivityLogs(input.apiActivityLogs);
      }

      if (input.apiMailJobs) {
        setMailJobs(input.apiMailJobs);
      }

      if (input.apiFollowUpCampaigns) {
        setFollowUpCampaigns(input.apiFollowUpCampaigns);
      }

      if (input.apiTemplates) {
        setTemplates(input.apiTemplates);
      }

      if (input.apiQualiopiEvidence) {
        setQualiopiEvidenceItems(input.apiQualiopiEvidence.items);
      }

      if (input.apiUserAccounts) {
        setUserAccounts(input.apiUserAccounts);
      }
    },
    []
  );

  useEffect(() => {
    if (!adminSession) {
      setRegistrations([]); setActivityLogs([]); setMailJobs([]); setFollowUpCampaigns([]);
      setUserAccounts([]); setQualiopiEvidenceItems([]); setSessionGeneratedDocuments([]);
      setTemplates(EMPTY_ADMIN_TEMPLATES);
    }
    if (!adminSession && !trainerSession) {
      setCheckIns([]); setCheckInSessionStatuses([]); setDocumentDeliveryLogs([]);
    }
  }, [adminSession, trainerSession]);

  const refreshServerCatalog = useCallback(
    async (signal?: AbortSignal) => {
      setIsCatalogLoading(true);
      const isAdministrative = Boolean(adminSession);
      const canOperateAttendance = isAdministrative || Boolean(trainerSession);
      try {
      const [
        apiPrograms,
        apiRegistrations,
        apiCheckIns,
        apiCheckInSessionStatuses,
        apiSessionGeneratedDocuments,
        apiDocumentDeliveryLogs,
        apiActivityLogs,
        apiMailJobs,
        apiFollowUpCampaigns,
        apiTemplates,
        apiQualiopiEvidence,
        apiUserAccounts,
      ] = await Promise.all([
        fetchTrainingPrograms(signal).then((programs) => programs ?? LOCAL_DEMO_PROGRAMS),
        isAdministrative ? fetchRegistrations(signal) : Promise.resolve(null),
        canOperateAttendance ? fetchCheckIns(signal) : Promise.resolve(null),
        canOperateAttendance ? fetchCheckInSessionStatuses(signal) : Promise.resolve(null),
        isAdministrative ? fetchSessionGeneratedDocuments(signal) : Promise.resolve(null),
        canOperateAttendance ? fetchDocumentDeliveryLogs(signal) : Promise.resolve(null),
        isAdministrative ? fetchActivityLogs(signal) : Promise.resolve(null),
        isAdministrative ? fetchServerMailJobs(signal) : Promise.resolve(null),
        isAdministrative ? fetchServerFollowUpCampaigns(signal) : Promise.resolve(null),
        isAdministrative ? fetchServerAdminTemplates(signal) : Promise.resolve(null),
        isAdministrative ? fetchServerQualiopiEvidenceItems(signal) : Promise.resolve(null),
        isAdministrative ? fetchServerUserAccounts(signal) : Promise.resolve(null),
      ]);

        if (signal?.aborted) {
          return false;
        }

        applyServerCatalogState({
        apiPrograms,
        apiRegistrations,
        apiCheckIns,
        apiCheckInSessionStatuses,
        apiSessionGeneratedDocuments,
        apiDocumentDeliveryLogs,
        apiActivityLogs,
        apiMailJobs,
        apiFollowUpCampaigns,
        apiTemplates,
        apiQualiopiEvidence,
        apiUserAccounts,
        });
        return apiUserAccounts !== null;
      } finally {
        if (!signal?.aborted) {
          setIsCatalogLoading(false);
        }
      }
    },
    [applyServerCatalogState, adminSession, trainerSession]
  );

  useEffect(() => {
    if (isPortalVariant) {
      return;
    }

    const controller = new AbortController();
    void refreshServerCatalog(controller.signal);

    return () => controller.abort();
  }, [isPortalVariant, refreshServerCatalog]);

  useEffect(() => {
    if (isPortalVariant || location.pathname !== '/agenda' || programs.length > 0) {
      return;
    }

    let cancelled = false;
    let attempt = 0;
    let timeoutId: number | undefined;
    const retryCatalogLoad = () => {
      void refreshServerCatalog().finally(() => {
        attempt += 1;
        if (!cancelled && attempt < 3) {
          timeoutId = window.setTimeout(retryCatalogLoad, 1_200 * attempt);
        }
      });
    };

    timeoutId = window.setTimeout(retryCatalogLoad, 500);
    return () => {
      cancelled = true;
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, [isPortalVariant, location.pathname, programs.length, refreshServerCatalog]);

  useEffect(() => {
    if (isPortalVariant) {
      setAdminAccessProfiles([]);
      setAdminAccounts([]);
      return;
    }

    if (adminSession?.role !== 'admin') {
      setAdminAccessProfiles([]);
      setAdminAccounts([]);
      return;
    }

    const controller = new AbortController();

    Promise.all([
      fetchServerAdminAccessProfiles(controller.signal),
      fetchServerAdminAccounts(controller.signal),
    ]).then(([apiProfiles, apiAccounts]) => {
      if (controller.signal.aborted) {
        return;
      }

      const nextProfiles = apiProfiles ?? [];
      setAdminAccessProfiles(nextProfiles);
      setAdminAccounts(withSystemBackOfficeAccounts(apiAccounts ?? [], nextProfiles));
    });

    return () => controller.abort();
  }, [adminSession, isPortalVariant]);

  useEffect(() => {
    if (authBootstrapPending) {
      return;
    }

    if (isProfileGateBypassed) {
      setIsProfileGateOpen(false);
      return;
    }

    // Profile gate no longer opens automatically on mount — only on inscription request
    // setIsProfileGateOpen(!profileAccessConfirmed);
  }, [authBootstrapPending, isProfileGateBypassed, profileAccessConfirmed]);

  useEffect(() => {
    if (authBootstrapPending) {
      return;
    }

    if (isProfileGateBypassed) {
      return;
    }

    if (location.hash === '#choix-profil') {
      setIsProfileGateOpen(true);
      navigate(
        {
          pathname: location.pathname,
          search: location.search,
        },
        { replace: true }
      );
    }
  }, [authBootstrapPending, isProfileGateBypassed, location.hash, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!appToast) {
      return;
    }

    const timeoutId = window.setTimeout(() => setAppToast(null), 1600);
    return () => window.clearTimeout(timeoutId);
  }, [appToast]);

  const handleProfileGateConfirm = (nextProfile: VisitorProfile | null) => {
    void (async () => {
      const result = await saveServerVisitorProfile(nextProfile, true);

      if (!result.ok) {
        setAppToast({
          tone: 'error',
          title: 'Enregistrement impossible',
          message: result.message,
        });
        return;
      }

      setProfile(result.profile);
      setProfileAccessConfirmed(result.confirmed);
      setIsProfileGateOpen(false);
      setAppToast({
        tone: 'success',
        title: 'Action validée',
        message: nextProfile ? 'Profil visiteur enregistré avec succès.' : 'Accès visiteur enregistré avec succès.',
      });
    })();
  };

  const handleProfileReset = () => {
    void clearServerVisitorProfile();
    setProfile(null);
    setProfileAccessConfirmed(true);
    // setIsProfileGateOpen(!isProfileGateBypassed); // gate disabled on auto-open
  };

  const syncProfileFromAccount = (professionalProfile: VisitorProfile | null | undefined) => {
    if (professionalProfile === undefined) {
      return;
    }

    setProfile(professionalProfile ?? null);
    setProfileAccessConfirmed(true);
    void saveServerVisitorProfile(professionalProfile ?? null, true);
  };

  const handleRegistrationSubmit = async (record: RegistrationRecord) => {
    const result = await createRegistration(record, {
      role: 'user',
      label: userSession?.login || record.requesterName || record.requesterEmail,
    });

    if (!result.ok) {
      return result;
    }

    setRegistrations((current) => [result.registration, ...current.filter((item) => item.id !== result.registration.id)]);

    void refreshServerCatalog();

    return {
      ok: true as const,
      message:
        record.workflowStatus === 'pending_manager_approval'
          ? "Demande d'inscription enregistrée. Elle reste en attente de validation du cadre."
          : record.workflowStatus === 'pending_head_validation'
            ? "Demande d'inscription enregistrée. Elle reste en attente de validation médicale."
            : 'Inscription confirmée et enregistrée sur le serveur.',
    };
  };

  const handleRegistrationConfirm = async (registrationId: string, participantIndexes?: number[]) => {
    const result = await confirmServerRegistration(
      registrationId,
      {
        role: adminSession?.role === 'secretary' ? 'secretary' : 'admin',
        label: adminSession?.username || 'Back-office',
      },
      participantIndexes
    );

    if (!result.ok) {
      return result;
    }

    void refreshServerCatalog();

    return {
      ok: true as const,
      message: result.message,
    };
  };

  const handleRegistrationDelete = async (registrationId: string) => {
    const result = await deleteServerRegistration(registrationId, {
      role: adminSession?.role === 'secretary' ? 'secretary' : 'admin',
      label: adminSession?.username || 'Back-office',
    });

    if (!result.ok) {
      return result;
    }

    setRegistrations((current) => current.filter((registration) => registration.id !== registrationId));
    void refreshServerCatalog();

    return {
      ok: true as const,
      message: result.message,
    };
  };

  const handleRegistrationCancellationRequest = async (
    registrationId: string,
    reason: string,
    participantIndex?: number
  ) => {
    const result = await requestServerRegistrationCancellation(
      registrationId,
      reason,
      {
        role: 'user',
        label: userSession?.login || userSession?.fullName || 'Compte utilisateur',
      },
      participantIndex
    );

    if (!result.ok) {
      return result;
    }

    setRegistrations((current) =>
      current.map((registration) => (registration.id === result.registration.id ? result.registration : registration))
    );
    void refreshServerCatalog();

    return {
      ok: true as const,
      message: result.message,
    };
  };

  const handleRegistrationCancellationDecision = async (
    registrationId: string,
    participantIndex: number,
    decision: 'approved' | 'refused'
  ) => {
    const result = await decideServerRegistrationCancellation(
      registrationId,
      decision,
      {
        role: adminSession?.role === 'secretary' ? 'secretary' : 'admin',
        label: adminSession?.username || 'Back-office',
      },
      participantIndex
    );

    if (!result.ok) {
      return result;
    }

    setRegistrations((current) =>
      current.map((registration) => (registration.id === result.registration.id ? result.registration : registration))
    );
    void refreshServerCatalog();

    return {
      ok: true as const,
      message: result.message,
    };
  };

  const handleAdminSessionChange = (session: AdminSession | null) => {
    setAdminSessionState(session);
    if (session) {
      setUserSessionState(null);
      void refreshServerCatalog();
      return;
    }

    void logoutServerSession();
    setAdminAccessProfiles([]);
    setAdminAccounts([]);
  };

  const handleTrainerSessionChange = (session: TrainerSession | null) => {
    setTrainerSessionState(session);

    if (session) {
      return;
    }

    void logoutTrainerSession();
  };

  const handleUserSessionChange = (session: UserSession | null) => {
    setUserSessionState(session);
    if (session) {
      setAdminSessionState(null);
      return;
    }

    void logoutServerSession();
    void clearServerVisitorProfile();
    setProfile(null);
    setProfileAccessConfirmed(true);
  };

  const handleUserAccountCreate = async (input: {
    login: string;
    email: string;
    password: string;
    fullName: string;
    phone: string;
    site: string;
    service: string;
  }) => {
    const serverResult = await createServerUserAccount({
      ...input,
      professionalProfile: profile,
    });
    if (serverResult.ok) {
      handleUserSessionChange(serverResult.session);
      syncProfileFromAccount(serverResult.account?.professionalProfile ?? profile);
      void refreshServerCatalog();
    }

    return serverResult;
  };

  const handleUserAccountLogin = async (loginOrEmail: string, password: string) => {
    const serverResult = await authenticateServerUser(loginOrEmail, password);
    if (serverResult.ok) {
      handleUserSessionChange(serverResult.session);
      syncProfileFromAccount(serverResult.account?.professionalProfile);
    }

    return serverResult;
  };

  const handleLoadCurrentUserAccount = async () => fetchServerCurrentUserAccount();

  const handleUserAccountUpdate = async (input: UserAccountUpdateInput) => {
    const serverResult = await updateServerCurrentUserAccount(input);
    if (serverResult.ok) {
      handleUserSessionChange(serverResult.session);
      syncProfileFromAccount(serverResult.account.professionalProfile);
      void refreshServerCatalog();
    }

    return serverResult;
  };

  const handleTrainerLogin = async (login: string, password: string) => {
    const result = await authenticateServerTrainer(login, password);

    if (result.ok) {
      handleTrainerSessionChange(result.session);
      return { ok: true as const };
    }

    return {
      ok: false as const,
      message: result.message,
    };
  };

  const handleCheckIn = async (record: CheckInRecord) => {
    const result = await createServerCheckIn(record, {
      role: 'user',
      label: `${record.firstName} ${record.lastName}`.trim() || record.email,
    });

    if (!result.ok) {
      return result;
    }

    setCheckIns((current) => [result.checkIn, ...current.filter((item) => item.id !== result.checkIn.id)]);
    void refreshServerCatalog();

    return {
      ok: true as const,
      message: result.message,
    };
  };

  const handleReset = () => {
    void clearServerVisitorProfile();
    void logoutServerSession();
    setPrograms([]);
    setRegistrations([]);
    setCheckIns([]);
    setCheckInSessionStatuses([]);
    setDocumentDeliveryLogs([]);
    setActivityLogs([]);
    setTemplates(EMPTY_ADMIN_TEMPLATES);
    setQualiopiEvidenceItems([]);
    setUserAccounts([]);
    setAdminAccessProfiles([]);
    setAdminAccounts([]);
    setProfile(null);
    setProfileAccessConfirmed(true);
    // setIsProfileGateOpen(!isProfileGateBypassed); // gate disabled on auto-open
    setAdminSessionState(null);
    setTrainerSessionState(null);
    setUserSessionState(null);
    void refreshServerCatalog();
  };

  const { renderAdminPage, handleDocumentDeliveryLogUpdate } = useAdminPageBridge({
    adminSession,
    userSession,
    activityLogs,
    mailJobs,
    followUpCampaigns: resolvedFollowUpCampaigns,
    checkIns: resolvedCheckIns,
    checkInSessionStatuses: resolvedCheckInSessionStatuses,
    sessionGeneratedDocuments: resolvedSessionGeneratedDocuments,
    documentDeliveryLogs: resolvedDocumentDeliveryLogs,
    programs: resolvedPrograms,
    qualiopiEvidenceItems,
    registrations: resolvedRegistrations,
    templates,
    userAccounts,
    adminAccessProfiles,
    adminAccounts,
    setAdminSessionState,
    setPrograms,
    setRegistrations,
    setCheckIns,
    setCheckInSessionStatuses,
    setDocumentDeliveryLogs,
    setTemplates,
    setQualiopiEvidenceItems,
    setAdminAccessProfiles,
    setAdminAccounts,
    refreshServerCatalog,
    onRegistrationConfirm: handleRegistrationConfirm,
    onReset: handleReset,
    onAdminSessionChange: handleAdminSessionChange,
  });

  return (
      <div className="site-theme-dark min-h-screen bg-[var(--bg-root)]">
      <RouteMetadata programs={programs} />
      <ScrollToHash />
      {!isCheckInRoute && (
        <Header
          adminSession={adminSession}
          userSession={userSession}
          templates={resolvedTemplates}
          profile={profile}
          onProfileChangeRequest={() => setIsProfileGateOpen(true)}
        />
      )}
      {appToast && <FloatingToast tone={appToast.tone} title={appToast.title} message={appToast.message} />}
      {isProfileGateOpen && !isProfileGateBypassed && (
        <VisitorProfileGate initialProfile={profile} onConfirm={handleProfileGateConfirm} />
      )}
      {showAccessBootstrapScreen ? (
        <main className="mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-3xl items-center justify-center px-6 py-16">
          <div className="w-full max-w-xl rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-8 text-center shadow-[0_24px_80px_rgba(15,23,42,0.12)]">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[var(--tx-3)]">{siteConfig.shortBrandName}</p>
            <h1 className="mt-4 text-2xl font-semibold text-[var(--tx-1)]">Préparation de votre espace</h1>
            <p className="mt-3 text-sm leading-6 text-[var(--tx-3)]">
              Vérification de votre accès en cours. L’interface sécurisée s’ouvre dans un instant.
            </p>
          </div>
        </main>
      ) : (
        <AppRoutes
          programs={resolvedPrograms}
          isCatalogLoading={isCatalogLoading}
          registrations={resolvedRegistrations}
          checkIns={resolvedCheckIns}
          documentDeliveryLogs={resolvedDocumentDeliveryLogs}
          templates={resolvedTemplates}
          profile={profile}
          profileAccessConfirmed={profileAccessConfirmed}
          userSession={userSession}
          adminSession={adminSession}
          trainerSession={trainerSession}
          renderAdminPage={renderAdminPage}
          onProfileReset={handleProfileReset}
          onRegistrationSubmit={handleRegistrationSubmit}
          onDocumentDeliveryLogUpdate={handleDocumentDeliveryLogUpdate}
          onUserAccountCreate={handleUserAccountCreate}
          onUserAccountLogin={handleUserAccountLogin}
          onUserAccountLogout={() => handleUserSessionChange(null)}
          onUserAccountLoad={handleLoadCurrentUserAccount}
          onUserAccountUpdate={handleUserAccountUpdate}
          onUserPasswordResetRequest={requestServerUserPasswordReset}
          onUserPasswordReset={resetServerUserPassword}
          onUserComplaintSubmit={submitServerUserComplaint}
          onCancellationRequest={handleRegistrationCancellationRequest}
          onCancellationDecision={handleRegistrationCancellationDecision}
          onTrainerLogin={handleTrainerLogin}
          onAdminSessionChange={handleAdminSessionChange}
          onTrainerSessionChange={handleTrainerSessionChange}
          onCheckInSubmit={handleCheckIn}
          onRegistrationConfirm={handleRegistrationConfirm}
          onRegistrationDelete={handleRegistrationDelete}
        />
      )}
      {showSiteFooter ? <SiteFooter templates={resolvedTemplates} /> : null}
    </div>
  );
}

export default App;
