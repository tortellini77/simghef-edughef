export const ALL_ADMIN_SECTIONS = [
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

export const ALL_ADMIN_VIEWS = [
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

export const DEFAULT_SECRETARY_PERMISSIONS = {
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

export const DEFAULT_ADMIN_PERMISSIONS = {
  sections: [...ALL_ADMIN_SECTIONS],
  views: [...ALL_ADMIN_VIEWS],
};

export const DEFAULT_ADMIN_ACCESS_PROFILES = [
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

export function normalizeAdminPermissions(value, fallbackRole = 'secretary') {
  const fallback = fallbackRole === 'admin' ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_SECRETARY_PERMISSIONS;
  const candidate = value && typeof value === 'object' ? value : {};
  const sections = Array.isArray(candidate.sections)
    ? candidate.sections.filter((item) => typeof item === 'string' && ALL_ADMIN_SECTIONS.includes(item))
    : [];
  const views = Array.isArray(candidate.views)
    ? candidate.views.filter((item) => typeof item === 'string' && ALL_ADMIN_VIEWS.includes(item))
    : [];

  return {
    sections: Array.isArray(candidate.sections) ? sections : [...fallback.sections],
    views: Array.isArray(candidate.views) ? views : [...fallback.views],
  };
}
