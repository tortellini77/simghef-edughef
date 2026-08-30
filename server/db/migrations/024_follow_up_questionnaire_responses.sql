create table if not exists follow_up_questionnaire_responses (
  id text primary key,
  program_id text not null references training_programs(id) on delete cascade,
  session_id text not null references training_sessions(id) on delete cascade,
  registration_id text references registrations(id) on delete set null,
  user_account_id text references user_accounts(id) on delete set null,
  respondent_email text not null,
  questionnaire_stage text not null default 'follow_up',
  answers jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follow_up_questionnaire_stage_check check (questionnaire_stage = 'follow_up')
);

create unique index if not exists follow_up_questionnaire_responses_session_email_stage_idx
  on follow_up_questionnaire_responses(session_id, respondent_email, questionnaire_stage);

create index if not exists follow_up_questionnaire_responses_user_account_idx
  on follow_up_questionnaire_responses(user_account_id, updated_at desc);

create index if not exists follow_up_questionnaire_responses_registration_idx
  on follow_up_questionnaire_responses(registration_id, updated_at desc);

drop trigger if exists follow_up_questionnaire_responses_set_updated_at on follow_up_questionnaire_responses;
create trigger follow_up_questionnaire_responses_set_updated_at
before update on follow_up_questionnaire_responses
for each row execute function set_updated_at();
