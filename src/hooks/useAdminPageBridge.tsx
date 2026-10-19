/* eslint-disable react-refresh/only-export-components */

import { useCallback, useMemo } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import {
  archiveServerSessionDocuments,
  authenticateServerAdmin,
  createServerAdminAccessProfile,
  createServerAdminAccount,
  deleteServerAdminAccessProfile,
  deleteServerAdminAccount,
  deleteServerAdminTemplateDocument,
  deleteServerCheckIn,
  deleteServerTrainingProgram,
  deleteServerUserAccount,
  downloadServerSessionDocumentsZip,
  fetchServerClientContext,
  generateServerCheckInDocuments,
  generateServerSessionDocuments,
  purgeArchivedServerSessionDocuments,
  queueServerMailJobs,
  requestServerAdminPasswordReset,
  remindServerFollowUpCampaignNow,
  resetServerAdminPassword,
  saveServerAdminTemplates,
  saveServerQualiopiEvidenceItems,
  saveServerTrainingProgram,
  sendServerFollowUpCampaignNow,
  setServerFollowUpCampaignDisabled,
  postponeServerFollowUpCampaign,
  updateServerAdminAccessProfile,
  updateServerAdminAccount,
  updateServerAdminPassword,
  updateServerCheckInCheckOut,
  updateServerCheckInSessionCompletion,
  upsertServerAdminTemplateDocument,
  upsertServerDocumentDeliveryLog,
} from '../lib/api';
import type {
  ActivityLog,
  AdminAccessProfile,
  AdminAccountDetails,
  AdminSession,
  AdminTemplates,
  CheckInRecord,
  CheckInSessionStatus,
  DocumentDeliveryLog,
  DocumentTemplate,
  FollowUpQuestionnaireCampaign,
  MailJobRecord,
  QualiopiEvidenceItem,
  RegistrationRecord,
  SessionGeneratedDocument,
  TrainingProgram,
  UserAccountDetails,
  UserSession,
} from '../types';
import type { AdminSection } from '../pages/AdminPage';

const AdminPage = lazyWithRetry(() => import('../pages/AdminPage'), 'AdminPage');

