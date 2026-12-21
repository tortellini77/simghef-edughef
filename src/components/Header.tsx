import ThemeToggle from './ThemeToggle';
import { useTheme } from '../lib/useTheme';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Activity, ArrowUpRight, Calendar, ChevronDown, LayoutGrid, LogIn, Menu, ShieldCheck, Trophy, Users, X } from 'lucide-react';
import { getProfileLabel } from '../lib/storage';
import { getPublicCatalogPath, getSiteVariantConfig, isEdughefPortalVariant, isSoireesVariant } from '../lib/siteVariant';
import { getDefaultSiteEventForVariant, getDefaultSiteMediaForVariant } from '../lib/siteVariantTemplates';
import { AdminSession, AdminTemplates, UserSession, VisitorProfile } from '../types';

interface HeaderProps {
  adminSession?: AdminSession | null;
  userSession?: UserSession | null;
  templates?: AdminTemplates | null;
  profile?: VisitorProfile | null;
  onProfileChangeRequest?: () => void;
}

interface NavigationItem {
  href: string;
  label: string;
  icon: typeof LayoutGrid;
  isActive: (pathname: string) => boolean;
  conferencesOnly?: boolean;
  visibilityKey?: 'events';
}

const NAV_ITEMS: readonly NavigationItem[] = [
  {
    href: '/',
    label: 'Accueil',
    icon: LayoutGrid,
    isActive: (pathname: string) => pathname === '/',
    conferencesOnly: true,
  },
  {
    href: '/formations',
    label: 'Formations',
    icon: LayoutGrid,
    isActive: (pathname: string) => pathname.startsWith('/formations') || pathname.startsWith('/formation/'),
  },
  {
    href: '/agenda',
    label: 'Agenda',
    icon: Calendar,
    isActive: (pathname: string) => pathname.startsWith('/agenda'),
  },
  {
    href: '/resultats',
    label: 'Résultats',
    icon: Trophy,
    isActive: (pathname: string) => pathname.startsWith('/resultats'),
  },
  {
    href: '/evenements',
    label: 'Évènements',
    icon: Activity,
    isActive: (pathname: string) => pathname.startsWith('/evenements'),
    visibilityKey: 'events',
  },
];

