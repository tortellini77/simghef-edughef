import { Upload } from 'lucide-react';

/** The native picker stays keyboard-accessible; its visible label is French. */
export function TrainerPdfUpload({ label, disabled, onUpload }: {
  label: string;
  disabled?: boolean;
  onUpload: (file: File) => void;
}) {
  return (
    <label className={`relative inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-[var(--bd-input)] bg-[var(--bg-input)] px-3 py-2.5 text-sm font-medium text-[var(--tx-2)] transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)] ${disabled ? 'cursor-wait opacity-50' : 'cursor-pointer hover:border-[var(--accent)] hover:text-[var(--tx-1)]'}`}>
      <Upload aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span>{label}</span>
      <input className="sr-only" type="file" accept="application/pdf,.pdf" disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onUpload(file);
          event.target.value = '';
        }} />
    </label>
  );
}
