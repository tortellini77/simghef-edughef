DO $$
DECLARE matches integer;
BEGIN
  SELECT count(*) INTO matches
  FROM (VALUES
    ('training_sessions','meal_included','boolean'),
    ('outbound_mail_jobs','idempotency_key','text'),
    ('outbound_mail_jobs','attempt_count','integer'),
    ('outbound_mail_jobs','last_attempt_at','timestamp with time zone'),
    ('outbound_mail_jobs','next_attempt_at','timestamp with time zone'),
    ('outbound_mail_jobs','processing_started_at','timestamp with time zone'),
    ('uploaded_assets','document_visibility','text'),
    ('uploaded_assets','training_program_id','text'),
    ('uploaded_assets','training_session_id','text')
  ) e(t,c,d) JOIN information_schema.columns a
    ON a.table_schema='public' AND a.table_name=e.t AND a.column_name=e.c AND a.data_type=e.d;
  IF matches <> 9 THEN RAISE EXCEPTION 'Release columns missing or incompatible'; END IF;
  SELECT count(*) INTO matches FROM schema_migrations WHERE filename IN (
    '033_rename_soirees_to_conferences.sql','034_trainer_accounts_and_assignments.sql',
    '035_training_sessions_meal_included.sql','036_outbound_mail_jobs_idempotency_and_retry.sql',
    '037_repair_trainer_accounts_and_assignments.sql','038_outbound_mail_jobs_processing_lease.sql',
    '039_uploaded_asset_document_visibility.sql');
  IF matches <> 7 THEN RAISE EXCEPTION 'Release ledger incomplete'; END IF;
  SELECT count(*) INTO matches FROM pg_constraint WHERE connamespace='public'::regnamespace
    AND conname IN ('training_sessions_id_program_id_key',
      'uploaded_assets_training_session_program_fkey','uploaded_assets_document_visibility_check',
      'uploaded_assets_training_private_context_check','outbound_mail_jobs_attempt_count_check',
      'outbound_mail_jobs_job_kind_check','outbound_mail_jobs_status_check') AND convalidated;
  IF matches <> 7 THEN RAISE EXCEPTION 'Release constraints incomplete'; END IF;
  SELECT count(*) INTO matches FROM pg_indexes WHERE schemaname='public' AND indexname IN (
    'outbound_mail_jobs_idempotency_key_unique_idx','outbound_mail_jobs_queued_next_attempt_idx',
    'outbound_mail_jobs_processing_lease_idx','uploaded_assets_document_visibility_idx',
    'uploaded_assets_training_context_idx');
  IF matches <> 5 THEN RAISE EXCEPTION 'Release indexes incomplete'; END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated)
     OR EXISTS (SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid
       WHERE c.relnamespace='public'::regnamespace AND (NOT i.indisvalid OR NOT i.indisready))
  THEN RAISE EXCEPTION 'Invalid constraint/index'; END IF;
END $$;
