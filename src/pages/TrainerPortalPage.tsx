import TrainerMissionTimeline from '../components/TrainerMissionTimeline';
import TrainerDevelopment, { TrainerFeedback } from '../components/TrainerDevelopment';
import TrainerPreparation from '../components/TrainerPreparation';
import TrainerMissionDocuments from '../components/TrainerMissionDocuments';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Home,
  MapPin,
  Utensils,
} from 'lucide-react';
import type { AdminSession, TrainerMission, TrainerSession, UserSession } from '../types';
import { fetchTrainerMission, fetchTrainerMissions } from '../lib/api';

interface TrainerPortalPageProps {
  userSession: UserSession | null;
  adminSession: AdminSession | null;
  trainerSession: TrainerSession | null;
  onLogout: () => void;
}

const portalLinks = [
  { to: '/formateur', label: 'Accueil', icon: Home },
  { to: '/formateur/missions', label: 'Mes missions', icon: CalendarDays },
  { to: '/formateur/progression', label: 'Bilan & progression', icon: CheckCircle2 },
  { to: '/formateur/dossier', label: 'Mon dossier', icon: Home },
] as const;

function formatMissionDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return 'Date à vérifier';
  }
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.toISOString().slice(0, 10) !== value) {
    return 'Date à vérifier';
  }
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' }).format(
    date
  );
}

function mealLabel(mealIncluded: boolean | null) {
  if (mealIncluded === true) return 'Repas compris';
  if (mealIncluded === false) return 'Repas non compris';
  return 'Repas non renseigné';
}

function missionStateLabel(state: TrainerMission['state']) {
  if (state === 'ongoing') return 'En cours';
  if (state === 'upcoming') return 'À venir';
  if (state === 'past') return 'Passée';
  return 'Date à vérifier';
}

