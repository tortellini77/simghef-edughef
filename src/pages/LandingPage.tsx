import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Brain, Calendar, ChevronLeft, ChevronRight, ClipboardCheck, MapPin, Shield, Siren, Star, Stethoscope, Users, Zap } from 'lucide-react';
import { defaultSiteEvent as simghefDefaultSiteEvent, defaultSiteHome as simghefDefaultSiteHome } from '../data/formations';
import { mergeSiteTextHighlights, renderHighlightedText } from '../lib/siteTextHighlights';
import {
  getDefaultSiteEventForVariant,
  getDefaultSiteHomeForVariant,
  getDefaultSiteMediaForVariant,
  getDefaultSiteResultsForVariant,
  resolveSiteEventForCurrentVariant,
  resolveSiteHomeForCurrentVariant,
  resolveSiteResultsForCurrentVariant,
} from '../lib/siteVariantTemplates';
import { getPublicCatalogDetailPath, getPublicCatalogPath, getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import { TRAINING_CATEGORY_LABELS, TrainingCategory, TrainingProgram, AdminTemplates, VisitorProfile } from '../types';

interface LandingPageProps {
  programs: TrainingProgram[];
  profile: VisitorProfile | null;
  isVisitorMode: boolean;
  templates: AdminTemplates;
  onProfileReset: () => void;
}

const CATEGORY_CONFIG: Record<
  TrainingCategory,
  { color: string; bg: string; label: string; description: string; icon: typeof Siren }
> = {
  crisis: {
    color: 'text-[var(--badge-err-tx)]',
    bg: 'bg-[var(--badge-err-bg)] border-[var(--badge-err-bd)]',
    label: TRAINING_CATEGORY_LABELS.crisis,
    description: 'Gestion des urgences et des situations critiques.',
    icon: Siren,
  },
  human_factors: {
    color: 'text-[var(--badge-info-tx)]',
    bg: 'bg-[var(--badge-info-bg)] border-[var(--badge-info-bd)]',
    label: TRAINING_CATEGORY_LABELS.human_factors,
    description: 'Communication, leadership et travail en équipe.',
    icon: Brain,
  },
  procedures: {
    color: 'text-[var(--badge-ok-tx)]',
    bg: 'bg-[var(--badge-ok-bg)] border-[var(--badge-ok-bd)]',
    label: TRAINING_CATEGORY_LABELS.procedures,
    description: 'Gestes techniques, procédures et entraînement ciblé.',
    icon: Stethoscope,
  },
  regulatory: {
    color: 'text-[var(--badge-warn-tx)]',
    bg: 'bg-[var(--badge-warn-bg)] border-[var(--badge-warn-bd)]',
    label: TRAINING_CATEGORY_LABELS.regulatory,
    description: 'Conformité, certifications et obligations réglementaires.',
    icon: ClipboardCheck,
  },
};

export default function LandingPage({ programs, templates }: LandingPageProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = isSoireesVariant();
  const catalogPath = getPublicCatalogPath();
  const catalogSingular = siteConfig.catalogLabel.toLowerCase();
  const catalogPlural = siteConfig.catalogLabelPlural.toLowerCase();
  const siteHome = isSoireesSite
    ? resolveSiteHomeForCurrentVariant(templates.siteHome ?? getDefaultSiteHomeForVariant())
    : simghefDefaultSiteHome;
  const siteMedia = templates.siteMedia ?? getDefaultSiteMediaForVariant();
  const siteEvent = isSoireesSite
    ? resolveSiteEventForCurrentVariant(templates.siteEvent ?? getDefaultSiteEventForVariant())
    : simghefDefaultSiteEvent;
  const siteResults = resolveSiteResultsForCurrentVariant(templates.siteResults ?? getDefaultSiteResultsForVariant());
  const carouselImages = useMemo(
    () =>
      siteMedia.landingCarouselImages.length > 0
        ? siteMedia.landingCarouselImages
        : getDefaultSiteMediaForVariant().landingCarouselImages,
    [siteMedia.landingCarouselImages]
  );
  const [activeCarouselIndex, setActiveCarouselIndex] = useState(0);
  const [carouselPaused,setCarouselPaused]=useState(()=>typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    setActiveCarouselIndex(0);
  }, [carouselImages]);

  useEffect(() => {
    if (carouselImages.length <= 1 || carouselPaused) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setActiveCarouselIndex((current) => (current + 1) % carouselImages.length);
    }, 4500);

    return () => window.clearInterval(intervalId);
  }, [carouselImages.length,carouselPaused]);

  const upcomingSessions = programs
    .flatMap((program) =>
      program.sessions.map((session) => ({
        program,
        session,
      }))
    )
    .filter(({ session }) => session.date >= new Date().toISOString().slice(0, 10))
    .sort((left, right) => left.session.date.localeCompare(right.session.date))
    .slice(0, 4);

  const categories = (Object.keys(TRAINING_CATEGORY_LABELS) as TrainingCategory[])
    .map((category) => ({
      ...CATEGORY_CONFIG[category],
      key: category,
      count: programs.filter((program) => program.category === category).length,
    }))
    .filter((category) => category.count > 0);
  const domainsTitle =
    categories.length > 0
      ? `${categories.length} ${categories.length > 1 ? 'grandes familles' : 'grande famille'} de ${catalogPlural}`
      : siteHome.domainsTitle;

  const totalSessions = programs.reduce((total, program) => total + program.sessions.length, 0);
  const activeHeroImage = carouselImages[activeCarouselIndex] ?? getDefaultSiteMediaForVariant().landingCarouselImages[0];
  const showCarouselControls = carouselImages.length > 1;
  const goToCarouselIndex = (index: number) => {
    if (carouselImages.length === 0) {
      return;
    }
    setActiveCarouselIndex((index + carouselImages.length) % carouselImages.length);
  };
  const showPreviousCarouselImage = () => goToCarouselIndex(activeCarouselIndex - 1);
  const showNextCarouselImage = () => goToCarouselIndex(activeCarouselIndex + 1);
  const heroTitle =
    siteHome.heroTitle?.trim() ||
    [siteHome.heroTitleLine1, siteHome.heroTitleLine2].filter(Boolean).join('\n');
  const heroTitleHighlights =
    siteHome.heroTitleHighlights.length > 0
      ? siteHome.heroTitleHighlights
      : mergeSiteTextHighlights(siteHome.heroTitleLine1Highlights, siteHome.heroTitleLine2Highlights);
  const contactTitleHighlights = siteHome.contactTitleHighlights ?? [];

  return (
    <main className="public-site-shell page-bg-gradient min-h-screen overflow-x-hidden text-[var(--tx-1)]">
      <section className="relative min-h-[calc(100vh-3.5rem)] overflow-hidden">
        <div className="absolute inset-0">
          {carouselImages.map((image, index) => (
            <div
              key={`${image.url}-${index}`}
              className={`absolute inset-0 transition-all duration-1000 ease-in-out ${
                index === activeCarouselIndex ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden={index !== activeCarouselIndex}
            >
              <img
                src={image.url}
                alt={image.alt}
                className={`h-full w-full object-cover transition-transform duration-[1600ms] ease-out ${
                  index === activeCarouselIndex ? 'scale-100' : 'scale-[1.035]'
                }`}
              />
            </div>
          ))}
        </div>
        <div className="landing-hero-left-veil absolute inset-0" />
        <div className="landing-hero-bottom-veil absolute inset-0" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(103,232,249,0.10),transparent_26%),radial-gradient(circle_at_84%_20%,rgba(96,165,250,0.10),transparent_24%)]" />
        {showCarouselControls ? (
          <>
            <button type="button" onClick={()=>setCarouselPaused(value=>!value)} aria-pressed={carouselPaused} className="landing-hero-arrow absolute bottom-6 left-1/2 z-20 min-h-11 -translate-x-1/2 rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">{carouselPaused?'Reprendre les images':'Mettre en pause'}</button>
            <button
              type="button"
              onClick={showPreviousCarouselImage}
              aria-label="Image précédente"
              className="landing-hero-arrow absolute left-4 bottom-6 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white/85 backdrop-blur-sm transition-all hover:bg-white/20 hover:text-white lg:left-6"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={showNextCarouselImage}
              aria-label="Image suivante"
              className="landing-hero-arrow absolute right-4 bottom-6 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white/85 backdrop-blur-sm transition-all hover:bg-white/20 hover:text-white lg:right-6"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        ) : null}

        <div className="relative flex min-h-[calc(100vh-3.5rem)] items-center pt-8">
          <div className="landing-hero-content-shell mx-auto w-full max-w-7xl px-6 py-20 lg:px-8">
            <div className="landing-hero-main-copy max-w-3xl">
              <div className="hero-chip-text mb-8 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-[var(--accent)]/10 px-4 py-1.5 text-sm font-medium text-[var(--accent)] backdrop-blur">
                <div className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                {siteHome.heroBadge}
              </div>

              <h1 className="mb-6 whitespace-pre-line text-5xl font-bold leading-[1.05] tracking-tight lg:text-7xl">
                {renderHighlightedText(heroTitle, heroTitleHighlights)}
              </h1>

              <p className="hero-body-text mb-8 max-w-2xl text-lg leading-relaxed text-[var(--tx-2)]">
                {siteHome.heroSubtitle}
              </p>

              <div className="flex flex-wrap gap-3">
                <Link
                  to={catalogPath}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--accent-text)] transition-all hover:scale-[1.02] hover:bg-[var(--accent-hover)]"
                >
                  {isSoireesSite ? 'Voir le programme' : `Voir les ${siteConfig.catalogLabelPlural.toLowerCase()}`}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/agenda"
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd-hi)] px-6 py-3 text-[var(--tx-1)] transition-all hover:border-[var(--bd-hi)] hover:bg-[var(--card-bg)]"
                >
                  <Calendar className="h-4 w-4 text-[var(--tx-2)]" />
                  Consulter l&apos;agenda
                </Link>
              </div>

              <div className="mt-12 grid max-w-lg grid-cols-3 gap-3 sm:mt-16 sm:gap-8">
                {[
                  { value: programs.length || '—', label: isSoireesSite ? 'conférences' : catalogPlural },
                  { value: totalSessions || '—', label: isSoireesSite ? 'rendez-vous' : 'sessions' },
                  {
                    value:
                      siteResults.satisfactionMetric.value?.trim()
                        ? renderHighlightedText(
                            siteResults.satisfactionMetric.value,
                            siteResults.satisfactionMetric.valueHighlights
                          )
                        : '—',
                    label: 'satisfaction',
                  },
                ].map(({ value, label }: { value: ReactNode; label: string }) => (
                  <div key={label} className="min-w-0">
                    <div className="text-3xl font-bold tracking-tight text-[var(--tx-1)]">{value}</div>
                    <div className="mt-1 break-words text-xs leading-5 text-[var(--tx-3)] sm:uppercase sm:tracking-[0.16em]">{label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="landing-hero-copy absolute bottom-36 right-14 z-20 hidden max-w-[14rem] text-left lg:block xl:right-20">
          {activeHeroImage.eyebrow ? (
            <p className="landing-hero-copy-eyebrow hero-chip-text text-base font-medium text-[var(--tx-2)]">
              {activeHeroImage.eyebrow}
            </p>
          ) : null}
          <p className="landing-hero-copy-caption mt-1.5 text-sm leading-6 text-white/85 xl:text-[0.95rem]">
            {activeHeroImage.caption}
          </p>
        </div>
      </section>

      {!isSoireesSite ? (
        <section className="mx-auto max-w-7xl px-6 py-24 lg:px-8">
          <div className="mb-12">
            <p className="mb-3 text-sm font-medium uppercase tracking-[0.28em] text-[var(--accent)]">{siteHome.domainsEyebrow}</p>
            <h2 className="text-3xl font-bold tracking-tight lg:text-4xl">{domainsTitle}</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {categories.map(({ key, label, count, color, bg, icon: Icon, description }) => (
              <Link
                key={key}
                to={`${catalogPath}?category=${key}`}
                className={`group rounded-2xl border p-6 transition-all duration-300 hover:scale-[1.02] ${bg}`}
              >
                <div className="mb-4 flex items-start justify-between">
                  <span className={`inline-flex rounded-xl border border-current/15 bg-white/20 p-2.5 ${color}`}>
                    <Icon aria-hidden="true" className="h-6 w-6" />
                  </span>
                  <ChevronRight className={`h-5 w-5 opacity-0 transition-opacity group-hover:opacity-100 ${color}`} />
                </div>
                <h3 className={`mb-2 text-lg font-bold ${color}`}>{label}</h3>
                <p className="mb-4 text-sm leading-relaxed text-[var(--tx-3)]">{description}</p>
                <div className="text-xs text-[var(--tx-4)]">{count} {count > 1 ? catalogPlural : catalogSingular}</div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {upcomingSessions.length > 0 ? (
        <section className="border-y border-[var(--bd)] bg-[var(--card-bg)] px-6 py-24 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="mb-12 flex items-end justify-between">
              <div>
                <p className="mb-3 text-sm font-medium uppercase tracking-[0.28em] text-[var(--accent)]">Agenda</p>
                <h2 className="text-3xl font-bold tracking-tight lg:text-4xl">
                  {isSoireesSite ? 'Prochaines conférences' : 'Prochaines sessions'}
                </h2>
              </div>
              <Link to="/agenda" className="hidden items-center gap-1 text-sm text-[var(--tx-4)] transition-colors hover:text-[var(--accent)] md:flex">
                {isSoireesSite ? 'Tout l’agenda' : 'Tout voir'}
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {upcomingSessions.map(({ program, session }) => {
                const config = CATEGORY_CONFIG[program.category];
                return (
                  <Link
                    key={session.id}
                    to={getPublicCatalogDetailPath(program.slug)}
                    className="group rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5 transition-all hover:border-[var(--bd-hi)] hover:bg-white/[0.08]"
                  >
                    {!isSoireesSite ? (
                      <div className={`mb-3 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${config.bg} ${config.color}`}>
                        {config.label}
                      </div>
                    ) : null}
                    <h3 className="mb-3 text-sm font-semibold leading-snug text-[var(--tx-1)]">{program.title}</h3>
                    <div className="space-y-1 text-xs text-[var(--tx-4)]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3 w-3" />
                        {formatFrenchDate(session.date)}
                      </div>
                      {session.site ? (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3 w-3" />
                          <span className="truncate">{session.site}</span>
                        </div>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-7xl px-6 py-24 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-cyan-500/20 to-blue-500/5 blur-2xl" />
            <img
              src={siteMedia.experiencePrimaryImage.url}
              alt={siteMedia.experiencePrimaryImage.alt}
              className="relative aspect-[4/3] w-full rounded-2xl object-cover opacity-80"
            />
          </div>
          <div>
            <p className="mb-4 text-sm font-medium uppercase tracking-[0.28em] text-[var(--accent)]">{siteHome.whyEyebrow}</p>
            <h2 className="mb-6 text-3xl font-bold tracking-tight leading-tight lg:text-4xl">{siteHome.whyTitle}</h2>
            <p className="mb-8 leading-relaxed text-[var(--tx-3)]">{siteHome.whyDescription}</p>
            <div className="space-y-4">
              {(
                isSoireesVariant()
                  ? [
                      { icon: Shield, label: 'Intervenants experts', desc: 'Des professionnels reconnus et engagés dans la transmission.' },
                      { icon: Users, label: 'Échanges utiles', desc: 'Des temps courts qui favorisent les regards croisés et la discussion.' },
                      { icon: Zap, label: 'Utilité immédiate', desc: 'Des repères concrets à réinvestir rapidement dans la pratique.' },
                      { icon: Star, label: 'Certification périodique', desc: 'Des thèmes alignés avec l’actualisation des connaissances.' },
                    ]
                  : [
                      { icon: Shield, label: 'Qualité certifiée', desc: 'Des parcours structurés et documentés.' },
                      { icon: Users, label: 'Formateurs experts', desc: 'Des professionnels du soin et de la pédagogie.' },
                      { icon: Zap, label: 'Impact immédiat', desc: 'Des compétences directement transférables à la pratique.' },
                      { icon: Star, label: 'Retours positifs', desc: 'Une satisfaction suivie et publiée.' },
                    ]
              ).map(({ icon: Icon, label, desc }) => (
                <div key={label} className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cyan-500/20 bg-[var(--accent)]/10">
                    <Icon className="h-5 w-5 text-[var(--accent)]" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--tx-1)]">{label}</div>
                    <div className="mt-0.5 text-xs text-[var(--tx-4)]">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--bd)] bg-[var(--card-bg)] px-6 py-24 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 text-center">
            <p className="mb-3 text-sm font-medium uppercase tracking-[0.28em] text-[var(--accent)]">Témoignages</p>
            <h2 className="text-3xl font-bold tracking-tight lg:text-4xl">
              {isSoireesSite ? 'Ce que les participants apprécient' : "Ce qu'en disent les participants"}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {siteResults.testimonials.slice(0, 3).map((testimonial) => (
              <div key={`${testimonial.author}-${testimonial.role}`} className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-6">
                <div className="mb-4 flex gap-0.5">
                  {[...Array(5)].map((_, index) => (
                    <Star key={index} className="h-4 w-4 fill-cyan-400 text-[var(--accent)]" />
                  ))}
                </div>
                <p className="mb-4 text-sm italic leading-relaxed text-[var(--tx-2)]">« {testimonial.quote} »</p>
                <div className="text-sm font-semibold text-[var(--tx-1)]">{testimonial.author}</div>
                <div className="mt-0.5 text-xs text-[var(--tx-4)]">{testimonial.role}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {siteEvent.isVisible !== false && siteEvent.historyItems.length > 0 ? (
        <section className="mx-auto max-w-7xl px-6 py-24 lg:px-8">
          <div className="mb-12 flex items-end justify-between">
            <div>
              <p className="mb-3 text-sm font-medium uppercase tracking-[0.28em] text-[var(--accent)]">Évènements</p>
              <h2 className="text-3xl font-bold tracking-tight lg:text-4xl">Temps forts et actualités</h2>
            </div>
            <Link to="/evenements" className="hidden items-center gap-1 text-sm text-[var(--tx-4)] transition-colors hover:text-[var(--accent)] md:flex">
              Tout voir
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {siteEvent.historyItems.slice(0, 3).map((item) => (
              <Link
                key={`${item.title}-${item.dateLabel}`}
                to="/evenements"
                className="group overflow-hidden rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] transition-all hover:border-[var(--bd-hi)]"
              >
                <div className="h-40 overflow-hidden">
                  <img src={item.image.url} alt={item.image.alt} className="h-full w-full object-cover opacity-75 transition-opacity group-hover:opacity-90" />
                </div>
                <div className="p-4">
                  <div className="mb-2 inline-flex rounded-full border border-cyan-500/20 bg-[var(--accent)]/10 px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
                    {item.dateLabel}
                  </div>
                  <h3 className="mb-1 text-sm font-semibold text-[var(--tx-1)]">{item.title}</h3>
                  <p className="line-clamp-2 text-xs text-[var(--tx-4)]">{item.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="px-6 py-24 lg:px-8">
        <div className="mx-auto max-w-4xl text-center">
          {siteHome.contactEyebrow ? (
            <p className="mb-3 text-sm font-medium uppercase tracking-[0.28em] text-[var(--accent)]">{siteHome.contactEyebrow}</p>
          ) : null}
          <h2 className="mb-4 text-4xl font-bold tracking-tight leading-tight tracking-tight lg:text-5xl">
            {renderHighlightedText(siteHome.contactTitle, contactTitleHighlights)}
          </h2>
          <p className="mx-auto mb-8 max-w-xl text-[var(--tx-3)]">
            {siteHome.contactDescription}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to={catalogPath}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-8 py-3.5 font-semibold text-[var(--accent-text)] transition-all hover:scale-[1.02] hover:bg-[var(--accent-hover)]"
            >
              Voir les {siteConfig.catalogLabelPlural.toLowerCase()}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/agenda"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd-hi)] px-8 py-3.5 text-[var(--tx-1)] transition-all hover:border-[var(--bd-hi)] hover:bg-[var(--card-bg)]"
            >
              <Calendar className="h-4 w-4 text-[var(--tx-2)]" />
              Consulter l&apos;agenda
            </Link>
            {siteHome.contactEmail ? (
              <a
                href={`mailto:${siteHome.contactEmail}`}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd-hi)] px-8 py-3.5 text-[var(--tx-1)] transition-all hover:border-[var(--bd-hi)] hover:bg-[var(--card-bg)]"
              >
                {siteHome.contactEmail}
              </a>
            ) : null}
            {siteHome.contactPhone ? (
              <a
                href={`tel:${siteHome.contactPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd-hi)] px-8 py-3.5 text-[var(--tx-1)] transition-all hover:border-[var(--bd-hi)] hover:bg-[var(--card-bg)]"
              >
                {siteHome.contactPhone}
              </a>
            ) : null}
          </div>
        </div>
      </section>

    </main>
  );
}

function formatFrenchDate(value: string) {
  return new Date(value).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
