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
    className: 'border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] !text-[var(--badge-ok-tx)]',
    defaultLabel: 'Synchronisé',
  },
  saving: {
    icon: Loader,
    className: 'border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] !text-[var(--badge-info-tx)]',
    defaultLabel: 'Synchronisation...',
  },
  local: {
    icon: CloudOff,
    className: 'border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] !text-[var(--badge-warn-tx)]',
    defaultLabel: 'Sauvegarde locale',
  },
  offline: {
    icon: WifiOff,
    className: 'border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] !text-[var(--badge-warn-tx)]',
    defaultLabel: 'Hors ligne',
  },
  error: {
    icon: AlertTriangle,
    className: 'border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] !text-[var(--badge-err-tx)]',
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
      {!compact && detail ? <span className="font-medium">· {detail}</span> : null}
    </div>
  );
}
