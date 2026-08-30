import { ReactNode, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Clock, Mail, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RegistrationRecord, TrainingProgram, UserSession, VisitorProfile } from '../types';
import { getNextSessionForProfile, getSeatForProfile, getSessionTotals } from '../lib/storage';
import { getPublicCatalogDetailPath, getPublicCatalogPath, isSoireesVariant } from '../lib/siteVariant';
import { getCategoryStyle } from '../lib/themeStyles';
import InscriptionModal from './InscriptionModal';
import ProgramTags from './ProgramTags';

interface FormationCardProps {
  program: TrainingProgram;
  profile: VisitorProfile | null;
  userSession: UserSession | null;
  onRegistrationSubmit: (
    record: RegistrationRecord
  ) => Promise<{ ok: true; message: string } | { ok: false; message: string }>;
}

export default function FormationCard({
  program,
  profile,
  userSession,
  onRegistrationSubmit,
}: FormationCardProps) {
  const [showModal, setShowModal] = useState(false);
  const sortedSessions = useMemo(
    () => [...program.sessions].sort((left, right) => left.date.localeCompare(right.date)),
    [program.sessions]
  );
  const defaultSession = useMemo(
    () => getNextSessionForProfile(program, profile) ?? sortedSessions[0] ?? null,
    [program, profile, sortedSessions]
  );
  const [selectedSessionId, setSelectedSessionId] = useState(defaultSession?.id ?? '');

  useEffect(() => {
    setSelectedSessionId(defaultSession?.id ?? '');
  }, [defaultSession?.id]);

  const selectedSession = sortedSessions.find((session) => session.id === selectedSessionId) ?? defaultSession;
  const seat = selectedSession ? getSeatForProfile(selectedSession, profile) : null;
  const totals = selectedSession ? getSessionTotals(selectedSession) : null;
  const canRegister = Boolean(profile && selectedSession && seat && seat.available > 0);
  const priceSummary = [program.price, program.inSituPricing].filter(Boolean).join(' · ');
  const participantSummary =
    program.participantMin && program.participantMax
      ? `${program.participantMin} à ${program.participantMax} participants`
      : program.participantMax
        ? `${program.participantMax} participants maximum`
        : '';
  const publicTargets = Array.isArray(program.publicTarget) ? program.publicTarget : [];
  const publicSummary = publicTargets.slice(0, 2).join(' · ');
  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  const locationSummary = selectedSession
    ? `${selectedSession.site} · ${selectedSession.room}`
    : program.location ?? 'Lieu à préciser';
  const mobileDateSummary = selectedSession
    ? `${formatDate(selectedSession.date)} · ${selectedSession.startTime} - ${selectedSession.endTime}`
    : program.duration;
  const availabilitySummary = seat
    ? `${seat.available}/${seat.total} places pour votre profil`
    : totals
      ? `${totals.available}/${totals.total} places disponibles`
      : participantSummary || 'Places à confirmer';
  const categoryStyle = getCategoryStyle(program.category);
  const availabilityTone = !profile
    ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--tx-1)]'
    : canRegister
      ? 'border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] text-[var(--tx-1)]'
      : 'border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] text-[var(--tx-1)]';
  const availabilityLabel = !profile
    ? 'Profil à préciser'
    : canRegister
      ? 'Éligible à l inscription'
      : seat && seat.available === 0
        ? 'Capacité atteinte'
        : 'Vérification requise';
  const showClassification = !isSoireesVariant();
  const catalogPath = getPublicCatalogPath();
  const detailPath = getPublicCatalogDetailPath(program.slug);

  return (
    <>
      <article className="site-lift-card group flex h-full flex-col overflow-hidden rounded-[1.8rem] border border-[var(--bd)] bg-[var(--bg-surface)]/92 shadow-[0_20px_48px_rgba(2,6,23,0.38)] hover:border-cyan-400/30 hover:shadow-[0_24px_56px_rgba(2,6,23,0.52)]">
        <div className={`${categoryStyle.heroClassName} border-b border-[var(--bd)] px-5 py-5 md:px-6`}>
          {showClassification ? (
            <ProgramTags
              category={program.category}
              subcategories={program.subcategories}
              size="xs"
              className="mb-4"
            />
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <h3 className={`text-xl font-bold leading-tight ${categoryStyle.heroTextClassName}`}>
                <Link to={detailPath} className="hover:opacity-80">
                  {program.title}
                </Link>
              </h3>
            </div>

            <span
              className={`self-start rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] sm:shrink-0 ${availabilityTone}`}
            >
              {availabilityLabel}
            </span>
          </div>

          <p className={`mt-3 line-clamp-3 text-sm leading-6 ${categoryStyle.heroMutedTextClassName}`}>
            {program.shortDescription}
          </p>
        </div>

        <div className="flex flex-1 flex-col p-5 md:p-6">
          <div className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 md:hidden">
            <div className="space-y-3 text-sm text-[var(--tx-2)]">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-cyan-300" />
                <span className="font-semibold text-[var(--tx-1)]">{mobileDateSummary || 'Programmation à venir'}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-cyan-300" />
                <span>{locationSummary}</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-cyan-300" />
                <span>{availabilitySummary}</span>
              </div>
            </div>
          </div>

          <div className="hidden gap-3 md:grid md:grid-cols-2">
            <SummaryFact
              icon={<Calendar className="h-4 w-4 text-cyan-300" />}
              label="Session de référence"
              value={selectedSession ? formatDate(selectedSession.date) : 'Programmation à venir'}
            />
            <SummaryFact
              icon={<Clock className="h-4 w-4 text-cyan-300" />}
              label="Durée et horaires"
              value={
                selectedSession
                  ? `${program.duration} · ${selectedSession.startTime} - ${selectedSession.endTime}`
                  : program.duration
              }
            />
            <SummaryFact icon={<MapPin className="h-4 w-4 text-cyan-300" />} label="Site et salle" value={locationSummary} />
            <SummaryFact
              icon={<Users className="h-4 w-4 text-cyan-300" />}
              label="Capacité d accueil"
              value={participantSummary || availabilitySummary}
            />
          </div>

          {selectedSession && sortedSessions.length > 1 && (
            <div className="mt-4 rounded-[1.2rem] border border-cyan-400/20 bg-cyan-500/10 p-4 md:mt-5">
              <label className="flex flex-col gap-2 text-sm font-semibold text-[var(--tx-2)] sm:flex-row sm:items-center sm:justify-between">
                <span>Sessions programmées</span>
                <select
                  value={selectedSessionId}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  className="rounded-lg border border-[var(--bd-input)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-medium text-[var(--tx-2)] shadow-sm focus:border-cyan-400 focus:ring-cyan-400"
                >
                  {sortedSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {formatDate(session.date)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {(priceSummary || publicSummary) && (
            <>
              <details className="mt-4 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 text-sm text-[var(--tx-2)] md:hidden">
                <summary className="cursor-pointer font-semibold text-[var(--tx-1)]">Informations complémentaires</summary>
                <div className="mt-3">
                  {priceSummary && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">Conditions financières</p>
                      <p className="mt-1">{priceSummary}</p>
                    </div>
                  )}
                  {publicSummary && (
                    <div className={priceSummary ? 'mt-4 border-t border-[var(--bd)] pt-4' : ''}>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">Publics concernés</p>
                      <p className="mt-1">{publicSummary}</p>
                    </div>
                  )}
                </div>
              </details>

              <div className="mt-5 hidden rounded-[1.25rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 text-sm text-[var(--tx-2)] md:block">
                {priceSummary && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">Conditions financières</p>
                    <p className="mt-1">{priceSummary}</p>
                  </div>
                )}
                {publicSummary && (
                  <div className={priceSummary ? 'mt-4 border-t border-[var(--bd)] pt-4' : ''}>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">Publics concernés</p>
                    <p className="mt-1">{publicSummary}</p>
                  </div>
                )}
              </div>
            </>
          )}

          {selectedSession && (
            <div className={`mt-4 rounded-[1.2rem] border px-4 py-4 text-sm md:mt-5 ${availabilityTone}`}>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-80">Situation de la session</p>
              <p className="font-semibold">{availabilitySummary}</p>
              <p className="mt-1">
                {profile
                  ? canRegister
                    ? 'Cette session est actuellement ouverte à votre profil.'
                    : 'Cette session n est pas actuellement ouverte à votre profil.'
                  : 'Choisissez un profil pour vérifier votre accès à l inscription.'}
              </p>
            </div>
          )}

          <div className="mt-5 md:mt-6" />
        </div>

        <div className="border-t border-[var(--bd)] bg-[var(--bg-surface)]/70 px-5 py-5 md:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            to={detailPath}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/20 bg-[var(--card-bg)] px-4 py-2.5 font-semibold text-[var(--tx-2)] transition hover:border-cyan-300/40 hover:bg-[var(--card-bg-hi)]"
          >
            Consulter la fiche
            <ArrowUpRight className="h-4 w-4" />
          </Link>

          {canRegister ? (
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="rounded-xl bg-cyan-500 px-4 py-2.5 font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400"
            >
              Déposer une demande d&apos;inscription
            </button>
          ) : !profile ? (
            <Link
              to={`${catalogPath}#choix-profil`}
              className="inline-flex items-center justify-center rounded-xl bg-cyan-500 px-4 py-2.5 font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400"
            >
              Choisir un profil pour vérifier l&apos;accès
            </Link>
          ) : profile && seat && seat.available === 0 ? (
            <div className="flex flex-col items-start gap-1 md:items-end">
              <span className="font-semibold text-[var(--badge-warn-tx)]">Capacité atteinte pour votre profil</span>
              <a href="mailto:simghef@ghef.fr" className="inline-flex items-center text-[var(--tx-2)] hover:text-cyan-300">
                <Mail className="mr-1 h-4 w-4" />
                Nous contacter
              </a>
            </div>
          ) : (
            <span className="text-sm text-[var(--tx-3)]">Accès à l inscription indisponible pour votre profil</span>
          )}
          </div>
        </div>
      </article>

      {showModal && profile && selectedSession && (
        <InscriptionModal
          program={program}
          profile={profile}
          userSession={userSession}
          initialSessionId={selectedSession.id}
          onClose={() => setShowModal(false)}
          onSubmit={onRegistrationSubmit}
        />
      )}
    </>
  );
}

function SummaryFact({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[1.15rem] border border-[var(--bd)] bg-[var(--card-bg)] px-3.5 py-3.5 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-sm font-semibold leading-5 text-[var(--tx-1)]">{value}</p>
    </div>
  );
}
