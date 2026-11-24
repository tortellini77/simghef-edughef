import { Suspense } from 'react';
import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import {
  getPublicCatalogDetailPath,
  getPublicCatalogPath,
  getSiteVariantConfig,
  isConferencesVariant,
  isEdughefPortalVariant,
} from '../lib/siteVariant';
import type {
  PasswordResetRequestResult,
  PasswordResetResult,
  UserAccountInput,
  UserAccountUpdateInput,
  UserAccountUpdateResult,
  UserAuthResult,
  UserComplaintInput,
  UserComplaintResult,
} from '../lib/api';
import {
  AdminSession,
  AdminTemplates,
  CheckInRecord,
  DocumentDeliveryLog,
  RegistrationRecord,
  TrainerSession,
  TrainingProgram,
  UserAccountDetails,
  UserSession,
  VisitorProfile,
} from '../types';
import type { AdminSection } from '../pages/AdminPage';

const AdminSessionDetailPage = lazyWithRetry(() => import('../pages/AdminSessionDetailPage'), 'AdminSessionDetailPage');
const CalendarPage = lazyWithRetry(() => import('../pages/CalendarPage'), 'CalendarPage');
const CheckInInstructorPage = lazyWithRetry(() => import('../pages/CheckInInstructorPage'), 'CheckInInstructorPage');
const CheckInPage = lazyWithRetry(() => import('../pages/CheckInPage'), 'CheckInPage');
const CheckInStepPage = lazyWithRetry(() => import('../pages/CheckInStepPage'), 'CheckInStepPage');
const CheckInThankYouPage = lazyWithRetry(() => import('../pages/CheckInThankYouPage'), 'CheckInThankYouPage');
const EventsPage = lazyWithRetry(() => import('../pages/EventsPage'), 'EventsPage');
const EdughefPortalPage = lazyWithRetry(() => import('../pages/EdughefPortalPage'), 'EdughefPortalPage');
const FormationDetailPage = lazyWithRetry(() => import('../pages/FormationDetailPage'), 'FormationDetailPage');
const HomePage = lazyWithRetry(() => import('../pages/HomePage'), 'HomePage');
const LandingPage = lazyWithRetry(() => import('../pages/LandingPage'), 'LandingPage');
const LegalNoticePage = lazyWithRetry(() => import('../pages/LegalNoticePage'), 'LegalNoticePage');
const PublicFollowUpQuestionnairePage = lazyWithRetry(
  () => import('../pages/PublicFollowUpQuestionnairePage'),
  'PublicFollowUpQuestionnairePage'
);
const ResultsPage = lazyWithRetry(() => import('../pages/ResultsPage'), 'ResultsPage');
const UserAccountPage = lazyWithRetry(() => import('../pages/UserAccountPage'), 'UserAccountPage');
const TrainerPortalPage = lazyWithRetry(() => import('../pages/TrainerPortalPage'), 'TrainerPortalPage');

function RouteLoadingFallback() {
  const siteConfig = getSiteVariantConfig();

  return (
    <main className="mx-auto flex min-h-[calc(100vh-10rem)] w-full max-w-3xl items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-8 text-center shadow-[0_24px_80px_rgba(15,23,42,0.12)]">
        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[var(--tx-3)]">{siteConfig.shortBrandName}</p>
        <h1 className="mt-4 text-2xl font-semibold text-[var(--tx-1)]">Chargement de la page</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--tx-3)]">
          L’interface se prépare. Cela ne prend qu’un instant.
        </p>
      </div>
    </main>
  );
}

function LegacyCatalogListRedirect() {
  return <Navigate to={getPublicCatalogPath()} replace />;
}

function LegacyCatalogDetailRedirect() {
  const { slug } = useParams<{ slug: string }>();

  if (!slug) {
    return <Navigate to={getPublicCatalogPath()} replace />;
  }

  return <Navigate to={getPublicCatalogDetailPath(slug)} replace />;
}

