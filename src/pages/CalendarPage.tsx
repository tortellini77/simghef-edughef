import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ArrowUpRight, BookOpenText, CalendarDays, Clock3, ListFilter, Loader2, MapPin, UsersRound } from 'lucide-react';
import { ReactNode, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ProgramTags from '../components/ProgramTags';
import RevealOnScroll from '../components/RevealOnScroll';
import { getPublicCatalogDetailPath, getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import { getDisplaySeatAvailability } from '../lib/siteVariantTraining';
import { getSessionTotals } from '../lib/storage';
import { TRAINING_CATEGORY_OPTIONS } from '../lib/themeStyles';
import { TrainingCategory, TrainingProgram, VisitorProfile } from '../types';

interface CalendarPageProps {
  programs: TrainingProgram[];
  profile: VisitorProfile | null;
  isCatalogLoading: boolean;
}

interface SessionEntry {
  program: TrainingProgram;
  session: TrainingProgram['sessions'][number];
}

function profileLabel(profile: VisitorProfile | null) {
  if (!profile) return 'Profil à préciser';
  const discipline = profile.discipline === 'medical' ? 'médical' : 'paramédical';
  return profile.organization === 'ghef' ? discipline + ' GHEF' : discipline + ' hors GHEF';
}

function formatAvailability(session: TrainingProgram['sessions'][number], profile: VisitorProfile | null) {
  if (!profile && !isSoireesVariant()) return null;
  const availability = getDisplaySeatAvailability(session, profile) ?? getSessionTotals(session);
  const count = availability.total > 1 ? 's' : '';
  if (isSoireesVariant()) {
    return availability.available + '/' + availability.total + ' place' + count + ' disponible' + (availability.available > 1 ? 's' : '');
  }
  return availability.available + '/' + availability.total + ' place' + count + ' pour votre profil';
}

export default function CalendarPage({ programs, profile, isCatalogLoading }: CalendarPageProps) {
  const siteConfig = getSiteVariantConfig();
  const [categoryFilter, setCategoryFilter] = useState<TrainingCategory | 'all'>('all');
  const [programFilter, setProgramFilter] = useState('all');
  const [siteFilter, setSiteFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available'>('all');

  const allSessions = useMemo(
    () => programs.flatMap((program) => program.sessions.map((session) => ({ program, session }))),
    [programs]
  );
  const availableSites = useMemo(
    () => Array.from(new Set(allSessions.map(({ session }) => session.site).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fr')),
    [allSessions]
  );
  const availablePrograms = useMemo(() => [...programs].sort((a, b) => a.title.localeCompare(b.title, 'fr')), [programs]);
  const visibleSessions = useMemo(
    () => allSessions
      .filter(({ program, session }) => {
        if (categoryFilter !== 'all' && program.category !== categoryFilter) return false;
        if (programFilter !== 'all' && program.id !== programFilter) return false;
        if (siteFilter !== 'all' && session.site !== siteFilter) return false;
        return !profile || availabilityFilter !== 'available' || (getDisplaySeatAvailability(session, profile) ?? getSessionTotals(session)).available > 0;
      })
      .sort((a, b) => a.session.date.localeCompare(b.session.date) || a.session.startTime.localeCompare(b.session.startTime) || a.program.title.localeCompare(b.program.title, 'fr')),
    [allSessions, availabilityFilter, categoryFilter, profile, programFilter, siteFilter]
  );
  const sessionsByMonth = useMemo(() => {
    const groups = new Map<string, SessionEntry[]>();
    visibleSessions.forEach((entry) => {
      const key = entry.session.date.slice(0, 7);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    });
    return Array.from(groups.entries()).map(([key, sessions]) => ({
      key,
      label: format(new Date(key + '-01T12:00:00'), 'LLLL yyyy', { locale: fr }),
      sessions,
    }));
  }, [visibleSessions]);
  const hasFilters = categoryFilter !== 'all' || programFilter !== 'all' || siteFilter !== 'all' || availabilityFilter !== 'all';
  const resetFilters = () => {
    setCategoryFilter('all');
    setProgramFilter('all');
    setSiteFilter('all');
    setAvailabilityFilter('all');
  };

  return (
    <main className="public-site-shell site-page-enter page-bg-gradient">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <RevealOnScroll as="section" className="relative overflow-hidden rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-[0_16px_42px_rgba(2,6,23,0.18)] sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.12),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.10),_transparent_28%)]" />
          <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-subtle)] px-3 py-1 text-xs font-bold text-[var(--accent)] ring-1 ring-[var(--accent-border)]">
                <CalendarDays className="h-3.5 w-3.5" /> Agenda des sessions
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--tx-1)] sm:text-4xl">
                Toutes les {siteConfig.catalogLabelPlural.toLowerCase()}, mois par mois
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--tx-2)] sm:text-base sm:leading-7">
                Retrouvez l’ensemble des sessions dans une liste continue, avec les thématiques et les places adaptées à votre profil.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:w-[32rem]">
              <AgendaStat label={siteConfig.catalogLabelPlural} value={isCatalogLoading && programs.length === 0 ? '—' : programs.length} icon={<BookOpenText className="h-4 w-4" />} />
              <AgendaStat label="Sessions" value={isCatalogLoading && programs.length === 0 ? '—' : allSessions.length} icon={<CalendarDays className="h-4 w-4" />} />
              <AgendaStat label="Visibles" value={isCatalogLoading && programs.length === 0 ? '—' : visibleSessions.length} icon={<UsersRound className="h-4 w-4" />} />
            </div>
          </div>

          <div className="relative mt-7 rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--tx-1)]">
              <ListFilter className="h-4 w-4 text-[var(--accent)]" /> Filtrer l’agenda
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              {!isSoireesVariant() ? (
                <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
                  Domaine
                  <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as TrainingCategory | 'all')} className="select min-w-48 text-sm">
                    <option value="all">Tous les domaines</option>
                    {TRAINING_CATEGORY_OPTIONS.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                  </select>
                </label>
              ) : null}
              <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
                Thématique
                <select value={programFilter} onChange={(event) => setProgramFilter(event.target.value)} className="select min-w-60 text-sm">
                  <option value="all">Toutes les thématiques</option>
                  {availablePrograms.map((program) => <option key={program.id} value={program.id}>{program.title}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
                Site
                <select value={siteFilter} onChange={(event) => setSiteFilter(event.target.value)} className="select min-w-44 text-sm">
                  <option value="all">Tous les sites</option>
                  {availableSites.map((site) => <option key={site} value={site}>{site}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
                Disponibilité
                <select
                  value={availabilityFilter}
                  onChange={(event) => setAvailabilityFilter(event.target.value as 'all' | 'available')}
                  disabled={!profile && !isSoireesVariant()}
                  className="select min-w-52 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <option value="all">Toutes les sessions</option>
                  <option value="available">Places disponibles</option>
                </select>
              </label>
              {hasFilters ? <button type="button" onClick={resetFilters} className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--accent)] transition hover:bg-[var(--accent-subtle)]">Réinitialiser</button> : null}
            </div>
          </div>
        </RevealOnScroll>

        <RevealOnScroll as="section" delay={50} className="mt-7">
          {isCatalogLoading && programs.length === 0 ? (
            <div role="status" aria-live="polite" className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-5 py-10 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-bold text-[var(--tx-1)]">Chargement de l’agenda</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--tx-2)]">Les sessions sont en cours de récupération. Elles apparaîtront automatiquement, sans actualiser la page.</p>
            </div>
          ) : <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-[var(--tx-1)]">Programme des formations</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--tx-2)]">
                {profile ? 'Affichage des capacités correspondant à votre profil ' + profileLabel(profile) + '.' : 'Choisissez votre profil depuis le catalogue pour voir les capacités qui vous correspondent.'}
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded-full bg-[var(--card-bg)] px-3 py-1 text-sm font-semibold text-[var(--tx-2)]">
              {visibleSessions.length} session{visibleSessions.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="space-y-8">
            {sessionsByMonth.map(({ key, label, sessions }) => (
              <section key={key} aria-labelledby={'month-' + key}>
                <div className="mb-3 flex items-center gap-3">
                  <h3 id={'month-' + key} className="capitalize text-xl font-bold text-[var(--tx-1)]">{label}</h3>
                  <span className="rounded-full bg-[var(--accent-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">
                    {sessions.length} session{sessions.length > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="overflow-hidden rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)]">
                  {sessions.map(({ program, session }) => (
                    <Link key={session.id} to={`${getPublicCatalogDetailPath(program.slug)}?register=1&session=${encodeURIComponent(session.id)}`} className="group grid gap-4 border-b border-[var(--bd)] p-4 transition last:border-b-0 hover:bg-[var(--bg-raised)] sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-center sm:p-5">
                      <div className="flex items-center gap-3 text-sm text-[var(--tx-2)]">
                        <CalendarDays className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                        <div>
                          <p className="font-bold capitalize text-[var(--tx-1)]">{format(new Date(session.date + 'T12:00:00'), 'EEEE d', { locale: fr })}</p>
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--tx-3)]"><Clock3 className="h-3.5 w-3.5" />{session.startTime} – {session.endTime}</p>
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[var(--tx-1)] group-hover:text-[var(--accent)]">{program.title}</p>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--tx-3)] transition group-hover:text-[var(--accent)]" />
                        </div>
                        <ProgramTags category={program.category} subcategories={program.subcategories} size="xs" className="mt-2" />
                        <p className="mt-2 inline-flex items-center gap-1 text-sm text-[var(--tx-3)]"><MapPin className="h-3.5 w-3.5" />{session.site}{session.room ? ' · ' + session.room : ''}</p>
                      </div>
                      {formatAvailability(session, profile) ? (
                        <div className="justify-self-start rounded-xl bg-[var(--accent-subtle)] px-3 py-2 text-sm font-semibold text-[var(--accent)] ring-1 ring-[var(--accent-border)] sm:justify-self-end">
                          {formatAvailability(session, profile)}
                        </div>
                      ) : (
                        <div className="justify-self-start rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--accent)] sm:justify-self-end">
                          Choisissez votre profil pour voir les places
                        </div>
                      )}
                    </Link>
                  ))}
                </div>
              </section>
            ))}
            {sessionsByMonth.length === 0 ? <div className="rounded-2xl border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] px-5 py-12 text-center text-sm leading-6 text-[var(--tx-3)]">Aucune session ne correspond aux filtres choisis.</div> : null}
          </div>
          </>}
        </RevealOnScroll>
      </div>
    </main>
  );
}

function AgendaStat({ label, value, icon }: { label: string; value: number | string; icon: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-3 shadow-sm">
      <div className="flex items-center gap-2 text-[var(--accent)]">{icon}<span className="text-xs font-semibold text-[var(--tx-3)]">{label}</span></div>
      <p className="mt-2 text-xl font-bold tabular-nums text-[var(--tx-1)]">{value}</p>
    </div>
  );
}
