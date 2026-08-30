create table if not exists check_in_records (
  id text primary key,
  program_id text not null references training_programs(id) on delete cascade,
  session_id text not null references training_sessions(id) on delete cascade,
  submitted_at timestamptz not null,
  discipline text not null,
  first_name text not null default '',
  last_name text not null default '',
  role text not null default '',
  site text not null default '',
  service text not null default '',
  email text not null default '',
  signature_data_url text not null default '',
  image_consent text not null default 'accepted',
  pre_test_answers jsonb not null default '{}'::jsonb,
  post_test_answers jsonb not null default '{}'::jsonb,
  satisfaction_answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint check_in_records_discipline_check check (
    discipline in ('medical', 'paramedical')
  ),
  constraint check_in_records_image_consent_check check (
    image_consent in ('accepted', 'refused')
  )
);

create index if not exists check_in_records_program_session_idx
  on check_in_records(program_id, session_id);

create index if not exists check_in_records_session_email_idx
  on check_in_records(session_id, lower(email));

drop trigger if exists check_in_records_set_updated_at on check_in_records;
create trigger check_in_records_set_updated_at
before update on check_in_records
for each row execute function set_updated_at();
