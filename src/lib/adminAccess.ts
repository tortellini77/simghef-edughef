import {
  AdminAccessPermissions,
  AdminAccessProfile,
  AdminPermissionView,
  AdminRole,
  AdminSession,
  AdminSidebarSection,
} from '../types';

export const ALL_ADMIN_SECTIONS: AdminSidebarSection[] = [
  'dashboard',
  'content',
  'formations',
  'inscriptions',
  'presences',
  'formateur',
  'documents',
  'users',
  'qualiopi',
  'settings',
];

export const ALL_ADMIN_VIEWS: AdminPermissionView[] = [
  'media',
  'browse',
  'create',
  'documents',
  'registrations',
  'registration_sessions',
  'registration_journal',
  'registration_checkins',
  'registration_journey',
  'registration_cnt',
  'directory',
  'accounts',
  'qualiopi',
];

export const DEFAULT_SECRETARY_PERMISSIONS: AdminAccessPermissions = {
  sections: ['dashboard', 'inscriptions', 'presences', 'formateur', 'documents', 'settings'],
  views: [
    'registrations',
    'registration_sessions',
    'registration_journal',
    'registration_checkins',
    'registration_journey',
    'registration_cnt',
    'documents',
  ],
};

export const DEFAULT_ADMIN_PERMISSIONS: AdminAccessPermissions = {
  sections: [...ALL_ADMIN_SECTIONS],
  views: [...ALL_ADMIN_VIEWS],
};

export const DEFAULT_ADMIN_ACCESS_PROFILES: Array<
  Pick<AdminAccessProfile, 'id' | 'key' | 'label' | 'description' | 'role' | 'permissions' | 'systemProfile'>
> = [
  {
    id: 'profile-admin-full',
    key: 'admin_full',
    label: 'Administrateur complet',
    description: "Accès complet à toutes les rubriques et tous les onglets du back-office.",
    role: 'admin',
    permissions: DEFAULT_ADMIN_PERMISSIONS,
    systemProfile: true,
  },
  {
    id: 'profile-secretary-standard',
    key: 'secretary_standard',
    label: 'Secrétariat standard',
    description: 'Suivi quotidien des inscriptions, du Jour J, des documents et du parcours formateur.',
    role: 'secretary',
    permissions: DEFAULT_SECRETARY_PERMISSIONS,
    systemProfile: true,
  },
];

export const ADMIN_PERMISSION_GROUPS: Array<{
  section: AdminSidebarSection;
  label: string;
  views: Array<{ value: AdminPermissionView; label: string }>;
}> = [
  {
    section: 'dashboard',
    label: 'Tableau de bord',
    views: [
      { value: 'registrations', label: 'Vue d’ensemble' },
      { value: 'registration_sessions', label: 'Sessions' },
      { value: 'registration_journal', label: 'Journal documentaire' },
      { value: 'registration_checkins', label: 'Check-in' },
      { value: 'registration_journey', label: 'Déroulé du Jour J' },
      { value: 'registration_cnt', label: 'CNT' },
    ],
  },
  {
    section: 'content',
    label: 'Contenu du site',
    views: [{ value: 'media', label: 'Contenu' }],
  },
  {
    section: 'formations',
    label: 'Formations',
    views: [
      { value: 'browse', label: 'Catalogue' },
      { value: 'create', label: 'Création / édition' },
    ],
  },
  {
    section: 'inscriptions',
    label: 'Inscriptions',
    views: [
      { value: 'registrations', label: 'Vue d’ensemble' },
      { value: 'registration_sessions', label: 'Sessions' },
    ],
  },
  {
    section: 'presences',
    label: 'Parcours Jour J candidats',
    views: [
      { value: 'registration_checkins', label: 'Check-in' },
      { value: 'registration_journey', label: 'Déroulé du Jour J' },
      { value: 'registration_cnt', label: 'CNT' },
      { value: 'registration_journal', label: 'Journal documentaire' },
    ],
  },
  {
    section: 'formateur',
    label: 'Parcours Jour J formateur',
    views: [],
  },
  {
    section: 'documents',
    label: 'Documents',
    views: [{ value: 'documents', label: 'Base documentaire' }],
  },
  {
    section: 'users',
    label: 'Utilisateurs',
    views: [
      { value: 'directory', label: 'Répertoire' },
      { value: 'accounts', label: 'Comptes' },
    ],
  },
  {
    section: 'qualiopi',
    label: 'Qualiopi',
    views: [{ value: 'qualiopi', label: 'Pilotage Qualiopi' }],
  },
  {
    section: 'settings',
    label: 'Paramètres',
    views: [],
  },
];

export function normalizeAdminPermissions(
  value: unknown,
  fallbackRole: AdminRole = 'secretary'
): AdminAccessPermissions {
  const fallback = fallbackRole === 'admin' ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_SECRETARY_PERMISSIONS;
  const candidate = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const sections = Array.isArray(candidate.sections)
    ? candidate.sections.filter((item): item is AdminSidebarSection => typeof item === 'string' && ALL_ADMIN_SECTIONS.includes(item as AdminSidebarSection))
    : [];
  const views = Array.isArray(candidate.views)
    ? candidate.views.filter((item): item is AdminPermissionView => typeof item === 'string' && ALL_ADMIN_VIEWS.includes(item as AdminPermissionView))
    : [];

  return {
    sections: Array.isArray(candidate.sections) ? sections : [...fallback.sections],
    views: Array.isArray(candidate.views) ? views : [...fallback.views],
  };
}

export function hasAdminSectionAccess(session: AdminSession | null, section: AdminSidebarSection) {
  if (!session) {
    return false;
  }

  return session.permissions.sections.includes(section);
}

export function hasAdminViewAccess(session: AdminSession | null, view: AdminPermissionView) {
  if (!session) {
    return false;
  }

  return session.permissions.views.includes(view);
}
