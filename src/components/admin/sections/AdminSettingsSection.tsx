import { Dispatch, FormEvent, SetStateAction, useEffect, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { fetchServerDatabaseHealthStatus, fetchServerHealthStatus } from '../../../lib/api';
import { AdminSession } from '../../../types';
import { Field } from '../AdminShared';

interface AdminSettingsSectionProps {
  showSettingsWorkspace: boolean;
  adminSession: AdminSession;
  isOwnPasswordEditorOpen: boolean;
  setIsOwnPasswordEditorOpen: Dispatch<SetStateAction<boolean>>;
  isSecretaryPasswordEditorOpen: boolean;
  setIsSecretaryPasswordEditorOpen: Dispatch<SetStateAction<boolean>>;
  currentAdminPassword: string;
  setCurrentAdminPassword: (value: string) => void;
  nextOwnPassword: string;
  setNextOwnPassword: (value: string) => void;
  confirmOwnPassword: string;
  setConfirmOwnPassword: (value: string) => void;
  secretaryAdminPassword: string;
  setSecretaryAdminPassword: (value: string) => void;
  nextSecretaryPassword: string;
  setNextSecretaryPassword: (value: string) => void;
  confirmSecretaryPassword: string;
  setConfirmSecretaryPassword: (value: string) => void;
  ownPasswordPending: boolean;
  secretaryPasswordPending: boolean;
  handleOwnPasswordChange: (event: FormEvent<HTMLFormElement>) => void;
  handleSecretaryPasswordChange: (event: FormEvent<HTMLFormElement>) => void;
}

export default function AdminSettingsSection({
  showSettingsWorkspace,
  isOwnPasswordEditorOpen,
  setIsOwnPasswordEditorOpen,
  currentAdminPassword,
  setCurrentAdminPassword,
  nextOwnPassword,
  setNextOwnPassword,
  confirmOwnPassword,
  setConfirmOwnPassword,
  ownPasswordPending,
  handleOwnPasswordChange,
}: AdminSettingsSectionProps) {
  const [apiHealth, setApiHealth] = useState<Awaited<ReturnType<typeof fetchServerHealthStatus>>>(null);
  const [dbHealth, setDbHealth] = useState<Awaited<ReturnType<typeof fetchServerDatabaseHealthStatus>>>(null);
  const [isSystemStatusLoading, setIsSystemStatusLoading] = useState(false);

  useEffect(() => {
    if (!showSettingsWorkspace) {
      return;
    }

    let isMounted = true;
    setIsSystemStatusLoading(true);

    void Promise.all([fetchServerHealthStatus(), fetchServerDatabaseHealthStatus()])
      .then(([nextApiHealth, nextDbHealth]) => {
        if (!isMounted) {
          return;
        }

        setApiHealth(nextApiHealth);
        setDbHealth(nextDbHealth);
      })
      .finally(() => {
        if (isMounted) {
          setIsSystemStatusLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [showSettingsWorkspace]);

  if (!showSettingsWorkspace) {
    return null;
  }

  return (
    <section className="mt-6 space-y-6">
      <section className="zone-panel zone-panel-slate">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">Mots de passe administratifs</h2>
          </div>

          <button
            type="button"
            onClick={() => setIsOwnPasswordEditorOpen((current) => !current)}
            className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
          >
            <LockKeyhole className="h-4 w-4" />
            {isOwnPasswordEditorOpen ? 'Masquer mon mot de passe' : 'Changer mon mot de passe'}
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div className="inset-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[var(--tx-1)]">État système</h3>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  Vérification rapide de l’API, de la base PostgreSQL et de la configuration SMTP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSystemStatusLoading(true);
                  void Promise.all([fetchServerHealthStatus(), fetchServerDatabaseHealthStatus()])
                    .then(([nextApiHealth, nextDbHealth]) => {
                      setApiHealth(nextApiHealth);
                      setDbHealth(nextDbHealth);
                    })
                    .finally(() => setIsSystemStatusLoading(false));
                }}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
              >
                {isSystemStatusLoading ? 'Actualisation...' : 'Actualiser'}
              </button>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">API</p>
                <p className="mt-2 text-lg font-bold text-[var(--tx-1)]">
                  {apiHealth?.ok ? 'Disponible' : 'Indisponible'}
                </p>
                <p className="mt-1 text-sm text-[var(--tx-3)]">{apiHealth?.service ?? 'Aucune réponse reçue'}</p>
              </div>
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Base de données</p>
                <p className="mt-2 text-lg font-bold text-[var(--tx-1)]">
                  {dbHealth?.ok ? 'Connectée' : 'Indisponible'}
                </p>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  {dbHealth?.now ? `Réponse : ${new Date(dbHealth.now).toLocaleString('fr-FR')}` : 'Aucune réponse reçue'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">SMTP</p>
                <p className="mt-2 text-lg font-bold text-[var(--tx-1)]">
                  {apiHealth?.smtp === 'configured' ? 'Configuré' : 'Non configuré'}
                </p>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  {apiHealth?.smtp === 'configured'
                    ? 'Les e-mails serveur peuvent être envoyés.'
                    : 'Les réinitialisations et envois mail resteront bloqués.'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--badge-info-tx)]">
            Les autres comptes back-office utilisent désormais la réinitialisation par e-mail depuis l’écran de connexion admin.
          </div>

          {isOwnPasswordEditorOpen && (
            <form
              onSubmit={handleOwnPasswordChange}
              className="inset-card"
            >
              <h3 className="text-lg font-bold text-[var(--tx-1)]">Mot de passe du compte connecté</h3>

              <div className="mt-5 grid gap-4">
                <Field
                  label="Mot de passe actuel"
                  type="password"
                  value={currentAdminPassword}
                  onChange={setCurrentAdminPassword}
                  name="current_admin_password"
                  autoComplete="current-password"
                  required
                />
                <Field
                  label="Nouveau mot de passe"
                  type="password"
                  value={nextOwnPassword}
                  onChange={setNextOwnPassword}
                  name="new_admin_password"
                  autoComplete="new-password"
                  required
                />
                <Field
                  label="Confirmer le nouveau mot de passe"
                  type="password"
                  value={confirmOwnPassword}
                  onChange={setConfirmOwnPassword}
                  name="confirm_admin_password"
                  autoComplete="new-password"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={ownPasswordPending}
                className="mt-6 inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                <LockKeyhole className="h-4 w-4" />
                {ownPasswordPending ? 'Mise à jour...' : 'Mettre à jour mon mot de passe'}
              </button>
            </form>
          )}
        </div>
      </section>
    </section>
  );
}
