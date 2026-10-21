alter table outbound_mail_jobs
  add column if not exists processing_started_at timestamptz;

alter table outbound_mail_jobs
  drop constraint if exists outbound_mail_jobs_status_check;

alter table outbound_mail_jobs
  add constraint outbound_mail_jobs_status_check check (
    status in ('queued', 'processing', 'previewed', 'sent', 'failed', 'archived')
  );

create index if not exists outbound_mail_jobs_processing_lease_idx
  on outbound_mail_jobs(processing_started_at asc)
  where status = 'processing';
