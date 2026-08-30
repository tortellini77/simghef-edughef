export function getAdminZonePanelClasses(
  tone: 'blue' | 'emerald' | 'violet' | 'amber' | 'slate',
  extraClasses = ''
) {
  const toneClasses = {
    blue: 'border-cyan-500/12 border-t-[4px] border-t-cyan-500 bg-[var(--bg-surface)]',
    emerald: 'border-emerald-500/12 border-t-[4px] border-t-emerald-500 bg-[var(--bg-surface)]',
    violet: 'border-violet-500/12 border-t-[4px] border-t-violet-500 bg-[var(--bg-surface)]',
    amber: 'border-amber-500/12 border-t-[4px] border-t-amber-500 bg-[var(--bg-surface)]',
    slate: 'border-white/10 border-t-[4px] border-t-white/20 bg-[var(--bg-surface)]',
  }[tone];

  return [
    'admin-zone-panel rounded-[1.7rem] border p-6 shadow-[0_22px_60px_rgba(2,6,23,0.32)] backdrop-blur',
    toneClasses,
    extraClasses,
  ]
    .filter(Boolean)
    .join(' ');
}

export function getAdminInsetCardClasses(
  tone: 'blue' | 'emerald' | 'violet' | 'amber' | 'slate',
  extraClasses = ''
) {
  const toneClasses = {
    blue: 'border-cyan-500/12 bg-[var(--bg-surface)]',
    emerald: 'border-emerald-500/12 bg-[var(--bg-surface)]',
    violet: 'border-violet-500/12 bg-[var(--bg-surface)]',
    amber: 'border-amber-500/12 bg-[var(--bg-surface)]',
    slate: 'border-white/10 bg-[var(--bg-surface)]',
  }[tone];

  return [
    'admin-inset-panel rounded-[1.35rem] border p-4 shadow-[0_14px_30px_rgba(2,6,23,0.2)] ring-1 ring-inset ring-white/6',
    toneClasses,
    extraClasses,
  ]
    .filter(Boolean)
    .join(' ');
}
