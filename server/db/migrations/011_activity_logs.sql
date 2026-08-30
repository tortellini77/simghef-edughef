create table if not exists activity_logs (
  id text primary key,
  occurred_at timestamptz not null default now(),
  actor_role text not null check (actor_role in ('admin', 'secretary', 'user', 'system')),
  actor_label text not null default '',
  action_key text not null,
  target_type text not null default '',
  target_id text not null default '',
  target_label text not null default '',
  details jsonb not null default '{}'::jsonb
);

create index if not exists activity_logs_occurred_at_idx
  on activity_logs(occurred_at desc);

create index if not exists activity_logs_target_idx
  on activity_logs(target_type, target_id);
