import { ArrowUpRight, CalendarDays, Sparkles } from 'lucide-react';
import { renderHighlightedText } from '../lib/siteTextHighlights';
import { isSoireesVariant } from '../lib/siteVariant';
import { getDefaultSiteEventForVariant } from '../lib/siteVariantTemplates';
import { AdminTemplates } from '../types';

interface EventsPageProps {
  templates: AdminTemplates;
}

export default function EventsPage({ templates }: EventsPageProps) {
  const siteEvent = templates.siteEvent ?? getDefaultSiteEventForVariant();
  const supportingImages =
    siteEvent.supportingImages.length > 0 ? siteEvent.supportingImages : getDefaultSiteEventForVariant().supportingImages;
  const historyItems = siteEvent.historyItems.length > 0 ? siteEvent.historyItems : getDefaultSiteEventForVariant().historyItems;
  const hasLink = siteEvent.linkUrl.trim().length > 0;

  return (
    <main className="public-site-shell public-site-shell--tinted-cards site-page-enter min-h-screen page-bg-gradient">
      <section className="container mx-auto px-4 py-10 md:py-12">
        <div className="page-hero-card site-content-swap relative overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-6 text-[var(--tx-1)] shadow-[0_24px_64px_rgba(2,6,23,0.38)] backdrop-blur sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(125,211,252,0.12),_transparent_34%),radial-gradient(circle_at_top_right,_rgba(96,165,250,0.08),_transparent_32%)]" />

          <div className="relative max-w-4xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold uppercase tracking-[0.22em] hero-chip-text backdrop-blur">
              <Sparkles className="h-4 w-4" />
              {siteEvent.eyebrow}
            </div>
            <h1 className="mt-5 text-4xl font-bold tracking-tight leading-tight tracking-tight md:text-5xl">
              {renderHighlightedText(siteEvent.title, siteEvent.titleHighlights)}
            </h1>
            <p className="mt-6 max-w-3xl text-lg leading-8 hero-body-text">{siteEvent.description}</p>

            <div className="mt-8 flex flex-wrap gap-3">
              {siteEvent.dateLabel ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold hero-chip-text backdrop-blur">
                  <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
                  {siteEvent.dateLabel}
                </span>
              ) : null}
              {siteEvent.contextLabel ? (
                <span className="inline-flex items-center rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold hero-chip-text backdrop-blur">
                  {siteEvent.contextLabel}
                </span>
              ) : null}
            </div>

            {hasLink ? (
              <a
                href={siteEvent.linkUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] shadow-[0_18px_45px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5 hover:bg-[var(--accent-hover)]"
              >
                {siteEvent.linkLabel || 'En savoir plus'}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <section className="container mx-auto px-4 py-16">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <article
            className="site-content-swap site-lift-card overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_24px_56px_rgba(2,6,23,0.38)]"
            style={{ animationDelay: '40ms' }}
          >
            <img
              src={siteEvent.heroImage.url}
              alt={siteEvent.heroImage.alt}
              className="h-[20rem] w-full object-cover md:h-[28rem]"
            />
            <div className="border-t border-[var(--bd)] px-6 py-5">
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--accent)]">Temps fort mis en avant</p>
              <p className="mt-3 text-base leading-7 text-[var(--tx-2)]">
                {siteEvent.featuredText}
              </p>
            </div>
          </article>

          <div className="grid gap-6">
            {supportingImages.slice(0, 2).map((image, index) => (
              <article
                key={`site-event-supporting-${index}`}
                className="site-content-swap site-lift-card overflow-hidden rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_20px_48px_rgba(2,6,23,0.34)]"
                style={{ animationDelay: `${100 + index * 70}ms` }}
              >
                <img src={image.url} alt={image.alt} className="h-56 w-full object-cover" />
                <div className="px-5 py-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--tx-4)]">
                    {image.eyebrow || `Vue complémentaire ${index + 1}`}
                  </p>
                  <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                    {image.caption ||
                      "Un second regard sur l'évènement : échanges, environnement, partenaires ou temps forts du programme."}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-14">
          <div className="site-content-swap max-w-3xl" style={{ animationDelay: '220ms' }}>
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--accent)]">Historique récent</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[var(--tx-1)] md:text-4xl">
              {isSoireesVariant()
                ? 'Les dernières conférences, rencontres et actualités scientifiques'
                : 'Les derniers évènements portés, partagés ou accompagnés par SIMGHEF'}
            </h2>
            <p className="mt-4 text-lg leading-8 text-[var(--tx-2)]">
              {isSoireesVariant()
                ? "Cette sélection permet de conserver une trace simple des conférences, des échanges professionnels et des ressources utiles associées à chaque temps fort."
                : 'Cette sélection permet de conserver une trace simple des derniers temps forts du centre : rencontres professionnelles, collaborations, congrès, actions territoriales ou communications institutionnelles.'}
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {historyItems.map((item, index) => {
              const itemHasLink = item.linkUrl.trim().length > 0;

              return (
                <article
                  key={`site-event-history-${index}`}
                  className="site-content-swap site-lift-card overflow-hidden rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_20px_48px_rgba(2,6,23,0.34)]"
                  style={{ animationDelay: `${280 + index * 70}ms` }}
                >
                  <img src={item.image.url} alt={item.image.alt} className="h-52 w-full object-cover" />
                  <div className="p-5">
                    <div className="flex flex-wrap gap-2">
                      {item.dateLabel ? (
                          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)]/12 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {item.dateLabel}
                        </span>
                      ) : null}
                      {item.contextLabel ? (
                          <span className="inline-flex items-center rounded-full bg-[var(--card-bg)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                          {item.contextLabel}
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-4 text-xl font-black leading-7 text-[var(--tx-1)]">{item.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-[var(--tx-2)]">{item.description}</p>

                    {itemHasLink ? (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)] hover:hero-chip-text"
                      >
                        {item.linkLabel || 'En savoir plus'}
                        <ArrowUpRight className="h-4 w-4" />
                      </a>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
