alter table if exists qualiopi_evidence_items
  add column if not exists expected_renewal_months integer;

comment on column qualiopi_evidence_items.expected_renewal_months is
  'Durée de vie attendue du justificatif en mois. NULL = pas de limite définie.';

update qualiopi_evidence_items
set expected_renewal_months = 12
where expected_renewal_months is null
  and source_kind = 'automatic';
