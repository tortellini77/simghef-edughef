import ThemeToggle from '../components/ThemeToggle';
import PrivacyNoticePanel from '../components/PrivacyNoticePanel';
import SyncStatusPill, { SyncStatusTone } from '../components/SyncStatusPill';
import { useTheme } from '../lib/useTheme';
import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BadgeCheck, CalendarDays, CalendarX2, ShieldCheck, TabletSmartphone } from 'lucide-react';
import { fetchServerCheckInDraft, saveServerCheckInDraft } from '../lib/api';
import { createClientId } from '../lib/id';
import { buildCheckInJourney, getJourneyRoutePath } from '../lib/checkInJourney';
import { getSiteVariantConfig } from '../lib/siteVariant';
import { getCheckInDraft, saveCheckInDraft } from '../lib/storage';
import { AdminTemplates, CheckInDraft, TrainingProgram } from '../types';

interface CheckInPageProps {
  programs: TrainingProgram[];
  templates: AdminTemplates;
}

export default function CheckInPage({ programs, templates }: CheckInPageProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const sessionContextLabel = isSoireesSite ? 'conférence' : 'formation';
  const sessionContextPlural = isSoireesSite ? 'conférences' : 'formations';
  const journeyLabel = isSoireesSite ? 'parcours de conférence' : 'parcours de formation';
  const welcomeLogoAlt = templates.siteMedia.checkInWelcomeLogoAlt.trim() || `Logo du ${journeyLabel}`;
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [draft, setDraft] = useState<CheckInDraft>({
    draftId: '',
    sessionId: '',
    discipline: 'paramedical',
    firstName: '',
    lastName: '',
    role: '',
    site: '',
    service: '',
    email: '',
    signatureDataUrl: '',
    imageConsent: 'accepted',
    fiapStartAnswers: {
      programObjectives: [],
      personalObjectives: [],
    },
    preTestAnswers: {},
    postTestAnswers: {},
    fiapEndAnswers: {
      programObjectiveResults: [],
      personalObjectiveResults: [],
    },
    nonTechnicalCompetencyAnswers: {},
    satisfactionAnswers: {},
    completionConfirmed: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [syncState, setSyncState] = useState<SyncStatusTone>('saved');
  const [syncDetail, setSyncDetail] = useState('');

  useEffect(() => {
    const localDraft = getCheckInDraft();
    if (!localDraft.sessionId && !localDraft.email && !localDraft.draftId) {
      return;
    }

    setDraft(localDraft);
    setSyncState(localDraft.draftId ? 'local' : 'saved');
    setSyncDetail(localDraft.draftId ? 'Reprise possible sur cet appareil' : '');
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!draft.draftId) {
      return;
    }

    let isMounted = true;

    void fetchServerCheckInDraft(draft.draftId).then((serverDraft) => {
      if (!isMounted || !serverDraft) {
        return;
      }

      setDraft(serverDraft);
      saveCheckInDraft(serverDraft);
      setSyncState('saved');
      setSyncDetail('Brouillon repris depuis le serveur');
    });

    return () => {
      isMounted = false;
    };
  }, [draft.draftId]);

  useEffect(() => {
    if (!draft.sessionId && !draft.email && !draft.draftId) {
      return;
    }

    saveCheckInDraft(draft);
  }, [draft]);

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

  const mode = searchParams.get('mode')?.trim().toLowerCase() ?? '';
  const isTestMode = mode === 'test' || mode === 'debug' || searchParams.get('allSessions') === '1';
  const today = getParisTodayIsoDate();
  const todaysSessions = allSessions.filter((entry) => entry.session.date === today);
  const sessionOptions = isTestMode ? allSessions : todaysSessions;
  const welcomeLogoUrl = templates.siteMedia.checkInWelcomeLogoUrl.trim();

  const openDraftJourney = (targetDraft: CheckInDraft) => {
    const selectedBundle = allSessions.find((entry) => entry.session.id === targetDraft.sessionId);
    const firstStep = selectedBundle
      ? buildCheckInJourney(selectedBundle.program, selectedBundle.session, templates)[0]
      : undefined;
    const firstStepPath = firstStep ? getJourneyRoutePath(firstStep) : '/jour-j/emargement';
    navigate(`${firstStepPath}?draft=${encodeURIComponent(targetDraft.draftId)}`);
  };

  const startJourney = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    const nextDraft = draft.draftId
      ? draft
      : {
          ...draft,
          draftId: createClientId(),
    };

    setDraft(nextDraft);
    saveCheckInDraft(nextDraft);
    setSyncState(isOnline ? 'saving' : 'offline');
    setSyncDetail(isOnline ? 'Ouverture du parcours...' : 'Le brouillon reste disponible sur cet appareil');
    setIsSubmitting(true);
    const serverDraft = await saveServerCheckInDraft(nextDraft);
    setIsSubmitting(false);
    if (!serverDraft) {
      setSyncState(isOnline ? 'local' : 'offline');
      setSyncDetail('Les informations sont conservées sur cet appareil');
      setMessage(
        "Le serveur n'a pas pu ouvrir le parcours pour le moment. Le brouillon reste disponible sur cet appareil et vous pouvez tout de même poursuivre."
      );
      openDraftJourney(nextDraft);
      return;
    }

    setDraft(serverDraft);
    saveCheckInDraft(serverDraft);
    setSyncState('saved');
    setSyncDetail('Parcours synchronisé');
    openDraftJourney(serverDraft);
  };

  if (sessionOptions.length === 0) {

  return (
      <main className="checkin-shell site-page-enter container mx-auto max-w-7xl px-2 py-2 sm:px-4 sm:py-8">
      <div className="fixed right-4 top-4 z-50 print:hidden"><ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" /></div>
        <section className="site-content-swap overflow-hidden rounded-[1.4rem] bg-[var(--card-bg)] shadow-[0_24px_60px_rgba(15,23,42,0.10)] sm:rounded-[2rem]">
          <div className="grid gap-0 lg:grid-cols-[1fr_0.92fr]">
            <div className="checkin-landing-hero checkin-hero-panel p-5 text-white sm:p-8 lg:p-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium hero-body-text backdrop-blur">
                <TabletSmartphone className="h-4 w-4" />
                Parcours candidat
              </div>

              <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">
                  Bienvenue. Votre espace {sessionContextLabel} sera disponible dès l&apos;ouverture d&apos;une session.
                </h1>
                <CheckInWelcomeBrand logoUrl={welcomeLogoUrl} logoAlt={welcomeLogoAlt} />
              </div>
              <p className="mt-5 max-w-3xl text-base leading-8 hero-body-text sm:text-lg">
                Lorsqu&apos;une {sessionContextLabel} est programmée, cette page permet d&apos;accéder
                simplement à l&apos;émargement, aux documents et aux questionnaires prévus dans votre parcours.
              </p>

              <div className="mt-8 space-y-3 text-sm text-white/85 sm:text-base">
                <JourneyBullet icon={<CalendarDays className="h-4 w-4" />}>
                  Les sessions affichées sont limitées aux {sessionContextPlural} ouvertes le jour même.
                </JourneyBullet>
                <JourneyBullet icon={<BadgeCheck className="h-4 w-4" />}>
                  Le parcours reste volontairement simple pour vous guider pas à pas.
                </JourneyBullet>
                <JourneyBullet icon={<ShieldCheck className="h-4 w-4" />}>
                  L&apos;équipe d&apos;accueil peut vous accompagner si vous êtes attendu sur une session.
                </JourneyBullet>
              </div>
            </div>

            <div className="p-5 sm:p-8 lg:p-10">
              <div className="checkin-welcome-card rounded-[1.7rem] border border-[var(--bd)] bg-[var(--card-bg)] p-5 shadow-sm sm:p-7">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--bd)] bg-[var(--bg-raised)] text-[var(--accent)] shadow-[0_8px_20px_rgba(0,0,0,0.12)]">
                  <CalendarX2 className="h-7 w-7" />
                </div>

                <p className="mt-5 text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
                  Information du jour
                </p>
                <h2 className="mt-3 text-3xl font-bold text-[var(--tx-1)]">Aucune session ouverte aujourd&apos;hui</h2>
                <p className="mt-3 text-sm leading-7 text-[var(--tx-3)] sm:text-base">
                  Aucun parcours candidat n&apos;est actuellement disponible pour le moment. Si vous êtes
                  attendu sur une {sessionContextLabel}, rapprochez-vous de l&apos;équipe présente sur place pour être orienté.
                </p>

                <div className="checkin-welcome-note mt-6 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4 text-sm text-[var(--tx-3)]">
                  Dès qu&apos;une session est programmée, cette page affichera automatiquement
                  l&apos;accès correspondant.
                </div>

                {isTestMode && (
                  <div className="mt-5 rounded-[1.2rem] border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-4 text-sm text-[var(--badge-warn-tx)]">
                    Mode test activé, mais aucune session n&apos;est disponible dans le catalogue pour le moment.
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="checkin-shell site-page-enter container mx-auto max-w-7xl px-2 py-2 sm:px-4 sm:py-8">
      <div className="fixed right-4 top-4 z-50 print:hidden">
        <ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" />
      </div>
      <section className="site-content-swap overflow-hidden rounded-[1.4rem] bg-[var(--card-bg)] shadow-[0_24px_60px_rgba(15,23,42,0.10)] sm:rounded-[2rem]">
        <div className="grid gap-0 lg:grid-cols-[1fr_0.92fr]">
          <div className="checkin-landing-hero checkin-hero-panel p-4 text-white sm:p-8 lg:p-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium hero-body-text backdrop-blur sm:px-4 sm:py-2 sm:text-sm">
              <TabletSmartphone className="h-4 w-4" />
              Parcours candidat
            </div>

            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <h1 className="max-w-3xl text-3xl font-bold leading-tight sm:text-5xl">
                Bienvenue. Prenez quelques instants pour démarrer votre parcours en toute sérénité.
              </h1>
              <CheckInWelcomeBrand logoUrl={welcomeLogoUrl} logoAlt={welcomeLogoAlt} />
            </div>
              <p className="mt-4 text-sm leading-6 hero-body-text sm:hidden">
                Choisissez la session du jour, saisissez votre e-mail puis avancez étape par étape sur votre téléphone.
              </p>
              <p className="mt-5 hidden max-w-3xl text-base leading-8 hero-body-text sm:block sm:text-lg">
                Cet espace vous accompagne pas à pas pour l&apos;émargement, les documents de début et de fin de session,
                ainsi que les questionnaires prévus dans votre {sessionContextLabel}. Le parcours est conçu pour rester simple,
                lisible et confortable sur smartphone comme sur tablette.
              </p>

              <div className="mt-6">
                <SyncStatusPill
                  state={isOnline ? syncState : 'offline'}
                  detail={isOnline ? syncDetail : 'Connexion absente, reprise locale active'}
                />
              </div>

              <div className="mt-4 grid gap-2 text-sm text-white/90 sm:hidden">
                <div className="rounded-[1rem] border border-white/10 bg-white/10 px-3 py-3 backdrop-blur">
                  1. Choisissez votre session du jour.
                </div>
                <div className="rounded-[1rem] border border-white/10 bg-white/10 px-3 py-3 backdrop-blur">
                  2. Indiquez l&apos;e-mail utilisé pour vous identifier.
                </div>
                <div className="rounded-[1rem] border border-white/10 bg-white/10 px-3 py-3 backdrop-blur">
                  3. Suivez ensuite les étapes affichées à l&apos;écran.
                </div>
              </div>

              <div className="mt-8 hidden space-y-3 text-sm text-white/85 sm:block sm:text-base">
                <JourneyBullet icon={<BadgeCheck className="h-4 w-4" />}>
                Renseignez simplement votre session et votre adresse e-mail pour commencer.
              </JourneyBullet>
              <JourneyBullet icon={<CalendarDays className="h-4 w-4" />}>
                Suivez ensuite les étapes affichées à l&apos;écran, dans l&apos;ordre, à votre rythme.
              </JourneyBullet>
              <JourneyBullet icon={<ShieldCheck className="h-4 w-4" />}>
                Si besoin, vous pourrez reprendre le parcours sans tout recommencer.
              </JourneyBullet>
            </div>
          </div>

          <form onSubmit={startJourney} className="p-4 sm:p-8 lg:p-10">
            <div className="checkin-welcome-card rounded-[1.35rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.7rem] sm:p-7">
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">Commencer</p>
              <h2 className="mt-3 text-2xl font-bold text-[var(--tx-1)] sm:text-3xl">Accéder à votre session</h2>
              <p className="mt-3 text-sm leading-6 text-[var(--tx-3)] sm:text-base sm:leading-7">
                Sélectionnez la session du jour puis saisissez l&apos;adresse e-mail utilisée pour votre inscription
                afin d&apos;ouvrir votre parcours.
              </p>

              {isTestMode && (
                <div className="mt-5 rounded-[1.2rem] border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-4 text-sm text-[var(--badge-warn-tx)]">
                  Mode test activé : toutes les sessions du catalogue restent visibles pour les essais et démonstrations.
                </div>
              )}

              <div className="mt-6 grid gap-5">
                <label className="text-sm font-medium text-[var(--tx-2)]">
                  Session
                  <select
                    value={draft.sessionId}
                    onChange={(event) => setDraft((current) => ({ ...current, sessionId: event.target.value }))}
                    required
                    className="select dark-native-select mt-2 block rounded-xl shadow-sm"
                  >
                    <option value="">Sélectionnez une session</option>
                    {sessionOptions.map(({ program, session }) => (
                      <option key={session.id} value={session.id}>
                        {program.title} · {new Date(session.date).toLocaleDateString('fr-FR')} · {session.site}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-[var(--tx-2)]">
                  Adresse e-mail
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))}
                    required
                    placeholder="prenom.nom@exemple.fr"
                    className="input mt-2 block rounded-xl shadow-sm"
                  />
                </label>
              </div>

              <PrivacyNoticePanel variant="check_in" templates={templates} className="mt-6" />

              <div className="checkin-welcome-note mt-6 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4 text-xs leading-6 text-[var(--tx-3)] sm:text-sm sm:leading-7">
                En cas d&apos;interruption, votre progression pourra être reprise sans ressaisir l&apos;ensemble des
                informations.
              </div>

              {draft.draftId && draft.sessionId ? (
                <button
                  type="button"
                  onClick={() => {
                    setMessage('');
                    setSyncState(isOnline ? 'local' : 'offline');
                    setSyncDetail('Reprise du dernier brouillon enregistré');
                    openDraftJourney(draft);
                  }}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--bd-input)] bg-[var(--bg-raised)] px-5 py-3 text-base font-semibold text-[var(--tx-1)] hover:bg-[var(--card-bg-hi)]"
                >
                  Reprendre le dernier parcours
                </button>
              ) : null}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 text-base font-bold text-white hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:opacity-60"
              >
                {isSubmitting ? 'Ouverture en cours...' : `Accéder au ${journeyLabel}`}
                <ArrowRight className="h-4 w-4" />
              </button>

              {message && (
                <p className="mt-4 rounded-xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-[var(--badge-warn-tx)]">
                  {message}
                </p>
              )}
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

function JourneyBullet({ icon, children }: { icon: ReactNode; children: ReactNode }) {

  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 rounded-full border border-white/15 bg-white/10 p-1.5 text-[var(--tx-2)]">{icon}</div>
      <p className="leading-7">{children}</p>
    </div>
  );
}

function CheckInWelcomeBrand({ logoUrl, logoAlt }: { logoUrl: string; logoAlt: string }) {
  if (!logoUrl) {
    return null;
  }

  return (
    <div className="flex items-center sm:justify-end">
      <div className="rounded-[1.15rem] border border-white/15 bg-white/10 p-2.5 shadow-[0_14px_30px_rgba(15,23,42,0.18)] backdrop-blur">
        <img src={logoUrl} alt={logoAlt} className="h-12 w-auto max-w-[9rem] object-contain sm:h-14 sm:max-w-[11rem]" />
      </div>
    </div>
  );
}

function getParisTodayIsoDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
}
