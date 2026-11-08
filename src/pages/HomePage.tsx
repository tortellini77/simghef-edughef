import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import PublicProgramCard from '../components/PublicProgramCard';
import SoireesFlyerShelf from '../components/SoireesFlyerShelf';
import { getSiteVariantConfig } from '../lib/siteVariant';
import {
  AdminTemplates,
  RegistrationRecord,
  TRAINING_CATEGORY_LABELS,
  TrainingCategory,
  TrainingProgram,
  UserSession,
  VisitorProfile,
} from '../types';

interface HomePageProps {
  programs: TrainingProgram[];
  templates: AdminTemplates;
  profile: VisitorProfile | null;
  isVisitorMode: boolean;
  userSession: UserSession | null;
  onProfileReset: () => void;
  onRegistrationSubmit: (
    record: RegistrationRecord
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
}

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const CATEGORY_CONFIG: Record<TrainingCategory, { color: string; bg: string }> = {
  crisis: { color: 'text-[var(--badge-err-tx)]', bg: 'bg-[var(--badge-err-bg)] border-[var(--badge-err-bd)]' },
  human_factors: { color: 'text-[var(--badge-info-tx)]', bg: 'bg-[var(--badge-info-bg)] border-[var(--badge-info-bd)]' },
  procedures: { color: 'text-[var(--badge-ok-tx)]', bg: 'bg-[var(--badge-ok-bg)] border-[var(--badge-ok-bd)]' },
  regulatory: { color: 'text-[var(--badge-warn-tx)]', bg: 'bg-[var(--badge-warn-bg)] border-[var(--badge-warn-bd)]' },
};

export default function HomePage({ programs, templates }: HomePageProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const catalogSingular = siteConfig.catalogLabel.toLowerCase();
  const catalogPlural = siteConfig.catalogLabelPlural.toLowerCase();
  const searchPlaceholder = siteConfig.catalogLabel === 'Conférence' ? 'une conférence' : 'une formation';
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const deferredSearch = useDeferredValue(search);
  const selectedCategory = (searchParams.get('category') || 'all') as TrainingCategory | 'all';
  const hasActiveFilters = Boolean(search.trim()) || selectedCategory !== 'all';

  const filteredPrograms = useMemo(() => {
    const normalizedSearch = normalize(deferredSearch);

    return programs.filter((program) => {
      if (!isSoireesSite && selectedCategory !== 'all' && program.category !== selectedCategory) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      return normalize(
        [
          program.title,
          program.shortDescription,
          program.location ?? '',
          program.duration,
          ...program.publicTarget,
          ...program.objectives,
        ].join(' ')
      ).includes(normalizedSearch);
    });
  }, [deferredSearch, isSoireesSite, programs, selectedCategory]);

  const setCategory = (category: TrainingCategory | 'all') => {
    const nextParams = new URLSearchParams(searchParams);

    if (category === 'all') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', category);
    }

    setSearchParams(nextParams);
  };

  useEffect(() => {
    setSearch(searchParams.get('q') ?? '');
  }, [searchParams]);

  const updateSearch = (value: string) => {
    setSearch(value);
    const nextParams = new URLSearchParams(searchParams);

    if (value.trim()) {
      nextParams.set('q', value);
    } else {
      nextParams.delete('q');
    }

    setSearchParams(nextParams, { replace: true });
  };

  const clearFilters = () => {
    setSearch('');
    setSearchParams({}, { replace: true });
  };

