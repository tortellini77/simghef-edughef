import ThemeToggle from '../components/ThemeToggle';
import { useTheme } from '../lib/useTheme';
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, CheckCircle2, TabletSmartphone } from 'lucide-react';
import { getSiteVariantConfig } from '../lib/siteVariant';

export default function CheckInThankYouPage() {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const journeyLabel = isSoireesSite ? 'parcours de conférence' : 'parcours de formation';
  const { theme, toggleTheme } = useTheme();

  return (
    <main className="checkin-shell site-page-enter container mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-8">
      <div className="fixed right-4 top-4 z-50 print:hidden">
        <ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" />
      </div>
      <section className="site-content-swap mx-auto grid max-w-6xl gap-0 overflow-hidden rounded-[2rem] bg-[var(--card-bg)] shadow-[0_24px_60px_rgba(15,23,42,0.10)] lg:grid-cols-[0.95fr_1.05fr]">
        <aside className="checkin-journey-hero checkin-hero-panel p-5 text-white sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium hero-body-text backdrop-blur">
            <BadgeCheck className="h-4 w-4" />
            Parcours terminé
          </div>
          <h1 className="mt-5 text-4xl font-bold leading-tight sm:text-5xl">Merci pour votre participation.</h1>
          <p className="mt-5 text-sm leading-8 hero-body-text sm:text-base">
            Votre {journeyLabel} a bien été pris en compte. Les informations renseignées, la signature et les
            réponses aux différentes étapes ont bien été enregistrées.
          </p>
          <div className="mt-8 rounded-[1.4rem] border border-white/12 bg-white/10 p-5 text-sm leading-7 hero-body-text backdrop-blur">
            Vous pouvez maintenant remettre la tablette ou le smartphone à l&apos;équipe présente sur place.
          </div>
        </aside>

        <div className="flex flex-col justify-center bg-[var(--bg-input)] p-5 sm:p-8">
          <div className="rounded-[1.8rem] border border-green-100 bg-[var(--card-bg)] p-5 shadow-sm sm:p-7">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-[var(--badge-ok-bg)] p-3 text-green-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-green-700 sm:text-sm sm:tracking-[0.25em]">
                  Validation confirmée
                </p>
                <h2 className="mt-3 text-3xl font-bold text-[var(--tx-1)]">Parcours enregistré avec succès.</h2>
                <p className="mt-4 text-sm leading-7 text-[var(--tx-2)] sm:text-base">
                  Merci pour le temps consacré à cette étape. Nous vous souhaitons une excellente fin de session.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <ThankYouInfo icon={<TabletSmartphone className="h-4 w-4 text-[var(--accent)]" />} text="Vous pouvez remettre l'appareil à l'équipe d'accueil" />
              <ThankYouInfo icon={<BadgeCheck className="h-4 w-4 text-[var(--accent)]" />} text="Aucune démarche complémentaire n'est attendue de votre part" />
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/jour-j"
              replace
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3 text-center text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              {isSoireesSite ? "Revenir à l'accueil des conférences" : "Revenir à l'accueil formation"}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--bd-hi)] bg-[var(--card-bg)] px-5 py-3 text-center text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--bg-raised)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Retour au site
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

function ThankYouInfo({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="site-lift-card rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--tx-1)]">
        {icon}
        <span>{text}</span>
      </div>
    </div>
  );
}