interface UseAdminPageBridgeInput {
  adminSession: AdminSession | null;
  userSession: UserSession | null;
  activityLogs: ActivityLog[];
  mailJobs: MailJobRecord[];
  followUpCampaigns: FollowUpQuestionnaireCampaign[];
  checkIns: CheckInRecord[];
  checkInSessionStatuses: CheckInSessionStatus[];
  sessionGeneratedDocuments: SessionGeneratedDocument[];
  documentDeliveryLogs: DocumentDeliveryLog[];
  programs: TrainingProgram[];
  qualiopiEvidenceItems: QualiopiEvidenceItem[];
  registrations: RegistrationRecord[];
  templates: AdminTemplates;
  userAccounts: UserAccountDetails[];
  adminAccessProfiles: AdminAccessProfile[];
  adminAccounts: AdminAccountDetails[];
  setAdminSessionState: Dispatch<SetStateAction<AdminSession | null>>;
  setPrograms: Dispatch<SetStateAction<TrainingProgram[]>>;
  setRegistrations: Dispatch<SetStateAction<RegistrationRecord[]>>;
  setCheckIns: Dispatch<SetStateAction<CheckInRecord[]>>;
  setCheckInSessionStatuses: Dispatch<SetStateAction<CheckInSessionStatus[]>>;
  setDocumentDeliveryLogs: Dispatch<SetStateAction<DocumentDeliveryLog[]>>;
  setTemplates: Dispatch<SetStateAction<AdminTemplates>>;
  setQualiopiEvidenceItems: Dispatch<SetStateAction<QualiopiEvidenceItem[]>>;
  setAdminAccessProfiles: Dispatch<SetStateAction<AdminAccessProfile[]>>;
  setAdminAccounts: Dispatch<SetStateAction<AdminAccountDetails[]>>;
  refreshServerCatalog: () => Promise<boolean>;
  onRegistrationConfirm: (
    registrationId: string,
    participantIndexes?: number[]
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onReset: () => void;
  onAdminSessionChange: (session: AdminSession | null) => void;
}

export function useAdminPageBridge({
  adminSession,
  userSession,
  activityLogs,
  mailJobs,
  followUpCampaigns,
  checkIns,
  checkInSessionStatuses,
  sessionGeneratedDocuments,
  documentDeliveryLogs,
  programs,
  qualiopiEvidenceItems,
  registrations,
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
  onRegistrationConfirm,
  onReset,
  onAdminSessionChange,
}: UseAdminPageBridgeInput) {
  const adminActor = useMemo(
    () => ({
      role: adminSession?.role === 'secretary' ? 'secretary' as const : 'admin' as const,
      label: adminSession?.username || 'Back-office',
    }),
    [adminSession]
  );

  const syncAdminSessionFromServer = useCallback(async () => {
    const context = await fetchServerClientContext();
    if (context) {
      setAdminSessionState(context.adminSession);
    }
  }, [setAdminSessionState]);

  const handleProgramSave = useCallback(
    async (program: TrainingProgram) => {
      const result = await saveServerTrainingProgram(program, adminActor);

      if (!result.ok) {
        return result;
      }

      setPrograms((current) =>
        current.some((item) => item.id === result.program.id)
          ? current.map((item) => (item.id === result.program.id ? result.program : item))
          : [result.program, ...current]
      );
      void refreshServerCatalog();

      return {
        ok: true as const,
        message: result.message,
        program: result.program,
      };
    },
    [adminActor, refreshServerCatalog, setPrograms]
  );

  const handleProgramDelete = useCallback(
    async (programId: string) => {
      const result = await deleteServerTrainingProgram(programId, adminActor);

      if (!result.ok) {
        return result;
      }

      setPrograms((current) => current.filter((program) => program.id !== programId));
      setRegistrations((current) => current.filter((registration) => registration.programId !== programId));
      setCheckIns((current) => current.filter((checkIn) => checkIn.programId !== programId));
      void refreshServerCatalog();

      return { ok: true as const, message: 'Fiche supprimée.' };
    },
    [adminActor, refreshServerCatalog, setCheckIns, setPrograms, setRegistrations]
  );

  const handleTemplatesSave = useCallback(
    async (nextTemplates: AdminTemplates) => {
      const result = await saveServerAdminTemplates(nextTemplates, adminActor);

      if (!result.ok) {
        return {
          ok: false as const,
          message: result.message,
        };
      }

      setTemplates(result.templates);

      return {
        ok: true as const,
        message: 'Base documentaire enregistree sur le serveur.',
        templates: result.templates,
      };
    },
    [adminActor, setTemplates]
  );

  const handleTemplateDocumentSave = useCallback(
    async (document: DocumentTemplate) => {
      const result = await upsertServerAdminTemplateDocument(document, adminActor);

      if (!result.ok) {
        return result;
      }

      setTemplates(result.templates);

      return {
        ok: true as const,
        message: 'Document enregistré dans la base documentaire.',
        templates: result.templates,
        document: result.document,
      };
    },
    [adminActor, setTemplates]
  );

  const handleTemplateDocumentDelete = useCallback(
    async (documentId: string) => {
      const result = await deleteServerAdminTemplateDocument(documentId);

      if (!result.ok) {
        return result;
      }

      setTemplates(result.templates);

      return {
        ok: true as const,
        message: 'Document supprimé de la base documentaire.',
        templates: result.templates,
      };
    },
    [setTemplates]
  );

  const handleQualiopiEvidenceSave = useCallback(
    async (nextItems: QualiopiEvidenceItem[]) => {
      const serverItems = await saveServerQualiopiEvidenceItems(nextItems, adminActor);

      if (!serverItems) {
        return {
          ok: false as const,
          message: "Le serveur Qualiopi ne repond pas pour le moment. Les changements n'ont pas ete enregistres.",
        };
      }

      setQualiopiEvidenceItems(serverItems.items);

      return {
        ok: true as const,
        message: 'Suivi Qualiopi enregistre sur le serveur.',
        items: serverItems.items,
      };
    },
    [adminActor, setQualiopiEvidenceItems]
  );

  const handleAdminAccessProfileCreate = useCallback(
    async (input: {
      label: string;
      description: string;
      role: 'admin' | 'secretary';
      permissions: AdminAccessProfile['permissions'];
    }) => {
      const result = await createServerAdminAccessProfile(input);

      if (result.ok) {
        setAdminAccessProfiles((current) =>
          [...current, result.profile].sort((left, right) => left.label.localeCompare(right.label, 'fr'))
        );
      }

      return result;
    },
    [setAdminAccessProfiles]
  );

  const handleAdminAccessProfileUpdate = useCallback(
    async (
      profileId: string,
      input: {
        label: string;
        description: string;
        role: 'admin' | 'secretary';
        permissions: AdminAccessProfile['permissions'];
      }
    ) => {
      const result = await updateServerAdminAccessProfile(profileId, input);

      if (result.ok) {
        setAdminAccessProfiles((current) =>
          current
            .map((profile) => (profile.id === profileId ? result.profile : profile))
            .sort((left, right) => left.label.localeCompare(right.label, 'fr'))
        );
        if (adminSession?.profileId === profileId) {
          void syncAdminSessionFromServer();
        }
      }

      return result;
    },
    [adminSession?.profileId, setAdminAccessProfiles, syncAdminSessionFromServer]
  );

  const handleAdminAccessProfileDelete = useCallback(
    async (profileId: string) => {
      const result = await deleteServerAdminAccessProfile(profileId);

      if (result.ok) {
        setAdminAccessProfiles((current) => current.filter((profile) => profile.id !== profileId));
      }

      return result;
    },
    [setAdminAccessProfiles]
  );

  const handleAdminAccountCreate = useCallback(
    async (input: {
      username: string;
      email: string;
      label: string;
      description: string;
      aliases: string[];
      profileId: string;
      password: string;
    }) => {
      const result = await createServerAdminAccount(input);

      if (result.ok) {
        setAdminAccounts((current) =>
          [...current, result.account].sort((left, right) => left.label.localeCompare(right.label, 'fr'))
        );
      }

      return result;
    },
    [setAdminAccounts]
  );

  const handleAdminAccountUpdate = useCallback(
    async (
      username: string,
      input: {
        email: string;
        label: string;
        description: string;
        aliases: string[];
        profileId: string;
      }
    ) => {
      const result = await updateServerAdminAccount(username, input);

      if (result.ok) {
        setAdminAccounts((current) =>
          current
            .map((account) => (account.username === username ? result.account : account))
            .sort((left, right) => left.label.localeCompare(right.label, 'fr'))
        );
        if (adminSession?.username === username) {
          void syncAdminSessionFromServer();
        }
      }

      return result;
    },
    [adminSession?.username, setAdminAccounts, syncAdminSessionFromServer]
  );

  const handleAdminAccountDelete = useCallback(
    async (username: string) => {
      const result = await deleteServerAdminAccount(username);

      if (result.ok) {
        setAdminAccounts((current) => current.filter((account) => account.username !== username));
      }

      return result;
    },
    [setAdminAccounts]
  );

  const handleCheckInCheckOut = useCallback(
    async (checkInId: string, checkedOut: boolean) => {
      const result = await updateServerCheckInCheckOut(checkInId, checkedOut, adminActor);

      if (!result.ok) {
        return result;
      }

      setCheckIns((current) => current.map((item) => (item.id === result.checkIn.id ? result.checkIn : item)));
      void refreshServerCatalog();

      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog, setCheckIns]
  );

  const handleCheckInDelete = useCallback(
    async (checkInId: string) => {
      const result = await deleteServerCheckIn(checkInId, adminActor);

      if (!result.ok) {
        return result;
      }

      setCheckIns((current) => current.filter((item) => item.id !== checkInId));
      void refreshServerCatalog();

      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog, setCheckIns]
  );

  const handleCheckInSessionCompletion = useCallback(
    async (sessionId: string, completed: boolean) => {
      const result = await updateServerCheckInSessionCompletion(sessionId, completed, adminActor);

      if (!result.ok) {
        return result;
      }

      setCheckInSessionStatuses((current) => {
        if (!result.status) {
          return current.filter((item) => item.sessionId !== sessionId);
        }

        const existingIndex = current.findIndex((item) => item.sessionId === result.status?.sessionId);
        if (existingIndex >= 0) {
          return current.map((item) => (item.sessionId === result.status?.sessionId ? result.status : item));
        }

        return [result.status, ...current];
      });
      void refreshServerCatalog();

      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog, setCheckInSessionStatuses]
  );

  const handleSessionDocumentGeneration = useCallback(
    async (
      sessionId: string,
      mode: 'all' | 'missing' | 'attendance_only' | 'candidate_only' | 'certificate_only' = 'all'
    ) => {
      const result = await generateServerSessionDocuments(sessionId, {
        mode,
        actor: adminActor,
      });

      if (!result.ok) {
        return result;
      }

      void refreshServerCatalog();
      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog]
  );

  const handleSessionDocumentArchive = useCallback(
    async (sessionId: string) => {
      const result = await archiveServerSessionDocuments(sessionId, adminActor);

      if (!result.ok) {
        return result;
      }

      void refreshServerCatalog();
      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog]
  );

  const handleSessionDocumentArchivePurge = useCallback(
    async (sessionId: string) => {
      const result = await purgeArchivedServerSessionDocuments(sessionId, adminActor);

      if (!result.ok) {
        return result;
      }

      void refreshServerCatalog();
      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog]
  );

  const handleSessionDocumentZipDownload = useCallback(async (sessionId: string) => {
    return downloadServerSessionDocumentsZip(sessionId);
  }, []);

  const handleCheckInDocumentGeneration = useCallback(
    async (checkInId: string, mode: 'all' | 'bundle_only' | 'certificate_only' = 'all') => {
      const result = await generateServerCheckInDocuments(checkInId, {
        mode,
        actor: adminActor,
      });

      if (!result.ok) {
        return result;
      }

      void refreshServerCatalog();
      return {
        ok: true as const,
        message: result.message,
      };
    },
    [adminActor, refreshServerCatalog]
  );

  const handleDocumentDeliveryLogUpdate = useCallback(
    async (input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string }) => {
      const result = await upsertServerDocumentDeliveryLog(input, {
        role:
          input.actorRole === 'user'
            ? 'user'
            : adminSession?.role === 'secretary'
              ? 'secretary'
              : 'admin',
        label:
          input.actorRole === 'user'
            ? userSession?.login || userSession?.fullName || 'Compte utilisateur'
            : adminSession?.username || 'Back-office',
      });

      if (!result.ok) {
        return result;
      }

      const serverLog = result.log;
      setDocumentDeliveryLogs((current) => {
        const existingIndex = current.findIndex(
          (item) =>
            item.programId === serverLog.programId &&
            item.sessionId === serverLog.sessionId &&
            item.documentId === serverLog.documentId &&
            item.stage === serverLog.stage &&
            item.timing === serverLog.timing &&
            item.channel === serverLog.channel
        );

        if (existingIndex >= 0) {
          return current.map((item, index) => (index === existingIndex ? serverLog : item));
        }

        return [serverLog, ...current];
      });

      return {
        ok: true as const,
        message: result.message,
        log: serverLog,
      };
    },
    [adminSession, setDocumentDeliveryLogs, userSession]
  );

