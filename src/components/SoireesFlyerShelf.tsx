import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Link } from 'react-router-dom';
import { buildFlyerPosterDataUrl, parseFlyerCanvasContent } from '../lib/flyerCanvas';
import { getPublicCatalogDetailPath } from '../lib/siteVariant';
import { DocumentTemplate, TrainingProgram } from '../types';

interface SoireesFlyerShelfProps {
  programs: TrainingProgram[];
  documents: DocumentTemplate[];
}

interface FlyerShelfEntry {
  program: TrainingProgram;
  flyerUrl: string | null;
  previewUrl: string | null;
  hasImagePreview: boolean;
  nextDateLabel: string | null;
}

function isImageAsset(url: string, mimeType?: string) {
  if (mimeType?.startsWith('image/')) {
    return true;
  }

  return /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(url);
}

function getNextSessionDateLabel(program: TrainingProgram) {
  const today = new Date().toISOString().slice(0, 10);
  const nextSession = [...program.sessions]
    .sort((left, right) => left.date.localeCompare(right.date))
    .find((session) => session.date >= today);

  if (!nextSession) {
    return null;
  }

  return format(parseISO(nextSession.date), 'd MMMM yyyy', { locale: fr });
}

function resolveFlyerEntry(program: TrainingProgram, documents: DocumentTemplate[]): FlyerShelfEntry {
  const linkedFlyer = program.documentAssignments
    .map((assignment) => documents.find((document) => document.id === assignment.documentId))
    .find((document) => document?.subcategory === 'flyer');

  const flyerCanvas = linkedFlyer ? parseFlyerCanvasContent(linkedFlyer.content) : null;
  const generatedFlyerUrl =
    flyerCanvas
      ? buildFlyerPosterDataUrl(flyerCanvas, {
          illustrationUrl: linkedFlyer?.sourceFile?.url,
        })
      : null;
  const flyerUrl =
    (flyerCanvas?.mode !== 'upload' && flyerCanvas ? generatedFlyerUrl : null) ??
    linkedFlyer?.externalUrl ??
    linkedFlyer?.sourceFile?.url ??
    null;
  const sourceMimeType = flyerCanvas ? 'image/svg+xml' : linkedFlyer?.sourceFile?.mimeType;
  const hasImagePreview = flyerUrl ? isImageAsset(flyerUrl, sourceMimeType) : false;
  const previewUrl = hasImagePreview ? flyerUrl : generatedFlyerUrl ?? program.heroImageUrl ?? null;

  return {
    program,
    flyerUrl,
    previewUrl,
    hasImagePreview,
    nextDateLabel: getNextSessionDateLabel(program),
  };
}

