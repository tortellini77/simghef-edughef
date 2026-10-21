export function RegistrationJournalSearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="label">
      Recherche rapide
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Formation, document, site..."
        className="w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-4 py-3 text-sm text-[var(--tx-1)] outline-none transition placeholder:text-[var(--tx-placeholder)] focus:border-[var(--bd-input-focus)]"
      />
    </label>
  );
}
