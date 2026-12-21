import { ComponentType, ReactNode, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Eye, EyeOff, GripVertical, Plus, Trash2, Upload } from 'lucide-react';
import { SiteTextHighlight, SiteTextHighlightTone } from '../../types';
import {
  renderHighlightedText,
  SITE_TEXT_HIGHLIGHT_TONE_OPTIONS,
} from '../../lib/siteTextHighlights';

function splitMultiLineValue(value: string) {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinMultiLineValue(items: string[]) {
  return items.join('\n');
}

function HighlightToneSwatches({
  selectedTone,
  onSelect,
  disabled = false,
}: {
  selectedTone?: SiteTextHighlightTone;
  onSelect: (tone: SiteTextHighlightTone) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {SITE_TEXT_HIGHLIGHT_TONE_OPTIONS.map((option) => {
        const isSelected = option.value === selectedTone;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onSelect(option.value)}
            disabled={disabled}
            title={option.label}
            aria-label={option.label}
            className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border bg-[var(--bg-input)] shadow-sm transition ${
              isSelected
                ? 'border-cyan-400/70 ring-2 ring-cyan-400/40 ring-offset-2 ring-offset-[var(--bg-surface)]'
                : 'border-[var(--bd-hi)] hover:border-white/30'
            } ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
          >
            <span className={`h-6 w-6 rounded-full border border-white/15 shadow-sm ${option.swatchClassName}`} />
            {isSelected ? <Check className="pointer-events-none absolute h-4 w-4 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]" /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  name,
  autoComplete,
  placeholder,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  name?: string;
  autoComplete?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="label">
      {label}
      <input
        name={name}
        type={type}
        value={value}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="input mt-2"
      />
    </label>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  required = false,
  name,
  autoComplete,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  name?: string;
  autoComplete?: string;
  disabled?: boolean;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const revealPassword = () => setIsVisible(true);
  const hidePassword = () => setIsVisible(false);

  return (
    <label className="label">
      {label}
      <div className="relative mt-2">
        <input
          name={name}
          type={isVisible ? 'text' : 'password'}
          value={value}
          required={required}
          autoComplete={autoComplete}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="input pr-14"
        />
        <button
          type="button"
          onMouseDown={revealPassword}
          onMouseUp={hidePassword}
          onMouseLeave={hidePassword}
          onTouchStart={revealPassword}
          onTouchEnd={hidePassword}
          onTouchCancel={hidePassword}
          onBlur={hidePassword}
          disabled={disabled}
          className="absolute inset-y-0 right-0 inline-flex items-center justify-center px-4 text-[var(--tx-3)] transition hover:text-[var(--tx-1)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={isVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          title={isVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        >
          {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  );
}

export function TextareaField({
  label,
  value,
  onChange,
  rows = 4,
  required = false,
  helperText,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  required?: boolean;
  helperText?: string;
}) {
  return (
    <label className="label">
      {label}
      <textarea
        value={value}
        rows={rows}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="textarea mt-2"
      />
      {helperText ? <span className="mt-2 block text-xs font-normal text-[var(--tx-3)]">{helperText}</span> : null}
    </label>
  );
}

export function HighlightEditorField({
  label,
  value,
  onValueChange,
  highlights,
  onHighlightsChange,
  rows = 2,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  highlights: SiteTextHighlight[];
  onHighlightsChange: (highlights: SiteTextHighlight[]) => void;
  rows?: number;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectedExcerpt, setSelectedExcerpt] = useState('');

  const refreshSelection = () => {
    const element = textareaRef.current;
    if (!element) {
      setSelectedExcerpt('');
      return;
    }

    const nextSelection = element.value.slice(element.selectionStart, element.selectionEnd).trim();
    setSelectedExcerpt(nextSelection);
  };

  const applySelectedHighlight = (tone: SiteTextHighlightTone) => {
    const normalizedExcerpt = selectedExcerpt.trim();
    if (!normalizedExcerpt) {
      return;
    }

    const existingIndex = highlights.findIndex((item) => item.text === normalizedExcerpt);
    const nextHighlights =
      existingIndex >= 0
        ? highlights.map((item, index) =>
            index === existingIndex ? { ...item, tone } : item
          )
        : [...highlights, { text: normalizedExcerpt, tone }];

    onHighlightsChange(nextHighlights);
  };

  const clearSelectedHighlight = () => {
    const normalizedExcerpt = selectedExcerpt.trim();
    if (!normalizedExcerpt) {
      return;
    }

    onHighlightsChange(highlights.filter((item) => item.text !== normalizedExcerpt));
  };

  return (
    <div className="space-y-4">
      <label className="label">
        {label}
        <textarea
          ref={textareaRef}
          value={value}
          rows={rows}
          onChange={(event) => {
            const nextValue = event.target.value;
            onValueChange(nextValue);
            onHighlightsChange(highlights.filter((item) => item.text.trim() && nextValue.includes(item.text)));
          }}
          onSelect={refreshSelection}
          onKeyUp={refreshSelection}
          onClick={refreshSelection}
          className="textarea mt-2"
        />
      </label>

      <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={clearSelectedHighlight}
            disabled={!selectedExcerpt.trim()}
            className="btn-secondary justify-center disabled:cursor-not-allowed disabled:opacity-40"
          >
            Couleur d origine
          </button>
          <HighlightToneSwatches
            onSelect={applySelectedHighlight}
            disabled={!selectedExcerpt.trim()}
          />
        </div>

        <div className="rounded-xl border border-white/10 bg-[var(--bg-surface)] px-4 py-3 text-sm text-white/70">
          {selectedExcerpt ? (
            <>
              Sélection en cours : <span className="font-medium text-[var(--tx-1)]">{selectedExcerpt}</span>
            </>
          ) : (
            'Sélectionnez un mot ou un groupe de mots dans le texte ci-dessus.'
          )}
        </div>

        {highlights.length > 0 ? (
          <div className="space-y-3">
            {highlights.map((highlight, index) => (
              <div
                key={`${highlight.text}-${index}`}
                className="grid gap-3 rounded-xl border border-white/10 bg-[var(--bg-surface)] p-4 md:grid-cols-[minmax(0,1fr)_12rem_auto]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--tx-1)]">{highlight.text}</p>
                  <div className="mt-2 text-sm">{renderHighlightedText(highlight.text, [highlight])}</div>
                </div>

                <div className="label">
                  Couleur
                  <div className="mt-2">
                    <HighlightToneSwatches
                      selectedTone={highlight.tone}
                      onSelect={(tone) =>
                        onHighlightsChange(
                          highlights.map((item, currentIndex) =>
                            currentIndex === index
                              ? { ...item, tone }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onHighlightsChange(highlights.filter((_, currentIndex) => currentIndex !== index))}
                  className="btn-danger self-end justify-center"
                >
                  <Trash2 className="h-4 w-4" />
                  Retirer
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="rounded-xl border border-white/10 bg-[var(--bg-surface)] px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--tx-3)]">Aperçu</p>
          <div className="mt-3 text-lg font-semibold leading-8 text-[var(--tx-1)]">
            {renderHighlightedText(value || 'Aucun texte saisi pour le moment.', highlights)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ImageAssetField({
  label,
  value,
  helperText,
  onSelect,
  onClear,
}: {
  label: string;
  value: string;
  helperText?: string;
  onSelect: (file: File | null) => void;
  onClear: () => void;
}) {
  return (
    <div className="card p-4">
      <p className="text-sm font-semibold text-[var(--tx-1)]">{label}</p>
      <div className="mt-3 flex flex-col gap-3">
        {value ? (
          <div className="rounded-xl border border-white/10 bg-[var(--bg-surface)] p-3">
            <img src={value} alt={label} className="max-h-28 w-auto object-contain" />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.03] px-3 py-6 text-center text-sm text-white/35">
            Aucun visuel importe
          </div>
        )}
        <label className="btn-secondary cursor-pointer">
          <Upload className="h-4 w-4" />
          Importer une image
          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            className="sr-only"
            onChange={(event) => {
              onSelect(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
          />
        </label>
        {value && (
          <button
            type="button"
            onClick={onClear}
            className="btn-danger justify-center"
          >
            <Trash2 className="h-4 w-4" />
            Retirer l image
          </button>
        )}
        {helperText ? <p className="text-xs text-white/35">{helperText}</p> : null}
      </div>
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  required = false,
  disabled = false,
  className = '',
  selectClassName = '',
  labelClassName = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  selectClassName?: string;
  labelClassName?: string;
}) {
  return (
    <label className={`label ${className} ${labelClassName}`.trim()}>
      {label}
      <select
        value={value}
        required={required}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={`select mt-2 ${selectClassName}`.trim()}
      >
        {placeholder ? (
          <option value="" disabled={required}>
            {placeholder}
          </option>
        ) : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function MultiEntryField({
  label,
  value,
  onChange,
  placeholder = 'Ajouter un élément',
  helperText,
  reorderable = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  reorderable?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const items = splitMultiLineValue(value);

  const pushDraft = () => {
    const normalized = draft.trim();
    if (!normalized) {
      return;
    }
    onChange(joinMultiLineValue([...items, normalized]));
    setDraft('');
  };

  const removeItem = (indexToRemove: number) => {
    onChange(joinMultiLineValue(items.filter((_, index) => index !== indexToRemove)));
  };

  const moveItem = (sourceIndex: number, targetIndex: number) => {
    if (sourceIndex === targetIndex || sourceIndex < 0 || targetIndex < 0 || sourceIndex >= items.length || targetIndex >= items.length) {
      return;
    }
    const nextItems = [...items];
    const [movedItem] = nextItems.splice(sourceIndex, 1);
    nextItems.splice(targetIndex, 0, movedItem);
    onChange(joinMultiLineValue(nextItems));
  };

  return (
    <div className="space-y-3">
      <label className="label">{label}</label>
      {reorderable ? <p className="text-sm leading-6 text-[var(--tx-3)]">Glissez une ligne pour modifier son ordre.</p> : null}
      {items.length > 0 ? (
        <div className="space-y-2">
          {items.map((item, index) => (
            <div
              key={`${label}-${index}-${item}`}
              draggable={reorderable}
              onDragStart={(event) => {
                if (!reorderable) return;
                event.dataTransfer.effectAllowed = 'move';
                setDraggedIndex(index);
              }}
              onDragOver={(event) => {
                if (!reorderable || draggedIndex === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (reorderable && draggedIndex !== null) moveItem(draggedIndex, index);
                setDraggedIndex(null);
              }}
              onDragEnd={() => setDraggedIndex(null)}
              className={`flex items-start gap-3 rounded-lg bg-[var(--card-bg)] px-3 py-1.5 text-sm text-[var(--tx-2)] ${
                reorderable ? 'cursor-grab active:cursor-grabbing' : ''
              } ${draggedIndex === index ? 'opacity-45' : ''}`}
            >
              {reorderable ? <GripVertical className="mt-1 h-4 w-4 shrink-0 text-[var(--tx-4)]" aria-hidden="true" /> : null}
              <span className="mt-0.5 flex-1 text-sm leading-6 text-[var(--tx-2)]">{item}</span>
              <button
                type="button"
                onClick={() => removeItem(index)}
                className="rounded-full p-1 text-[var(--tx-4)] transition hover:bg-[var(--badge-err-bg)] hover:text-[var(--badge-err-tx)]"
                aria-label={`Retirer ${item}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4 text-sm text-[var(--tx-4)]">
          Aucun élément renseigné pour le moment.
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              pushDraft();
            }
          }}
          placeholder={placeholder}
          className="input flex-1"
        />
        <button
          type="button"
          onClick={pushDraft}
          className="btn-secondary justify-center px-3"
        >
          <Plus className="h-4 w-4" />
          Ajouter
        </button>
      </div>

      {helperText && <p className="text-sm leading-6 text-[var(--accent)]/80">{helperText}</p>}
    </div>
  );
}

export function AdminEditorSection({
  title,
  description,
  defaultOpen = false,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="admin-editor-section card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="admin-editor-section__trigger flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition"
      >
        <div>
          <h3 className="text-lg font-bold text-[var(--tx-1)]">{title}</h3>
          {description && <p className="mt-2 text-sm leading-6 text-[var(--tx-3)]">{description}</p>}
        </div>
        <span className="admin-editor-section__toggle mt-1 rounded-full border p-2">
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>
      {open && <div className="border-t border-[var(--bd)] px-5 py-5">{children}</div>}
    </section>
  );
}

export function SeatFields({
  title,
  total,
  available,
  onTotalChange,
  onAvailableChange,
}: {
  title: string;
  total: string;
  available: string;
  onTotalChange: (value: string) => void;
  onAvailableChange: (value: string) => void;
}) {
  return (
    <div className="rounded-[1.3rem] border border-white/10 bg-white/[0.03] p-4 shadow-[0_12px_24px_rgba(2,6,23,0.16)]">
      <p className="font-semibold text-[var(--tx-1)]">{title}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Field label="Total" type="number" value={total} onChange={onTotalChange} />
        <Field label="Disponible" type="number" value={available} onChange={onAvailableChange} />
      </div>
    </div>
  );
}

export function ToggleChip({
  label,
  checked,
  onClick,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
        checked
          ? 'bg-cyan-500 text-[var(--tx-1)] shadow-sm'
          : 'bg-[var(--card-bg)] text-[var(--tx-2)] ring-1 ring-inset ring-[var(--bd)] hover:bg-[var(--card-bg-hi)]'
      }`}
    >
      {label}
    </button>
  );
}

export function StatCard({
  label,
  value,
  onClick,
  hint,
  tone = 'sky',
}: {
  label: string;
  value: number;
  onClick?: () => void;
  hint?: string;
  tone?: 'sky' | 'cyan' | 'emerald' | 'violet' | 'slate';
}) {
  const toneData = {
    sky: {
      shell: 'stat-card--sky',
      value: 'text-sky-100',
      label: 'text-sky-50/90',
    },
    cyan: {
      shell: 'stat-card--cyan',
      value: 'text-cyan-100',
      label: 'text-cyan-50/90',
    },
    emerald: {
      shell: 'stat-card--emerald',
      value: 'text-[var(--badge-ok-tx)]',
      label: 'text-[var(--tx-2)]',
    },
    violet: {
      shell: 'stat-card--violet',
      value: 'text-[var(--tx-1)]',
      label: 'text-[var(--tx-2)]',
    },
    slate: {
      shell: 'stat-card--slate',
      value: 'text-[var(--tx-1)]',
      label: 'text-[var(--tx-2)]',
    },
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`stat-card rounded-[1.35rem] border p-4 text-left shadow-sm ${toneData.shell} ${
        onClick ? 'transition hover:-translate-y-0.5 hover:shadow-md' : ''
      }`}
    >
      <p className={`stat-card__value text-3xl font-bold ${toneData.value}`}>{value}</p>
      <p className={`stat-card__label mt-1 text-sm font-medium ${toneData.label}`}>{label}</p>
      {hint && <p className="stat-card__hint mt-2 text-xs font-medium opacity-80">{hint}</p>}
    </button>
  );
}

export function DashboardCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: 'blue' | 'violet' | 'emerald' | 'amber' | 'slate';
}) {
  const toneData: Record<string, { border: string; bg: string; num: string; lbl: string }> = {
    blue:    { border:'border-[var(--accent-border)]',    bg:'bg-[var(--accent-subtle)]',      num:'text-[var(--accent)]',         lbl:'text-[var(--tx-2)]' },
    violet:  { border:'border-violet-500/20',             bg:'bg-violet-500/10',               num:'text-violet-300',              lbl:'text-[var(--tx-2)]' },
    emerald: { border:'border-[var(--badge-ok-bd)]',      bg:'bg-[var(--badge-ok-bg)]',        num:'text-[var(--badge-ok-tx)]',    lbl:'text-[var(--tx-2)]' },
    amber:   { border:'border-[var(--badge-warn-bd)]',    bg:'bg-[var(--badge-warn-bg)]',      num:'text-[var(--badge-warn-tx)]',  lbl:'text-[var(--tx-2)]' },
    slate:   { border:'border-[var(--bd)]',               bg:'bg-[var(--card-bg)]',            num:'text-[var(--tx-1)]',           lbl:'text-[var(--tx-3)]' },
  };
  const td = toneData[tone] ?? toneData.slate;

  return (
    <div className={`rounded-[1.35rem] border p-4 ${td.border} ${td.bg}`}>
      <p className={`text-3xl font-bold ${td.num}`}>{value}</p>
      <p className={`mt-1 text-sm font-medium ${td.lbl}`}>{label}</p>
    </div>
  );
}

export function CompactStatusItem({
  label,
  tone,
}: {
  label: string;
  tone: 'ok' | 'warn';
}) {
  return (
    <div
      className={`rounded-md px-2 py-1 text-center font-semibold ${
        tone === 'ok'
          ? 'border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
          : 'border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
      }`}
      title={`${label} : ${tone === 'ok' ? 'oui' : 'non'}`}
    >
      <span className="truncate">{label}</span>
    </div>
  );
}

export function AdminAccessMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="accent-metric-card rounded-[1.25rem] border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-4 backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">{label}</p>
      <p className="mt-2 text-sm font-semibold leading-6 text-[var(--tx-1)]">{value}</p>
    </div>
  );
}

export function AdminSectionTabs<T extends string>({
  items,
  activeValue,
  onChange,
  className = '',
}: {
  items: Array<{
    value: T;
    label: string;
    disabled?: boolean;
    icon?: ComponentType<{ className?: string }>;
    badge?: number | string;
    badgeTone?: 'default' | 'warn' | 'err' | 'accent';
  }>;
  activeValue: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      className={`flex gap-1 overflow-x-auto rounded-xl bg-[var(--card-bg)] p-1 ring-1 ring-inset ring-[var(--bd)] ${className}`.trim()}
    >
      {items.map((item) => {
        const active = item.value === activeValue;
        const Icon = item.icon;
        const showBadge =
          (typeof item.badge === 'number' && Number.isFinite(item.badge) && item.badge > 0) ||
          (typeof item.badge === 'string' && item.badge.trim().length > 0);
        const badgeClassName =
          item.badgeTone === 'err'
            ? 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)] ring-[var(--badge-err-bd)]'
            : item.badgeTone === 'warn'
              ? 'bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)] ring-[var(--badge-warn-bd)]'
              : item.badgeTone === 'accent'
                ? 'bg-[var(--accent-subtle)] text-[var(--accent)] ring-[var(--accent-border)]'
                : 'bg-[var(--bg-input)] text-[var(--tx-2)] ring-[var(--bd)]';

        return (
          <button
            key={item.value}
            type="button"
            disabled={item.disabled}
            onClick={() => onChange(item.value)}
            aria-pressed={active}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              active
                ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                : 'text-[var(--tx-3)] hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]'
            } ${item.disabled ? 'cursor-not-allowed opacity-45' : ''}`.trim()}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
            {item.label}
            {showBadge ? (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${badgeClassName}`}>
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function WorkspaceHeader({
  eyebrow,
  title,
  description,
  icon,
  stats,
  actions,
  tone,
  stickyActions = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  icon: ReactNode;
  stats?: Array<{ label: string; value: string | number }>;
  actions?: ReactNode;
  tone: 'blue' | 'emerald' | 'violet' | 'amber';
  stickyActions?: boolean;
}) {
  const toneClasses = {
    blue: {
      shell: 'border-cyan-500/12',
      icon: 'bg-[var(--accent-subtle)] text-[var(--accent)] ring-1 ring-inset ring-[var(--accent-border)]',
      eyebrow: 'text-[var(--accent)]/80',
    },
    emerald: {
      shell: 'border-emerald-500/12',
      icon: 'bg-[var(--badge-ok-bg)] text-emerald-300 ring-1 ring-inset ring-emerald-500/20',
      eyebrow: 'text-[var(--badge-ok-tx)]',
    },
    violet: {
      shell: 'border-violet-500/12',
      icon: 'bg-violet-500/10 text-violet-300 ring-1 ring-inset ring-violet-500/20',
      eyebrow: 'text-violet-200/80',
    },
    amber: {
      shell: 'border-amber-500/12',
      icon: 'bg-[var(--badge-warn-bg)] text-amber-300 ring-1 ring-inset ring-amber-500/20',
      eyebrow: 'text-amber-200/80',
    },
  }[tone];

  return (
    <div className={`border-b border-[var(--bd)] pb-5 ${toneClasses.shell}`}>
      <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <div className={`rounded-xl p-2.5 ${toneClasses.icon}`}>{icon}</div>
            <div className="min-w-0">
              <p className={`text-xs font-semibold ${toneClasses.eyebrow}`}>{eyebrow}</p>
              <h2 className="mt-1 text-xl font-bold text-[var(--tx-1)]">{title}</h2>
              {description ? <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--tx-3)]">{description}</p> : null}
            </div>
          </div>

          {stats && stats.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {stats.map((stat) => (
                <div
                  key={`${title}-${stat.label}`}
                  className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--tx-2)] shadow-sm"
                >
                  <span className="text-[var(--tx-3)]">{stat.label} :</span> <span className="text-[var(--tx-1)]">{stat.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {actions && (
          <div
            className={`flex flex-wrap gap-2 2xl:max-w-[32rem] 2xl:justify-end ${
              stickyActions ? 'xl:sticky xl:top-4 xl:z-20 xl:self-start' : ''
            }`}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
