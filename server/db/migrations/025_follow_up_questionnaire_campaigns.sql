create table if not exists follow_up_questionnaire_campaigns (
  id text primary key,
  program_id text not null references training_programs(id) on delete cascade,
  session_id text not null references training_sessions(id) on delete cascade,
  registration_id text references registrations(id) on delete set null,
  respondent_email text not null,
  respondent_name text not null default '',
  questionnaire_stage text not null default 'follow_up',
  initial_target_date date not null,
  initial_sent_at timestamptz,
  reminder_target_date date,
  reminder_sent_at timestamptz,
  responded_at timestamptz,
  expires_at timestamptz,
  disabled_at timestamptz,
  disabled_reason text,
  last_mail_job_id text,
  last_error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follow_up_questionnaire_campaigns_stage_check check (questionnaire_stage = 'follow_up')
);

create unique index if not exists follow_up_questionnaire_campaigns_session_email_stage_idx
  on follow_up_questionnaire_campaigns(session_id, respondent_email, questionnaire_stage);

create index if not exists follow_up_questionnaire_campaigns_target_idx
  on follow_up_questionnaire_campaigns(initial_target_date, reminder_target_date, updated_at desc);

create index if not exists follow_up_questionnaire_campaigns_registration_idx
  on follow_up_questionnaire_campaigns(registration_id, updated_at desc);

drop trigger if exists follow_up_questionnaire_campaigns_set_updated_at on follow_up_questionnaire_campaigns;
create trigger follow_up_questionnaire_campaigns_set_updated_at
before update on follow_up_questionnaire_campaigns
for each row execute function set_updated_at();
