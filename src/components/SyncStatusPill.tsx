import { AlertTriangle, CheckCircle2, CloudOff, Loader, WifiOff } from 'lucide-react';

export type SyncStatusTone = 'saved' | 'saving' | 'local' | 'offline' | 'error';

interface SyncStatusPillProps {
  state: SyncStatusTone;
  label?: string;
  detail?: string;
  compact?: boolean;
}

const STATE_CONFIG: Record<
  SyncStatusTone,
  {
    icon: typeof CheckCircle2;
    className: string;
    defaultLabel: string;
  }
> = {
  saved: {
    icon: CheckCircle2,
    className:
      'border-emerald-400/20 bg-emerald-500/10 text-emerald-100 dark:text-emerald-100',
    defaultLabel: 'Synchronisé',
  },
  saving: {
    icon: Loader,
    className:
      'border-cyan-400/20 bg-cyan-500/10 text-cyan-100 dark:text-cyan-100',
    defaultLabel: 'Synchronisation...',
  },
  local: {
    icon: CloudOff,
    className:
      'border-amber-400/20 bg-amber-500/10 text-amber-100 dark:text-amber-100',
    defaultLabel: 'Sauvegarde locale',
  },
  offline: {
    icon: WifiOff,
    className:
      'border-amber-400/20 bg-amber-500/10 text-amber-100 dark:text-amber-100',
    defaultLabel: 'Hors ligne',
  },
  error: {
    icon: AlertTriangle,
    className:
      'border-rose-400/20 bg-rose-500/10 text-rose-100 dark:text-rose-100',
    defaultLabel: 'Erreur de synchronisation',
  },
};

export default function SyncStatusPill({ state, label, detail, compact = false }: SyncStatusPillProps) {
  const config = STATE_CONFIG[state];
  const Icon = config.icon;

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${config.className}`}
      title={detail || label || config.defaultLabel}
    >
      <Icon className={`h-3.5 w-3.5 ${state === 'saving' ? 'animate-spin' : ''}`} />
      <span>{label || config.defaultLabel}</span>
      {!compact && detail ? <span className="opacity-75">· {detail}</span> : null}
    </div>
  );
}
