create table if not exists document_delivery_logs (
  id text primary key,
  delivery_key text not null unique,
  program_id text not null references training_programs(id) on delete cascade,
  session_id text not null references training_sessions(id) on delete cascade,
  document_id text not null,
  stage text not null,
  timing text,
  channel text not null,
  status text not null,
  actor_role text not null,
  note text,
  recipient_count integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint document_delivery_logs_stage_check check (
    stage in ('before_training', 'day_of_training', 'after_training')
  ),
  constraint document_delivery_logs_timing_check check (
    timing is null or timing in (
      'on_registration',
      'one_month_before',
      'j_minus_15',
      'j_minus_7',
      'j_minus_3',
      'j_plus_30',
      'j_plus_90'
    )
  ),
  constraint document_delivery_logs_channel_check check (
    channel in ('email', 'pdf', 'tablet')
  ),
  constraint document_delivery_logs_status_check check (
    status in ('scheduled', 'generated', 'sent', 'opened', 'downloaded', 'failed', 'archived')
  ),
  constraint document_delivery_logs_actor_role_check check (
    actor_role in ('admin', 'secretary', 'user', 'system')
  )
);

create index if not exists document_delivery_logs_program_session_idx
  on document_delivery_logs(program_id, session_id);

create index if not exists document_delivery_logs_updated_at_idx
  on document_delivery_logs(updated_at desc);

drop trigger if exists document_delivery_logs_set_updated_at on document_delivery_logs;
create trigger document_delivery_logs_set_updated_at
before update on document_delivery_logs
for each row execute function set_updated_at();
