alter table if exists check_in_records
  add column if not exists completion_confirmed boolean not null default false,
  add column if not exists checked_out_at timestamptz,
  add column if not exists checked_out_by_role text,
  add column if not exists checked_out_by_label text;

create table if not exists check_in_session_statuses (
  session_id text primary key references training_sessions(id) on delete cascade,
  program_id text not null references training_programs(id) on delete cascade,
  completed_at timestamptz not null default now(),
  completed_by_role text not null,
  completed_by_label text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_check_in_session_statuses_program_id
  on check_in_session_statuses(program_id);

create index if not exists idx_check_in_records_checked_out_at
  on check_in_records(checked_out_at);