function MissionRow({ mission }: { mission: TrainerMission }) {
  return (
    <Link
      to={`/formateur/missions/${encodeURIComponent(mission.sessionId)}`}
      className="group grid gap-4 border-b border-[var(--bd)] px-4 py-4 transition-colors last:border-b-0 hover:bg-[var(--bg-raised)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-semibold text-[var(--tx-1)]">{mission.program?.title || 'Formation'}</h3>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${mission.state === 'ongoing' ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : mission.state === 'unknown' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200' : 'bg-[var(--badge-info-bg)] text-[var(--accent)]'}`}>
            {missionStateLabel(mission.state)}
          </span>
        </div>
        <p className="mt-1 text-sm text-[var(--tx-3)]">{formatMissionDate(mission.date)} · {mission.startTime || '--:--'}–{mission.endTime || '--:--'}</p>
        <p className="mt-1 text-sm text-[var(--tx-3)]">{[mission.site, mission.room, mission.location].filter(Boolean).join(' · ') || 'Lieu à confirmer'}</p>
      </div>
      <ArrowRight aria-hidden="true" className="hidden h-4 w-4 text-[var(--tx-4)] transition group-hover:translate-x-1 group-hover:text-[var(--accent)] sm:block" />
    </Link>
  );
}

function MissionList({ title, missions, emptyMessage }: { title: string; missions: TrainerMission[]; emptyMessage: string }) {
  return (
    <section className="overflow-hidden rounded-xl border border-[var(--bd)] bg-[var(--card-bg)]">
      <div className="flex items-center justify-between border-b border-[var(--bd)] px-4 py-3 sm:px-5">
        <h2 className="font-semibold text-[var(--tx-1)]">{title}</h2>
        <span className="text-sm tabular-nums text-[var(--tx-3)]">{missions.length}</span>
      </div>
      {missions.length ? missions.map((mission) => <MissionRow key={mission.sessionId} mission={mission} />) : (
        <p className="px-4 py-6 text-sm text-[var(--tx-3)] sm:px-5">{emptyMessage}</p>
      )}
    </section>
  );
}

export default function TrainerPortalPage({ userSession, adminSession, trainerSession, onLogout }: TrainerPortalPageProps) {
  const location = useLocation();
  const { sessionId } = useParams<{ sessionId: string }>();
  const isDetail = location.pathname.startsWith('/formateur/missions/') && Boolean(sessionId);
  const isMissions = location.pathname === '/formateur/missions';
  const isTrainer = userSession?.accountRole === 'trainer';
  const [missions, setMissions] = useState<TrainerMission[] | null>(null);
  const [mission, setMission] = useState<TrainerMission | null>(null);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isTrainer) {
      setMissions(null);
      setMission(null);
      return;
    }

    const controller = new AbortController();
    let hasLoaded = false;
    let isRefreshing = false;
    setIsLoading(true);
    setLoadError('');
    if (isDetail) setMission(null);
    else setMissions(null);

    const refreshMissions = async () => {
      if (isRefreshing || controller.signal.aborted) return;
      isRefreshing = true;
      if (!hasLoaded) setIsLoading(true);

      try {
        if (isDetail && sessionId) {
          const result = await fetchTrainerMission(sessionId, controller.signal);
          if (controller.signal.aborted) return;
          if (!result) {
            setLoadError('Cette mission est introuvable ou ne vous est pas affectée.');
          } else {
            setMission(result);
            setLoadError('');
          }
        } else {
          const result = await fetchTrainerMissions(controller.signal);
          if (controller.signal.aborted) return;
          if (!result) {
            setLoadError(
              hasLoaded
                ? 'Actualisation impossible. Les dernières données chargées sont conservées.'
                : 'Impossible de charger vos missions. Vérifiez votre connexion puis réessayez.'
            );
          } else {
            setMissions(result);
            setLoadError('');
          }
        }
      } finally {
        hasLoaded = true;
        isRefreshing = false;
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    void refreshMissions();
    const refreshInterval = window.setInterval(() => void refreshMissions(), 60_000);

    return () => {
      controller.abort();
      window.clearInterval(refreshInterval);
    };
  }, [isDetail, isTrainer, sessionId, userSession?.userId]);

  const upcomingMissions = useMemo(
    () => (missions ?? []).filter((item) => item.state === 'upcoming' || item.state === 'ongoing'),
    [missions]
  );
  const pastMissions = useMemo(() => (missions ?? []).filter((item) => item.state === 'past'), [missions]);
  const unknownMissions = useMemo(() => (missions ?? []).filter((item) => item.state === 'unknown'), [missions]);
  const accountReturnTo = `${location.pathname}${location.search}${location.hash}`;
  const signInPath = `/compte?returnTo=${encodeURIComponent(accountReturnTo)}`;

  if (!isTrainer) {
    const adminDenied = Boolean(adminSession);
    const sharedAccountDetected = Boolean(!userSession && trainerSession);
    return (
      <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <section className="max-w-2xl border-l-4 border-[var(--accent)] pl-5">
          <p className="text-sm font-semibold text-[var(--accent)]">Portail formateur</p>
          <h1 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{adminDenied ? 'Accès réservé aux comptes formateur' : userSession ? 'Ce compte n’a pas accès au portail' : 'Connectez-vous à votre compte formateur'}</h1>
          <p className="mt-3 text-[var(--tx-3)]">
            {adminDenied
              ? 'Un compte administrateur ne peut pas remplacer un compte formateur individuel.'
              : userSession
                ? 'Le portail et les missions sont réservés aux comptes individuels ayant le rôle formateur.'
                : sharedAccountDetected
                  ? 'Le compte partagé Jour J reste réservé à la console du jour et ne donne pas accès aux missions.'
                  : 'Aucune session utilisateur formateur n’est active pour le moment.'}
          </p>
          {!userSession && !adminDenied ? <Link className="mt-5 inline-flex rounded-md bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--accent-text)]" to={signInPath}>Connexion à mon compte</Link> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-6 sm:px-6 sm:py-9 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <p className="text-xs font-bold uppercase text-[var(--tx-3)]">Espace formateur</p>
          <p className="mt-2 truncate text-lg font-bold text-[var(--tx-1)]">{userSession.fullName}</p>
          <nav aria-label="Navigation formateur" className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-1">
            {portalLinks.map(({ to, label, icon: Icon }) => {
              const active = to === '/formateur' ? location.pathname === to : location.pathname.startsWith(to);
              return (
                <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${active ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-tx)]' : 'text-[var(--tx-2)] hover:bg-[var(--bg-raised)]'}`}>
                  <Icon aria-hidden="true" className="h-4 w-4" />{label}
                </Link>
              );
            })}
          </nav>
          <button type="button" onClick={onLogout} className="mt-3 text-left text-sm font-medium text-[var(--tx-3)] hover:text-[var(--tx-1)]">Se déconnecter</button>
        </aside>

        <div className="min-w-0">
          {location.pathname === '/formateur/progression' || location.pathname === '/formateur/dossier' ? <TrainerDevelopment key={location.pathname} section={location.pathname.endsWith('/dossier') ? 'annual' : 'progress'} /> : isDetail ? (
            <>
              <Link to="/formateur/missions" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Toutes mes missions</Link>
              {isLoading ? <p className="mt-8 text-sm text-[var(--tx-3)]" role="status">Chargement de la mission…</p> : null}
              {loadError ? <p className="mt-8 border-l-4 border-amber-500 pl-4 text-sm text-[var(--tx-2)]" role="alert">{loadError}</p> : null}
              {mission ? (
                <article className="mt-6">
                  <p className="text-sm font-semibold text-[var(--accent)]">Détail de la mission</p>
                  <h1 className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{mission.program?.title || 'Formation'}</h1>
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <DetailItem icon={CalendarDays} label="Date" value={mission.endDate && mission.endDate !== mission.date ? `${formatMissionDate(mission.date)} au ${formatMissionDate(mission.endDate)}` : formatMissionDate(mission.date)} />
                    <DetailItem icon={Clock3} label="Horaires" value={`${mission.startTime || 'À confirmer'} – ${mission.endTime || 'À confirmer'}`} />
                    <DetailItem icon={MapPin} label="Lieu" value={[mission.site, mission.room].filter(Boolean).join(' · ') || 'À confirmer'} />
                    {mission.location ? <DetailItem icon={MapPin} label="Adresse / précisions" value={mission.location} /> : null}
                    <DetailItem icon={Utensils} label="Repas" value={mealLabel(mission.mealIncluded)} />
                      {mission.state === 'unknown' ? <p className="sm:col-span-2 text-sm text-amber-700 dark:text-amber-200">La date ou les horaires sont absents ou invalides, ou l’heure locale est ambiguë/inexistante au changement d’heure. La mission reste à vérifier et n’est classée ni à venir, ni en cours, ni passée.</p> : null}
                  </div>
                  {mission.date <= new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date()) && (mission.endDate || mission.date) >= new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date()) ? (
                    <Link to={`/jour-j-formateur?session=${encodeURIComponent(mission.sessionId)}`} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
                      Ouvrir le parcours Jour J <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  ) : null}
                  <TrainerMissionTimeline mission={mission} />
                  <TrainerMissionDocuments key={mission.sessionId} sessionId={mission.sessionId} />
                  <TrainerPreparation key={`preparation:${mission.sessionId}`} sessionId={mission.sessionId} />
                  {mission.state === 'past' ? <TrainerFeedback key={`feedback:${mission.sessionId}`} sessionId={mission.sessionId} /> : null}
                </article>
              ) : null}
            </>
          ) : isMissions ? (
            <>
              <p className="text-sm font-semibold text-[var(--accent)]">Vos interventions</p>
              <h1 className="mt-2 text-3xl font-bold text-[var(--tx-1)]">Mes missions</h1>
              <p className="mt-2 text-sm text-[var(--tx-3)]">Toutes vos sessions affectées, actuelles, à venir et passées.</p>
              {isLoading ? <p className="mt-6 text-sm text-[var(--tx-3)]" role="status">Chargement de vos missions…</p> : null}
              {loadError ? <p className="mt-6 border-l-4 border-amber-500 pl-4 text-sm text-[var(--tx-2)]" role="alert">{loadError}</p> : null}
              {missions && !missions.length ? <p className="mt-6 rounded-lg border border-dashed border-[var(--bd)] p-6 text-sm text-[var(--tx-3)]">Aucune mission ne vous est actuellement affectée.</p> : null}
              {missions?.length ? <div className="mt-6 space-y-5">
                <MissionList title="En cours / à venir" missions={upcomingMissions} emptyMessage="Aucune mission en cours ou à venir." />
                {unknownMissions.length ? <MissionList title="À vérifier" missions={unknownMissions} emptyMessage="" /> : null}
                <MissionList title="Passées" missions={pastMissions} emptyMessage="Aucune mission passée." />
              </div> : null}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[var(--accent)]">Portail formateur</p>
              <h1 className="mt-2 text-3xl font-bold text-[var(--tx-1)]">Bonjour {userSession.fullName}</h1>
              <p className="mt-2 text-sm text-[var(--tx-3)]">Retrouvez ici les sessions qui vous sont affectées.</p>
              {isLoading ? <p className="mt-6 text-sm text-[var(--tx-3)]" role="status">Chargement de vos missions…</p> : null}
              {loadError ? <p className="mt-6 border-l-4 border-amber-500 pl-4 text-sm text-[var(--tx-2)]" role="alert">{loadError}</p> : null}
              {missions && !missions.length ? <p className="mt-6 text-sm text-[var(--tx-3)]">Aucune mission ne vous est actuellement affectée.</p> : null}
              {upcomingMissions.length ? <section className="mt-7">
                <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold text-[var(--tx-1)]">Missions actuelles et à venir</h2><Link className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent)]" to="/formateur/missions">Toutes les missions<ArrowRight aria-hidden="true" className="h-4 w-4" /></Link></div>
                <div className="overflow-hidden rounded-xl border border-[var(--bd)] bg-[var(--card-bg)]">{upcomingMissions.slice(0, 4).map((item) => <MissionRow key={item.sessionId} mission={item} />)}</div>
              </section> : null}
              {unknownMissions.length ? <section className="mt-6"><h2 className="mb-3 text-lg font-semibold text-[var(--tx-1)]">À vérifier</h2><div className="overflow-hidden rounded-xl border border-[var(--bd)] bg-[var(--card-bg)]">{unknownMissions.slice(0, 4).map((item) => <MissionRow key={item.sessionId} mission={item} />)}</div><p className="mt-2 text-sm text-[var(--tx-3)]">Les dates ou horaires manquants/invalides, ou ambigus au changement d’heure, restent hors des catégories temporelles jusqu’à vérification.</p></section> : null}
              {!upcomingMissions.length && !unknownMissions.length && pastMissions.length ? <p className="mt-6 text-sm text-[var(--tx-3)]">Aucune mission à venir. Consultez votre historique dans <Link className="font-semibold text-[var(--accent)]" to="/formateur/missions">Mes missions</Link>.</p> : null}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function DetailItem({ icon: Icon, label, value }: { icon: typeof CalendarDays; label: string; value: string }) {
  return (
    <div className="border-t border-[var(--bd)] py-4">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--tx-3)]"><Icon aria-hidden="true" className="h-4 w-4" />{label}</p>
      <p className="mt-2 text-sm font-medium text-[var(--tx-1)]">{value}</p>
    </div>
  );
}
