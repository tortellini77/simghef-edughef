import {
  addMonths,
  addYears,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  setMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subYears,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  ArrowUpRight,
  BookOpenText,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers3,
  MapPin,
} from 'lucide-react';
import { ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import ProgramTags from '../components/ProgramTags';
import RevealOnScroll from '../components/RevealOnScroll';
import { getPublicCatalogDetailPath, getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import { getDisplaySeatAvailability } from '../lib/siteVariantTraining';
import { getSessionTotals } from '../lib/storage';
import {
  getCategoryStyle,
  getProgramStyleBundle,
  getSubcategoryStyle,
  TRAINING_CATEGORY_OPTIONS,
  TRAINING_SUBCATEGORY_OPTIONS,
} from '../lib/themeStyles';
import { TrainingCategory, TrainingProgram, VisitorProfile } from '../types';

interface CalendarPageProps {
  programs: TrainingProgram[];
  profile: VisitorProfile | null;
}

interface SessionEntry {
  program: TrainingProgram;
  session: TrainingProgram['sessions'][number];
}

interface PopoverState {
  key: string;
  sessions: SessionEntry[];
  anchorRect: {
    top: number;
    left: number;
    bottom: number;
    width: number;
    height: number;
  };
  position: {
    top: number;
    left: number;
  };
}

const measureAnchorRect = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();

  return {
    top: rect.top + window.scrollY,
    left: rect.left + window.scrollX,
    bottom: rect.bottom + window.scrollY,
    width: rect.width,
    height: rect.height,
  };
};

export default function CalendarPage({ programs, profile }: CalendarPageProps) {
  const siteConfig = getSiteVariantConfig();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<'month' | 'year'>('month');
  const [categoryFilter, setCategoryFilter] = useState<TrainingCategory | 'all'>('all');
  const [siteFilter, setSiteFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available'>('all');
  const [activePopover, setActivePopover] = useState<PopoverState | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const activeAnchorRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const allSessions = useMemo(
    () =>
      programs.flatMap((program) =>
        program.sessions.map((session) => ({
          program,
          session,
        }))
      ),
    [programs]
  );
  const availableSites = useMemo(
    () => Array.from(new Set(allSessions.map(({ session }) => session.site).filter(Boolean))).sort((left, right) => left.localeCompare(right, 'fr')),
    [allSessions]
  );
  const visibleSessions = useMemo(
    () =>
      allSessions.filter(({ program, session }) => {
        if (categoryFilter !== 'all' && program.category !== categoryFilter) {
          return false;
        }
        if (siteFilter !== 'all' && session.site !== siteFilter) {
          return false;
        }
        if (availabilityFilter === 'available') {
          const seat = getDisplaySeatAvailability(session, profile) ?? getSessionTotals(session);
          return seat.available > 0;
        }
        return true;
      }),
    [allSessions, availabilityFilter, categoryFilter, profile, siteFilter]
  );

  const sessionsByDate = useMemo(
    () =>
      visibleSessions.reduce<Record<string, SessionEntry[]>>((accumulator, entry) => {
        const key = entry.session.date;
        if (!accumulator[key]) {
          accumulator[key] = [];
        }
        accumulator[key].push(entry);
        return accumulator;
      }, {}),
    [visibleSessions]
  );

  const periodKey = view === 'month' ? format(currentDate, 'yyyy-MM') : format(currentDate, 'yyyy');
  const todayKey = format(new Date(), 'yyyy-MM-dd');

  const periodSessions = useMemo(
    () =>
      visibleSessions
        .filter(({ session }) =>
          view === 'month' ? session.date.startsWith(periodKey) : session.date.startsWith(`${periodKey}-`)
        )
        .sort((left, right) =>
          left.session.date.localeCompare(right.session.date) ||
          left.session.startTime.localeCompare(right.session.startTime) ||
          left.program.title.localeCompare(right.program.title)
        ),
    [periodKey, view, visibleSessions]
  );

  const upcomingSessions = useMemo(
    () =>
      [...visibleSessions]
        .filter(({ session }) => session.date >= todayKey)
        .sort((left, right) =>
          left.session.date.localeCompare(right.session.date) ||
          left.session.startTime.localeCompare(right.session.startTime) ||
          left.program.title.localeCompare(right.program.title)
        ),
    [todayKey, visibleSessions]
  );

  const upcomingHighlights = upcomingSessions.slice(0, 3);
  const groupedPeriodSessions = useMemo(() => {
    const groups = new Map<string, SessionEntry[]>();

    periodSessions.forEach((entry) => {
      const key = entry.session.date;
      const bucket = groups.get(key) ?? [];
      bucket.push(entry);
      groups.set(key, bucket);
    });

    return Array.from(groups.entries()).map(([date, sessions]) => ({
      date,
      sessions,
    }));
  }, [periodSessions]);

  const nextPeriod = () => {
    setCurrentDate((previousDate) => (view === 'month' ? addMonths(previousDate, 1) : addYears(previousDate, 1)));
  };

  const prevPeriod = () => {
    setCurrentDate((previousDate) => (view === 'month' ? subMonths(previousDate, 1) : subYears(previousDate, 1)));
  };

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closePopover = useCallback(() => {
    clearCloseTimer();
    activeAnchorRef.current = null;
    setActivePopover(null);
  }, [clearCloseTimer]);

  const scheduleClosePopover = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      activeAnchorRef.current = null;
      setActivePopover(null);
    }, 220);
  };

  const openPopover = (key: string, sessions: SessionEntry[], element: HTMLElement) => {
    clearCloseTimer();
    activeAnchorRef.current = element;
    const rect = measureAnchorRect(element);
    setActivePopover({
      key,
      sessions,
      anchorRect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      },
      position: {
        top: rect.bottom + 8,
        left: rect.left + rect.width / 2,
      },
    });
  };

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  useEffect(() => {
    if (!activePopover) {
      return;
    }

    const handleViewportChange = () => {
      const anchor = activeAnchorRef.current;
      if (!anchor || !anchor.isConnected) {
        closePopover();
        return;
      }

      setActivePopover((current) =>
        current
          ? {
              ...current,
              anchorRect: measureAnchorRect(anchor),
            }
          : current
      );
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target) || activeAnchorRef.current?.contains(target)) {
        return;
      }
      closePopover();
    };

    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [activePopover, closePopover]);

  useLayoutEffect(() => {
    if (!activePopover || !popoverRef.current) {
      return;
    }

    const rect = popoverRef.current.getBoundingClientRect();
    const viewportPadding = 12;
    const gap = 8;
    const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const minViewportTop = Math.max(headerBottom + gap, viewportPadding);
    const maxViewportTop = window.innerHeight - rect.height - viewportPadding;
    const maxViewportLeft = window.innerWidth - rect.width - viewportPadding;

    const anchorViewportTop = activePopover.anchorRect.top - window.scrollY;
    const anchorViewportLeft = activePopover.anchorRect.left - window.scrollX;
    const anchorViewportBottom = activePopover.anchorRect.bottom - window.scrollY;
    const anchorViewportCenterY = anchorViewportTop + activePopover.anchorRect.height / 2;
    const prefersBelow = anchorViewportCenterY <= window.innerHeight * 0.56;

    const belowTop = anchorViewportBottom + gap;
    const aboveTop = anchorViewportTop - rect.height - gap;

    let topViewport = prefersBelow ? belowTop : aboveTop;

    if (prefersBelow && topViewport > maxViewportTop) {
      topViewport = aboveTop;
    } else if (!prefersBelow && topViewport < minViewportTop) {
      topViewport = belowTop;
    }

    topViewport = Math.min(Math.max(topViewport, minViewportTop), Math.max(minViewportTop, maxViewportTop));

    let leftViewport = anchorViewportLeft + activePopover.anchorRect.width / 2 - rect.width / 2;
    leftViewport = Math.min(Math.max(leftViewport, viewportPadding), Math.max(viewportPadding, maxViewportLeft));

    const left = window.scrollX + leftViewport;
    const top = window.scrollY + topViewport;

    if (
      Math.abs(activePopover.position.left - left) > 1 ||
      Math.abs(activePopover.position.top - top) > 1
    ) {
      setActivePopover((current) =>
        current
          ? {
              ...current,
              position: {
                top,
                left,
              },
            }
          : current
      );
    }
  }, [activePopover]);

  const renderCalendarGrid = (date: Date, compact = false, interactive = true, hideOutsideMonthDays = false) => {
    const monthStart = startOfMonth(date);
    const monthEnd = endOfMonth(date);
    const calendarStart = startOfWeek(monthStart, { locale: fr });
    const calendarEnd = endOfWeek(monthEnd, { locale: fr });
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    return (
      <div className={`grid grid-cols-7 ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day) => (
          <div
            key={`${format(date, 'yyyy-MM')}-${day}`}
            className="calendar-weekday-header rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--tx-4)]"
          >
            {compact ? day.charAt(0) : day}
          </div>
        ))}

        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const daySessions = sessionsByDate[key] ?? [];
          const inCurrentMonth = isSameMonth(day, date);
          const isOutsideMonth = !inCurrentMonth;
          const isAnnualCompactOutsideMonth = hideOutsideMonthDays && !inCurrentMonth;
          const canOpenPopover = interactive && daySessions.length > 0 && inCurrentMonth;

          return (
            <div
              key={`${format(date, 'yyyy-MM')}-${key}`}
              role={canOpenPopover ? 'button' : undefined}
              tabIndex={canOpenPopover ? 0 : undefined}
              onMouseEnter={(event) => {
                if (!canOpenPopover) {
                  return;
                }
                openPopover(key, daySessions, event.currentTarget);
              }}
              onMouseLeave={() => {
                if (!canOpenPopover) {
                  return;
                }
                scheduleClosePopover();
              }}
              onClick={(event) => {
                if (!canOpenPopover) {
                  return;
                }
                openPopover(key, daySessions, event.currentTarget);
              }}
              onKeyDown={(event) => {
                if (!canOpenPopover || (event.key !== 'Enter' && event.key !== ' ')) {
                  return;
                }
                event.preventDefault();
                openPopover(key, daySessions, event.currentTarget);
              }}
              onFocus={(event) => {
                if (!canOpenPopover) {
                  return;
                }
                openPopover(key, daySessions, event.currentTarget);
              }}
              onBlur={() => {
                if (!canOpenPopover) {
                  return;
                }
                scheduleClosePopover();
              }}
              className={`calendar-day-cell group relative overflow-visible rounded-[1.35rem] px-3 py-3 outline-none transition ${
                compact ? 'min-h-[64px]' : 'min-h-[122px]'
              } ${
                isAnnualCompactOutsideMonth
                  ? 'calendar-day-cell--hidden-outside border-transparent bg-transparent text-transparent shadow-none'
                  : isOutsideMonth
                    ? 'calendar-day-cell--outside border-transparent bg-transparent text-[var(--tx-3)] shadow-none'
                    : 'border border-[var(--bd)] bg-[var(--bg-surface)] text-[var(--tx-3)] shadow-[0_10px_24px_rgba(2,6,23,0.24)]'
              } ${!isAnnualCompactOutsideMonth && isToday(day) ? 'calendar-day-cell--today border-cyan-300/40 bg-[var(--accent)]/10 shadow-[0_14px_30px_rgba(34,211,238,0.10)]' : ''} ${
                !isAnnualCompactOutsideMonth && !isOutsideMonth && daySessions.length > 0
                  ? 'cursor-pointer hover:-translate-y-0.5 hover:border-cyan-300/30 hover:shadow-[0_16px_32px_rgba(2,6,23,0.34)]'
                  : ''
              } ${activePopover?.key === key && !isAnnualCompactOutsideMonth && !isOutsideMonth ? 'ring-2 ring-[var(--badge-info-bd)] ring-inset' : ''}`}
            >
              {isAnnualCompactOutsideMonth ? null : (
                <>
                  <div className={`flex justify-between ${compact ? 'items-center gap-1' : 'items-start gap-2'}`}>
                    <span
                      className={`inline-flex items-center justify-center rounded-full ${
                        compact ? 'h-7 min-w-[1.75rem] text-xs' : 'h-8 min-w-[2rem] text-sm'
                      } ${isToday(day) ? 'bg-[var(--accent)] px-2 font-bold text-[var(--tx-1)]' : 'font-semibold text-inherit'}
                      }`}
                    >
                      {format(day, 'd')}
                    </span>
                    {!compact && daySessions.length > 0 && (
                      <span
                        title={`${daySessions.length} session${daySessions.length > 1 ? 's' : ''} programmée${daySessions.length > 1 ? 's' : ''}`}
                        className={`calendar-day-count inline-flex items-center justify-center rounded-full bg-[var(--bg-surface)] px-2 font-bold text-[var(--tx-1)] shadow-sm ${
                          compact ? 'h-5 min-w-[1.25rem] text-[9px]' : 'h-8 min-w-[2rem] text-xs'
                        }`}
                      >
                        {daySessions.length}
                      </span>
                    )}
                  </div>

                  {daySessions.length > 0 && !isOutsideMonth && (
                    <div className={`mt-3 flex flex-wrap items-center gap-1.5 ${compact ? 'justify-center' : ''}`}>
                      {daySessions.slice(0, compact ? 3 : 4).map(({ session, program }) => {
                        const { markerStyles, classificationLabel } = getProgramStyleBundle(program);
                        if (compact) {
                          return (
                            <span
                              key={`dot-${session.id}`}
                              className="calendar-day-marker inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-1.5 py-1 shadow-sm ring-1 ring-[var(--bd)]"
                              title={`${program.title} · ${classificationLabel}`}
                            >
                              {markerStyles.slice(0, 2).map((style, markerIndex) => (
                                <span
                                  key={`${session.id}-compact-${style.label}`}
                                  className={`rounded-full shadow-sm ring-1 ring-white ${
                                    markerIndex === 0 ? 'h-2 w-2' : 'h-1.5 w-1.5'
                                  } ${style.dotClassName}`}
                                />
                              ))}
                            </span>
                          );
                        }

                        return (
                          <span
                            key={`dot-${session.id}`}
                            className="calendar-day-marker inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2 py-1 shadow-sm ring-1 ring-[var(--bd)]"
                            title={`${program.title} · ${classificationLabel}`}
                          >
                            {markerStyles.slice(0, 3).map((style, markerIndex) => (
                              <span
                                key={`${session.id}-${style.label}`}
                                className={`rounded-full shadow-sm ring-1 ring-white ${
                                  markerIndex === 0 ? 'h-2.5 w-2.5' : 'h-1.5 w-1.5'
                                } ${style.dotClassName}`}
                              />
                            ))}
                          </span>
                        );
                      })}
                      {!compact && daySessions.length > 4 && (
                        <span className="text-[11px] font-semibold text-[var(--tx-3)]">
                          +{daySessions.length - 4}
                        </span>
                      )}
                    </div>
                  )}

                  {!compact && daySessions.length > 0 && inCurrentMonth && (
                    <p className="mt-3 line-clamp-2 text-[11px] leading-5 text-[var(--tx-3)]">
                      {daySessions
                        .slice(0, 2)
                        .map(({ program }) => program.title)
                        .join(' · ')}
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderYearView = (compactMonths = false) => {
    const months = Array.from({ length: 12 }, (_, index) => setMonth(currentDate, index));

    return (
      <div className={`grid gap-4 ${compactMonths ? 'grid-cols-1 sm:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'}`}>
        {months.map((monthDate) => (
          <div
            key={format(monthDate, 'yyyy-MM')}
            className={`calendar-month-card overflow-visible rounded-[1.55rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_12px_32px_rgba(2,6,23,0.10)] ${compactMonths ? 'p-3' : 'p-4'}`}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black uppercase tracking-[0.18em] text-[var(--tx-1)]">
                {format(monthDate, 'MMMM', { locale: fr })}
              </h3>
              <span
                title={`${allSessions.filter(({ session }) => session.date.startsWith(format(monthDate, 'yyyy-MM'))).length} session(s) programmée(s)`}
                className="calendar-month-count shrink-0 rounded-full bg-[var(--card-bg)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--tx-2)]"
              >
                {allSessions.filter(({ session }) => session.date.startsWith(format(monthDate, 'yyyy-MM'))).length}
              </span>
            </div>
            {renderCalendarGrid(monthDate, true, true, true)}
          </div>
        ))}
      </div>
    );
  };

  return (
    <main className="public-site-shell site-page-enter page-bg-gradient">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <RevealOnScroll
        as="section"
        className="relative overflow-hidden rounded-[1.5rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-[0_16px_42px_rgba(2,6,23,0.18)] backdrop-blur sm:p-8"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.12),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.10),_transparent_28%)]" />

        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-[var(--accent)]/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              <CalendarDays className="h-3.5 w-3.5" />
              Agenda
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--tx-1)] sm:text-4xl">
              Agenda des {siteConfig.catalogLabelPlural.toLowerCase()}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--tx-2)] sm:text-base sm:leading-7">
              Consultez les sessions programmées, visualisez les périodes d&apos;activité et accédez directement aux fiches
              de {siteConfig.catalogLabel.toLowerCase()} depuis une vue calendrier claire et structurée.
            </p>
          </div>

          <div className="hidden gap-3 md:grid md:grid-cols-3 xl:w-[32rem]">
            <AgendaStatCard label={siteConfig.catalogLabelPlural} value={programs.length} icon={<BookOpenText className="h-4 w-4" />} />
            <AgendaStatCard label="Sessions planifiées" value={allSessions.length} icon={<CalendarDays className="h-4 w-4" />} />
            <AgendaStatCard
              label={view === 'month' ? 'Sessions du mois' : 'Sessions de l’année'}
              value={periodSessions.length}
              icon={<Layers3 className="h-4 w-4" />}
            />
          </div>
        </div>

        <div className="relative mt-6 flex flex-col gap-4 rounded-[1.6rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-inner sm:mt-8 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setView('month')}
                aria-pressed={view === 'month'}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  view === 'month' ? 'bg-[var(--accent)] text-[var(--accent-text)] shadow-sm' : 'text-[var(--tx-2)] hover:bg-[var(--card-bg)]'
                }`}
              >
                Vue mensuelle
              </button>
              <button
                type="button"
                onClick={() => setView('year')}
                aria-pressed={view === 'year'}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  view === 'year' ? 'bg-[var(--accent)] text-[var(--accent-text)] shadow-sm' : 'text-[var(--tx-2)] hover:bg-[var(--card-bg)]'
                }`}
              >
                Vue annuelle
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setCurrentDate(new Date());
                setActivePopover(null);
              }}
              className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] transition hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
            >
              Aujourd&apos;hui
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 shadow-sm sm:justify-start">
            <button
              type="button"
              onClick={prevPeriod}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--tx-2)] transition hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              aria-label={view === 'month' ? 'Mois précédent' : 'Année précédente'}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="min-w-[10rem] text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--tx-3)]">
                {view === 'month' ? 'Période affichée' : 'Année affichée'}
              </p>
              <h2 className="mt-1 text-lg font-black capitalize text-[var(--tx-1)]">
                {view === 'month'
                  ? format(currentDate, 'MMMM yyyy', { locale: fr })
                  : format(currentDate, 'yyyy', { locale: fr })}
              </h2>
            </div>
            <button
              type="button"
              onClick={nextPeriod}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--tx-2)] transition hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              aria-label={view === 'month' ? 'Mois suivant' : 'Année suivante'}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative mt-4 flex flex-wrap items-end gap-3 border-t border-[var(--bd)] pt-4">
          {!isSoireesVariant() ? (
            <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
              Domaine
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as TrainingCategory | 'all')} className="select min-w-44 text-sm">
                <option value="all">Tous les domaines</option>
                {TRAINING_CATEGORY_OPTIONS.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
              </select>
            </label>
          ) : null}
          <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
            Site
            <select value={siteFilter} onChange={(event) => setSiteFilter(event.target.value)} className="select min-w-44 text-sm">
              <option value="all">Tous les sites</option>
              {availableSites.map((site) => <option key={site} value={site}>{site}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[var(--tx-3)]">
            Disponibilité
            <select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value as 'all' | 'available')} className="select min-w-48 text-sm">
              <option value="all">Toutes les sessions</option>
              <option value="available">Places disponibles</option>
            </select>
          </label>
          {(categoryFilter !== 'all' || siteFilter !== 'all' || availabilityFilter !== 'all') ? (
            <button type="button" onClick={() => { setCategoryFilter('all'); setSiteFilter('all'); setAvailabilityFilter('all'); }} className="mb-0.5 rounded-lg px-3 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)]">
              Réinitialiser les filtres
            </button>
          ) : null}
        </div>
      </RevealOnScroll>

      <RevealOnScroll
        as="section"
        delay={50}
        className="mt-8 rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-[0_20px_55px_rgba(2,6,23,0.34)] sm:p-6"
      >
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--tx-3)]">Vue calendrier</p>
            <h2 className="mt-1 text-2xl font-bold text-[var(--tx-1)]">
              {view === 'month' ? 'Répartition des sessions par jour' : 'Vision consolidée de l’année'}
            </h2>
          </div>
          <p className="max-w-xl text-sm leading-6 text-[var(--tx-2)]">
            {isSoireesVariant()
              ? 'Survolez ou sélectionnez une date pour afficher les conférences prévues et accéder rapidement à leur détail.'
              : 'Survolez ou sélectionnez une date pour afficher les sessions prévues et accéder rapidement au détail de la formation.'}
          </p>
        </div>

        <div key={`${view}-${periodKey}`} className="site-content-swap">
          {view === 'month' ? (
            <>
              <div className="md:hidden">
                <div className="rounded-[1.45rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-3">
                  {renderCalendarGrid(currentDate, true, false, true)}
                </div>

                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--tx-3)]">Sessions du mois</p>
                  <div className="mt-3 space-y-3">
                    {groupedPeriodSessions.length > 0 ? (
                      groupedPeriodSessions.map((group) => (
                        <div key={`mobile-period-${group.date}`} className="rounded-[1.25rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                          <p className="text-sm font-bold text-[var(--tx-1)]">
                            {format(new Date(`${group.date}T12:00:00`), 'EEEE d MMMM yyyy', { locale: fr })}
                          </p>
                          <div className="mt-3 space-y-3">
                            {group.sessions.map(({ program, session }) => {
                              const seat = getDisplaySeatAvailability(session, profile);
                              const totals = getSessionTotals(session);
                              const { markerStyles } = getProgramStyleBundle(program);

                              return (
                                <Link
                                  key={`mobile-session-${session.id}`}
                                  to={getPublicCatalogDetailPath(program.slug)}
                                  className="site-lift-card block rounded-[1.15rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-3 shadow-sm"
                                >
                                  <div className="flex items-start gap-3">
                                    <div className="mt-1 flex shrink-0 items-center gap-1">
                                      {markerStyles.slice(0, 3).map((style, markerIndex) => (
                                        <span
                                          key={`${session.id}-mobile-period-${style.label}`}
                                          className={`rounded-full ${markerIndex === 0 ? 'h-3 w-3' : 'h-2 w-2'} ${style.dotClassName}`}
                                        />
                                      ))}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-[var(--tx-1)]">{program.title}</p>
                                      <p className="mt-1 text-sm text-[var(--tx-3)]">
                                        {session.startTime} - {session.endTime} · {session.site}
                                        {session.room ? ` · ${session.room}` : ''}
                                      </p>
                                      <p className="mt-2 text-xs text-[var(--tx-3)]">
                                        {seat
                                          ? isSoireesVariant()
                                            ? `${seat.available}/${seat.total} place(s) disponibles`
                                            : `${seat.available}/${seat.total} place(s) pour votre profil`
                                          : `${totals.available}/${totals.total} place(s) disponibles`}
                                      </p>
                                    </div>
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-[1.25rem] border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-6 text-sm text-[var(--tx-3)]">
                        Aucune session n&apos;est programmée sur cette période.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="hidden overflow-x-auto overflow-y-visible md:block">
                <div className="min-w-[760px]">{renderCalendarGrid(currentDate)}</div>
              </div>
            </>
          ) : (
            <>
              <div className="md:hidden">{renderYearView(true)}</div>
              <div className="hidden md:block">{renderYearView()}</div>
            </>
          )}
        </div>
      </RevealOnScroll>

      <RevealOnScroll
        as="section"
        delay={90}
        className="mt-6 rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-[0_20px_55px_rgba(2,6,23,0.34)] sm:p-6"
      >
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--tx-3)]">Repères de lecture</p>
            <h2 className="mt-1 text-2xl font-bold text-[var(--tx-1)]">Légende et prochaines sessions</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--tx-2)]">
              Utilisez les repères couleur pour distinguer les catégories, puis consultez ci-dessous les
              prochaines sessions programmées.
            </p>
          </div>
          <div className="hidden rounded-full bg-[var(--card-bg)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--tx-2)] sm:block">
            Sous le calendrier
          </div>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <details className="rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 xl:hidden">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--tx-1)]">Afficher la légende et les repères</summary>
            <div className="mt-4 space-y-5">
              <LegendGroup
                title="Catégories principales"
                items={TRAINING_CATEGORY_OPTIONS.map((option) => ({
                  label: option.label,
                  dotClassName: getCategoryStyle(option.value).dotClassName,
                }))}
              />
              <LegendGroup
                title="Sous-catégories"
                items={TRAINING_SUBCATEGORY_OPTIONS.map((option) => ({
                  label: option.label,
                  dotClassName: getSubcategoryStyle(option.value).dotClassName,
                }))}
              />
            </div>
          </details>

          <div className="hidden space-y-5 rounded-[1.55rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 xl:block">
            <LegendGroup
              title="Catégories principales"
              items={TRAINING_CATEGORY_OPTIONS.map((option) => ({
                label: option.label,
                dotClassName: getCategoryStyle(option.value).dotClassName,
              }))}
            />
            <LegendGroup
              title="Sous-catégories"
              items={TRAINING_SUBCATEGORY_OPTIONS.map((option) => ({
                label: option.label,
                dotClassName: getSubcategoryStyle(option.value).dotClassName,
              }))}
            />
          </div>

          <div className="rounded-[1.55rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--tx-3)]">À venir</p>
                <h2 className="mt-1 text-xl font-bold text-[var(--tx-1)]">Prochaines sessions</h2>
              </div>
              <div className="rounded-full bg-[var(--accent)]/12 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                {upcomingHighlights.length} visible{upcomingHighlights.length > 1 ? 's' : ''}
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              {upcomingHighlights.map(({ program, session }) => {
                const seat = getDisplaySeatAvailability(session, profile);
                const totals = getSessionTotals(session);
                const { categoryStyle, markerStyles } = getProgramStyleBundle(program);

                return (
                  <Link
                    key={`panel-${session.id}`}
                    to={getPublicCatalogDetailPath(program.slug)}
                    className="site-lift-card group block rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 hover:border-cyan-300/30 hover:bg-[var(--bg-surface)] hover:shadow-[0_16px_32px_rgba(2,6,23,0.34)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {markerStyles.slice(0, 3).map((style, markerIndex) => (
                            <span
                              key={`${session.id}-panel-${style.label}`}
                              className={`rounded-full ${markerIndex === 0 ? 'h-3 w-3' : 'h-2 w-2'} ${style.dotClassName}`}
                            />
                          ))}
                        </div>
                        <h3 className={`mt-3 line-clamp-2 text-sm font-bold ${categoryStyle.titleClassName}`}>{program.title}</h3>
                      </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--tx-4)] transition group-hover:text-[var(--accent)]" />
                    </div>

                    <ProgramTags category={program.category} subcategories={program.subcategories} size="xs" className="mt-3" />

                    <div className="mt-4 space-y-2 text-xs text-[var(--tx-3)]">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="h-3.5 w-3.5 text-[var(--tx-3)]" />
                        <span className="font-medium text-[var(--tx-3)]">
                          {format(new Date(`${session.date}T12:00:00`), 'd MMMM yyyy', { locale: fr })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock3 className="h-3.5 w-3.5 text-[var(--tx-3)]" />
                        <span>
                          {session.startTime} - {session.endTime}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-[var(--tx-3)]" />
                        <span>
                          {session.site}
                          {session.room ? ` · ${session.room}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 rounded-2xl bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--tx-2)] ring-1 ring-white/10">
                      {seat
                        ? isSoireesVariant()
                          ? `${seat.available}/${seat.total} place(s) disponibles`
                          : `${seat.available}/${seat.total} place(s) pour votre profil`
                        : `${totals.available}/${totals.total} place(s) disponibles`}
                    </div>
                  </Link>
                );
              })}

              {upcomingHighlights.length === 0 && (
                <div className="rounded-[1.35rem] border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-8 text-center text-sm text-[var(--tx-4)]">
                  Aucune session n&apos;est actuellement disponible dans le calendrier.
                </div>
              )}
            </div>
          </div>
        </div>
      </RevealOnScroll>

      {activePopover && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              style={{
                top: activePopover.position.top,
                left: activePopover.position.left,
              }}
              onMouseEnter={clearCloseTimer}
              onMouseLeave={scheduleClosePopover}
              className="absolute z-[100] w-[19rem] pointer-events-auto"
            >
              <div className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-2 shadow-[0_24px_50px_rgba(2,6,23,0.42)] backdrop-blur">
                {activePopover.sessions.map(({ program, session }) => {
                  const seat = getDisplaySeatAvailability(session, profile);
                  const totals = getSessionTotals(session);
                  const { categoryStyle, markerStyles } = getProgramStyleBundle(program);

                  return (
                    <Link
                      key={`popover-${session.id}`}
                      to={getPublicCatalogDetailPath(program.slug)}
                      onClick={closePopover}
                      className={`block rounded-[1.1rem] px-3 py-3 transition ${categoryStyle.rowHoverClassName}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-1 flex shrink-0 items-center gap-1">
                          {markerStyles.slice(0, 3).map((style, markerIndex) => (
                            <span
                              key={`${session.id}-${style.label}`}
                              className={`rounded-full ${
                                markerIndex === 0 ? 'h-3 w-3' : 'h-2 w-2'
                              } ${style.dotClassName}`}
                            />
                          ))}
                        </div>
                        <div className="min-w-0">
                          <div className={`font-semibold ${categoryStyle.titleClassName}`}>{program.title}</div>
                          <ProgramTags
                            category={program.category}
                            subcategories={program.subcategories}
                            size="xs"
                            className="mt-2"
                          />
                        </div>
                      </div>
                      <div className="mt-2 text-xs text-[var(--tx-2)]">
                        {session.site} · {session.startTime} - {session.endTime}
                      </div>
                      <div className="text-xs text-[var(--tx-3)]">
                        {seat
                          ? isSoireesVariant()
                            ? `${seat.available}/${seat.total} place(s) libres`
                            : `${seat.available}/${seat.total} place(s) pour votre statut`
                          : `${totals.available}/${totals.total} place(s) libres`}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>,
            document.body
          )
        : null}
      </div>
    </main>
  );
}

function LegendGroup({
  title,
  items,
}: {
  title: string;
  items: Array<{ label: string; dotClassName: string }>;
}) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--tx-3)]">{title}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item.label}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--tx-3)] ring-1 ring-inset ring-white/10"
          >
            <span className={`h-2.5 w-2.5 rounded-full ${item.dotClassName}`} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function AgendaStatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
}) {
  return (
    <div className="site-lift-card rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-[0_12px_28px_rgba(2,6,23,0.26)] backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--tx-3)]">{label}</p>
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--card-bg)] text-[var(--accent)]">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-[var(--tx-1)]">{value}</p>
    </div>
  );
}