  const handleQueueServerMail = useCallback(
    async (input: {
      jobKind: 'password_reset' | 'document_delivery' | 'manual';
      recipients: Array<{ email: string; name?: string }>;
      subject: string;
      bodyText: string;
      relatedUserId?: string;
      relatedProgramId?: string;
      relatedSessionId?: string;
      metadata?: Record<string, unknown>;
    }) => {
      const result = await queueServerMailJobs({
        ...input,
        actor: adminActor,
      });

      if (result.ok) {
        void refreshServerCatalog();
      }

      return result;
    },
    [adminActor, refreshServerCatalog]
  );

  const handleAdminLogin = useCallback(
    async (login: string, password: string) => {
      const result = await authenticateServerAdmin(login, password);

      if (result.ok) {
        onAdminSessionChange(result.session);
        return { ok: true as const };
      }

      return {
        ok: false as const,
        message: result.message,
      };
    },
    [onAdminSessionChange]
  );

  const handleUserAccountDelete = useCallback(
    async (userId: string) => {
      const result = await deleteServerUserAccount(userId, adminActor);
      if (result.ok) {
        void refreshServerCatalog();
      }
      return result;
    },
    [adminActor, refreshServerCatalog]
  );

  const handleFollowUpCampaignSendNow = useCallback(
    async (campaignId: string) => {
      const result = await sendServerFollowUpCampaignNow(campaignId);
      if (result.ok) {
        void refreshServerCatalog();
      }
      return result;
    },
    [refreshServerCatalog]
  );

