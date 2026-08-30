import type { FormEvent } from 'react';
import { LockKeyhole } from 'lucide-react';
import { Field, PasswordField } from './AdminShared';

interface AdminAuthScreenProps {
  adminAuthMode: 'login' | 'forgot' | 'reset';
  loginError: string;
  authPending: boolean;
  username: string;
  password: string;
  resetEmail: string;
  resetToken: string;
  resetPassword: string;
  confirmResetPassword: string;
  setUsername: (value: string) => void;
  setPassword: (value: string) => void;
  setResetEmail: (value: string) => void;
  setResetToken: (value: string) => void;
  setResetPassword: (value: string) => void;
  setConfirmResetPassword: (value: string) => void;
  onSwitchMode: (mode: 'login' | 'forgot' | 'reset') => void;
  onClearError: () => void;
  onLoginSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> | void;
  onForgotSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> | void;
  onResetSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> | void;
}

export default function AdminAuthScreen({
  adminAuthMode,
  loginError,
  authPending,
  username,
  password,
  resetEmail,
  resetToken,
  resetPassword,
  confirmResetPassword,
  setUsername,
  setPassword,
  setResetEmail,
  setResetToken,
  setResetPassword,
  setConfirmResetPassword,
  onSwitchMode,
  onClearError,
  onLoginSubmit,
  onForgotSubmit,
  onResetSubmit,
}: AdminAuthScreenProps) {
  return (
    <main className="container mx-auto max-w-[1700px] px-4 py-6 sm:px-5 sm:py-8">
      <section className="mx-auto max-w-2xl overflow-hidden rounded-[2rem] border border-[var(--bd)]/80 bg-[var(--bg-surface)] shadow-[0_30px_75px_rgba(15,23,42,0.10)] backdrop-blur">
        <div className="admin-theme-shell bg-[var(--bg-surface)] p-6 sm:p-8 lg:p-10">
          <div className="rounded-[1.7rem] border border-[var(--bd)] bg-white/[0.04] p-6 shadow-[0_22px_55px_rgba(2,8,23,0.34)] sm:p-7">
            <p className="text-sm uppercase tracking-[0.24em] text-[var(--accent)]">
              {adminAuthMode === 'login'
                ? 'Connexion'
                : adminAuthMode === 'forgot'
                  ? 'Mot de passe oublié'
                  : 'Réinitialisation'}
            </p>
            <h2 className="mt-3 text-3xl font-bold text-[var(--tx-1)]">
              {adminAuthMode === 'login'
                ? 'Connexion au back-office'
                : adminAuthMode === 'forgot'
                  ? 'Recevoir un code de réinitialisation'
                  : 'Choisir un nouveau mot de passe'}
            </h2>
            <p className="mt-3 text-sm leading-7 text-white/84">
              {adminAuthMode === 'login'
                ? 'Saisissez votre login et votre mot de passe pour accéder au back-office.'
                : adminAuthMode === 'forgot'
                  ? 'Renseignez votre e-mail de compte back-office. Un code de réinitialisation sera envoyé.'
                  : 'Renseignez le code reçu par e-mail puis choisissez votre nouveau mot de passe.'}
            </p>

            {loginError && (
              <div className="mt-6 rounded-[1.1rem] border border-red-400/25 bg-[var(--badge-err-bg)] px-4 py-3 text-sm text-red-100">
                {loginError}
              </div>
            )}

            {adminAuthMode === 'login' ? (
              <form onSubmit={onLoginSubmit} className="mt-8 grid gap-4">
                <Field
                  label="Login"
                  value={username}
                  onChange={setUsername}
                  name="admin_username"
                  autoComplete="username"
                />
                <PasswordField
                  label="Mot de passe"
                  value={password}
                  onChange={setPassword}
                  name="admin_password"
                  autoComplete="current-password"
                />

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)]"
                >
                  <LockKeyhole className="h-4 w-4" />
                  Se connecter
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSwitchMode('forgot');
                    onClearError();
                  }}
                  className="justify-self-start text-sm font-semibold text-[var(--accent)] hover:text-[var(--tx-1)]"
                >
                  Mot de passe oublié
                </button>
              </form>
            ) : adminAuthMode === 'forgot' ? (
              <form onSubmit={onForgotSubmit} className="mt-8 grid gap-4">
                <Field
                  label="E-mail du compte back-office"
                  value={resetEmail}
                  onChange={setResetEmail}
                  name="admin_reset_email"
                  autoComplete="email"
                />

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={authPending}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <LockKeyhole className="h-4 w-4" />
                    {authPending ? 'Envoi en cours...' : 'Envoyer le code'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSwitchMode('login');
                      onClearError();
                    }}
                    className="inline-flex items-center justify-center rounded-xl border border-[var(--bd)] bg-white/[0.05] px-5 py-3.5 text-sm font-semibold text-[var(--tx-2)] transition hover:bg-white/[0.08]"
                  >
                    Retour à la connexion
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={onResetSubmit} className="mt-8 grid gap-4">
                <Field
                  label="Code de réinitialisation"
                  value={resetToken}
                  onChange={setResetToken}
                  name="admin_reset_token"
                  autoComplete="one-time-code"
                />
                <PasswordField
                  label="Nouveau mot de passe"
                  value={resetPassword}
                  onChange={setResetPassword}
                  name="admin_reset_password"
                  autoComplete="new-password"
                />
                <PasswordField
                  label="Confirmer le nouveau mot de passe"
                  value={confirmResetPassword}
                  onChange={setConfirmResetPassword}
                  name="admin_reset_password_confirm"
                  autoComplete="new-password"
                />

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={authPending}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3.5 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <LockKeyhole className="h-4 w-4" />
                    {authPending ? 'Validation...' : 'Mettre à jour le mot de passe'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSwitchMode('login');
                      onClearError();
                    }}
                    className="inline-flex items-center justify-center rounded-xl border border-[var(--bd)] bg-white/[0.05] px-5 py-3.5 text-sm font-semibold text-[var(--tx-2)] transition hover:bg-white/[0.08]"
                  >
                    Retour à la connexion
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
