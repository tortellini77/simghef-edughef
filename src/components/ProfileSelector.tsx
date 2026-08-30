import { Building2, ShieldCheck, Stethoscope, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getProfileLabel } from '../lib/storage';
import { VisitorDiscipline, VisitorOrganization, VisitorProfile } from '../types';

interface DraftProfile {
  organization?: VisitorOrganization;
  discipline?: VisitorDiscipline;
  isManager: boolean;
  isIntern: boolean;
}

interface ProfileSelectorProps {
  profile: VisitorProfile | null;
  onChange: (profile: VisitorProfile | null) => void;
}

const initialDraft: DraftProfile = {
  isManager: false,
  isIntern: false,
};

export default function ProfileSelector({ profile, onChange }: ProfileSelectorProps) {
  const [draft, setDraft] = useState<DraftProfile>(initialDraft);

  useEffect(() => {
    if (profile) {
      setDraft(profile);
      return;
    }
    setDraft(initialDraft);
  }, [profile]);

  const commitDraft = (nextDraft: DraftProfile) => {
    setDraft(nextDraft);
    if (!nextDraft.organization || !nextDraft.discipline) {
      return;
    }

    onChange({
      organization: nextDraft.organization,
      discipline: nextDraft.discipline,
      isIntern: nextDraft.discipline === 'medical' ? nextDraft.isIntern : false,
      isManager: nextDraft.discipline === 'paramedical' ? nextDraft.isManager : false,
    });
  };

  const updateOrganization = (organization: VisitorOrganization) => {
    const nextDraft: DraftProfile = {
      ...draft,
      organization,
      isManager: draft.discipline === 'paramedical' ? draft.isManager : false,
    };
    commitDraft(nextDraft);
  };

  const updateDiscipline = (discipline: VisitorDiscipline) => {
    const nextDraft: DraftProfile = {
      ...draft,
      discipline,
      isIntern: discipline === 'medical' ? draft.isIntern : false,
      isManager: discipline === 'paramedical' ? draft.isManager : false,
    };
    commitDraft(nextDraft);
  };

  const updateBoolean = (key: 'isManager' | 'isIntern', value: boolean) => {
    commitDraft({ ...draft, [key]: value });
  };

  return (
    <section className="bg-[var(--card-bg)] rounded-lg shadow-md p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[var(--tx-1)]">Votre profil visiteur</h2>
          <p className="mt-2 text-sm text-[var(--tx-3)]">
            Il sert à afficher les bons quotas de places et le bon circuit d'inscription.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-[var(--tx-3)]">1. Appartenance</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => updateOrganization('ghef')}
              className={`rounded-lg border p-4 text-left transition ${
                draft.organization === 'ghef'
                  ? 'border-blue-600 bg-[var(--badge-info-bg)] shadow-sm'
                  : 'border-[var(--bd)] hover:border-blue-300'
              }`}
            >
              <Building2 className="h-5 w-5 text-[var(--accent)]" />
              <p className="mt-3 font-semibold text-[var(--tx-1)]">Personnel du GHEF</p>
              <p className="mt-1 text-sm text-[var(--tx-3)]">Accès aux quotas internes et aux circuits de validation dédiés.</p>
            </button>

            <button
              type="button"
              onClick={() => updateOrganization('external')}
              className={`rounded-lg border p-4 text-left transition ${
                draft.organization === 'external'
                  ? 'border-blue-600 bg-[var(--badge-info-bg)] shadow-sm'
                  : 'border-[var(--bd)] hover:border-blue-300'
              }`}
            >
              <Building2 className="h-5 w-5 text-[var(--accent)]" />
              <p className="mt-3 font-semibold text-[var(--tx-1)]">Personnel hors GHEF</p>
              <p className="mt-1 text-sm text-[var(--tx-3)]">Inscription directe avec quotas et tarification dédiés.</p>
            </button>
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-[var(--tx-3)]">2. Discipline</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => updateDiscipline('medical')}
              className={`rounded-lg border p-4 text-left transition ${
                draft.discipline === 'medical'
                  ? 'border-blue-600 bg-[var(--badge-info-bg)] shadow-sm'
                  : 'border-[var(--bd)] hover:border-blue-300'
              }`}
            >
              <Stethoscope className="h-5 w-5 text-[var(--accent)]" />
              <p className="mt-3 font-semibold text-[var(--tx-1)]">Personnel médical</p>
              <p className="mt-1 text-sm text-[var(--tx-3)]">Médecins, chirurgiens, pharmaciens, internes.</p>
            </button>

            <button
              type="button"
              onClick={() => updateDiscipline('paramedical')}
              className={`rounded-lg border p-4 text-left transition ${
                draft.discipline === 'paramedical'
                  ? 'border-blue-600 bg-[var(--badge-info-bg)] shadow-sm'
                  : 'border-[var(--bd)] hover:border-blue-300'
              }`}
            >
              <UserRound className="h-5 w-5 text-[var(--accent)]" />
              <p className="mt-3 font-semibold text-[var(--tx-1)]">Personnel paramédical</p>
              <p className="mt-1 text-sm text-[var(--tx-3)]">Sages-femmes, IDE, AS, IADE, personnels de support.</p>
            </button>
          </div>
        </div>

        {draft.discipline === 'medical' && (
          <label className="flex items-start gap-3 rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] p-4">
            <input
              type="checkbox"
              checked={draft.isIntern}
              onChange={(event) => updateBoolean('isIntern', event.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[var(--bd-hi)] text-[var(--accent)]"
            />
            <span>
              <span className="block font-semibold text-[var(--tx-1)]">Je suis interne</span>
              <span className="mt-1 block text-sm text-[var(--tx-3)]">
                Permet d'afficher le bon message de prise en charge dans les fiches formation.
              </span>
            </span>
          </label>
        )}

        {draft.discipline === 'paramedical' && (
          <label className="flex items-start gap-3 rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] p-4">
            <input
              type="checkbox"
              checked={draft.isManager}
              onChange={(event) => updateBoolean('isManager', event.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[var(--bd-hi)] text-[var(--accent)]"
            />
            <span>
              <span className="block font-semibold text-[var(--tx-1)]">Je suis cadre</span>
              <span className="mt-1 block text-sm text-[var(--tx-3)]">
                Le cadre peut inscrire plusieurs membres de son équipe sur une même demande.
              </span>
            </span>
          </label>
        )}

        <div className="rounded-lg border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] p-4 text-sm text-[var(--accent)]">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4" />
            Résumé du circuit
          </div>
          <p className="mt-2">
            {profile
              ? getProfileLabel(profile)
              : "Choisissez votre profil pour activer l'affichage des places et le bon workflow d'inscription."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setDraft(initialDraft);
              onChange(null);
            }}
            className="rounded-md border border-[var(--bd-hi)] px-4 py-2 text-sm font-medium text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
          >
            Réinitialiser
          </button>
          <p className="text-sm text-[var(--tx-3)]">
            Les formations restent visibles sans profil, mais l'inscription et les quotas deviennent plus précis une fois le profil choisi.
          </p>
        </div>
      </div>
    </section>
  );
}
