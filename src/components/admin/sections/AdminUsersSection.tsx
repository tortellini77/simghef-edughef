import TrainerDevelopmentPanel from '../TrainerDevelopmentPanel';
import { Dispatch, FormEvent, SetStateAction, useEffect, useMemo, useRef, useState } from 'react';
import { Download, PencilLine, Plus, ShieldEllipsis, Trash2, UserCog, UsersRound } from 'lucide-react';
import { AdminAccessPermissions, AdminAccessProfile, AdminAccountDetails, AdminSession, UserAccountDetails, VisitorProfile } from '../../../types';
import { ADMIN_PERMISSION_GROUPS, DEFAULT_ADMIN_PERMISSIONS, DEFAULT_SECRETARY_PERMISSIONS } from '../../../lib/adminAccess';
import { setServerUserAccountRole } from '../../../lib/api';
import { changeUserAccountRole } from './userRoleChangeWorkflow.js';
import { AdminSectionTabs, Field, TextareaField } from '../AdminShared';
import { AdminView, FeedbackState } from '../adminTypes';

type RegisteredPeopleSortKey =
  | 'fullName'
  | 'email'
  | 'role'
  | 'discipline'
  | 'organization'
  | 'site'
  | 'service'
  | 'trainingTitles'
  | 'trainingDates';

type SortDirection = 'asc' | 'desc';
type RegisteredPeopleYearFilter = 'all' | string;

interface RegisteredPersonEnrollment {
  registrationId: string;
  programId: string;
  programTitle: string;
  sessionId: string;
  sessionDate: string;
  source: 'registration' | 'checkin' | 'registration_and_checkin';
  checkInId?: string;
}

interface RegisteredPersonRow {
  key: string;
  linkedUserAccountId: string | null;
  fullName: string;
  email: string;
  role: string;
  profile: VisitorProfile;
  site: string;
  service: string;
  trainings: RegisteredPersonEnrollment[];
  latestSessionDate: string;
  checkInIds: string[];
}

