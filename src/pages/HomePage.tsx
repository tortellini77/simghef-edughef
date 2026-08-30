import { useDeferredValue, useMemo, useState } from 'react';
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
  crisis: { color: 'text-red-400', bg: 'bg-[var(--badge-err-bg)] border-red-500/20' },
  human_factors: { color: 'text-sky-400', bg: 'bg-sky-500/10 border-sky-500/20' },
  procedures: { color: 'text-emerald-400', bg: 'bg-[var(--badge-ok-bg)] border-emerald-500/20' },
  regulatory: { color: 'text-amber-400', bg: 'bg-[var(--badge-warn-bg)] border-amber-500/20' },
};

export default function HomePage({ programs, templates }: HomePageProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const catalogSingular = siteConfig.catalogLabel.toLowerCase();
  const catalogPlural = siteConfig.catalogLabelPlural.toLowerCase();
  const searchPlaceholder = siteConfig.catalogLabel === 'Conférence' ? 'une conférence' : 'une formation';
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const selectedCategory = (searchParams.get('category') || 'all') as TrainingCategory | 'all';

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

  return (
    <main className="public-site-shell public-site-shell--tinted-cards min-h-screen page-bg-gradient text-[var(--tx-1)]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className={`site-content-swap relative overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_24px_64px_rgba(2,6,23,0.38)] backdrop-blur ${isSoireesSite ? 'p-5 sm:p-6' : 'p-6 sm:p-8'}`}>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(103,232,249,0.10),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.10),_transparent_28%)]" />
          <div className={`relative ${isSoireesSite ? 'flex flex-col gap-5' : 'grid gap-8 xl:grid-cols-[1fr_23rem] xl:items-end'}`}>
            <div className="max-w-3xl">
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.28em] text-[var(--accent)]">
                {isSoireesSite ? 'Programme scientifique' : 'Catalogue'}
              </p>
              <h1 className={`font-bold tracking-tight text-[var(--tx-1)] ${isSoireesSite ? 'text-2xl md:text-4xl' : 'text-3xl md:text-5xl'}`}>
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
            ) : (
              <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
                <div className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--tx-4)]">Catalogue</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--tx-1)]">{programs.length}</p>
                  <p className="mt-1 text-sm text-[var(--tx-4)]">{catalogPlural} disponibles</p>
                </div>
                <div className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--tx-4)]">Affichage</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--tx-1)]">{filteredPrograms.length}</p>
                  <p className="mt-1 text-sm text-[var(--tx-4)]">résultats visibles</p>
                </div>
                <div className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--tx-4)]">Filtres</p>
                  <p className="mt-2 text-base font-bold text-[var(--tx-1)]">{selectedCategory === 'all' ? 'Toutes catégories' : TRAINING_CATEGORY_LABELS[selectedCategory]}</p>
                  <p className="mt-1 text-sm text-[var(--tx-4)]">recherche instantanée</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {!isSoireesSite ? (
          <section className="mt-8 rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-[0_18px_50px_rgba(2,6,23,0.32)] sm:p-6">
            <>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--tx-4)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={`Rechercher ${searchPlaceholder}, un objectif, un lieu...`}
                    className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] py-3 pl-9 pr-9 text-sm text-[var(--tx-1)] placeholder:text-[var(--tx-4)] transition-all focus:border-[var(--bd-input-focus)] focus:outline-none"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--tx-4)] transition-colors hover:text-[var(--tx-2)]"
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
