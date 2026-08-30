import ThemeToggle from '../ThemeToggle';
import { useTheme } from '../../lib/useTheme';
import { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, RefreshCcw } from 'lucide-react';
import { AdminSession } from '../../types';
import { AdminSection } from './adminTypes';
import { getSiteVariantConfig } from '../../lib/siteVariant';

interface AdminLayoutNavItem {
  section: string;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
}

interface AdminLayoutProps {
  adminSession: AdminSession;
  navItems: AdminLayoutNavItem[];
  currentSection: AdminSection;
  currentMeta: {
    eyebrow: string;
    title: string;
    description: string;
  };
  currentSectionIcon: React.ComponentType<{ className?: string }>;
  showResetButton?: boolean;
  onReset?: () => void;
  onLogout: () => void;
  onNavItemSelect?: (item: AdminLayoutNavItem) => void;
  dashboardOverview?: ReactNode;
  children: ReactNode;
}

export default function AdminLayout({
  adminSession,
  navItems,
  currentSection,
  currentMeta,
  currentSectionIcon: CurrentSectionIcon,
  showResetButton = false,
  onReset,
  onLogout,
  onNavItemSelect,
  dashboardOverview,
  children,
}: AdminLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const brandTitle = isSoireesSite ? 'EduGHEF Conférences Admin' : `${siteConfig.shortBrandName} Admin`;
  const brandBadgeClassName = isSoireesSite
    ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-emerald-500 text-[#261c0c]'
    : 'bg-gradient-to-br from-cyan-400 to-blue-600 text-white';
  const handleNavItemClick = (event: MouseEvent<HTMLAnchorElement>, item: AdminLayoutNavItem) => {
    if (!onNavItemSelect) {
      return;
    }

    event.preventDefault();
    onNavItemSelect(item);
  };

  return (
    <div className="admin-theme-shell flex h-screen overflow-hidden overscroll-none bg-[var(--bg-root)]">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-white/5 bg-[var(--bg-surface)] lg:flex">
        <div className="flex h-14 items-center gap-2 border-b border-white/5 px-4">
          <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${brandBadgeClassName}`}>
            <span className="text-xs font-bold">{siteConfig.logoFallback}</span>
          </div>
          <span className="text-sm font-bold text-white">{brandTitle}</span>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={(event) => handleNavItemClick(event, item)}
                className={`nav-item ${item.isActive ? 'active' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="text-xs">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/5 p-3">
          <div className="flex items-center gap-2 px-2 py-1">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[var(--tx-1)]">
                {adminSession.label || adminSession.username}
              </div>
              <div className="truncate text-xs font-medium text-[var(--tx-2)]">{adminSession.username}</div>
              <div className="text-xs text-white/30">
                {adminSession.profileLabel || (adminSession.role === 'admin' ? 'Administrateur' : 'Secrétaire')}
              </div>
            </div>
          </div>
          <button onClick={onLogout} className="nav-item w-full text-red-400 hover:bg-[var(--badge-err-bg)] hover:text-red-400">
            <LogOut className="h-4 w-4" />
            <span className="text-xs">Déconnexion</span>
          </button>
        </div>
        <div className="p-3 border-t border-[var(--sidebar-bd)]">
          <ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" className="w-full justify-center" />
        </div>
      </aside>

      <div className="flex-1 overflow-auto overscroll-y-contain bg-[var(--bg-root)]">
        <div className="mb-4 flex gap-2 overflow-x-auto px-3 pb-1 pt-3 lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={(event) => handleNavItemClick(event, item)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium transition ${
                  item.isActive
                    ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent)]'
                    : 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <main className="min-h-full bg-[var(--bg-root)] p-6">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="rounded-[1.1rem] bg-[var(--accent-subtle)] p-3 text-[var(--accent)] ring-1 ring-[var(--accent-border)]">
                <CurrentSectionIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]/85">
                  {currentMeta.eyebrow}
                </p>
                <h1 className="mt-2 text-2xl font-bold text-[var(--tx-1)] sm:text-[2rem]">{currentMeta.title}</h1>
              </div>
            </div>

            <div className="hidden flex-wrap items-center gap-2 xl:flex">
              <span className="inline-flex items-center rounded-full border border-cyan-500/20 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-[var(--accent)]">
                {adminSession.label || adminSession.username}
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-medium text-[var(--tx-2)]">
                {adminSession.profileLabel || (adminSession.role === 'admin' ? 'Administrateur' : 'Secrétaire')}
              </span>
              {showResetButton && onReset ? (
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-500/20 bg-[var(--badge-err-bg)] px-4 py-2 text-sm font-medium text-red-300 hover:bg-[var(--badge-err-bg)]"
                >
                  <RefreshCcw className="h-4 w-4" />
                  Réinitialiser
                </button>
              ) : null}
            </div>
          </div>

          {currentSection === 'dashboard' ? dashboardOverview : null}

          {children}
        </main>
      </div>
    </div>
  );
}