interface AdminUsersSectionProps {
  showDirectoryView: boolean;
  showAccountsView: boolean;
  canAccessDirectoryView: boolean;
  canAccessAccountsView: boolean;
  adminSession: AdminSession | null;
  setAdminView: Dispatch<SetStateAction<AdminView>>;
  exportRegisteredPeopleDirectory: () => void;
  registeredPeopleYear: RegisteredPeopleYearFilter;
  setRegisteredPeopleYear: Dispatch<SetStateAction<RegisteredPeopleYearFilter>>;
  registrationYearOptions: string[];
  sortedRegisteredPeopleRows: RegisteredPersonRow[];
  registeredPeopleSort: {
    key: RegisteredPeopleSortKey;
    direction: SortDirection;
  };
  toggleRegisteredPeopleSort: (key: RegisteredPeopleSortKey) => void;
  handleRegisteredPeopleCheckInDelete: (row: RegisteredPersonRow) => Promise<void>;
  formatDateLabel: (value: string | Date) => string;
  formatDateTimeLabel: (value: string | Date) => string;
  userAccounts: UserAccountDetails[];
  adminAccessProfiles: AdminAccessProfile[];
  adminAccounts: AdminAccountDetails[];
  registrations: Array<{
    requesterUserId?: string;
    requesterEmail: string;
  }>;
  onUserAccountDelete: (
    userId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
  onAdminAccessProfileCreate: (
    input: {
      label: string;
      description: string;
      role: 'admin' | 'secretary';
      permissions: AdminAccessPermissions;
    }
  ) => Promise<{ ok: true; profile: AdminAccessProfile; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccessProfileUpdate: (
    profileId: string,
    input: {
      label: string;
      description: string;
      role: 'admin' | 'secretary';
      permissions: AdminAccessPermissions;
    }
  ) => Promise<{ ok: true; profile: AdminAccessProfile; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccessProfileDelete: (
    profileId: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccountCreate: (
    input: {
      username: string;
      email: string;
      label: string;
      description: string;
      aliases: string[];
      profileId: string;
      password: string;
    }
  ) => Promise<{ ok: true; account: AdminAccountDetails; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccountUpdate: (
    username: string,
    input: {
      email: string;
      label: string;
      description: string;
      aliases: string[];
      profileId: string;
    }
  ) => Promise<{ ok: true; account: AdminAccountDetails; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onAdminAccountDelete: (
    username: string
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string; error?: string; serverUnavailable?: boolean }>;
  onRefreshCatalog: () => Promise<boolean | void> | boolean | void;
  setFeedback: (feedback: FeedbackState | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
  discardNonce?: number;
}

function clonePermissions(permissions: AdminAccessPermissions): AdminAccessPermissions {
  return {
    sections: [...permissions.sections],
    views: [...permissions.views],
  };
}

function createEmptyProfileForm(role: 'admin' | 'secretary' = 'secretary') {
  return {
    id: null as string | null,
    label: '',
    description: '',
    role,
    permissions: clonePermissions(role === 'admin' ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_SECRETARY_PERMISSIONS),
  };
}

function createEmptyAccountForm(profileId = '') {
  return {
    editingUsername: null as string | null,
    username: '',
    email: '',
    label: '',
    description: '',
    aliases: '',
    profileId,
    password: '',
  };
}

function cloneProfileFormState(profileForm: ReturnType<typeof createEmptyProfileForm>) {
  return {
    ...profileForm,
    permissions: clonePermissions(profileForm.permissions),
  };
}

function cloneAccountFormState(accountForm: ReturnType<typeof createEmptyAccountForm>) {
  return {
    ...accountForm,
  };
}

function parseAliases(value: string) {
  return value
    .split(/[\n,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export default function AdminUsersSection({
  showDirectoryView,
  showAccountsView,
  canAccessDirectoryView,
  canAccessAccountsView,
  adminSession,
  setAdminView,
  exportRegisteredPeopleDirectory,
  registeredPeopleYear,
  setRegisteredPeopleYear,
  registrationYearOptions,
  sortedRegisteredPeopleRows,
  registeredPeopleSort,
  toggleRegisteredPeopleSort,
  handleRegisteredPeopleCheckInDelete,
  formatDateLabel,
  formatDateTimeLabel,
  userAccounts,
  adminAccessProfiles,
  adminAccounts,
  registrations,
  onUserAccountDelete,
  onAdminAccessProfileCreate,
  onAdminAccessProfileUpdate,
  onAdminAccessProfileDelete,
  onAdminAccountCreate,
  onAdminAccountUpdate,
  onAdminAccountDelete,
  onRefreshCatalog,
  setFeedback,
  onDirtyChange,
  discardNonce,
}: AdminUsersSectionProps) {
  const canManageBackOffice = adminSession?.role === 'admin';
  const [profileForm, setProfileForm] = useState(() => createEmptyProfileForm());
  const [profileBaseline, setProfileBaseline] = useState(() => createEmptyProfileForm());
  const [profilePending, setProfilePending] = useState(false);
  const [accountForm, setAccountForm] = useState(() => createEmptyAccountForm());
  const [accountBaseline, setAccountBaseline] = useState(() => createEmptyAccountForm());
  const [accountPending, setAccountPending] = useState(false);
  const [userAccountQuery, setUserAccountQuery] = useState('');
  const [userAccountRoleFilter, setUserAccountRoleFilter] = useState<'all' | 'trainer' | 'participant'>('all');
  const [pendingRoleAccountId, setPendingRoleAccountId] = useState<string | null>(null);
  const [selectedUserAccountId, setSelectedUserAccountId] = useState<string | null>(null);
  const previousDiscardNonceRef = useRef<number | undefined>(discardNonce);

  const activeTab = showAccountsView && canAccessAccountsView ? 'accounts' : 'directory';

  useEffect(() => {
    if (accountForm.editingUsername) {
      return;
    }

    if (!accountForm.profileId && adminAccessProfiles[0]?.id) {
      setAccountForm((current) => ({ ...current, profileId: adminAccessProfiles[0].id }));
      setAccountBaseline((current) =>
        current.editingUsername || current.profileId ? current : { ...current, profileId: adminAccessProfiles[0].id }
      );
    }
  }, [accountForm.editingUsername, accountForm.profileId, adminAccessProfiles]);

  const availableTabs = useMemo(() => {
    const items: Array<{ value: 'directory' | 'accounts'; label: string }> = [];

    if (canAccessDirectoryView) {
      items.push({ value: 'directory', label: 'Répertoire' });
    }

    if (canAccessAccountsView && canManageBackOffice) {
      items.push({ value: 'accounts', label: 'Comptes' });
    }

    return items;
  }, [canAccessAccountsView, canAccessDirectoryView, canManageBackOffice]);

  const selectedProfile = useMemo(
    () => adminAccessProfiles.find((profile) => profile.id === accountForm.profileId) ?? null,
    [accountForm.profileId, adminAccessProfiles]
  );
  const isProfileDirty = useMemo(
    () => JSON.stringify(profileForm) !== JSON.stringify(profileBaseline),
    [profileBaseline, profileForm]
  );
  const isAccountDirty = useMemo(
    () => JSON.stringify(accountForm) !== JSON.stringify(accountBaseline),
    [accountBaseline, accountForm]
  );
  const hasUnsavedChanges = canManageBackOffice && (isProfileDirty || isAccountDirty);
  const filteredUserAccounts = useMemo(() => {
    const query = userAccountQuery.trim().toLocaleLowerCase('fr-FR');
    return userAccounts.filter((account) => {
      const matchesRole = userAccountRoleFilter === 'all' || account.accountRole === userAccountRoleFilter;
      const matchesQuery = !query || [account.fullName, account.login, account.email, account.site, account.service]
        .some((value) => value.toLocaleLowerCase('fr-FR').includes(query));
      return matchesRole && matchesQuery;
    });
  }, [userAccountQuery, userAccountRoleFilter, userAccounts]);
  const selectedUserAccount = filteredUserAccounts.find((account) => account.id === selectedUserAccountId) ?? null;

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    if (previousDiscardNonceRef.current === discardNonce) {
      return;
    }

    previousDiscardNonceRef.current = discardNonce;
    setProfileForm(cloneProfileFormState(profileBaseline));
    setAccountForm(cloneAccountFormState(accountBaseline));
    setFeedback(null);
  }, [accountBaseline, discardNonce, profileBaseline, setFeedback]);

  const handleProfileSectionToggle = (section: AdminAccessProfile['permissions']['sections'][number], checked: boolean) => {
    const relatedViews = ADMIN_PERMISSION_GROUPS.find((group) => group.section === section)?.views.map((view) => view.value) ?? [];

    setProfileForm((current) => ({
      ...current,
      permissions: {
        sections: checked
          ? Array.from(new Set([...current.permissions.sections, section]))
          : current.permissions.sections.filter((item) => item !== section),
        views: checked
          ? current.permissions.views
          : current.permissions.views.filter((view) => !relatedViews.includes(view)),
      },
    }));
  };

  const handleProfileViewToggle = (
    section: AdminAccessProfile['permissions']['sections'][number],
    view: AdminAccessProfile['permissions']['views'][number],
    checked: boolean
  ) => {
    setProfileForm((current) => ({
      ...current,
      permissions: {
        sections: checked
          ? Array.from(new Set([...current.permissions.sections, section]))
          : current.permissions.sections,
        views: checked
          ? Array.from(new Set([...current.permissions.views, view]))
          : current.permissions.views.filter((item) => item !== view),
      },
    }));
  };

  const resetProfileForm = (role: 'admin' | 'secretary' = 'secretary') => {
    const nextForm = createEmptyProfileForm(role);
    setProfileForm(nextForm);
    setProfileBaseline(cloneProfileFormState(nextForm));
  };

  const resetAccountForm = (profileId = adminAccessProfiles[0]?.id ?? '') => {
    const nextForm = createEmptyAccountForm(profileId);
    setAccountForm(nextForm);
    setAccountBaseline(cloneAccountFormState(nextForm));
  };

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!profileForm.label.trim()) {
      setFeedback({ tone: 'error', message: 'Merci de renseigner un nom de profil.' });
      return;
    }

    setProfilePending(true);
    const input = {
      label: profileForm.label.trim(),
      description: profileForm.description.trim(),
      role: profileForm.role,
      permissions: clonePermissions(profileForm.permissions),
    };
    const result = profileForm.id
      ? await onAdminAccessProfileUpdate(profileForm.id, input)
      : await onAdminAccessProfileCreate(input);
    setProfilePending(false);

    setFeedback({ tone: result.ok ? 'success' : 'error', message: result.message });
    if (result.ok) {
      resetProfileForm(profileForm.role);
    }
  };

  const handleProfileDelete = async (profile: AdminAccessProfile) => {
    const confirmed = window.confirm(`Supprimer le profil "${profile.label}" ?`);
    if (!confirmed) {
      return;
    }

    const result = await onAdminAccessProfileDelete(profile.id);
    setFeedback({ tone: result.ok ? 'success' : 'error', message: result.message });

    if (result.ok && profileForm.id === profile.id) {
      resetProfileForm();
    }
  };

  const handleAccountSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!accountForm.profileId) {
      setFeedback({ tone: 'error', message: 'Merci de sélectionner un profil d’accès.' });
      return;
    }

    if (!accountForm.editingUsername && accountForm.password.trim().length < 8) {
      setFeedback({ tone: 'error', message: 'Le mot de passe initial doit contenir au moins 8 caractères.' });
      return;
    }

    setAccountPending(true);
    const input = {
      email: accountForm.email.trim(),
      label: accountForm.label.trim(),
      description: accountForm.description.trim(),
      aliases: parseAliases(accountForm.aliases),
      profileId: accountForm.profileId,
    };

    const result = accountForm.editingUsername
      ? await onAdminAccountUpdate(accountForm.editingUsername, input)
      : await onAdminAccountCreate({
          ...input,
          username: accountForm.username.trim().toLowerCase(),
          password: accountForm.password.trim(),
        });
    setAccountPending(false);

    setFeedback({ tone: result.ok ? 'success' : 'error', message: result.message });
    if (result.ok) {
      resetAccountForm(accountForm.profileId);
    }
  };

  const handleAccountDelete = async (account: AdminAccountDetails) => {
    const confirmed = window.confirm(`Supprimer le compte back-office "${account.label}" ?`);
    if (!confirmed) {
      return;
    }

    const result = await onAdminAccountDelete(account.username);
    setFeedback({ tone: result.ok ? 'success' : 'error', message: result.message });

    if (result.ok && accountForm.editingUsername === account.username) {
      resetAccountForm();
    }
  };

  if (!showDirectoryView && !showAccountsView) {
    return null;
  }

  return (
    <>
      <div className="mt-8">
        <AdminSectionTabs
          items={availableTabs}
          activeValue={activeTab}
          onChange={(value) => setAdminView(value as AdminView)}
        />
      </div>

      {showAccountsView ? <TrainerDevelopmentPanel /> : null}

      {showDirectoryView && (
        <section className="mt-8">
          <section className="zone-panel zone-panel-cyan">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex items-center gap-3">
                <UsersRound className="h-6 w-6 text-[var(--accent)]" />
                <div>
                  <h2 className="text-2xl font-bold text-[var(--tx-1)]">Répertoire des inscrits</h2>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportRegisteredPeopleDirectory}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
                >
                  <Download className="h-4 w-4" />
                  Export CSV / Excel
                </button>
              </div>
            </div>

            <div className="mt-6 max-w-xs">
              <label className="block text-sm font-medium text-[var(--tx-1)]">
                Année
                <select
                  value={registeredPeopleYear}
                  onChange={(event) => setRegisteredPeopleYear(event.target.value)}
                  className="mt-2 block w-full rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[var(--tx-1)] shadow-none transition focus:border-cyan-500/50 focus:bg-[#111b2f] focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                >
                  <option value="all">Toutes les années</option>
                  {registrationYearOptions.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--badge-info-tx)]">
              <p>
                {sortedRegisteredPeopleRows.length} personne(s) listée(s)
                {registeredPeopleYear === 'all' ? ' sur toutes les années.' : ` pour l’année ${registeredPeopleYear}.`}
              </p>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--bd)]">
              <table className="min-w-full divide-y divide-[var(--bd)] text-xs">
                <thead className="bg-[var(--card-bg)] text-left font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    {[
                      { key: 'fullName' as const, label: 'Personne' },
                      { key: 'email' as const, label: 'E-mail' },
                      { key: 'role' as const, label: 'Profession' },
                      { key: 'discipline' as const, label: 'Statut' },
                      { key: 'organization' as const, label: 'Appartenance' },
                      { key: 'site' as const, label: 'Site' },
                      { key: 'service' as const, label: 'Service' },
                      { key: 'trainingTitles' as const, label: 'Formations' },
                      { key: 'trainingDates' as const, label: 'Dates' },
                    ].map((column) => {
                      const isActive = registeredPeopleSort.key === column.key;
                      return (
                        <th key={column.key} className="px-2 py-2">
                          <button
                            type="button"
                            onClick={() => toggleRegisteredPeopleSort(column.key)}
                            className="inline-flex items-center gap-1 text-left hover:text-[var(--accent)]"
                          >
                            <span>{column.label}</span>
                            <span className={`text-[10px] ${isActive ? 'text-[var(--accent)]' : 'text-gray-300'}`}>
                              {isActive ? (registeredPeopleSort.direction === 'asc' ? '▲' : '▼') : '↕'}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                    <th className="px-2 py-2 text-right">Compte site</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
                  {sortedRegisteredPeopleRows.map((row) => (
                    <tr key={row.key} className="align-top hover:bg-[var(--badge-info-bg)]/40">
                      <td className="px-2 py-2 font-semibold text-[var(--tx-1)]">{row.fullName}</td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">{row.email || 'Non renseigné'}</td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">{row.role}</td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">
                        {row.profile.discipline === 'medical' ? 'Médical' : 'Paramédical'}
                      </td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">
                        {row.profile.organization === 'ghef' ? 'GHEF' : 'Hors GHEF'}
                      </td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">{row.site || 'Non renseigné'}</td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">{row.service || 'Non renseigné'}</td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">
                        {row.trainings
                          .map((training) => {
                            const sourceLabel =
                              training.source === 'checkin'
                                ? 'Jour J'
                                : training.source === 'registration_and_checkin'
                                  ? 'Inscription + Jour J'
                                  : 'Inscription';
                            return `${training.programTitle} (${sourceLabel})`;
                          })
                          .join(' • ')}
                      </td>
                      <td className="px-2 py-2 text-[var(--tx-2)]">
                        {row.trainings.map((training) => formatDateLabel(training.sessionDate)).join(' • ')}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {row.trainings.every((training) => training.source === 'checkin') && row.checkInIds.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => void handleRegisteredPeopleCheckInDelete(row)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-[var(--badge-err-bg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Supprimer tests Jour J
                          </button>
                        ) : row.linkedUserAccountId ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-[var(--badge-ok-bg)] px-2 py-1 text-[11px] font-semibold text-emerald-700">
                            Compte lié
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--tx-4)]">Aucun compte</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {sortedRegisteredPeopleRows.length === 0 && (
                <div className="border-t border-dashed border-[var(--bd)] px-4 py-8 text-center text-sm text-[var(--tx-3)]">
                  Aucune personne inscrite pour ce filtre annuel.
                </div>
              )}
            </div>
          </section>
        </section>
      )}

      {showAccountsView && canManageBackOffice && (
        <section className="mt-8 space-y-8">
          <section className="zone-panel zone-panel-amber">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex items-center gap-3">
                <UserCog className="h-6 w-6 text-[var(--accent)]" />
                <div>
                  <h2 className="text-2xl font-bold text-[var(--tx-1)]">Comptes utilisateurs du site</h2>
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_12rem]">
              <input value={userAccountQuery} onChange={(event) => setUserAccountQuery(event.target.value)} placeholder="Rechercher un nom, e-mail, site…" className="input w-full" />
              <select value={userAccountRoleFilter} onChange={(event) => setUserAccountRoleFilter(event.target.value as 'all' | 'trainer' | 'participant')} className="select w-full">
                <option value="all">Tous les rôles</option><option value="trainer">Formateurs</option><option value="participant">Participants</option>
              </select>
            </div>
            <div className="mt-3 rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--badge-info-tx)]">
              {filteredUserAccounts.length} compte(s) utilisateur listé(s)
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--bd)]">
              <table className="min-w-full divide-y divide-[var(--bd)] text-sm">
                <thead className="bg-[var(--card-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
                  <tr>
                    <th className="px-3 py-3">Nom</th>
                    <th className="px-3 py-3">Login</th>
                    <th className="px-3 py-3">E-mail</th>
                    <th className="px-3 py-3">Site</th>
                    <th className="px-3 py-3">Service</th>
                    <th className="px-3 py-3">Rôle</th>
                    <th className="px-3 py-3">Demandes</th>
                    <th className="px-3 py-3">Créé le</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
                  {filteredUserAccounts.map((account) => {
                    const accountRegistrations = registrations.filter(
                      (registration) =>
                        registration.requesterUserId === account.id ||
                        registration.requesterEmail.toLowerCase() === account.email.toLowerCase()
                    );

                    return (
                      <tr key={account.id} className="cursor-pointer hover:bg-[var(--badge-info-bg)]/40" onClick={() => setSelectedUserAccountId(account.id)}>
                        <td className="px-3 py-3 font-semibold text-[var(--tx-1)]">{account.fullName}</td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{account.login}</td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{account.email}</td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{account.site || 'Non renseigné'}</td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{account.service || 'Non renseigné'}</td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            disabled={pendingRoleAccountId === account.id}
                            onClick={async () => {
                                setPendingRoleAccountId(account.id);
                                try {
                                  await changeUserAccountRole({
                                    account,
                                    updateRole: setServerUserAccountRole,
                                    refreshCatalog: onRefreshCatalog,
                                    setFeedback,
                                  });
                                } finally {
                                  setPendingRoleAccountId(null);
                                }
                            }}
                            className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset disabled:cursor-wait disabled:opacity-60 ${account.accountRole === 'trainer' ? 'bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)] ring-[var(--badge-ok-bd)]' : 'bg-[var(--badge-info-bg)] text-[var(--badge-info-tx)] ring-[var(--badge-info-bd)]'}`}
                          >
                            {account.accountRole === 'trainer' ? 'Formateur' : 'Participant'}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{accountRegistrations.length}</td>
                        <td className="px-3 py-3 text-[var(--tx-2)]">{formatDateTimeLabel(account.createdAt)}</td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={async (event) => {
                              event.stopPropagation();
                              const confirmed = window.confirm(
                                `Supprimer définitivement le compte utilisateur de ${account.fullName} ? Les inscriptions archivées resteront visibles, mais le compte ne pourra plus se connecter.`
                              );

                              if (!confirmed) {
                                return;
                              }

                              const result = await onUserAccountDelete(account.id);
                              setFeedback({
                                tone: result.ok ? 'success' : 'error',
                                message: result.message,
                              });
                            }}
                            className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-red-700 hover:bg-[var(--badge-err-bg)]"
                          >
                            <Trash2 className="h-4 w-4" />
                            Supprimer le compte
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredUserAccounts.length === 0 && (
                <div className="border-t border-dashed border-[var(--bd)] px-4 py-8 text-center text-sm text-[var(--tx-3)]">
                  Aucun compte utilisateur créé pour le moment.
                </div>
              )}
            </div>
            {selectedUserAccount && (
              <aside className="mt-4 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-[var(--tx-1)]">{selectedUserAccount.fullName}</p><p className="mt-1 text-sm text-[var(--tx-3)]">{selectedUserAccount.email} · {selectedUserAccount.site || 'Site non renseigné'}</p></div><button type="button" onClick={() => setSelectedUserAccountId(null)} className="text-sm text-[var(--accent)]">Fermer</button></div>
                <p className="mt-3 text-sm text-[var(--tx-2)]">Rôle : <strong>{selectedUserAccount.accountRole === 'trainer' ? 'Formateur' : 'Participant'}</strong> · {registrations.filter((registration) => registration.requesterUserId === selectedUserAccount.id || registration.requesterEmail.toLowerCase() === selectedUserAccount.email.toLowerCase()).length} demande(s).</p>
              </aside>
            )}
          </section>

          <section className="zone-panel zone-panel-violet">
            <div className="flex items-center gap-3">
              <ShieldEllipsis className="h-6 w-6 text-[var(--accent)]" />
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">Profils d’accès back-office</h2>
              </div>
            </div>

            <div className="mt-6 space-y-6">
              <form onSubmit={handleProfileSubmit} className="inset-card space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Nom du profil"
                    value={profileForm.label}
                    onChange={(value) => setProfileForm((current) => ({ ...current, label: value }))}
                    required
                  />
                  <label className="label">
                    Rôle du profil
                    <select
                      value={profileForm.role}
                      onChange={(event) => {
                        const nextRole = event.target.value === 'admin' ? 'admin' : 'secretary';
                        setProfileForm((current) => ({
                          ...current,
                          role: nextRole,
                          permissions:
                            current.id && current.role === nextRole
                              ? current.permissions
                              : clonePermissions(
                                  nextRole === 'admin' ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_SECRETARY_PERMISSIONS
                                ),
                        }));
                      }}
                      className="input mt-2"
                    >
                      <option value="secretary">Secrétaire</option>
                      <option value="admin">Administrateur</option>
                    </select>
                  </label>
                </div>

                <TextareaField
                  label="Description"
                  value={profileForm.description}
                  onChange={(value) => setProfileForm((current) => ({ ...current, description: value }))}
                  rows={3}
                />

                <div className="space-y-4 rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-4 lg:p-5">
                  <div className="flex flex-col gap-1 lg:flex-row lg:items-end lg:justify-between">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">Accès par rubrique et onglets</p>
                    <p className="text-xs text-[var(--tx-3)]">
                      Activez une rubrique puis les onglets à autoriser dans le back-office.
                    </p>
                  </div>
                  <div className="grid gap-4 xl:grid-cols-2">
                    {ADMIN_PERMISSION_GROUPS.map((group) => {
                      const sectionEnabled = profileForm.permissions.sections.includes(group.section);
                      return (
                        <div
                          key={group.section}
                          className="grid gap-3 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-3.5 2xl:grid-cols-[13.5rem_minmax(0,1fr)] 2xl:items-start"
                        >
                          <label className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={sectionEnabled}
                              onChange={(event) => handleProfileSectionToggle(group.section, event.target.checked)}
                              className="mt-1 h-4 w-4 rounded border-[var(--bd)]"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--tx-1)]">{group.label}</p>
                              <p className="mt-1 text-xs text-[var(--tx-3)]">
                                {group.views.length > 0
                                  ? `${group.views.length} onglet(s) disponibles`
                                  : 'Aucun onglet interne dédié'}
                              </p>
                            </div>
                          </label>

                          {group.views.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {group.views.map((view) => {
                                const checked = profileForm.permissions.views.includes(view.value);
                                return (
                                  <label
                                    key={view.value}
                                    className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium ${
                                      checked
                                        ? 'border-cyan-500/25 bg-cyan-500/12 text-cyan-200'
                                        : 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)]'
                                    } ${sectionEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={!sectionEnabled}
                                      onChange={(event) =>
                                        handleProfileViewToggle(group.section, view.value, event.target.checked)
                                      }
                                      className="h-3.5 w-3.5 rounded border-[var(--bd)]"
                                    />
                                    <span>{view.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="rounded-lg border border-dashed border-[var(--bd)] px-3 py-2.5 text-xs text-[var(--tx-3)]">
                              Cette rubrique s’active uniquement au niveau de la sidebar.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={profilePending}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <Plus className="h-4 w-4" />
                    {profilePending
                      ? 'Enregistrement...'
                      : profileForm.id
                        ? 'Mettre à jour le profil'
                        : 'Créer le profil'}
                  </button>
                  <button
                    type="button"
                    onClick={() => resetProfileForm(profileForm.role)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--bg-surface)]"
                  >
                    Réinitialiser
                  </button>
                </div>
              </form>

              <div className="grid gap-4 xl:grid-cols-2">
                {adminAccessProfiles.map((profile) => (
                  <div key={profile.id} className="inset-card">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-bold text-[var(--tx-1)]">{profile.label}</p>
                        <p className="mt-1 text-sm text-[var(--tx-3)]">{profile.description || 'Aucune description.'}</p>
                      </div>
                      <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                        {profile.role === 'admin' ? 'Admin' : 'Secrétaire'}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--tx-2)]">
                      <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-1">
                        {profile.permissions.sections.length} rubrique(s)
                      </span>
                      <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-1">
                        {profile.permissions.views.length} onglet(s)
                      </span>
                      {profile.systemProfile ? (
                        <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-cyan-200">
                          Profil système
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          {
                            const nextForm = {
                              id: profile.id,
                              label: profile.label,
                              description: profile.description,
                              role: profile.role,
                              permissions: clonePermissions(profile.permissions),
                            };
                            setProfileForm(nextForm);
                            setProfileBaseline(cloneProfileFormState(nextForm));
                          }
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-[var(--bg-surface)]"
                      >
                        <PencilLine className="h-4 w-4" />
                        Modifier
                      </button>
                      {!profile.systemProfile ? (
                        <button
                          type="button"
                          onClick={() => void handleProfileDelete(profile)}
                          className="inline-flex items-center gap-2 rounded-xl border border-red-300/30 bg-[var(--badge-err-bg)] px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                          Supprimer
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="zone-panel zone-panel-cyan">
            <div className="flex items-center gap-3">
              <UserCog className="h-6 w-6 text-[var(--accent)]" />
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">Comptes back-office</h2>
              </div>
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <form onSubmit={handleAccountSubmit} className="inset-card space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Login"
                    value={accountForm.username}
                    onChange={(value) => setAccountForm((current) => ({ ...current, username: value }))}
                    required
                    disabled={Boolean(accountForm.editingUsername)}
                  />
                  <Field
                    label="E-mail"
                    value={accountForm.email}
                    onChange={(value) => setAccountForm((current) => ({ ...current, email: value }))}
                    required
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Nom affiché"
                    value={accountForm.label}
                    onChange={(value) => setAccountForm((current) => ({ ...current, label: value }))}
                    required
                  />
                  <label className="label">
                    Profil d’accès
                    <select
                      value={accountForm.profileId}
                      onChange={(event) => setAccountForm((current) => ({ ...current, profileId: event.target.value }))}
                      className="input mt-2"
                    >
                      <option value="">Sélectionner un profil</option>
                      {adminAccessProfiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <TextareaField
                  label="Description"
                  value={accountForm.description}
                  onChange={(value) => setAccountForm((current) => ({ ...current, description: value }))}
                  rows={3}
                />

                <TextareaField
                  label="Alias de connexion"
                  value={accountForm.aliases}
                  onChange={(value) => setAccountForm((current) => ({ ...current, aliases: value }))}
                  rows={2}
                  helperText="Un alias par ligne ou séparés par des virgules."
                />

                {!accountForm.editingUsername ? (
                  <Field
                    label="Mot de passe initial"
                    type="password"
                    value={accountForm.password}
                    onChange={(value) => setAccountForm((current) => ({ ...current, password: value }))}
                    required
                  />
                ) : (
                  <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--tx-2)]">
                    Le mot de passe ne se modifie pas ici. Utilisez la réinitialisation par e-mail depuis l’écran de connexion.
                  </div>
                )}

                {selectedProfile ? (
                  <div className="rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--badge-info-tx)]">
                    Profil sélectionné : <span className="font-semibold">{selectedProfile.label}</span>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={accountPending}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <Plus className="h-4 w-4" />
                    {accountPending
                      ? 'Enregistrement...'
                      : accountForm.editingUsername
                        ? 'Mettre à jour le compte'
                        : 'Créer le compte'}
                  </button>
                  <button
                    type="button"
                    onClick={() => resetAccountForm(accountForm.profileId)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--bg-surface)]"
                  >
                    Réinitialiser
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)]">
                {adminAccounts.length > 0 ? (
                  <div className="divide-y divide-[var(--bd)]">
                    {adminAccounts.map((account) => (
                      <div
                        key={account.username}
                        className="grid gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-semibold text-[var(--tx-1)]">{account.label}</p>
                            <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--tx-2)]">
                              {account.role === 'admin' ? 'Administrateur' : 'Secrétaire'}
                            </span>
                            {account.profileLabel ? (
                              <span className="rounded-full border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--badge-info-tx)]">
                                {account.profileLabel}
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-1 break-words text-sm text-[var(--tx-2)]">
                            {account.username}
                            {account.email ? <span> · {account.email}</span> : null}
                          </div>

                          <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                            {account.aliases.length > 0 ? (
                              <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--tx-3)]">
                                Alias : {account.aliases.join(', ')}
                              </span>
                            ) : null}
                            <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--tx-3)]">
                              {account.createdAt ? `Créé le ${formatDateTimeLabel(account.createdAt)}` : 'Compte système'}
                            </span>
                          </div>

                          {account.description ? (
                            <p className="mt-2 text-xs text-[var(--tx-3)]">{account.description}</p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap gap-2 lg:justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              {
                                const nextForm = {
                                  editingUsername: account.username,
                                  username: account.username,
                                  email: account.email,
                                  label: account.label,
                                  description: account.description,
                                  aliases: account.aliases.join('\n'),
                                  profileId: account.profileId,
                                  password: '',
                                };
                                setAccountForm(nextForm);
                                setAccountBaseline(cloneAccountFormState(nextForm));
                              }
                            }
                            className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)]"
                          >
                            <PencilLine className="h-4 w-4" />
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAccountDelete(account)}
                            className="inline-flex items-center gap-2 rounded-xl border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-err-tx)] hover:brightness-95"
                          >
                            <Trash2 className="h-4 w-4" />
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-8 text-center text-sm text-[var(--tx-3)]">
                    Aucun compte back-office créé pour le moment.
                  </div>
                )}
              </div>
            </div>
          </section>
        </section>
      )}
    </>
  );
}
