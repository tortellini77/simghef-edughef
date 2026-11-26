import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CheckCircle2,
  Clock3,
  MapPin,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import InscriptionModal from '../components/InscriptionModal';
import PublicProgramCard from '../components/PublicProgramCard';
import ProgramTags from '../components/ProgramTags';
import RevealOnScroll from '../components/RevealOnScroll';
import { getPublicCatalogPath, getSiteVariantConfig, isSoireesVariant } from '../lib/siteVariant';
import {
  getDisplaySeatAvailability,
  getRegistrationProfileForSite,
  isVisitorProfileRequiredForSite,
} from '../lib/siteVariantTraining';
import {
  AdminSession,
  DEFAULT_TRAINING_DETAIL_SECTION_ORDER,
  RegistrationRecord,
  TrainingDetailSectionKey,
  TrainingProgram,
  UserSession,
  VisitorProfile,
} from '../types';

interface FormationDetailPageProps {
  programs: TrainingProgram[];
  profile: VisitorProfile | null;
  userSession: UserSession | null;
  adminSession: AdminSession | null;
  onRegistrationSubmit: (
    record: RegistrationRecord
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
}

export default function FormationDetailPage({
  programs,
  profile,
  userSession,
  adminSession,
  onRegistrationSubmit,
}: FormationDetailPageProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = isSoireesVariant();
  const catalogPath = getPublicCatalogPath();
  const requiresVisitorProfile = isVisitorProfileRequiredForSite();
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const program = programs.find((item) => item.slug === slug);
  const [showModal, setShowModal] = useState(false);
  const [modalSessionId, setModalSessionId] = useState<string>();
  const [showAllScheduledSessions, setShowAllScheduledSessions] = useState(false);

  const sortedSessions = useMemo(
    () => {
      if (!program) return [];

      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
      return [...program.sessions].sort((left, right) => {
        const leftUpcoming = left.date >= today;
        const rightUpcoming = right.date >= today;
        if (leftUpcoming !== rightUpcoming) return leftUpcoming ? -1 : 1;
        return left.date.localeCompare(right.date);
      });
    },
    [program]
  );
  const primarySession = sortedSessions[0] ?? null;
  const visibleSessions = showAllScheduledSessions ? sortedSessions : sortedSessions.slice(0, 1);
  const additionalSessionCount = Math.max(0, sortedSessions.length - 1);

  useEffect(() => {
    setShowAllScheduledSessions(false);
  }, [program?.id]);
  const relatedPrograms = useMemo(
    () => programs.filter((item) => item.id !== program?.id).slice(0, 3),
    [program?.id, programs]
  );
  const hasProgrammableSessions = sortedSessions.length > 0;

  const priceSummary = program ? [program.price, program.inSituPricing].filter(Boolean).join(' · ') : '';
  const participantSummary =
    program?.participantMin && program.participantMax
      ? `${program.participantMin} à ${program.participantMax} participants`
      : program?.participantMax
        ? `${program.participantMax} participants maximum`
        : '';
  const seat = primarySession ? getDisplaySeatAvailability(primarySession, profile) : null;
  const registrationInstructions = toStringList(program?.registrationInstructions);
  const pedagogicalManagers = toStringList(program?.pedagogicalManagers);
  const trainers = toStringList(program?.trainers);
  const primarySessionCanRegister = Boolean((!requiresVisitorProfile || profile) && primarySession && seat && seat.available > 0);
  const profileGuidance = getProfileGuidance(profile, requiresVisitorProfile, isSoireesSite);
  const detailSections: Array<{
    key: TrainingDetailSectionKey;
    id?: string;
    tone: 'blue' | 'cyan' | 'emerald' | 'slate';
    icon: ReactNode;
    title: string;
    items: string[];
  }> = program
    ? [
        { key: 'objectives', id: 'objectifs-pedagogiques', tone: 'blue', icon: <CheckCircle2 className="h-5 w-5 text-[var(--accent)]" />, title: 'Objectifs pédagogiques', items: program.objectives },
        { key: 'content', id: 'programme-formation', tone: 'cyan', icon: <BookOpen className="h-5 w-5 text-[var(--accent)]" />, title: 'Programme', items: program.content },
        { key: 'methodsAndTools', tone: 'emerald', icon: <Wrench className="h-5 w-5 text-[var(--accent)]" />, title: 'Méthodes pédagogiques et moyens mobilisés', items: program.methodsAndTools },
        { key: 'evaluationMethods', tone: 'slate', icon: <CheckCircle2 className="h-5 w-5 text-[var(--accent)]" />, title: "Modalités d'évaluation", items: program.evaluationMethods },
        { key: 'publicTarget', tone: 'blue', icon: <Users className="h-5 w-5 text-[var(--accent)]" />, title: 'Publics visés', items: program.publicTarget },
        { key: 'prerequisites', tone: 'slate', icon: <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />, title: 'Prérequis', items: program.prerequisites },
      ]
    : [];
  const detailSectionsByKey = new Map(detailSections.map((section) => [section.key, section]));
  const seenDetailSectionKeys = new Set<TrainingDetailSectionKey>();
  const orderedDetailSections = DEFAULT_TRAINING_DETAIL_SECTION_ORDER
    .filter((key) => !seenDetailSectionKeys.has(key) && Boolean(seenDetailSectionKeys.add(key)))
    .map((key) => detailSectionsByKey.get(key))
    .filter((section): section is (typeof detailSections)[number] => Boolean(section));
  const quickLinks = [
    { href: '#objectifs-pedagogiques', label: 'Objectifs' },
    { href: '#programme-formation', label: 'Programme' },
    { href: '#reperes-pratiques', label: 'Repères pratiques' },
    { href: '#sessions-programmees', label: 'Sessions' },
  ];
  const buildProfileGateHref = (sessionId?: string) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('register', '1');

    if (sessionId) {
      nextParams.set('session', sessionId);
    }

    return `${location.pathname}?${nextParams.toString()}#choix-profil`;
  };

