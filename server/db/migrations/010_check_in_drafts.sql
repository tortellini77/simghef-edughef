create table if not exists check_in_drafts (
  draft_id text primary key,
  session_id text not null default '',
  participant_email text not null default '',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists check_in_drafts_session_id_idx
  on check_in_drafts(session_id);

create index if not exists check_in_drafts_participant_email_idx
  on check_in_drafts(participant_email);

drop trigger if exists check_in_drafts_set_updated_at on check_in_drafts;
create trigger check_in_drafts_set_updated_at
before update on check_in_drafts
for each row execute function set_updated_at();
