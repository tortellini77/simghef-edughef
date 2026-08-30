import { useEffect, useRef } from 'react';
import { ArrowRight, BookOpen, GraduationCap } from 'lucide-react';
import { getSiteVariantConfig } from '../lib/siteVariant';
import logoEdu from '../assets/edughef/logo-edu.png';
import logoGhef from '../assets/edughef/logo-ghef.png';

export default function EdughefPortalPage() {
  const siteConfig = getSiteVariantConfig();

  return (
    <main className="edughef-portal-shell relative isolate min-h-screen overflow-hidden bg-[var(--bg-root)] text-[var(--tx-1)]">
      <div className="edughef-portal-backdrop absolute inset-0" />
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-6 py-8 lg:px-8">
        <header className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="edughef-portal-badge flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-bold">
              {siteConfig.logoFallback}
            </div>
            <div>
              <p className="edughef-portal-kicker text-xs font-semibold uppercase tracking-[0.28em]">
                Portail
              </p>
              <p className="text-lg font-semibold text-[var(--tx-1)]">{siteConfig.brandName}</p>
            </div>
          </div>
        </header>

        <section className="flex flex-1 items-center py-8">
          <div className="w-full">
            <div className="mx-auto flex min-h-[44vh] max-w-4xl flex-col items-center justify-center text-center">
              <div className="edughef-portal-wordmark-shell mx-auto flex h-[18rem] w-full max-w-[34rem] items-center justify-center sm:h-[22rem]">
                <AnimatedPortalLogo />
              </div>
              <p className="edughef-portal-kicker mt-10 text-xs font-semibold uppercase tracking-[0.42em] sm:text-sm">
                Bienvenue à EduGHEF
              </p>
              <h1 className="mt-4 max-w-3xl text-2xl font-bold tracking-tight text-[var(--tx-1)] sm:text-3xl lg:text-4xl">
                Deux portes d&apos;entrée pour développer les compétences et faire circuler les pratiques.
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-[var(--tx-2)] sm:text-base">
                EduGHEF rassemble le centre de simulation SIMGHEF et les conférences du GHEF dans
                un écosystème unique, lisible et évolutif.
              </p>
            </div>

            <div className="mx-auto mt-10 grid max-w-6xl gap-6 lg:grid-cols-2">
              <PortalCard
                tone="simghef"
                eyebrow="Simulation en santé"
                title="SIMGHEF"
                description="Retrouvez le centre de simulation, son catalogue, les sessions à venir et l’espace d’inscription déjà en place."
                ctaLabel="Aller sur SIMGHEF"
                href={siteConfig.portalLinks.simghefUrl}
                icon={<GraduationCap className="edughef-portal-card-icon h-6 w-6" />}
              />
              <PortalCard
                tone="conferences"
                eyebrow="Certification périodique"
                title="Conférences scientifiques"
                description="Découvrez les conférences EduGHEF, conçues pour actualiser les connaissances, croiser les expertises et contribuer à la certification périodique."
                ctaLabel="Découvrir les conférences"
                href={siteConfig.portalLinks.conferencesUrl}
                icon={<BookOpen className="edughef-portal-card-icon h-6 w-6" />}
              />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function AnimatedPortalLogo() {
  const logoRef = useRef<HTMLSpanElement | null>(null);
  const ghefRef = useRef<HTMLImageElement | null>(null);
  const eduRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let burstTimeoutId = 0;

    const applyRestState = () => {
      if (logoRef.current) {
        logoRef.current.style.opacity = '1';
        logoRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
      if (ghefRef.current) {
        ghefRef.current.style.opacity = '1';
        ghefRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
      if (eduRef.current) {
        eduRef.current.style.opacity = '1';
        eduRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
    };

    if (mediaQuery.matches) {
      applyRestState();
      return;
    }

    const states = [
      {
        node: ghefRef.current,
        position: -520,
        velocity: 0,
        delayMs: 0,
        stiffness: 32,
        damping: 8.9,
        mass: 1.05,
        squashFactor: 0.00018,
      },
      {
        node: eduRef.current,
        position: -420,
        velocity: 0,
        delayMs: 680,
        stiffness: 35,
        damping: 9.5,
        mass: 0.92,
        squashFactor: 0.00042,
      },
    ];

    states.forEach((state) => {
      if (!state.node) {
        return;
      }

      state.node.style.opacity = '0';
      state.node.style.transform = `translate3d(0, ${state.position}px, 0) scale(0.992, 1.02)`;
    });

    let animationFrameId = 0;
    let startTime = 0;
    let previousTime = 0;
    let burstTriggered = false;

    const playLogoBurst = () => {
      if (!logoRef.current) {
        return;
      }

      const logoNode = logoRef.current;
      logoNode.style.willChange = 'transform, opacity, filter';
      logoNode.style.transition =
        'transform 780ms cubic-bezier(0.12, 0.8, 0.18, 1), opacity 700ms ease, filter 700ms ease';
      logoNode.style.transformOrigin = 'center center';
      logoNode.style.zIndex = '12';

      window.requestAnimationFrame(() => {
        logoNode.style.transform = 'translate3d(0, 0, 0) scale(7.6)';
        logoNode.style.opacity = '0';
        logoNode.style.filter = 'blur(3px)';
      });

      burstTimeoutId = window.setTimeout(() => {
        if (!logoRef.current) {
          return;
        }

        const resetNode = logoRef.current;
        resetNode.style.transition = 'none';
        resetNode.style.transform = 'translate3d(0, 0, 0) scale(0.06)';
        resetNode.style.opacity = '0';
        resetNode.style.filter = 'blur(0.8px)';

        window.requestAnimationFrame(() => {
          if (!logoRef.current) {
            return;
          }

          logoRef.current.style.transition =
            'transform 340ms cubic-bezier(0.16, 1, 0.3, 1), opacity 280ms ease, filter 280ms ease';
          logoRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
          logoRef.current.style.opacity = '1';
          logoRef.current.style.filter = 'blur(0px)';
        });
      }, 720);
    };

    const animate = (timestamp: number) => {
      if (!startTime) {
        startTime = timestamp;
        previousTime = timestamp;
      }

      const dt = Math.min((timestamp - previousTime) / 1000, 0.028);
      previousTime = timestamp;

      let shouldContinue = false;

      states.forEach((state) => {
        const { node } = state;
        if (!node) {
          return;
        }

        const elapsedMs = timestamp - startTime - state.delayMs;
        if (elapsedMs < 0) {
          shouldContinue = true;
          return;
        }

        const acceleration =
          (-state.stiffness * state.position - state.damping * state.velocity) / state.mass;
        state.velocity += acceleration * dt;
        state.position += state.velocity * dt;

        const opacity = Math.min(1, 0.18 + elapsedMs / 260);
        const speed = Math.abs(state.velocity);
        const squash = Math.min(speed * state.squashFactor, state.node === ghefRef.current ? 0.012 : 0.028);
        const nearFloor = Math.abs(state.position) < 14;
        const scaleX = nearFloor ? 1 + squash * 0.18 : 1 - squash * 0.18;
        const scaleY = nearFloor ? 1 - squash * 0.34 : 1 + squash * 0.22;

        node.style.opacity = String(opacity);
        node.style.transform = `translate3d(0, ${state.position.toFixed(2)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;

        if (Math.abs(state.position) < 0.18 && Math.abs(state.velocity) < 0.18) {
          state.position = 0;
          state.velocity = 0;
          node.style.opacity = '1';
          node.style.transform = 'translate3d(0, 0, 0) scale(1)';
          return;
        }

        shouldContinue = true;
      });

      const allSettled = states.every(
        (state) => Math.abs(state.position) < 0.18 && Math.abs(state.velocity) < 0.18
      );

      if (allSettled && !burstTriggered) {
        burstTriggered = true;
        playLogoBurst();
      }

      if (shouldContinue) {
        animationFrameId = window.requestAnimationFrame(animate);
      }
    };

    animationFrameId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.clearTimeout(burstTimeoutId);
    };
  }, []);

  return (
    <span ref={logoRef} className="edughef-portal-logo" aria-label="EduGHEF">
      <img ref={ghefRef} src={logoGhef} alt="" aria-hidden="true" className="edughef-portal-logo__ghef" />
      <img ref={eduRef} src={logoEdu} alt="" aria-hidden="true" className="edughef-portal-logo__edu" />
    </span>
  );
}

function PortalCard({
  tone,
  eyebrow,
  title,
  description,
  ctaLabel,
  href,
  icon,
}: {
  tone: 'simghef' | 'conferences';
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
  icon: JSX.Element;
}) {
  return (
    <a
      href={href}
      className={`edughef-portal-card edughef-portal-card--${tone} group relative overflow-hidden rounded-[2rem] p-8 transition-transform duration-300 hover:-translate-y-1`}
    >
      <div className={`edughef-portal-card-glow edughef-portal-card-glow--${tone} absolute inset-0 opacity-80`} />
      <div className="relative">
        <div className={`edughef-portal-card-badge edughef-portal-card-badge--${tone} flex h-14 w-14 items-center justify-center rounded-2xl`}>
          {icon}
        </div>
        <p className={`edughef-portal-kicker edughef-portal-kicker--${tone} mt-6 text-xs font-semibold uppercase tracking-[0.28em]`}>
          {eyebrow}
        </p>
        <h2 className="mt-3 text-3xl font-bold tracking-tight text-[var(--tx-1)]">{title}</h2>
        <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--tx-2)]">{description}</p>
        <span className={`edughef-portal-card-cta edughef-portal-card-cta--${tone} mt-8 inline-flex items-center gap-2 text-sm font-semibold`}>
          {ctaLabel}
          <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </div>
    </a>
  );
}