  useEffect(() => {
    if (!program) {
      return;
    }

    if (searchParams.get('register') !== '1') {
      return;
    }

    if (requiresVisitorProfile && !profile && !adminSession) {
      return;
    }

    if ((!requiresVisitorProfile || profile) && primarySession) {
      const requestedSessionId = searchParams.get('session');
      const requestedSession =
        program.sessions.find((session) => session.id === requestedSessionId) ?? primarySession;
      const currentSeat = getDisplaySeatAvailability(requestedSession, profile);
      if (currentSeat && currentSeat.available > 0 || adminSession) {
        setModalSessionId(requestedSession.id);
        setShowModal(true);
      }
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('register');
    setSearchParams(nextParams, { replace: true });
  }, [adminSession, primarySession, profile, program, requiresVisitorProfile, searchParams, setSearchParams]);

  if (!program) {
    return (
      <main className="public-site-shell public-site-shell--tinted-cards site-page-enter page-bg-gradient">
        <section className="container mx-auto px-4 py-8">
          <div className="site-content-swap rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-8 text-center shadow-[0_18px_40px_rgba(2,6,23,0.38)]">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--tx-1)]">
            Fiche {siteConfig.catalogLabel.toLowerCase()} introuvable
          </h1>
          <p className="mt-4 text-[var(--tx-2)]">
            Cette page n&apos;est plus disponible ou l&apos;adresse demandée est incorrecte.
          </p>
          <Link
            to={`${catalogPath}${location.search}`}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour au catalogue
          </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="public-site-shell public-site-shell--tinted-cards site-page-enter page-bg-gradient">
      <div className="container mx-auto max-w-7xl px-4 py-8">
        <Link to={`${catalogPath}${location.search}`} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)] hover:hero-chip-text">
          <ArrowLeft className="h-4 w-4" />
          Retour au catalogue
        </Link>

        <section className="site-content-swap relative overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_16px_40px_rgba(2,6,23,0.12)]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(103,232,249,0.08),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.08),_transparent_30%)]" />
          <div className="relative border-b border-[var(--bd)] bg-[var(--bg-surface)]/85 px-6 py-6 md:px-8 md:py-7">
            <div className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-stretch">
              <div className="flex flex-col justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.28em] text-[var(--accent)]">
                    Fiche {siteConfig.catalogLabel.toLowerCase()}
                  </p>
                  {!isSoireesVariant() ? (
                    <ProgramTags category={program.category} subcategories={program.subcategories} className="mt-4 max-w-2xl" />
                  ) : null}
                  <h1 className="mt-4 text-3xl font-bold tracking-tight leading-tight text-[var(--tx-1)] md:text-4xl">
                    {program.title}
                  </h1>
                  <p className="mt-4 max-w-3xl text-base leading-7 text-[var(--tx-2)] md:text-lg">
                    {program.shortDescription}
                  </p>
                  <div className="mt-5 max-w-3xl rounded-2xl border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm leading-6 text-[var(--badge-info-tx)]">
                    <p className="font-bold">{profileGuidance.title}</p>
                    <p className="mt-1">{profileGuidance.message}</p>
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  {hasProgrammableSessions && primarySessionCanRegister ? (
                    <button
                      type="button"
                      onClick={() => {
                        setModalSessionId(primarySession?.id);
                        setShowModal(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] md:text-base"
                    >
                      {isSoireesVariant() ? 'S’inscrire à cette conférence' : "Déposer une demande d'inscription"}
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  ) : hasProgrammableSessions && requiresVisitorProfile ? (
                    <Link
                      to={buildProfileGateHref(primarySession?.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] md:text-base"
                    >
                      Voir mes places et conditions d&apos;inscription
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  ) : (
                    <div className="inline-flex items-center justify-center rounded-2xl border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-5 py-3 text-sm font-semibold text-[var(--tx-2)] md:text-base">
                      Aucune session n&apos;est programmée pour le moment
                    </div>
                  )}
                  <Link
                    to="/agenda"
                    className="inline-flex items-center justify-center rounded-2xl border border-[var(--bd-hi)] bg-white/6 px-5 py-3 text-sm font-bold text-[var(--tx-3)] hover:bg-[var(--card-bg-hi)] md:text-base"
                  >
                    Consulter l&apos;agenda
                  </Link>
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  {program.reference ? (
                    <span className="inline-flex items-center rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-3)] backdrop-blur">
                      Référence&nbsp;: {program.reference}
                    </span>
                  ) : null}
                  {participantSummary ? (
                    <span className="inline-flex items-center rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-3)] backdrop-blur">
                      {participantSummary}
                    </span>
                  ) : null}
                  {priceSummary ? (
                    <span className="inline-flex items-center rounded-full border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-3)] backdrop-blur">
                      {priceSummary}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4">
                <div className="site-lift-card h-64 overflow-hidden rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)] shadow-[0_20px_55px_rgba(15,23,42,0.16)]">
                  {program.heroImageUrl ? (
                    <img
                      src={program.heroImageUrl}
                      alt={program.title}
                      className="h-full w-full object-cover transition duration-700 hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.14),transparent_35%),linear-gradient(180deg,rgba(15,23,42,0.92),rgba(2,6,23,0.98))] px-8 text-center text-sm font-semibold uppercase tracking-[0.28em] text-[var(--tx-2)]">
                      {isSoireesSite ? 'Visuel conférence' : 'Visuel formation'}
                    </div>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <HeroFact
                    icon={<Calendar className="h-4 w-4 text-[var(--accent)]" />}
                    label="Session de référence"
                    value={primarySession ? formatDate(primarySession.date) : 'Programmation à venir'}
                  />
                  <HeroFact
                    icon={<Clock3 className="h-4 w-4 text-[var(--accent)]" />}
                    label="Durée et horaires"
                    value={
                      primarySession
                        ? `${program.duration} · ${primarySession.startTime} - ${primarySession.endTime}`
                        : program.duration
                    }
                  />
                  <HeroFact
                    icon={<Users className="h-4 w-4 text-[var(--accent)]" />}
                    label={seat ? (isSoireesVariant() ? 'Places disponibles' : 'Capacité pour votre profil') : 'Capacité d accueil'}
                    value={seat ? `${seat.available}/${seat.total}` : participantSummary || 'À préciser'}
                  />
                  <HeroFact
                    icon={<MapPin className="h-4 w-4 text-[var(--accent)]" />}
                    label="Site et salle"
                    value={primarySession ? `${primarySession.site} · ${primarySession.room}` : program.location ?? 'À préciser'}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="relative px-6 py-8 md:px-8 md:py-10">
              <div className="mb-8 rounded-[1.5rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-5 py-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">Navigation rapide</p>
                  <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                    {isSoireesSite
                      ? "Accédez directement aux informations essentielles de la conférence et aux sessions programmées."
                      : 'Accédez directement aux informations essentielles de la fiche et aux sessions programmées.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {quickLinks.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--tx-3)] transition hover:border-cyan-300/40 hover:text-[var(--accent)]"
                    >
                      {link.label}
                      <ChevronRight className="h-4 w-4" />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {!profile && requiresVisitorProfile && (
              <div className="mb-8 flex flex-col gap-3 rounded-[1.4rem] border border-cyan-400/20 bg-[var(--accent)]/10 px-5 py-4 text-sm hero-chip-text sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                  <span>
                    Pour afficher les capacités correspondant à votre situation et vérifier l&apos;accès à l&apos;inscription,
                    choisissez d&apos;abord votre profil visiteur.
                  </span>
                </div>
                <Link
                  to={buildProfileGateHref(primarySession?.id)}
                  className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
                >
                  Choisir un profil
                </Link>
              </div>
            )}

            <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="space-y-6">
                {orderedDetailSections.map((section, index) => (
                  <RevealOnScroll key={section.key} delay={20 + index * 30}>
                    <DetailSection {...section} />
                  </RevealOnScroll>
                ))}
              </div>

              <aside className="space-y-6 lg:sticky lg:top-32 lg:self-start">
                <RevealOnScroll delay={40}>
                  <SidebarCard id="reperes-pratiques" title="Repères pratiques">
                    <InfoRow label="Référence" value={program.reference} />
                    <InfoRow label="Site principal" value={program.location} />
                    <InfoRow label="Durée" value={program.duration} />
                    <InfoRow label="Capacité d accueil" value={participantSummary} />
                    <InfoRow label="Conditions financières" value={priceSummary || program.pricingNote} />
                    <InfoRow label="Délai d inscription" value={program.registrationDeadline} />
                    <InfoRow label="Accessibilité" value={program.accessibility} />
                    <InfoRow label="Référent handicap" value={program.handicapContact} />
                    <InfoRow label="Téléphone" value={program.contactPhone} />
                    <InfoRow label="Adresse e-mail" value={program.contactEmail} />
                  </SidebarCard>
                </RevealOnScroll>

                {(registrationInstructions.length > 0 || pedagogicalManagers.length > 0 || trainers.length > 0) && (
                  <RevealOnScroll delay={80}>
                    <SidebarCard title="Organisation pédagogique">
                      {registrationInstructions.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">
                            Modalités d inscription
                          </p>
                          <ul className="mt-3 space-y-3 text-sm leading-7 text-[var(--tx-2)]">
                            {registrationInstructions.map((item) => (
                              <li key={item} className="flex items-start gap-3">
                                <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {pedagogicalManagers.length > 0 && (
                        <div className={registrationInstructions.length > 0 ? 'border-t border-[var(--bd)] pt-5' : ''}>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">
                            Responsables pédagogiques
                          </p>
                          <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">{pedagogicalManagers.join(', ')}</p>
                        </div>
                      )}

                      {trainers.length > 0 && (
                        <div
                          className={
                            registrationInstructions.length > 0 || pedagogicalManagers.length > 0
                              ? 'border-t border-[var(--bd)] pt-5'
                              : ''
                          }
                        >
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">Intervenants</p>
                          <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">{trainers.join(', ')}</p>
                        </div>
                      )}
                    </SidebarCard>
                  </RevealOnScroll>
                )}

                <RevealOnScroll delay={120}>
                  <SidebarCard id="sessions-programmees" title="Sessions programmées">
                    {sortedSessions.length === 0 ? (
                      <div className="rounded-[1.35rem] border border-dashed border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-5 text-sm leading-7 text-[var(--tx-3)]">
                        {isSoireesSite
                          ? "La conférence reste visible dans le catalogue, mais aucune date n'est actuellement programmée."
                          : "La fiche est bien conservée dans le catalogue, mais aucune session n'est actuellement programmée."}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {visibleSessions.map((session, index) => {
                          const sessionSeat = getDisplaySeatAvailability(session, profile);
                          const canRegisterToSession = Boolean((!requiresVisitorProfile || profile) && sessionSeat && sessionSeat.available > 0);
                          const isPrimarySession = session.id === primarySession?.id;

                        return (
                          <div
                            key={session.id}
                            className={`site-lift-card rounded-[1.35rem] border p-4 ${
                              isPrimarySession
                                ? 'border-cyan-400/25 bg-[var(--accent)]/10 shadow-[0_16px_34px_rgba(34,211,238,0.10)]'
                                : 'border-[var(--bd)] bg-[var(--bg-surface)]'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-lg font-bold text-[var(--tx-1)]">{formatDate(session.date)}</p>
                                  {isPrimarySession ? (
                                    <span className="inline-flex rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent-text)]">
                                      Session de référence
                                    </span>
                                  ) : null}
                                  {!requiresVisitorProfile || profile ? (
                                    <span
                                      className={`inline-flex rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] ${
                                        canRegisterToSession ? 'badge-ok' : 'badge-warn'
                                      }`}
                                    >
                                      {canRegisterToSession ? 'Places disponibles pour votre profil' : 'Aucune place pour votre profil'}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-2 text-sm text-[var(--tx-2)]">
                                  {session.startTime} - {session.endTime} · {session.site} · {session.room}
                                </p>
                              </div>
                              <span className="rounded-full bg-white/6 px-3 py-1 text-xs font-semibold text-[var(--tx-2)] ring-1 ring-white/10">
                                {index === 0 && !showAllScheduledSessions ? 'Prochaine session' : `Session ${index + 1}`}
                              </span>
                            </div>

                            {requiresVisitorProfile && !profile ? (
                              <div className="mt-4 rounded-xl border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] px-3 py-3 text-sm leading-6 text-[var(--badge-info-tx)]">
                                Choisissez votre profil pour voir les places disponibles et déposer une demande d&apos;inscription.
                              </div>
                            ) : (
                              <div className="mt-4 grid gap-2">
                                {(session.seats.capacityMode === 'top_13_shared'
                                ? [['Tous professionnels', session.seats.ghef_medical] as const]
                                : session.seats.capacityMode === 'standard_13_split'
                                  ? [
                                      ['Professionnels médicaux · GHEF et hors GHEF', session.seats.ghef_medical] as const,
                                      ['Professionnels paramédicaux · GHEF et hors GHEF', session.seats.ghef_paramedical] as const,
                                    ]
                                  : [
                                      ['ghef_medical', session.seats.ghef_medical] as const,
                                      ['ghef_paramedical', session.seats.ghef_paramedical] as const,
                                      ['external_medical', session.seats.external_medical] as const,
                                      ['external_paramedical', session.seats.external_paramedical] as const,
                                      ]).map(([category, availability]) => (
                                  <div
                                    key={`${session.id}-${category}`}
                                    className="flex items-center justify-between rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
                                  >
                                    <span className="text-[var(--tx-2)]">{seatLabel(category)}</span>
                                    <span className="font-semibold text-[var(--tx-1)]">
                                      {availability.available}/{availability.total}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {requiresVisitorProfile && !profile ? (
                              <Link
                                to={buildProfileGateHref(session.id)}
                                className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
                              >
                                Voir mes places et conditions
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalSessionId(session.id);
                                  setShowModal(true);
                                }}
                                disabled={!canRegisterToSession}
                                className={`mt-4 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] ${
                                  canRegisterToSession ? 'bg-[var(--accent)] text-[var(--accent-text)] hover:bg-[var(--accent-hover)]' : 'cursor-not-allowed bg-slate-700 text-[var(--tx-2)]'
                                }`}
                              >
                                {sessionSeat && sessionSeat.available > 0
                                  ? isSoireesVariant()
                                    ? 'S’inscrire à cette conférence'
                                    : "Déposer une demande d'inscription"
                                  : requiresVisitorProfile
                                    ? 'Accès à l inscription indisponible pour ce profil'
                                    : 'Inscriptions momentanément indisponibles'}
                              </button>
                            )}
                          </div>
                        );
                        })}
                        {additionalSessionCount > 0 && (
                          <button
                            type="button"
                            aria-expanded={showAllScheduledSessions}
                            onClick={() => setShowAllScheduledSessions((current) => !current)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--bd-hi)] bg-[var(--card-bg-hi)] px-4 py-3 text-sm font-semibold text-[var(--tx-2)] transition hover:bg-[var(--bg-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card-bg)]"
                          >
                            {showAllScheduledSessions ? 'Masquer les autres sessions' : `Afficher les ${additionalSessionCount} autres session${additionalSessionCount > 1 ? 's' : ''}`}
                            {showAllScheduledSessions ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                    )}
                  </SidebarCard>
                </RevealOnScroll>
              </aside>
            </div>
          </div>
        </section>

        {relatedPrograms.length > 0 && (
          <RevealOnScroll as="section" delay={120} className="mt-12">
            <div className="mb-6 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--accent)]">À découvrir</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--tx-1)]">
                  {isSoireesSite ? 'Autres conférences à consulter' : 'Autres formations à consulter'}
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {relatedPrograms.map((item, index) => (
                <RevealOnScroll key={item.id} delay={Math.min(index * 60, 180)} className="h-full">
                  <PublicProgramCard program={item} />
                </RevealOnScroll>
              ))}
            </div>
          </RevealOnScroll>
        )}
      </div>

      {showModal && ((!requiresVisitorProfile && getRegistrationProfileForSite(profile)) || profile || adminSession) && (
        <InscriptionModal
          program={program}
          profile={getRegistrationProfileForSite(profile) ?? { organization: 'ghef', discipline: 'paramedical', isIntern: false, isManager: true }}
          userSession={userSession}
          adminSession={adminSession}
          initialSessionId={modalSessionId}
          onClose={() => {
            setShowModal(false);
            setModalSessionId(undefined);
          }}
          onSubmit={onRegistrationSubmit}
        />
      )}
    </main>
  );
}

function HeroFact({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="site-lift-card rounded-[1.25rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4 shadow-sm backdrop-blur">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-sm font-semibold leading-6 text-[var(--tx-1)]">{value}</p>
    </div>
  );
}

function getProfileGuidance(
  profile: VisitorProfile | null,
  requiresVisitorProfile: boolean,
  isSoireesSite: boolean
) {
  if (isSoireesSite) {
    return {
      title: 'Inscription directe',
      message: 'Choisissez une date puis renseignez vos coordonnées. Les informations pratiques vous seront adressées par e-mail.',
    };
  }

  if (!requiresVisitorProfile || !profile) {
    return {
      title: 'Consultez librement, vérifiez au moment utile',
      message: 'Votre profil professionnel est demandé uniquement pour afficher les places et le circuit d’inscription correspondant.',
    };
  }

  if (profile.organization === 'ghef' && profile.discipline === 'paramedical' && profile.isManager) {
    return {
      title: 'Parcours cadre GHEF',
      message: 'Vous pouvez inscrire une ou plusieurs personnes. Les places affichées correspondent à votre statut.',
    };
  }

  if (profile.organization === 'ghef' && profile.discipline === 'paramedical') {
    return {
      title: 'Parcours soignant GHEF',
      message: 'Votre demande est préparée ici puis transmise à votre cadre pour validation. Les places ne sont décomptées qu’après validation.',
    };
  }

  if (profile.discipline === 'medical') {
    return {
      title: profile.organization === 'ghef' ? 'Parcours médical GHEF' : 'Parcours médical hors GHEF',
      message: profile.organization === 'ghef'
        ? 'L’inscription est directe après confirmation que votre chef de service ou pôle a été informé.'
        : 'Renseignez votre établissement et votre spécialité afin que l’équipe adapte votre suivi.',
    };
  }

  return {
    title: 'Parcours professionnel hors GHEF',
    message: 'L’inscription est adaptée à votre établissement. Seules les informations utiles à votre suivi vous seront demandées.',
  };
}

function SidebarCard({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="site-lift-card scroll-mt-28 rounded-[1.5rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-[0_12px_30px_rgba(2,6,23,0.3)]">
      <h2 className="text-xl font-bold text-[var(--tx-1)]">{title}</h2>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function DetailSection({
  id,
  tone = 'blue',
  icon,
  title,
  items,
}: {
  id?: string;
  tone?: 'blue' | 'cyan' | 'emerald' | 'slate';
  icon: ReactNode;
  title: string;
  items: string[];
}) {
  const toneClasses =
    tone === 'cyan'
      ? 'bg-[linear-gradient(180deg,rgba(15,23,42,0.98)_0%,rgba(8,47,73,0.92)_100%)]'
      : tone === 'emerald'
        ? 'bg-[linear-gradient(180deg,rgba(15,23,42,0.98)_0%,rgba(6,78,59,0.9)_100%)]'
        : tone === 'slate'
          ? 'bg-[linear-gradient(180deg,rgba(15,23,42,0.98)_0%,rgba(30,41,59,0.94)_100%)]'
          : 'bg-[linear-gradient(180deg,rgba(15,23,42,0.98)_0%,rgba(15,76,129,0.9)_100%)]';
  return (
    <section
      id={id}
      className={`detail-gradient-card detail-gradient-card--${tone} site-lift-card scroll-mt-28 rounded-[1.55rem] border border-[var(--bd)] p-6 shadow-[0_12px_30px_rgba(2,6,23,0.28)] ${toneClasses}`}
    >
      <h2 className="detail-gradient-card__title flex items-center gap-3 text-2xl font-bold text-[var(--tx-1)]">
        {icon}
        {title}
      </h2>
      <ul className="detail-gradient-card__list mt-5 space-y-3 text-[var(--tx-2)]">
        {items.map((item) => (
          <li key={`${title}-${item}`} className="flex items-start gap-3 leading-7">
            <span className="mt-2 h-2 w-2 rounded-full bg-[var(--accent)]" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value?: string }) {
  if (!value) {
    return null;
  }

  const href =
    label === 'Adresse e-mail' ? `mailto:${value}` : label === 'Téléphone' ? `tel:${value.replace(/\s+/g, '')}` : null;

  return (
    <div className="site-lift-card rounded-[1.1rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-3">
      <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">{label}</dt>
      <dd className="mt-2 text-sm leading-6 text-[var(--tx-3)]">
        {href ? (
          <a href={href} className="text-[var(--accent)] hover:hero-chip-text">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }

  if (typeof value === 'string') {
    return value
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function seatLabel(category: string) {
  switch (category) {
    case 'ghef_medical':
      return 'GHEF médical';
    case 'ghef_paramedical':
      return 'GHEF paramédical';
    case 'external_medical':
      return 'Hors GHEF médical';
    case 'external_paramedical':
      return 'Hors GHEF paramédical';
    default:
      return category;
  }
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
