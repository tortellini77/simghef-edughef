#!/usr/bin/env bash
set -euo pipefail
umask 077
[ "${ALLOW_RELEASE_MIGRATIONS:-}" = yes ] || { echo "Release migration gate closed" >&2; exit 64; }
cd "$(dirname "$0")/.."
source scripts/multisite-migration-lib.sh
for api in simghef-api simghef-multisite-api; do
  [ "$(docker inspect --format '{{.State.Running}}' "$api")" = false ] || {
    echo "Both API containers must be stopped before migrations" >&2; exit 65;
  }
done
# Assert the known historical state before recording any baseline.
docker exec -i simghef-postgres psql -X -v ON_ERROR_STOP=1 -U simghef -d simghef <<'SQL'
DO $$
DECLARE matches integer;
BEGIN
  SELECT count(*) INTO matches
  FROM (VALUES
    ('user_accounts','account_role','text','NO'),
    ('training_session_trainers','session_id','text','NO'),
    ('training_session_trainers','user_id','text','NO'),
    ('training_session_trainers','created_at','timestamp with time zone','NO'),
    ('trainer_session_feedback','session_id','text','NO'),
    ('trainer_session_feedback','user_id','text','NO'),
    ('trainer_session_feedback','satisfaction','smallint','YES'),
    ('trainer_session_feedback','self_evaluation','text','NO'),
    ('trainer_session_feedback','personal_plus','text','NO'),
    ('trainer_session_feedback','personal_delta','text','NO'),
    ('trainer_session_feedback','environment_plus','text','NO'),
    ('trainer_session_feedback','environment_delta','text','NO'),
    ('trainer_session_feedback','submitted_at','timestamp with time zone','NO'),
    ('trainer_session_feedback','updated_at','timestamp with time zone','NO')
  ) e(t,c,d,n) JOIN information_schema.columns a
    ON a.table_schema='public' AND a.table_name=e.t AND a.column_name=e.c
      AND a.data_type=e.d AND a.is_nullable=e.n;
  IF matches <> 14 THEN RAISE EXCEPTION 'Historical trainer columns not verified'; END IF;
  SELECT count(*) INTO matches FROM pg_constraint c
  JOIN (VALUES
    ('user_accounts','user_accounts_account_role_check'),
    ('training_session_trainers','training_session_trainers_pkey'),
    ('training_session_trainers','training_session_trainers_session_id_fkey'),
    ('training_session_trainers','training_session_trainers_user_id_fkey'),
    ('trainer_session_feedback','trainer_session_feedback_pkey'),
    ('trainer_session_feedback','trainer_session_feedback_session_id_fkey'),
    ('trainer_session_feedback','trainer_session_feedback_user_id_fkey'),
    ('trainer_session_feedback','trainer_session_feedback_satisfaction_check')
  ) e(t,n) ON c.conrelid=to_regclass('public.'||e.t) AND c.conname=e.n
  WHERE c.convalidated AND (c.contype<>'f' OR c.confdeltype='c');
  IF matches <> 8 THEN RAISE EXCEPTION 'Historical trainer constraints not verified'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='training_programs'::regclass AND conname='training_programs_site_variant_check' AND pg_get_constraintdef(oid) LIKE '%conferences%')
     OR EXISTS (SELECT 1 FROM training_programs WHERE site_variant='soirees')
     OR to_regclass('public.training_session_trainers') IS NULL
     OR to_regclass('public.trainer_session_feedback') IS NULL
     OR to_regclass('public.training_session_trainers_user_idx') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='user_accounts' AND column_name='account_role' AND is_nullable='NO')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_accounts'::regclass AND conname='user_accounts_account_role_check')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='trainer_session_feedback'::regclass AND tgname='trainer_session_feedback_set_updated_at' AND NOT tgisinternal)
  THEN RAISE EXCEPTION 'Historical 033/034 effects not verified; manual reconciliation required'; END IF;
END $$;
SQL
multisite_migration_is_applied() {
  local migration_name="$1"
  local migration_applied
  migration_applied="$(
    docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -At -U simghef -d simghef \
      -c "select 1 from schema_migrations where filename = '$migration_name' limit 1"
  )"
  [ "$migration_applied" = "1" ]
}

