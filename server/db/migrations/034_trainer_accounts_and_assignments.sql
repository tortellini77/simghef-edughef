alter table user_accounts
  add column if not exists account_role text not null default 'participant';

alter table user_accounts
  drop constraint if exists user_accounts_account_role_check;

alter table user_accounts
  add constraint user_accounts_account_role_check
  check (account_role in ('participant', 'trainer'));

create table if not exists training_session_trainers (
  session_id text not null references training_sessions(id) on delete cascade,
  user_id text not null references user_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

create index if not exists training_session_trainers_user_idx
  on training_session_trainers(user_id, session_id);

create table if not exists trainer_session_feedback (
  session_id text not null references training_sessions(id) on delete cascade,
  user_id text not null references user_accounts(id) on delete cascade,
  satisfaction smallint check (satisfaction between 1 and 5),
  self_evaluation text not null default '',
  personal_plus text not null default '',
  personal_delta text not null default '',
  environment_plus text not null default '',
  environment_delta text not null default '',
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

drop trigger if exists trainer_session_feedback_set_updated_at on trainer_session_feedback;
create trigger trainer_session_feedback_set_updated_at
before update on trainer_session_feedback
for each row execute function set_updated_at();

alter table outbound_mail_jobs
  drop constraint if exists outbound_mail_jobs_job_kind_check;

alter table outbound_mail_jobs
  add constraint outbound_mail_jobs_job_kind_check check (
    job_kind in (
      'password_reset', 'document_delivery', 'manual', 'questionnaire_delivery',
      'questionnaire_reminder', 'trainer_session_reminder'
    )
  );
