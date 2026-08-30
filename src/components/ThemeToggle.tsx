/**
 * ThemeToggle — bouton bascule mode clair/sombre
 * Utilisable dans Header (public), AdminLayout (admin), CheckIn pages (tablette/mobile)
 */
import { Moon, Sun } from 'lucide-react';
import { Theme } from '../lib/useTheme';

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
  /** 'sm' = compact (mobile/tablette), 'md' = normal (header) */
  size?: 'sm' | 'md';
  className?: string;
}

export default function ThemeToggle({ theme, onToggle, size = 'md', className = '' }: ThemeToggleProps) {
  const isDark = theme === 'dark';
  const pad = size === 'sm' ? 'p-2' : 'p-2.5';
  const icon = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      title={isDark ? 'Mode clair' : 'Mode sombre'}
      className={`inline-flex items-center justify-center rounded-xl transition-all duration-200 ${pad} ${
        isDark
          ? 'border border-white/12 bg-white/5 text-white/60 hover:border-white/20 hover:bg-white/10 hover:text-white'
          : 'border border-slate-200 bg-white text-slate-500 shadow-sm hover:border-slate-300 hover:text-slate-700'
      } ${className}`}
    >
      {isDark
        ? <Sun  className={`${icon}`} />
        : <Moon className={`${icon}`} />}
    </button>
  );
}