export default function Header({ adminSession, userSession, templates, profile, onProfileChangeRequest }: HeaderProps) {
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const discoverMenuRef = useRef<HTMLDivElement | null>(null);
  const siteConfig = getSiteVariantConfig();
  const isPortalVariant = isEdughefPortalVariant();

  const siteMedia = templates?.siteMedia ?? getDefaultSiteMediaForVariant();
  const siteEvent = templates?.siteEvent ?? getDefaultSiteEventForVariant();
  const logoUrl = siteMedia.headerLogoUrl?.trim() || '';
  const logoAlt = siteMedia.headerLogoAlt?.trim() || `Logo ${siteConfig.brandName}`;
  const showProfileTools = siteConfig.requiresVisitorProfile;
  const catalogPath = getPublicCatalogPath();
  const visibleNavItems = NAV_ITEMS
    .filter((item) => !item.conferencesOnly || siteConfig.variant === 'conferences')
    .filter((item) => item.visibilityKey !== 'events' || siteEvent.isVisible !== false)
    .map((item) =>
      item.href === '/formations'
        ? {
            ...item,
            href: catalogPath,
            label: siteConfig.variant === 'conferences' ? 'Conférences' : siteConfig.catalogLabelPlural,
            isActive: (pathname: string) =>
              isSoireesVariant()
                ? pathname.startsWith('/conferences') || pathname.startsWith('/conference/')
                : pathname.startsWith('/formations') || pathname.startsWith('/formation/'),
          }
        : item
    );
  const profileLabel = profile ? getProfileLabel(profile) : 'Visiteur simple';
  const primaryNavItems = visibleNavItems.filter((item) => item.href !== '/resultats' && item.href !== '/evenements');
  const discoveryNavItems = visibleNavItems.filter((item) => item.href === '/resultats' || item.href === '/evenements');
  const currentLocation = `${location.pathname}${location.search}${location.hash}`;
  const loginRouteTarget = {
    pathname: '/compte',
    search: `?returnTo=${encodeURIComponent(currentLocation)}`,
  };
  const edughefPortalUrl = siteConfig.portalLinks.edughefUrl;
  const accountSpacePath = userSession?.accountRole === 'trainer' ? '/formateur' : '/compte';
  const accountSpaceLabel = userSession?.accountRole === 'trainer' ? 'Portail formateur' : 'Mon espace';

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (discoverMenuRef.current && !discoverMenuRef.current.contains(event.target as Node)) {
        setDiscoverOpen(false);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  return (
    <header className="site-header sticky top-0 z-40 border-b border-[var(--header-bd)] bg-[var(--header-bg)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center gap-4">
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            {logoUrl ? (
              <img src={logoUrl} alt={logoAlt} className="h-8 w-auto" />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600">
                <span className="text-xs font-bold text-[var(--tx-1)]">{siteConfig.logoFallback}</span>
              </div>
            )}
            <span className="text-sm font-bold tracking-tight text-[var(--tx-1)]">{siteConfig.shortBrandName}</span>
          </Link>

          {!isPortalVariant ? (
            <nav className="hidden flex-1 items-center gap-1 xl:flex">
            {primaryNavItems.map(({ href, label, icon: Icon, isActive }) => {
              const active = isActive(location.pathname);

              return (
                <Link
                  key={href}
                  to={href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'border border-cyan-500/20 bg-[var(--accent)]/10 text-[var(--accent)]'
                      : 'text-[var(--tx-3)] hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
            {discoveryNavItems.length > 0 ? (
              <div
                ref={discoverMenuRef}
                className="relative ml-1"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setDiscoverOpen(false);
                  }
                }}
              >
                <button
                  type="button"
                  onClick={() => setDiscoverOpen((current) => !current)}
                  aria-expanded={discoverOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--tx-3)] transition hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
                >
                  Découvrir
                  <ChevronDown className={`h-4 w-4 transition ${discoverOpen ? 'rotate-180' : ''}`} />
                </button>
                {discoverOpen ? (
                  <div role="menu" className="absolute left-0 top-full z-50 mt-2 min-w-48 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-2 shadow-[0_18px_42px_rgba(2,6,23,0.22)]">
                  {discoveryNavItems.map(({ href, label, icon: Icon }) => (
                    <Link key={href} to={href} role="menuitem" onClick={() => setDiscoverOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--tx-2)] hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]">
                      <Icon className="h-4 w-4" />
                      {label}
                    </Link>
                  ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <a
              href={edughefPortalUrl}
              className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-1.5 text-sm font-medium text-[var(--accent)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-hover)]"
            >
              Vers EduGHEF
              <ArrowUpRight className="h-4 w-4" />
            </a>
            </nav>
          ) : <div className="hidden flex-1 xl:block" />}

          {!isPortalVariant ? (
          <div className="ml-auto hidden items-center gap-2 xl:flex">
            {showProfileTools ? (
              <button
                type="button"
                onClick={onProfileChangeRequest}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--bd)] px-3 py-1.5 text-sm text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="max-w-[10rem] truncate">{profileLabel}</span>
              </button>
            ) : null}
            {userSession ? (
              <Link
                to={accountSpacePath}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--bd)] px-3 py-1.5 text-sm text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <Users className="h-4 w-4" />
                {accountSpaceLabel}
              </Link>
            ) : adminSession?.role === 'admin' || adminSession?.role === 'secretary' ? (
              <Link
                to="/admin"
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-hover)]"
              >
                Administration
              </Link>
            ) : (
              <Link
                to={loginRouteTarget}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--bd)] px-3 py-1.5 text-sm text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <LogIn className="h-4 w-4" />
                Connexion
              </Link>
            )}
          </div>
          ) : <div className="ml-auto hidden xl:block" />}

          <ThemeToggle theme={theme} onToggle={toggleTheme} size="md" className={isPortalVariant ? "ml-auto" : "hidden xl:inline-flex"} />
          {!isPortalVariant ? <button
            type="button"
            onClick={() => setMobileOpen((current) => !current)}
            className="ml-auto rounded-lg p-2 text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)] xl:hidden"
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button> : null}
        </div>
      </div>

      {mobileOpen && !isPortalVariant ? (
        <div className="space-y-1 border-t border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-3 xl:hidden">
          {visibleNavItems.map(({ href, label, icon: Icon, isActive }) => {
            const active = isActive(location.pathname);

            return (
              <Link
                key={href}
                to={href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-[var(--accent)]/10 text-[var(--accent)]' : 'text-[var(--tx-2)] hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
          <a
            href={edughefPortalUrl}
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--accent)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--accent-hover)]"
          >
            <ArrowUpRight className="h-4 w-4" />
            Vers EduGHEF
          </a>
          <div className="border-t border-[var(--bd)] pt-2">
            <div className="flex items-center justify-between px-3 py-2.5 text-sm font-medium text-[var(--tx-2)]">
              Apparence
              <ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" />
            </div>
            {showProfileTools ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onProfileChangeRequest?.();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <ShieldCheck className="h-4 w-4" />
                {profileLabel}
              </button>
            ) : null}
            {userSession ? (
              <Link
                to={accountSpacePath}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <Users className="h-4 w-4" />
                {accountSpaceLabel}
              </Link>
            ) : adminSession?.role === 'admin' || adminSession?.role === 'secretary' ? (
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--accent)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--accent)]"
              >
                <Users className="h-4 w-4" />
                Administration
              </Link>
            ) : (
              <Link
                to={loginRouteTarget}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <LogIn className="h-4 w-4" />
                Connexion
              </Link>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
