import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Calendar, Clock, MapPin, Users } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { getPublicCatalogDetailPath, isSoireesVariant } from '../lib/siteVariant';
import { TRAINING_CATEGORY_LABELS, TrainingCategory, TrainingProgram } from '../types';

const CATEGORY_CONFIG: Record<TrainingCategory, { color: string; bg: string; dot: string }> = {
  crisis: { color: 'text-[var(--badge-err-tx)]', bg: 'bg-[var(--badge-err-bg)] border-[var(--badge-err-bd)]', dot: 'bg-red-400' },
  human_factors: { color: 'text-[var(--badge-info-tx)]', bg: 'bg-[var(--badge-info-bg)] border-[var(--badge-info-bd)]', dot: 'bg-sky-500' },
  procedures: { color: 'text-[var(--badge-ok-tx)]', bg: 'bg-[var(--badge-ok-bg)] border-[var(--badge-ok-bd)]', dot: 'bg-emerald-400' },
  regulatory: { color: 'text-[var(--badge-warn-tx)]', bg: 'bg-[var(--badge-warn-bg)] border-[var(--badge-warn-bd)]', dot: 'bg-amber-400' },
};

function normalizePublicTargets(value: TrainingProgram['publicTarget'] | string | undefined) {
  if (Array.isArray(value)) {
    return value.map((entry) => entry.trim()).filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(/[\n,;]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  return [];
}

function getNextSession(program: TrainingProgram) {
  const today = new Date().toISOString().slice(0, 10);

  return [...program.sessions]
    .sort((left, right) => left.date.localeCompare(right.date))
    .find((session) => session.date >= today);
}

interface PublicProgramCardProps {
  program: TrainingProgram;
}

export default function PublicProgramCard({ program }: PublicProgramCardProps) {
  const location = useLocation();
  const nextSession = getNextSession(program);
  const config = CATEGORY_CONFIG[program.category];
  const targetPreview = normalizePublicTargets(program.publicTarget).slice(0, 2).join(' · ');
  const showClassification = !isSoireesVariant();

  const detailTarget = `${getPublicCatalogDetailPath(program.slug)}${location.search}`;

  return (
    <Link
      to={detailTarget}
      className="site-lift-card group flex h-full flex-col rounded-[1.45rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-[0_12px_30px_rgba(2,6,23,0.16)] transition-all duration-200 hover:border-cyan-300/25 hover:bg-[var(--bg-surface)]"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        {showClassification ? (
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium ${config.bg} ${config.color}`}
          >
            <span className={`h-2 w-2 rounded-full ${config.dot}`} />
            {TRAINING_CATEGORY_LABELS[program.category]}
          </span>
        ) : <span />}
        {program.sessions.length > 0 ? (
          <span className="rounded-full bg-[var(--card-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--tx-4)]">
            {program.sessions.length} session{program.sessions.length > 1 ? 's' : ''}
          </span>
        ) : null}
      </div>

      <div className="flex-1">
        <h2 className="mb-3 line-clamp-3 text-lg font-bold leading-snug text-[var(--tx-1)]">{program.title}</h2>
        <p className="mb-5 line-clamp-3 text-sm leading-6 text-[var(--tx-3)]">{program.shortDescription}</p>

        <div className="space-y-3 text-sm text-[var(--tx-3)]">
          {program.duration ? (
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-[var(--tx-4)]" />
              {program.duration}
            </div>
          ) : null}

          <div className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-3">
            {nextSession ? (
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--tx-3)]">Prochaine session</p>
                <div className={`mt-1 flex items-center gap-2 font-semibold ${config.color}`}>
                  <Calendar className="h-3.5 w-3.5" />
                  {format(parseISO(nextSession.date), 'd MMMM yyyy', { locale: fr })}
                </div>
              </div>
            ) : (
              <div className="font-medium text-[var(--tx-3)]">Aucune session à venir</div>
            )}

            {program.location ? (
              <div className="mt-2 flex items-center gap-2 text-[var(--tx-3)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--tx-4)]" />
                {program.location}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-[var(--bd)] pt-4">
        {targetPreview ? (
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-[var(--tx-4)]" />
            <span className="line-clamp-1 text-xs text-[var(--tx-3)]">{targetPreview}</span>
          </div>
        ) : null}
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)] transition-colors group-hover:text-[var(--accent)]">
          Voir la fiche
          <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}
