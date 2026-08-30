import { ReactNode } from 'react';
import { ArrowRight, MessageSquareQuote, ShieldCheck, Star, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { renderHighlightedText } from '../lib/siteTextHighlights';
import { getPublicCatalogPath, getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import { getDefaultSiteResultsForVariant } from '../lib/siteVariantTemplates';
import { AdminTemplates, SiteTextHighlight } from '../types';

interface ResultsPageProps {
  templates: AdminTemplates;
}

export default function ResultsPage({ templates }: ResultsPageProps) {
  const siteConfig = getSiteVariantConfig();
  const catalogPath = getPublicCatalogPath();
  const siteResults = templates.siteResults ?? getDefaultSiteResultsForVariant();

  return (
    <main className="public-site-shell public-site-shell--tinted-cards min-h-screen page-bg-gradient">
      <section className="container mx-auto px-4 py-10 md:py-12">
        <div className="page-hero-card site-content-swap relative overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-6 text-[var(--tx-1)] shadow-[0_24px_64px_rgba(2,6,23,0.38)] backdrop-blur sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(103,232,249,0.12),_transparent_28%),radial-gradient(circle_at_top_right,_rgba(96,165,250,0.08),_transparent_32%)]" />
          <div className="relative max-w-4xl">
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-[var(--accent)]">{siteResults.eyebrow}</p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight leading-tight tracking-tight md:text-5xl">
              {renderHighlightedText(siteResults.title, siteResults.titleHighlights)}
            </h1>
            <p className="mt-6 max-w-3xl text-lg leading-8 hero-body-text">{siteResults.description}</p>
            <p className="mt-5 inline-flex rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold hero-chip-text backdrop-blur">
              {siteResults.updateLabel}
            </p>
          </div>

          <div className="relative mt-10 grid gap-5 md:grid-cols-2">
            <MetricCard
              icon={<Star className="h-6 w-6 text-[var(--accent)]" />}
              value={siteResults.satisfactionMetric.value}
              valueHighlights={siteResults.satisfactionMetric.valueHighlights}
              label={siteResults.satisfactionMetric.label}
              helper={siteResults.satisfactionMetric.helper}
            />
            <MetricCard
              icon={<Users className="h-6 w-6 text-[var(--accent)]" />}
              value={siteResults.trainedPeopleMetric.value}
              valueHighlights={siteResults.trainedPeopleMetric.valueHighlights}
              label={siteResults.trainedPeopleMetric.label}
              helper={siteResults.trainedPeopleMetric.helper}
            />
          </div>
        </div>
      </section>

      <section className="container mx-auto px-4 py-16">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <article className="rounded-[1.9rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-7 shadow-[0_18px_48px_rgba(2,6,23,0.38)]">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-[var(--accent)]/12 p-3 text-[var(--accent)]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">
                  {isSoireesVariant() ? 'Qualité perçue des conférences' : 'Qualité perçue des formations'}
                </h2>
                <p className="mt-1 text-sm text-[var(--tx-4)]">Une lecture synthétique des retours les plus fréquents.</p>
              </div>
            </div>
            <p className="mt-6 text-lg leading-8 text-[var(--tx-2)]">{siteResults.qualityStatement}</p>

            <div className="mt-8 grid gap-4">
              {siteResults.qualityHighlights.map((highlight, index) => (
                <div
                  key={`quality-highlight-${index}`}
                  className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4"
                >
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                    Repère qualité {index + 1}
                  </p>
                  <p className="mt-2 text-base leading-7 text-[var(--tx-2)]">{highlight}</p>
                </div>
              ))}
            </div>
          </article>

          <article className="testimonial-card results-testimonial-card rounded-[1.9rem] bg-[linear-gradient(145deg,#0f4c81,#123f6b_48%,#0f172a)] p-7 text-white shadow-[0_22px_56px_rgba(15,23,42,0.30)]">
            <div className="flex items-center gap-3">
              <MessageSquareQuote className="h-6 w-6 text-[var(--accent)]" />
              <div>
                <h2 className="text-2xl font-bold">Appréciations des participants</h2>
                <p className="mt-1 text-sm opacity-70">
                  Quelques exemples de retours exprimés à l’issue des sessions.
                </p>
              </div>
            </div>

            <div className="mt-8 space-y-4">
              {siteResults.testimonials.map((testimonial, index) => (
                <blockquote
                  key={`testimonial-${index}`}
                  className="results-testimonial-entry rounded-[1.35rem] border border-[var(--bd-hi)] bg-[var(--card-bg)] p-5"
                >
                  <p className="text-base leading-7 text-[var(--tx-1)]">“{testimonial.quote}”</p>
                  <footer className="mt-4 text-sm font-semibold text-[var(--accent)]">
                    {testimonial.author}
                    {testimonial.role ? <span className="font-normal opacity-70"> · {testimonial.role}</span> : null}
                  </footer>
                </blockquote>
              ))}
            </div>
          </article>
        </div>

        <div className="mt-10 flex flex-col gap-4 rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-6 shadow-[0_18px_48px_rgba(2,6,23,0.34)] md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">Aller plus loin</p>
            <p className="mt-2 text-base text-[var(--tx-2)]">
              Retrouvez les {siteConfig.catalogLabelPlural.toLowerCase()}, les prochaines sessions et les modalités d’inscription.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              to={catalogPath}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
            >
              Voir les {siteConfig.catalogLabelPlural.toLowerCase()}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/agenda"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] px-5 py-3 font-semibold text-[var(--tx-3)] hover:border-cyan-300/40 hover:text-[var(--accent)]"
            >
              Consulter l’agenda
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

function MetricCard({
  icon,
  value,
  valueHighlights,
  label,
  helper,
}: {
  icon: ReactNode;
  value: string;
  valueHighlights?: SiteTextHighlight[];
  label: string;
  helper: string;
}) {
  return (
    <div className="rounded-[1.6rem] border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] p-6 shadow-[0_16px_42px_rgba(15,23,42,0.16)] backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="rounded-2xl bg-[var(--card-bg-hi)] p-3">{icon}</div>
        <div>
          <p className="metric-value text-3xl font-bold tracking-tight text-[var(--tx-1)] md:text-4xl">
            {renderHighlightedText(value, valueHighlights)}
          </p>
          <p className="mt-1 text-sm font-semibold uppercase tracking-[0.16em] hero-chip-text">{label}</p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-7 text-[var(--tx-2)]">{helper}</p>
    </div>
  );
}