interface AppRoutesProps {
  programs: TrainingProgram[];
  isCatalogLoading: boolean;
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  documentDeliveryLogs: DocumentDeliveryLog[];
  templates: AdminTemplates;
  profile: VisitorProfile | null;
  profileAccessConfirmed: boolean;
  userSession: UserSession | null;
  adminSession: AdminSession | null;
  trainerSession: TrainerSession | null;
  renderAdminPage: (section: AdminSection) => ReactNode;
  onProfileReset: () => void;
  onRegistrationSubmit: (record: RegistrationRecord) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onDocumentDeliveryLogUpdate: (
    input: Omit<DocumentDeliveryLog, 'id' | 'updatedAt'> & { updatedAt?: string }
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onUserAccountCreate: (input: UserAccountInput) => UserAuthResult | Promise<UserAuthResult>;
  onUserAccountLogin: (loginOrEmail: string, password: string) => UserAuthResult | Promise<UserAuthResult>;
  onUserAccountLogout: () => void;
  onUserAccountLoad: () => Promise<UserAccountDetails | null>;
  onUserAccountUpdate: (input: UserAccountUpdateInput) => UserAccountUpdateResult | Promise<UserAccountUpdateResult>;
  onUserPasswordResetRequest: (email: string) => PasswordResetRequestResult | Promise<PasswordResetRequestResult>;
  onUserPasswordReset: (token: string, password: string) => PasswordResetResult | Promise<PasswordResetResult>;
  onUserComplaintSubmit: (input: UserComplaintInput) => UserComplaintResult | Promise<UserComplaintResult>;
  onCancellationRequest: (
    registrationId: string,
    reason: string,
    participantIndex?: number
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onCancellationDecision: (
    registrationId: string,
    participantIndex: number,
    decision: 'approved' | 'refused'
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onTrainerLogin: (login: string, password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  onAdminSessionChange: (session: AdminSession | null) => void;
  onTrainerSessionChange: (session: TrainerSession | null) => void;
  onCheckInSubmit: (record: CheckInRecord) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onRegistrationConfirm: (
    registrationId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
  onRegistrationDelete: (
    registrationId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string }>;
}

export default function AppRoutes({
  programs,
  isCatalogLoading,
  registrations,
  checkIns,
  documentDeliveryLogs,
  templates,
  profile,
  profileAccessConfirmed,
  userSession,
  adminSession,
  trainerSession,
  renderAdminPage,
  onProfileReset,
  onRegistrationSubmit,
  onDocumentDeliveryLogUpdate,
  onUserAccountCreate,
  onUserAccountLogin,
  onUserAccountLogout,
  onUserAccountLoad,
  onUserAccountUpdate,
  onUserPasswordResetRequest,
  onUserPasswordReset,
  onUserComplaintSubmit,
  onCancellationRequest,
  onCancellationDecision,
  onTrainerLogin,
  onAdminSessionChange,
  onTrainerSessionChange,
  onCheckInSubmit,
  onRegistrationConfirm,
  onRegistrationDelete,
}: AppRoutesProps) {
  const isPortalVariant = isEdughefPortalVariant();
  const isConferencesSite = isConferencesVariant();
  const publicPrograms = programs.filter((program) => program.isActive !== false);
  const catalogPath = getPublicCatalogPath();
  const catalogDetailPath = isConferencesSite ? '/conference/:slug' : '/formation/:slug';

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        {isPortalVariant ? (
          <>
            <Route path="/" element={<EdughefPortalPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : null}
        {!isPortalVariant ? (
          <>
        <Route
          path="/"
          element={
            <LandingPage
              programs={publicPrograms}
              profile={profile}
              isVisitorMode={profile === null && profileAccessConfirmed}
              templates={templates}
              onProfileReset={onProfileReset}
            />
          }
        />
        <Route
          path={catalogPath}
          element={
            <HomePage
              programs={publicPrograms}
              templates={templates}
              profile={profile}
              isVisitorMode={profile === null && profileAccessConfirmed}
              userSession={userSession}
              onProfileReset={onProfileReset}
              onRegistrationSubmit={onRegistrationSubmit}
            />
          }
        />
        <Route path="/mentions-legales" element={<LegalNoticePage templates={templates} />} />
        <Route path="/agenda" element={<CalendarPage programs={publicPrograms} profile={profile} isCatalogLoading={isCatalogLoading} />} />
        <Route
          path="/evenements"
          element={templates.siteEvent.isVisible === false ? <Navigate to="/" replace /> : <EventsPage templates={templates} />}
        />
        <Route path="/resultats" element={<ResultsPage templates={templates} />} />
        <Route
          path={catalogDetailPath}
          element={
            <FormationDetailPage
              programs={publicPrograms}
              profile={profile}
              userSession={userSession}
              adminSession={adminSession}
              onRegistrationSubmit={onRegistrationSubmit}
            />
          }
        />
        {isConferencesSite ? (
          <>
            <Route path="/formations" element={<LegacyCatalogListRedirect />} />
            <Route path="/formation/:slug" element={<LegacyCatalogDetailRedirect />} />
          </>
        ) : null}
        <Route path="/questionnaire-distance/:token" element={<PublicFollowUpQuestionnairePage templates={templates} />} />
        <Route
          path="/compte"
          element={
            <UserAccountPage
              userSession={userSession}
              profile={profile}
              programs={programs}
              templates={templates}
              documentDeliveryLogs={documentDeliveryLogs}
              registrations={registrations}
              checkIns={checkIns}
              onDocumentDeliveryLogUpdate={onDocumentDeliveryLogUpdate}
              onCreateAccount={onUserAccountCreate}
              onLogin={onUserAccountLogin}
              onLogout={onUserAccountLogout}
              onLoadAccount={onUserAccountLoad}
              onUpdateAccount={onUserAccountUpdate}
              onPasswordResetRequest={onUserPasswordResetRequest}
              onPasswordReset={onUserPasswordReset}
              onComplaintSubmit={onUserComplaintSubmit}
              onCancellationRequest={onCancellationRequest}
            />
          }
        />
        <Route
          path="/formateur"
          element={<TrainerPortalPage userSession={userSession} adminSession={adminSession} trainerSession={trainerSession} onLogout={onUserAccountLogout} />}
        />
        <Route path="/formateur/progression" element={<TrainerPortalPage userSession={userSession} adminSession={adminSession} trainerSession={trainerSession} onLogout={onUserAccountLogout} />} />
        <Route path="/formateur/dossier" element={<TrainerPortalPage userSession={userSession} adminSession={adminSession} trainerSession={trainerSession} onLogout={onUserAccountLogout} />} />
        <Route
          path="/formateur/missions"
          element={<TrainerPortalPage userSession={userSession} adminSession={adminSession} trainerSession={trainerSession} onLogout={onUserAccountLogout} />}
        />
        <Route
          path="/formateur/missions/:sessionId"
          element={<TrainerPortalPage userSession={userSession} adminSession={adminSession} trainerSession={trainerSession} onLogout={onUserAccountLogout} />}
        />
        <Route path="/jour-j" element={<CheckInPage programs={programs} templates={templates} />} />
        <Route
          path="/jour-j-formateur"
          element={
            <CheckInInstructorPage
              programs={programs}
              registrations={registrations}
              userSession={userSession}
              adminSession={adminSession}
              trainerSession={trainerSession}
              onAdminSessionChange={onAdminSessionChange}
              onTrainerSessionChange={onTrainerSessionChange}
              onTrainerLogin={onTrainerLogin}
            />
          }
        />
        <Route
          path="/jour-j/emargement"
          element={<CheckInStepPage step="emargement" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/fiap-debut"
          element={<CheckInStepPage step="fiap-debut" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/pre-test"
          element={<CheckInStepPage step="pre-test" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/post-test"
          element={<CheckInStepPage step="post-test" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/fiap-fin"
          element={<CheckInStepPage step="fiap-fin" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/competences-non-tech"
          element={<CheckInStepPage step="competences-non-tech" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/satisfaction"
          element={<CheckInStepPage step="satisfaction" programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route
          path="/jour-j/etape/:stepId"
          element={<CheckInStepPage programs={programs} registrations={registrations} templates={templates} onSubmit={onCheckInSubmit} />}
        />
        <Route path="*" element={<main className="mx-auto max-w-3xl px-6 py-16"><h1 className="text-3xl font-bold">Page introuvable</h1><p className="mt-4">Cette adresse ne correspond à aucune page du site.</p><a href="/" className="mt-6 inline-block underline">Revenir à l’accueil</a></main>} />
        <Route path="/jour-j/merci" element={<CheckInThankYouPage />} />
        <Route path="/admin" element={renderAdminPage('dashboard')} />
        <Route path="/admin/contenu" element={renderAdminPage('content')} />
        <Route path="/admin/formations" element={renderAdminPage('formations')} />
        <Route path="/admin/inscriptions" element={renderAdminPage('inscriptions')} />
        <Route path="/admin/presences" element={renderAdminPage('presences')} />
        <Route path="/admin/documents" element={renderAdminPage('documents')} />
        <Route path="/admin/utilisateurs" element={renderAdminPage('users')} />
        <Route path="/admin/qualiopi" element={renderAdminPage('qualiopi')} />
        <Route path="/admin/parametres" element={renderAdminPage('settings')} />
        <Route
          path="/admin/session/:programId/:sessionId"
          element={
            <AdminSessionDetailPage
              adminSession={adminSession}
              documentDeliveryLogs={documentDeliveryLogs}
              programs={programs}
              registrations={registrations}
              templates={templates}
              onDocumentDeliveryLogUpdate={onDocumentDeliveryLogUpdate}
              onRegistrationConfirm={onRegistrationConfirm}
              onRegistrationDelete={onRegistrationDelete}
              onCancellationDecision={onCancellationDecision}
            />
          }
        />
          </>
        ) : null}
      </Routes>
    </Suspense>
  );
}
