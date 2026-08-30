alter table if exists check_in_records
  add column if not exists fiap_start_answers jsonb not null default '{}'::jsonb,
  add column if not exists fiap_end_answers jsonb not null default '{}'::jsonb,
  add column if not exists non_technical_competency_answers jsonb not null default '{}'::jsonb;
