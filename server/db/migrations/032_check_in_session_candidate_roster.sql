create table if not exists check_in_session_candidate_roster (
  id text primary key,
  session_id text not null references training_sessions(id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  role text not null default '',
  site text not null default '',
  service text not null default '',
  source_file_name text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists check_in_session_candidate_roster_session_idx
  on check_in_session_candidate_roster(session_id, sort_order, updated_at desc);

drop trigger if exists check_in_session_candidate_roster_set_updated_at on check_in_session_candidate_roster;
create trigger check_in_session_candidate_roster_set_updated_at
before update on check_in_session_candidate_roster
for each row execute function set_updated_at();
