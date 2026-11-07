export const actionLabels: Record<string, string> = {
  proposed: 'Proposé',
  agreed: 'Validé ensemble',
  in_progress: 'En cours',
  reevaluate: 'À réévaluer',
  achieved: 'Atteint',
  abandoned: 'Abandonné',
};
export const reviewLabels: Record<string, string> = {
  draft: 'À compléter',
  submitted: 'En attente de validation',
  validated: 'Validé',
  changes_requested: 'Modifications demandées',
};
export const fieldClass =
  'mt-1 w-full rounded-lg border border-[var(--bd-input)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--tx-1)] transition-colors hover:border-[var(--accent-border)] focus-visible:outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]';
export const buttonClass =
  'rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-wait disabled:opacity-50';
