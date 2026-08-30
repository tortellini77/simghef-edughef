create table if not exists outbound_mail_jobs (
  id text primary key,
  job_kind text not null check (job_kind in ('password_reset', 'document_delivery', 'manual')),
  recipient_email text not null,
  recipient_name text,
  subject text not null,
  body_text text not null default '',
  related_user_id text references user_accounts(id) on delete set null,
  related_program_id text references training_programs(id) on delete set null,
  related_session_id text references training_sessions(id) on delete set null,
  status text not null default 'queued' check (status in ('queued', 'previewed', 'sent', 'failed', 'archived')),
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outbound_mail_jobs_status_updated_idx
  on outbound_mail_jobs(status, updated_at desc);

create index if not exists outbound_mail_jobs_related_idx
  on outbound_mail_jobs(related_program_id, related_session_id, related_user_id);

drop trigger if exists outbound_mail_jobs_set_updated_at on outbound_mail_jobs;
create trigger outbound_mail_jobs_set_updated_at
before update on outbound_mail_jobs
for each row execute function set_updated_at();