function PosterSurface({ entry }: { entry: FlyerShelfEntry }) {
  if (entry.previewUrl) {
    return (
      <div className="flyer-poster-surface absolute inset-0">
        <img
          src={entry.previewUrl}
          alt={entry.program.title}
          className="absolute inset-0 h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(58,172,193,0.82),rgba(14,23,38,0.92)_48%,rgba(48,105,182,0.9))]">
      <div className="absolute inset-x-[12%] top-[12%] h-[18%] rounded-full bg-white/12 blur-2xl" />
      <div className="absolute inset-x-[10%] bottom-[12%] h-[28%] rounded-[2rem] border border-white/10 bg-black/10 backdrop-blur-sm" />
      <div className="absolute inset-x-0 bottom-[16%] px-5 text-center text-white">
        <p className="text-[0.62rem] font-semibold uppercase tracking-[0.36em] text-white/75">Conférence scientifique</p>
        <p className="mt-3 text-lg font-semibold leading-tight">{entry.program.title}</p>
      </div>
    </div>
  );
}

export default function SoireesFlyerShelf({ programs, documents }: SoireesFlyerShelfProps) {
  const entries = useMemo(() => programs.map((program) => resolveFlyerEntry(program, documents)), [documents, programs]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedEntry, setSelectedEntry] = useState<FlyerShelfEntry | null>(null);
  const [isInteracting, setIsInteracting] = useState(false);
  const [autoDirection, setAutoDirection] = useState<1 | -1>(1);
  const [autoplayTick, setAutoplayTick] = useState(0);

  const pauseAutoplay = useCallback(() => {
    setAutoplayTick((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!entries.length) {
      setActiveIndex(0);
      setSelectedEntry(null);
      setAutoDirection(1);
      return;
    }

    setActiveIndex((current) => Math.min(current, entries.length - 1));
  }, [entries]);

  useEffect(() => {
    if (!selectedEntry) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedEntry(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedEntry]);

  const stepManual = useCallback(
    (delta: 1 | -1) => {
      if (entries.length <= 1) {
        return;
      }

      pauseAutoplay();
      setAutoDirection(delta);
      setActiveIndex((current) => Math.max(0, Math.min(current + delta, entries.length - 1)));
    },
    [entries.length, pauseAutoplay]
  );

  const stepAuto = useCallback(
    (delta: 1 | -1) => {
      if (entries.length <= 1) {
        return;
      }

      setActiveIndex((current) => {
        if (delta > 0) {
          if (current >= entries.length - 1) {
            setAutoDirection(-1);
            return Math.max(entries.length - 2, 0);
          }

          setAutoDirection(1);
          return current + 1;
        }

        if (current <= 0) {
          setAutoDirection(1);
          return Math.min(1, entries.length - 1);
        }

        setAutoDirection(-1);
        return current - 1;
      });
    },
    [entries.length]
  );

  useEffect(() => {
    if (entries.length <= 1 || selectedEntry || isInteracting) {
      return;
    }

    const timeout = window.setTimeout(() => {
      stepAuto(autoDirection);
    }, 4600);

    return () => window.clearTimeout(timeout);
  }, [activeIndex, autoDirection, autoplayTick, entries.length, isInteracting, selectedEntry, stepAuto]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (selectedEntry) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepManual(-1);
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepManual(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedEntry, stepManual]);

  if (!entries.length) {
    return null;
  }

  const visibleEntries = entries
    .map((entry, index) => ({ entry, index, offset: index - activeIndex }))
    .filter(({ offset }) => Math.abs(offset) <= 2);

  return (
    <>
      <section className="flyer-shelf-shell mt-8 overflow-hidden rounded-[2rem] border border-[var(--bd)] p-4 shadow-[0_24px_70px_rgba(3,8,20,0.34)] sm:p-6">
        <div>
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => stepManual(-1)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
              aria-label="Flyer précédent"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--tx-4)]">
              <span>{activeIndex + 1}</span>
              <span>/</span>
              <span>{entries.length}</span>
            </div>

            <button
              type="button"
              onClick={() => stepManual(1)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
              aria-label="Flyer suivant"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div
            className="flyer-shelf-stage relative mt-6 flex min-h-[40rem] items-center justify-center overflow-hidden rounded-[2rem] border border-[var(--bd)] px-2 py-8 sm:px-4"
            style={{ perspective: '2200px', perspectiveOrigin: '50% 46%' }}
            onMouseEnter={() => setIsInteracting(true)}
            onMouseLeave={() => setIsInteracting(false)}
            onFocus={() => setIsInteracting(true)}
            onBlur={() => setIsInteracting(false)}
            onWheel={(event) => {
              const dominantDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
              if (Math.abs(dominantDelta) < 18) {
                return;
              }

              event.preventDefault();
              setIsInteracting(true);
              stepManual(dominantDelta > 0 ? 1 : -1);
            }}
          >
            <div className="flyer-shelf-top-glow pointer-events-none absolute inset-x-[10%] top-[7%] h-24 rounded-full blur-3xl" />
            <div className="flyer-shelf-bottom-glow pointer-events-none absolute inset-x-[18%] bottom-[-6%] h-28 rounded-full blur-3xl" />
            <div className="flyer-shelf-edge flyer-shelf-edge-left pointer-events-none absolute inset-y-0 left-0 w-24" />
            <div className="flyer-shelf-edge flyer-shelf-edge-right pointer-events-none absolute inset-y-0 right-0 w-24" />

            {visibleEntries.map(({ entry, index, offset }) => {
              const active = offset === 0;
              const distance = Math.abs(offset);
              const translateX = offset * 13.5;
              const rotateY = offset * -38;
              const translateZ = active ? 170 : -150 * distance;
              const translateY = active ? -3 : distance * 8;
              const scale = active ? 1.06 : Math.max(0.68, 0.9 - distance * 0.11);
              const opacity = Math.max(0.18, 1 - distance * 0.28);
              const zIndex = 30 - Math.abs(offset);
              const shadow = active
                ? '0 44px 110px rgba(10,8,18,0.56)'
                : '0 26px 52px rgba(8,8,16,0.34)';
              const filter = active
                ? 'saturate(1.06) brightness(1.02)'
                : `saturate(${0.9 - distance * 0.08}) brightness(${0.92 - distance * 0.04})`;

              return (
                <button
                  key={entry.program.id}
                  type="button"
                  onClick={() => {
                    pauseAutoplay();

                    if (active) {
                      setSelectedEntry(entry);
                      return;
                    }

                    setAutoDirection(index > activeIndex ? 1 : -1);
                    setActiveIndex(index);
                  }}
                  className="absolute left-1/2 top-1/2 h-[29rem] w-[19.4rem] -translate-y-1/2 cursor-pointer rounded-[1.8rem] text-left transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/50 sm:h-[34rem] sm:w-[22.7rem]"
                  style={{
                    transform: `translate3d(calc(-50% + ${translateX}rem), calc(-50% + ${translateY}px), ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                    opacity,
                    zIndex,
                    filter,
                  }}
                  aria-label={active ? `Ouvrir l'affiche ${entry.program.title}` : `Afficher ${entry.program.title}`}
                >
                  <div className="absolute inset-x-[9%] bottom-[-8%] h-14 rounded-full bg-black/45 blur-2xl" />
                  <div
                    className={`relative h-full w-full overflow-hidden rounded-[1.8rem] border bg-[var(--bg-raised)] ${active ? 'border-white/25' : 'border-white/10'}`}
                    style={{ boxShadow: shadow }}
                  >
                    <div className="pointer-events-none absolute inset-[1px] rounded-[1.72rem] border border-white/10" />
                    <div className="flyer-card-top-shine pointer-events-none absolute inset-x-0 top-0 h-24 opacity-70" />
                    <PosterSurface entry={entry} />
                    {!entry.hasImagePreview ? (
                      <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,transparent,rgba(4,9,18,0.82)_36%,rgba(4,9,18,0.97))] p-5 text-white">
                        <p className="text-[0.62rem] font-semibold uppercase tracking-[0.32em] text-white/70">
                          {entry.nextDateLabel ?? 'Programmation à venir'}
                        </p>
                        <p className="mt-2 line-clamp-3 text-lg font-semibold leading-tight">{entry.program.title}</p>
                      </div>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-center gap-2">
            {entries.map((entry, index) => {
              const active = index === activeIndex;
              return (
                <button
                  key={entry.program.id}
                  type="button"
                  aria-label={`Afficher le flyer ${index + 1}`}
                  className={`rounded-full transition-all duration-300 ${
                    active
                      ? 'h-2.5 w-10 bg-[var(--accent)] shadow-[0_0_24px_rgba(34,211,238,0.32)]'
                      : 'h-2.5 w-2.5 bg-white/25 hover:bg-white/45'
                  }`}
                  onClick={() => {
                    pauseAutoplay();
                    setAutoDirection(index > activeIndex ? 1 : -1);
                    setActiveIndex(index);
                  }}
                />
              );
            })}
          </div>

          <p className="mt-4 text-center text-xs uppercase tracking-[0.24em] text-[var(--tx-4)]">
            Défilement automatique · molette · clavier · clic sur l’affiche centrale
          </p>
        </div>
      </section>

      {selectedEntry ? (
        <div className="fixed inset-0 z-[95] bg-[color:rgba(2,6,23,0.76)] p-3 backdrop-blur-md sm:p-6">
          <div className="mx-auto flex h-full max-w-7xl flex-col overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_32px_120px_rgba(2,6,23,0.48)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--bd)] px-5 py-4 sm:px-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--accent)]">Affiche conférence scientifique</p>
                <h3 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{selectedEntry.program.title}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--tx-2)]">{selectedEntry.program.shortDescription}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
                aria-label="Fermer l'affiche"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[22rem_minmax(0,1fr)]">
              <aside className="border-b border-[var(--bd)] bg-[var(--card-bg)] p-5 lg:overflow-y-auto lg:border-b-0 lg:border-r">
                <div className="space-y-5">
                  {selectedEntry.nextDateLabel ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--tx-4)]">Date</p>
                      <p className="mt-2 text-sm text-[var(--tx-2)]">{selectedEntry.nextDateLabel}</p>
                    </div>
                  ) : null}
                  {selectedEntry.program.location ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--tx-4)]">Lieu</p>
                      <p className="mt-2 text-sm text-[var(--tx-2)]">{selectedEntry.program.location}</p>
                    </div>
                  ) : null}
                  {selectedEntry.program.objectives.length > 0 ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--tx-4)]">Apports pour la pratique</p>
                      <div className="mt-3 space-y-2">
                        {selectedEntry.program.objectives.slice(0, 4).map((objective) => (
                          <p key={objective} className="rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--tx-2)]">
                            {objective}
                          </p>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">Certification périodique</p>
                    <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                      Cette conférence s’inscrit dans une logique d’actualisation des connaissances et de consolidation des
                      pratiques professionnelles.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      to={`${getPublicCatalogDetailPath(selectedEntry.program.slug)}?register=1`}
                      className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] transition-transform hover:scale-[1.02]"
                    >
                      S&apos;inscrire
                    </Link>
                    <Link
                      to={getPublicCatalogDetailPath(selectedEntry.program.slug)}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
                    >
                      Voir la conférence
                    </Link>
                    {selectedEntry.flyerUrl ? (
                      <a
                        href={selectedEntry.flyerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] transition-colors hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
                      >
                        Ouvrir dans un nouvel onglet
                      </a>
                    ) : null}
                  </div>
                </div>
              </aside>

              <div className="min-h-0 overflow-y-auto bg-[linear-gradient(180deg,rgba(255,255,255,0.02),transparent)] p-4 sm:p-6">
                {selectedEntry.flyerUrl ? (
                  selectedEntry.hasImagePreview ? (
                    <img
                      src={selectedEntry.flyerUrl}
                      alt={`Flyer de ${selectedEntry.program.title}`}
                      className="mx-auto w-full max-w-4xl rounded-[1.5rem] border border-[var(--bd)] bg-white shadow-[0_24px_60px_rgba(2,8,20,0.22)]"
                    />
                  ) : (
                    <iframe
                      src={selectedEntry.flyerUrl}
                      title={`Flyer de ${selectedEntry.program.title}`}
                      className="h-full min-h-[80vh] w-full rounded-[1.5rem] border border-[var(--bd)] bg-white"
                    />
                  )
                ) : selectedEntry.previewUrl ? (
                  <img
                    src={selectedEntry.previewUrl}
                    alt={`Visuel de ${selectedEntry.program.title}`}
                    className="mx-auto w-full max-w-4xl rounded-[1.5rem] border border-[var(--bd)] object-cover shadow-[0_24px_60px_rgba(2,8,20,0.22)]"
                  />
                ) : (
                  <div className="mx-auto flex min-h-[70vh] w-full max-w-4xl items-center justify-center rounded-[1.5rem] border border-dashed border-[var(--bd)] bg-[var(--card-bg)] p-8 text-center text-[var(--tx-3)]">
                    Aucun flyer n’est encore relié à cette conférence. Le visuel détaillé pourra être ajouté depuis le
                    back-office.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
