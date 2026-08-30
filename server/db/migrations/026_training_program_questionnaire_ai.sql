alter table training_programs
  add column if not exists scenario_sources jsonb not null default '[]'::jsonb;

alter table training_programs
  add column if not exists questionnaire_overrides jsonb not null default '{}'::jsonb;

alter table training_programs
  add column if not exists questionnaire_mail_settings jsonb not null default '{"sendPostTestCorrectionEmail": false, "correctionDeliveryTiming": "after_completion"}'::jsonb;
