import { Component, ErrorInfo, ReactNode } from 'react';
import { isDynamicImportFailure } from '../lib/lazyWithRetry';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorName: string;
  message: string;
  stack: string;
  componentStack: string;
}

export default class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorName: '',
    message: '',
    stack: '',
    componentStack: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorName: error.name ?? 'Error',
      message: error.message,
      stack: error.stack ?? '',
      componentStack: '',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Erreur application SIMGHEF', error, errorInfo);
    this.setState({
      errorName: error.name ?? 'Error',
      message: error.message,
      stack: error.stack ?? '',
      componentStack: errorInfo.componentStack ?? '',
    });
  }

  resetLocalData = () => {
    if (typeof window !== 'undefined') {
      try {
        Object.keys(window.localStorage)
          .filter((key) => key.startsWith('simuweb_') || ['userType', 'personnelType', 'isInterne'].includes(key))
          .forEach((key) => window.localStorage.removeItem(key));
      } catch {
        // Si localStorage est inaccessible, le rechargement suffit à repartir en mode mémoire.
      }
      window.location.reload();
    }
  };

  openAdminRecovery = () => {
    if (typeof window !== 'undefined') {
      try {
        Object.keys(window.localStorage)
          .filter((key) => key.startsWith('simuweb_') || ['userType', 'personnelType', 'isInterne'].includes(key))
          .forEach((key) => window.localStorage.removeItem(key));
      } catch {
        // Le nettoyage reste best effort.
      }
      window.location.assign('/admin');
    }
  };

  reloadApplication = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isChunkLoadIssue = isDynamicImportFailure(this.state.message);
    const likelyLocalDataIssue =
      !isChunkLoadIssue &&
      (
        this.state.message.toLowerCase().includes('local') ||
        this.state.message.toLowerCase().includes('storage') ||
        this.state.message.toLowerCase().includes('undefined') ||
        this.state.message.toLowerCase().includes('null')
      );

    return (
      <main className="min-h-screen bg-[var(--card-bg)] px-4 py-10">
        <section className="mx-auto max-w-2xl rounded-2xl bg-[var(--card-bg)] p-6 shadow-lg md:p-8">
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-red-600">Erreur application</p>
          <h1 className="mt-3 text-3xl font-bold text-[var(--tx-1)]">
            {isChunkLoadIssue
              ? "L'application a besoin d'un rechargement après la mise à jour."
              : likelyLocalDataIssue
              ? "L'interface a rencontré une donnée locale incompatible."
              : "L'interface a rencontré une erreur technique."}
          </h1>
          <p className="mt-4 text-[var(--tx-3)]">
            {isChunkLoadIssue
              ? "Cela arrive généralement juste après un déploiement : le navigateur tente encore d'ouvrir un ancien fichier JavaScript qui n'existe plus. Un rechargement complet suffit en général à repartir proprement."
              : likelyLocalDataIssue
              ? "Cela peut arriver pendant les phases de test quand la structure des fiches, comptes ou documents évolue. L'application n'est pas perdue : il faut simplement repartir d'un stockage navigateur propre."
              : "L'application s'est arrêtée pour éviter un affichage incohérent. Le cartouche ci-dessous montre maintenant le type exact de l'erreur pour accélérer le diagnostic."}
          </p>
          <div className="mt-4 rounded-xl border border-red-200 bg-[var(--badge-err-bg)] px-4 py-4 text-sm text-[var(--badge-err-tx)]">
            <p className="font-semibold">Diagnostic technique</p>
            <p className="mt-2">
              <span className="font-semibold">Type :</span> {this.state.errorName || 'Error'}
            </p>
            <p className="mt-1">
              <span className="font-semibold">Message :</span> {this.state.message || 'Erreur inconnue'}
            </p>
            {(this.state.stack || this.state.componentStack) && (
              <details className="mt-3">
                <summary className="cursor-pointer font-semibold text-[var(--badge-err-tx)]">Afficher le détail technique</summary>
                <div className="mt-3 space-y-3">
                  {this.state.stack && (
                    <pre className="overflow-x-auto rounded-lg bg-[var(--card-bg)] px-3 py-3 text-xs text-[var(--badge-err-tx)]">
                      {this.state.stack}
                    </pre>
                  )}
                  {this.state.componentStack && (
                    <pre className="overflow-x-auto rounded-lg bg-[var(--card-bg)] px-3 py-3 text-xs text-[var(--badge-err-tx)]">
                      {this.state.componentStack}
                    </pre>
                  )}
                </div>
              </details>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            {isChunkLoadIssue ? (
              <button
                type="button"
                onClick={this.reloadApplication}
                className="rounded-md bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
              >
                Recharger l&apos;application
              </button>
            ) : null}
            <button
              type="button"
              onClick={this.resetLocalData}
              className="rounded-md bg-red-600 px-5 py-3 font-semibold text-[var(--tx-1)] hover:bg-red-700"
            >
              Nettoyer les données locales de test
            </button>
            <button
              type="button"
              onClick={this.openAdminRecovery}
              className="rounded-md bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
            >
              Nettoyer puis ouvrir la connexion admin
            </button>
          </div>
        </section>
      </main>
    );
  }
}
