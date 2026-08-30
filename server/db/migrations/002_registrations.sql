create table if not exists registrations (
  id text primary key,
  program_id text not null references training_programs(id) on delete cascade,
  session_id text not null references training_sessions(id) on delete cascade,
  submitted_at timestamptz not null,
  requester_user_id text,
  profile jsonb not null,
  requester_name text not null default '',
  requester_email text not null default '',
  requester_phone text not null default '',
  requester_service text not null default '',
  requester_site text not null default '',
  manager_email text,
  manager_name text,
  head_validation_confirmed boolean not null default false,
  participants jsonb not null default '[]'::jsonb,
  workflow_status text not null,
  cancellation_status text,
  cancellation_requested_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint registrations_workflow_status_check check (
    workflow_status in ('confirmed', 'pending_manager_approval', 'pending_head_validation')
  ),
  constraint registrations_cancellation_status_check check (
    cancellation_status is null or cancellation_status in ('requested', 'approved', 'refused')
  )
);

create index if not exists registrations_program_session_idx
  on registrations(program_id, session_id);

create index if not exists registrations_requester_user_id_idx
  on registrations(requester_user_id);

create index if not exists registrations_workflow_status_idx
  on registrations(workflow_status);

drop trigger if exists registrations_set_updated_at on registrations;
create trigger registrations_set_updated_at
before update on registrations
for each row execute function set_updated_at();
