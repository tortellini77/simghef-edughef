import { Building2, ShieldCheck, Stethoscope, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import ThemeToggle from './ThemeToggle';
import { useTheme } from '../lib/useTheme';
import { getProfileLabel } from '../lib/storage';
import { getSiteVariantConfig } from '../lib/siteVariant';
import { VisitorDiscipline, VisitorOrganization, VisitorProfile } from '../types';

interface DraftProfile {
  organization?: VisitorOrganization;
  discipline?: VisitorDiscipline;
  isManager: boolean;
  isIntern: boolean;
  mode: 'visitor' | 'profile';
}

interface VisitorProfileGateProps {
  initialProfile: VisitorProfile | null;
  onConfirm: (profile: VisitorProfile | null) => void;
}

const initialDraft: DraftProfile = {
  isManager: false,
  isIntern: false,
  mode: 'profile',
};

export default function VisitorProfileGate({ initialProfile, onConfirm }: VisitorProfileGateProps) {
  const { theme, toggleTheme } = useTheme();
  const siteConfig = getSiteVariantConfig();
  const [draft, setDraft] = useState<DraftProfile>(initialDraft);

  useEffect(() => {
    if (!initialProfile) {
      setDraft(initialDraft);
      return;
    }

    setDraft({
      ...initialProfile,
      mode: 'profile',
    });
  }, [initialProfile]);

  const updateOrganization = (organization: VisitorOrganization) => {
    setDraft((current) => ({
      ...current,
      mode: 'profile',
      organization,
      isManager: current.discipline === 'paramedical' ? current.isManager : false,
    }));
  };

  const updateDiscipline = (discipline: VisitorDiscipline) => {
    setDraft((current) => ({
      ...current,
      mode: 'profile',
      discipline,
      isIntern: discipline === 'medical' ? current.isIntern : false,
      isManager: discipline === 'paramedical' ? current.isManager : false,
    }));
  };

  const updateBoolean = (key: 'isManager' | 'isIntern', value: boolean) => {
    setDraft((current) => ({ ...current, mode: 'profile', [key]: value }));
  };

  const submit = () => {
    if (draft.mode === 'visitor') {
      onConfirm(null);
      return;
    }

    if (!draft.organization || !draft.discipline) {
      return;
    }

    onConfirm({
      organization: draft.organization,
      discipline: draft.discipline,
      isIntern: draft.discipline === 'medical' ? draft.isIntern : false,
      isManager: draft.discipline === 'paramedical' ? draft.isManager : false,
    });
  };

  const preview =
    draft.mode === 'visitor'
      ? 'Visiteur du site'
      : draft.organization && draft.discipline
          ? getProfileLabel({
            organization: draft.organization,
            discipline: draft.discipline,
            isIntern: draft.discipline === 'medical' ? draft.isIntern : false,
            isManager: draft.discipline === 'paramedical' ? draft.isManager : false,
          })
        : 'Choisissez un profil ou continuez comme visiteur.';

  const canSubmit = draft.mode === 'visitor' || Boolean(draft.organization && draft.discipline);

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[var(--bg-surface)] p-2">
      <div className="fixed right-4 top-4 z-10"><ThemeToggle theme={theme} onToggle={toggleTheme} size="sm" /></div>
      <div className="mx-auto flex min-h-full items-center justify-center">
        <div className="w-full max-w-[68rem] overflow-hidden rounded-[1.5rem] bg-[var(--card-bg)] shadow-2xl lg:max-h-[calc(100vh-1rem)]">
          <div className="grid lg:grid-cols-[0.72fr_1.28fr] lg:min-h-[min(33rem,calc(100vh-1rem))]">
            <div className="flex flex-col justify-between bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 px-4 py-4 text-white sm:px-5 sm:py-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-white/75">Bienvenue sur {siteConfig.brandName}</p>
              <div>
                <h1 className="mt-2 text-xl font-bold leading-tight text-white sm:text-2xl">
                  Choisissez votre accès
                </h1>
                <p className="mt-3 max-w-sm text-sm leading-5 text-white/84">
                  Le profil ajuste les quotas, les messages et le circuit d’inscription. Vous pouvez aussi continuer en visiteur simple.
                </p>
              </div>
              <div className="mt-4 rounded-[1.25rem] border border-white/15 bg-white/12 p-3 backdrop-blur lg:mt-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75">Résumé</p>
                <p className="mt-1.5 text-sm font-semibold leading-5 text-white">{preview}</p>
              </div>
            </div>

            <div className="flex min-h-0 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
                <div className="grid gap-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <ChoiceCard
                      selected={draft.mode === 'profile'}
                      onClick={() => setDraft((current) => ({ ...current, mode: 'profile' }))}
                      icon={<ShieldCheck className="h-5 w-5 text-[var(--accent)]" />}
                      title="Je complète mon profil"
                      description="Accès personnalisé"
                    />
                    <ChoiceCard
                      selected={draft.mode === 'visitor'}
                      onClick={() => setDraft((current) => ({ ...current, mode: 'visitor' }))}
                      icon={<UserRound className="h-5 w-5 text-[var(--accent)]" />}
                      title="Juste visiteur du site"
                      description="Accès public simple"
                    />
                  </div>

                  {draft.mode === 'profile' && (
                    <>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--tx-3)]">1. Appartenance</p>
                        <div className="mt-1.5 grid gap-2.5 sm:grid-cols-2">
                          <ChoiceCard
                            selected={draft.organization === 'ghef'}
                            onClick={() => updateOrganization('ghef')}
                            icon={<Building2 className="h-5 w-5 text-[var(--accent)]" />}
                            title="Personnel du GHEF"
                            description="Circuit interne"
                          />
                          <ChoiceCard
                            selected={draft.organization === 'external'}
                            onClick={() => updateOrganization('external')}
                            icon={<Building2 className="h-5 w-5 text-[var(--accent)]" />}
                            title="Personnel hors GHEF"
                            description="Circuit externe"
                          />
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--tx-3)]">2. Discipline</p>
                        <div className="mt-1.5 grid gap-2.5 sm:grid-cols-2">
                          <ChoiceCard
                            selected={draft.discipline === 'medical'}
                            onClick={() => updateDiscipline('medical')}
                            icon={<Stethoscope className="h-5 w-5 text-[var(--accent)]" />}
                            title="Personnel médical"
                            description="Médecins et internes"
                          />
                          <ChoiceCard
                            selected={draft.discipline === 'paramedical'}
                            onClick={() => updateDiscipline('paramedical')}
                            icon={<UserRound className="h-5 w-5 text-[var(--accent)]" />}
                            title="Personnel paramédical"
                            description="Soins et encadrement"
                          />
                        </div>
                      </div>

                      {draft.discipline === 'medical' && (
                        <label className="flex items-start gap-2.5 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-2.5">
                          <input
                            type="checkbox"
                            checked={draft.isIntern}
                            onChange={(event) => updateBoolean('isIntern', event.target.checked)}
                            className="mt-1 h-4 w-4 rounded border-[var(--bd-hi)] text-[var(--accent)]"
                          />
                          <span>
                            <span className="block text-sm font-semibold text-[var(--tx-1)]">Je suis interne</span>
                            <span className="mt-0.5 block text-xs text-[var(--tx-3)]">Messages adaptés</span>
                          </span>
                        </label>
                      )}

                      {draft.discipline === 'paramedical' && (
                        <label className="flex items-start gap-2.5 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-2.5">
                          <input
                            type="checkbox"
                            checked={draft.isManager}
                            onChange={(event) => updateBoolean('isManager', event.target.checked)}
                            className="mt-1 h-4 w-4 rounded border-[var(--bd-hi)] text-[var(--accent)]"
                          />
                          <span>
                            <span className="block text-sm font-semibold text-[var(--tx-1)]">Je suis cadre</span>
                            <span className="mt-0.5 block text-xs text-[var(--tx-3)]">Inscription simple ou multiple</span>
                          </span>
                        </label>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="border-t border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2.5 sm:px-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[11px] leading-4 text-[var(--tx-3)] sm:text-xs">
                    Ce choix pourra être modifié plus tard depuis l’accueil.
                  </p>
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!canSubmit}
                    className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-blue-300"
                  >
                    Valider mon accès
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChoiceCard({
  selected,
  onClick,
  icon,
  title,
  description,
}: {
  selected: boolean;
  onClick: () => void;
  icon: JSX.Element;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border p-2.5 text-left transition ${
        selected ? 'border-blue-600 bg-[var(--badge-info-bg)] shadow-sm' : 'border-[var(--bd)] hover:border-blue-300'
      }`}
    >
      <div className="text-[var(--accent)]">{icon}</div>
      <p className="mt-1.5 text-sm font-semibold leading-5 text-[var(--tx-1)]">{title}</p>
      <p className="mt-0.5 text-xs leading-4 text-[var(--tx-3)]">{description}</p>
    </button>
  );
}