  const handleFollowUpCampaignRemindNow = useCallback(
    async (campaignId: string) => {
      const result = await remindServerFollowUpCampaignNow(campaignId);
      if (result.ok) {
        void refreshServerCatalog();
      }
      return result;
    },
    [refreshServerCatalog]
  );

  const handleFollowUpCampaignPostpone = useCallback(
    async (campaignId: string, days = 7) => {
      const result = await postponeServerFollowUpCampaign(campaignId, days);
      if (result.ok) {
        void refreshServerCatalog();
      }
      return result;
    },
    [refreshServerCatalog]
  );

  const handleFollowUpCampaignDisabled = useCallback(
    async (campaignId: string, disabled: boolean, reason = '') => {
      const result = await setServerFollowUpCampaignDisabled(campaignId, disabled, reason);
      if (result.ok) {
        void refreshServerCatalog();
      }
      return result;
    },
    [refreshServerCatalog]
  );

  const renderAdminPage = useCallback(
    (section: AdminSection) => (
      <AdminPage
        adminSession={adminSession}
        section={section}
        activityLogs={activityLogs}
        mailJobs={mailJobs}
        followUpCampaigns={followUpCampaigns}
        checkIns={checkIns}
        checkInSessionStatuses={checkInSessionStatuses}
        sessionGeneratedDocuments={sessionGeneratedDocuments}
        documentDeliveryLogs={documentDeliveryLogs}
        programs={programs}
        qualiopiEvidenceItems={qualiopiEvidenceItems}
        registrations={registrations}
        templates={templates}
        userAccounts={userAccounts}
        adminAccessProfiles={adminAccessProfiles}
        adminAccounts={adminAccounts}
        onRegistrationConfirm={onRegistrationConfirm}
        onCheckInDelete={handleCheckInDelete}
        onCheckInCheckOut={handleCheckInCheckOut}
        onCheckInDocumentGeneration={handleCheckInDocumentGeneration}
        onCheckInSessionCompletion={handleCheckInSessionCompletion}
        onSessionDocumentGeneration={handleSessionDocumentGeneration}
        onSessionDocumentArchive={handleSessionDocumentArchive}
        onSessionDocumentArchivePurge={handleSessionDocumentArchivePurge}
        onSessionDocumentZipDownload={handleSessionDocumentZipDownload}
        onDocumentDeliveryLogUpdate={handleDocumentDeliveryLogUpdate}
        onQueueServerMail={handleQueueServerMail}
        onUserAccountDelete={handleUserAccountDelete}
        onFollowUpCampaignSendNow={handleFollowUpCampaignSendNow}
        onFollowUpCampaignRemindNow={handleFollowUpCampaignRemindNow}
        onFollowUpCampaignPostpone={handleFollowUpCampaignPostpone}
        onFollowUpCampaignDisabled={handleFollowUpCampaignDisabled}
        onRefreshCatalog={() => refreshServerCatalog()}
        onAdminLogin={handleAdminLogin}
        onAdminPasswordChange={updateServerAdminPassword}
        onAdminPasswordResetRequest={requestServerAdminPasswordReset}
        onAdminPasswordReset={resetServerAdminPassword}
        onAdminSessionChange={onAdminSessionChange}
        onAdminAccessProfileCreate={handleAdminAccessProfileCreate}
        onAdminAccessProfileUpdate={handleAdminAccessProfileUpdate}
        onAdminAccessProfileDelete={handleAdminAccessProfileDelete}
        onAdminAccountCreate={handleAdminAccountCreate}
        onAdminAccountUpdate={handleAdminAccountUpdate}
        onAdminAccountDelete={handleAdminAccountDelete}
        onProgramDelete={handleProgramDelete}
        onProgramSave={handleProgramSave}
        onQualiopiEvidenceSave={handleQualiopiEvidenceSave}
        onReset={onReset}
        onTemplateDocumentDelete={handleTemplateDocumentDelete}
        onTemplateDocumentSave={handleTemplateDocumentSave}
        onTemplatesSave={handleTemplatesSave}
      />
    ),
    [
      activityLogs,
      adminAccessProfiles,
      adminAccounts,
      adminSession,
      checkInSessionStatuses,
      checkIns,
      documentDeliveryLogs,
      followUpCampaigns,
      handleAdminAccessProfileCreate,
      handleAdminAccessProfileDelete,
      handleAdminAccessProfileUpdate,
      handleAdminAccountCreate,
      handleAdminAccountDelete,
      handleAdminAccountUpdate,
      handleAdminLogin,
      handleCheckInCheckOut,
      handleCheckInDelete,
      handleCheckInDocumentGeneration,
      handleCheckInSessionCompletion,
      handleDocumentDeliveryLogUpdate,
      handleProgramDelete,
      handleProgramSave,
      handleQualiopiEvidenceSave,
      handleQueueServerMail,
      handleFollowUpCampaignDisabled,
      handleFollowUpCampaignPostpone,
      handleFollowUpCampaignRemindNow,
      handleFollowUpCampaignSendNow,
      handleSessionDocumentArchive,
      handleSessionDocumentArchivePurge,
      handleSessionDocumentGeneration,
      handleSessionDocumentZipDownload,
      handleTemplateDocumentDelete,
      handleTemplateDocumentSave,
      handleTemplatesSave,
      handleUserAccountDelete,
      mailJobs,
      onAdminSessionChange,
      onRegistrationConfirm,
      onReset,
      programs,
      qualiopiEvidenceItems,
      refreshServerCatalog,
      registrations,
      sessionGeneratedDocuments,
      templates,
      userAccounts,
    ]
  );

  return { renderAdminPage, handleDocumentDeliveryLogUpdate };
}
