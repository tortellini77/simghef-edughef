alter table outbound_mail_jobs
  add column if not exists idempotency_key text;

alter table outbound_mail_jobs
  add column if not exists attempt_count integer not null default 0;

alter table outbound_mail_jobs
  add column if not exists last_attempt_at timestamptz;

alter table outbound_mail_jobs
  add column if not exists next_attempt_at timestamptz;

alter table outbound_mail_jobs
  drop constraint if exists outbound_mail_jobs_attempt_count_check;

alter table outbound_mail_jobs
  add constraint outbound_mail_jobs_attempt_count_check check (attempt_count >= 0);

-- 034 historically recreated this constraint without the questionnaire kinds
-- introduced by 028. Keep the full set accepted by the current application.
alter table outbound_mail_jobs
  drop constraint if exists outbound_mail_jobs_job_kind_check;

alter table outbound_mail_jobs
  add constraint outbound_mail_jobs_job_kind_check check (
    job_kind in (
      'password_reset',
      'document_delivery',
      'manual',
      'pre_test_correction',
      'post_test_correction',
      'questionnaire_delivery',
      'questionnaire_reminder',
      'trainer_session_reminder'
    )
  );

create unique index if not exists outbound_mail_jobs_idempotency_key_unique_idx
  on outbound_mail_jobs(idempotency_key)
  where idempotency_key is not null;

create index if not exists outbound_mail_jobs_queued_next_attempt_idx
  on outbound_mail_jobs(next_attempt_at asc, created_at asc)
  where status = 'queued';
