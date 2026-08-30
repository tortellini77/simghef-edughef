alter table outbound_mail_jobs
  drop constraint if exists outbound_mail_jobs_job_kind_check;

alter table outbound_mail_jobs
  add constraint outbound_mail_jobs_job_kind_check check (
    job_kind in (
      'password_reset',
      'document_delivery',
      'manual',
      'pre_test_correction',
      'post_test_correction'
    )
  );

create index if not exists outbound_mail_jobs_queued_created_at_idx
  on outbound_mail_jobs(created_at asc)
  where status = 'queued';

alter table training_programs
  alter column questionnaire_mail_settings
  set default '{
    "sendPreTestCorrectionEmail": false,
    "preTestCorrectionDeliveryTiming": "after_completion",
    "sendPostTestCorrectionEmail": false,
    "postTestCorrectionDeliveryTiming": "after_completion"
  }'::jsonb;

update training_programs
set questionnaire_mail_settings = jsonb_build_object(
  'sendPreTestCorrectionEmail',
  coalesce((questionnaire_mail_settings->>'sendPreTestCorrectionEmail')::boolean, false),
  'preTestCorrectionDeliveryTiming',
  case
    when questionnaire_mail_settings->>'preTestCorrectionDeliveryTiming' = 'after_pre_test' then 'after_pre_test'
    else 'after_completion'
  end,
  'sendPostTestCorrectionEmail',
  coalesce((questionnaire_mail_settings->>'sendPostTestCorrectionEmail')::boolean, false),
  'postTestCorrectionDeliveryTiming',
  case
    when coalesce(
      questionnaire_mail_settings->>'postTestCorrectionDeliveryTiming',
      questionnaire_mail_settings->>'correctionDeliveryTiming'
    ) = 'after_post_test' then 'after_post_test'
    else 'after_completion'
  end
)
where questionnaire_mail_settings is not null;