multisite_migration_effect_state() {
  local migration_name="$1"
  local effect_state
  local probe_sql

  case "$migration_name" in
    035_training_sessions_meal_included.sql)
      probe_sql="select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'training_sessions' and column_name = 'meal_included') then 'present' else 'absent' end"
      ;;
    036_outbound_mail_jobs_idempotency_and_retry.sql)
      probe_sql="with expected(column_name) as (values ('idempotency_key'), ('attempt_count'), ('last_attempt_at'), ('next_attempt_at')), matched as (select count(*) as count from expected join information_schema.columns c on c.table_schema = 'public' and c.table_name = 'outbound_mail_jobs' and c.column_name = expected.column_name) select case when count = 0 then 'absent' when count = 4 then 'present' else 'ambiguous' end from matched"
      ;;
    # 034 created the same trainer tables as 037. Its presence is therefore
    # not evidence that 037 was replayed, so only tracking order is checked.
    037_repair_trainer_accounts_and_assignments.sql)
      printf '%s\n' unknown
      return 0
      ;;
    038_outbound_mail_jobs_processing_lease.sql)
      probe_sql="select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'outbound_mail_jobs' and column_name = 'processing_started_at') then 'present' else 'absent' end"
      ;;
    039_uploaded_asset_document_visibility.sql)
      probe_sql="with expected(column_name) as (values ('document_visibility'), ('training_program_id'), ('training_session_id')), matched as (select count(*) as count from expected join information_schema.columns c on c.table_schema = 'public' and c.table_name = 'uploaded_assets' and c.column_name = expected.column_name) select case when count = 0 then 'absent' when count = 3 then 'present' else 'ambiguous' end from matched"
      ;;
    040_trainer_mission_orders.sql)
      probe_sql="select case when to_regclass('public.trainer_mission_orders') is not null then 'present' when to_regprocedure('public.trainer_mission_snapshot(text,text)') is null then 'absent' else 'ambiguous' end"
      ;;
    *)
      # Future migrations have no project-specific schema probe. They remain
      # governed by the ordered filename ledger and are never auto-baselined.
      printf '%s\n' unknown
      return 0
      ;;
  esac

  effect_state="$(docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -At -U simghef -d simghef -c "$probe_sql")"
  case "$effect_state" in absent|present|ambiguous) printf '%s\n' "$effect_state" ;; *) return 65 ;; esac
}

multisite_apply_migration() {
  local migration_path="$1" migration_name
  migration_name="$(basename "$migration_path")"
  if {
    printf 'BEGIN;\n'
    cat "$migration_path"
    printf "\nINSERT INTO schema_migrations(filename) VALUES ('%s');\nCOMMIT;\n" "$migration_name"
  } | docker exec -i simghef-postgres psql -X -v ON_ERROR_STOP=1 -U simghef -d simghef >"$migration_name.private.log" 2>&1; then
    echo "SQL and ledger committed: $migration_name"
  else
    echo "Migration failed: $migration_name; private log retained. Stop." >&2
    return 1
  fi
}

multisite_record_migration() {
  multisite_migration_is_applied "$1"
}

echo "== Apply pending multisite migrations (035 and later) =="
# Do not infer the state of 001-032 on installations that predate migration
# tracking. 033/034 are reconciled above; the helper deterministically finds
# every later filename, including 039 and future 040+ migrations.
validate_multisite_forward_migration_state \
  server/db/migrations \
  multisite_migration_is_applied \
  multisite_migration_effect_state
# No baseline write until forward-state validation has succeeded.
while IFS= read -r migration; do
  name="$(basename "$migration")"
  if multisite_migration_is_applied "$name" &&
     [ "$(multisite_migration_effect_state "$name")" = absent ]; then
    echo "Ledger/schema contradiction: $name" >&2
    exit 65
  fi
done < <(list_multisite_forward_migrations server/db/migrations)
docker exec -i simghef-postgres psql -X -v ON_ERROR_STOP=1 -U simghef -d simghef <<'SQL'
INSERT INTO schema_migrations(filename) VALUES
('033_rename_soirees_to_conferences.sql'), ('034_trainer_accounts_and_assignments.sql')
ON CONFLICT (filename) DO NOTHING;
SQL
apply_multisite_forward_migrations \
  server/db/migrations \
  multisite_migration_is_applied \
  multisite_apply_migration \
  multisite_record_migration