  return (
    <main className="public-site-shell min-h-screen page-bg-gradient text-[var(--tx-1)]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className={`site-content-swap relative overflow-hidden rounded-[1.5rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_16px_40px_rgba(2,6,23,0.18)] backdrop-blur ${isSoireesSite ? 'p-5 sm:p-6' : 'p-5 sm:p-8'}`}>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(103,232,249,0.10),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.10),_transparent_28%)]" />
          <div className="relative flex flex-col gap-5">
            <div className="max-w-3xl">
              {isSoireesSite ? <p className="mb-3 text-sm font-semibold uppercase tracking-[0.28em] text-[var(--accent)]">Programme scientifique</p> : null}
              <h1 className={`font-bold tracking-tight text-[var(--tx-1)] ${isSoireesSite ? 'text-2xl md:text-4xl' : 'text-2xl sm:text-3xl md:text-5xl'}`}>
                {isSoireesSite
                  ? 'Des conférences scientifiques ciblées, pensées pour la pratique et la certification périodique.'
                  : `Les ${catalogPlural} du centre, organisées par domaine et accessibles en quelques clics.`}
              </h1>
              <p className={`mt-4 max-w-2xl leading-7 text-[var(--tx-2)] ${isSoireesSite ? 'text-sm' : 'text-base'}`}>
                {isSoireesSite
                  ? "Parcourez le programme, faites défiler les flyers, puis accédez rapidement aux objectifs, aux dates et aux repères utiles de chaque conférence scientifique conçue pour soutenir l'actualisation des connaissances."
                  : `Recherchez une thématique, filtrez par grande famille et accédez rapidement aux objectifs, sessions, modalités et repères pratiques de chaque ${catalogSingular}.`}
              </p>
            </div>

            {isSoireesSite ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--tx-1)]">
                  {programs.length} {catalogPlural}
                </div>
                <div className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2 text-sm text-[var(--tx-3)]">
                  {filteredPrograms.length} à l&apos;affiche
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {!isSoireesSite ? (
          <section className="mt-6 rounded-[1.45rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-[0_12px_30px_rgba(2,6,23,0.14)] sm:p-5">
            <>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--tx-4)]" />
                  <label className="sr-only" htmlFor="catalog-search">Rechercher dans le catalogue</label>
                  <input
                    id="catalog-search"
                    type="text"
                    value={search}
                    onChange={(event) => updateSearch(event.target.value)}
                    placeholder={`Rechercher ${searchPlaceholder}, un objectif, un lieu...`}
                    className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] py-3 pl-9 pr-9 text-sm text-[var(--tx-1)] placeholder:text-[var(--tx-4)] transition-all focus:border-[var(--bd-input-focus)] focus:outline-none"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => updateSearch('')}
                      className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--tx-4)] transition-colors hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-2)]"
                      aria-label="Effacer la recherche"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>

                <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--tx-4)]">
                  {filteredPrograms.length} résultat{filteredPrograms.length > 1 ? 's' : ''}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  aria-pressed={selectedCategory === 'all'}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                      : 'border border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-3)] hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]'
                  }`}
                >
                  Toutes ({programs.length})
                </button>
                {(Object.entries(TRAINING_CATEGORY_LABELS) as [TrainingCategory, string][]).map(([category, label]) => {
                  const count = programs.filter((program) => program.category === category).length;
                  if (!count) {
                    return null;
                  }

                  const config = CATEGORY_CONFIG[category];
                  const active = selectedCategory === category;

                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setCategory(category)}
                      aria-pressed={active}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? `${config.bg} ${config.color} border-current`
                          : 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-3)] hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-subtle)]"
                  >
                    Réinitialiser la recherche
                  </button>
                ) : null}
              </div>
            </>
          </section>
        ) : null}

        <div className="pt-8">
        {filteredPrograms.length === 0 ? (
          <div className="rounded-[1.8rem] border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] py-20 text-center text-[var(--tx-4)]">
            <SlidersHorizontal className="mx-auto mb-3 h-10 w-10 opacity-30" />
            <p className="font-medium">
              {isSoireesSite ? 'Aucune conférence trouvée' : `Aucune ${siteConfig.catalogLabel.toLowerCase()} trouvée`}
            </p>
            {!isSoireesSite && hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
              >
                Voir toutes les formations
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <p className="mb-5 text-xs uppercase tracking-[0.28em] text-[var(--tx-4)]">
              {filteredPrograms.length} {filteredPrograms.length > 1 ? catalogPlural : catalogSingular}
            </p>
            {isSoireesSite ? (
              <SoireesFlyerShelf programs={filteredPrograms} documents={templates.documents} />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredPrograms.map((program) => (
                  <PublicProgramCard key={program.id} program={program} />
                ))}
              </div>
            )}
          </>
        )}
        </div>
      </div>
    </main>
  );
}
