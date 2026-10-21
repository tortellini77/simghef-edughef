import type { CatalogSiteVariant } from '../types';

export type SiteVariant = 'simghef' | 'edughef' | 'conferences';
export type HistoricalCatalogSiteVariant = CatalogSiteVariant | 'soirees';

interface SiteVariantLinks {
  edughefUrl: string;
  simghefUrl: string;
  conferencesUrl: string;
}

interface SiteVariantConfig {
  variant: SiteVariant;
  brandName: string;
  shortBrandName: string;
  logoFallback: string;
  catalogLabel: string;
  catalogLabelPlural: string;
  portalLinks: SiteVariantLinks;
  requiresVisitorProfile: boolean;
}

const DEFAULT_PORTAL_LINKS: SiteVariantLinks = {
  edughefUrl: 'https://edughef.tortellini.ovh',
  simghefUrl: 'https://simghef.tortellini.ovh',
  conferencesUrl: 'https://edughef.conferences.tortellini.ovh',
};

const SITE_VARIANT_CONFIGS: Record<SiteVariant, SiteVariantConfig> = {
  simghef: {
    variant: 'simghef',
    brandName: 'SIMGHEF',
    shortBrandName: 'SIMGHEF',
    logoFallback: 'SG',
    catalogLabel: 'Formation',
    catalogLabelPlural: 'Formations',
    portalLinks: DEFAULT_PORTAL_LINKS,
    requiresVisitorProfile: true,
  },
  edughef: {
    variant: 'edughef',
    brandName: 'EduGHEF',
    shortBrandName: 'EduGHEF',
    logoFallback: 'EG',
    catalogLabel: 'Parcours',
    catalogLabelPlural: 'Parcours',
    portalLinks: DEFAULT_PORTAL_LINKS,
    requiresVisitorProfile: false,
  },
  conferences: {
    variant: 'conferences',
    brandName: 'EduGHEF Conférences',
    shortBrandName: 'EduGHEF',
    logoFallback: 'ES',
    catalogLabel: 'Conférence',
    catalogLabelPlural: 'Conférences',
    portalLinks: DEFAULT_PORTAL_LINKS,
    requiresVisitorProfile: false,
  },
};

function normalizeVariant(value: string | undefined): SiteVariant {
  if (value === 'edughef' || value === 'conferences' || value === 'simghef') {
    return value;
  }

  if (value === 'soirees') {
    return 'conferences';
  }

  return 'simghef';
}

export function normalizeCatalogSiteVariant(value: unknown): CatalogSiteVariant {
  if (value === 'conferences' || value === 'soirees') {
    return 'conferences';
  }

  return 'simghef';
}

export function isHistoricalCatalogSiteVariant(value: unknown): value is HistoricalCatalogSiteVariant {
  return value === 'simghef' || value === 'conferences' || value === 'soirees';
}

export function getSiteVariant(): SiteVariant {
  return normalizeVariant(import.meta.env.VITE_SITE_VARIANT);
}

export function getSiteVariantConfig(): SiteVariantConfig {
  return SITE_VARIANT_CONFIGS[getSiteVariant()];
}

export function isEdughefPortalVariant() {
  return getSiteVariant() === 'edughef';
}

export function isConferencesVariant() {
  return getSiteVariant() === 'conferences';
}

export function isSoireesVariant() {
  return isConferencesVariant();
}

export function getPublicCatalogPath() {
  return isConferencesVariant() ? '/conferences' : '/formations';
}

export function getLegacyPublicCatalogPath() {
  return '/formations';
}

export function getPublicCatalogDetailPath(slug: string) {
  return `${isConferencesVariant() ? '/conference' : '/formation'}/${slug}`;
}

export function getLegacyPublicCatalogDetailPath(slug: string) {
  return `/formation/${slug}`;
}
