#!/usr/bin/env bash
set -euo pipefail

# Opt-in integration test for the multisite migration ledger. It only creates
# databases named simghef_test_multisite_* in a PostgreSQL 16 container chosen
# by the operator; it never starts an application stack.
: "${ALLOW_EPHEMERAL_POSTGRES_TESTS:?Set ALLOW_EPHEMERAL_POSTGRES_TESTS=yes}"
: "${POSTGRES_TEST_CONTAINER:?Set POSTGRES_TEST_CONTAINER to an isolated PostgreSQL 16 container}"
: "${POSTGRES_TEST_USER:?Set POSTGRES_TEST_USER}"

if [ "$ALLOW_EPHEMERAL_POSTGRES_TESTS" != "yes" ]; then
  echo "Refusing to run without ALLOW_EPHEMERAL_POSTGRES_TESTS=yes." >&2
  exit 64
fi

case "$POSTGRES_TEST_CONTAINER" in
  simghef-test-*) ;;
  *)
    echo "Refusing to run: POSTGRES_TEST_CONTAINER must use the simghef-test-* naming convention." >&2
    exit 64
    ;;
esac

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo_root"
# shellcheck source=multisite-migration-lib.sh
source scripts/multisite-migration-lib.sh

assert_equals() {
  local expected="$1" actual="$2" message="$3"
  if [ "$expected" != "$actual" ]; then
    echo "not ok - $message (expected '$expected', got '$actual')" >&2
    exit 1
  fi
  echo "ok - $message"
}

pg_admin() {
  docker exec "$POSTGRES_TEST_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$POSTGRES_TEST_USER" -d postgres "$@"
}

pg_db() {
  docker exec "$POSTGRES_TEST_CONTAINER" psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_TEST_USER" -d "$active_db" "$@"
}

apply_file() {
  local path="$1"
  docker exec -i "$POSTGRES_TEST_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$POSTGRES_TEST_USER" -d "$active_db" < "$path" >/dev/null
}

drop_database() {
  local database="$1"
  pg_admin -c "drop database if exists $database with (force)" >/dev/null
}

create_legacy_base() {
  active_db="$1"
  drop_database "$active_db"
  pg_admin -c "create database $active_db" >/dev/null

  # This represents the historical multisite schema up to 033. 034 is
  # deliberately excluded because deploy-multisite baselines it and 037 is its
  # safe replacement. No schema_migrations row exists before tracking starts.
  while IFS= read -r migration; do
    filename="$(basename "$migration")"
    case "$filename" in 034_*|035_*|036_*|037_*|038_*|039_*) continue ;; esac
    apply_file "$migration"
  done < <(list_all_sql_migrations server/db/migrations)

  pg_db -c "create table schema_migrations (filename text primary key, applied_at timestamptz not null default now())" >/dev/null
}

is_applied() {
  [ "$(pg_db -c "select 1 from schema_migrations where filename = '$1' limit 1")" = "1" ]
}

record_applied() {
  pg_db -c "insert into schema_migrations (filename) values ('$1')" >/dev/null
}

apply_sql() {
  apply_file "$1"
}

effect_state() {
  local filename="$1" sql state
  case "$filename" in
    035_training_sessions_meal_included.sql)
      sql="select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'training_sessions' and column_name = 'meal_included') then 'present' else 'absent' end" ;;
    036_outbound_mail_jobs_idempotency_and_retry.sql)
      sql="with expected(column_name) as (values ('idempotency_key'), ('attempt_count'), ('last_attempt_at'), ('next_attempt_at')), matched as (select count(*) as count from expected join information_schema.columns c on c.table_schema = 'public' and c.table_name = 'outbound_mail_jobs' and c.column_name = expected.column_name) select case when count = 0 then 'absent' when count = 4 then 'present' else 'ambiguous' end from matched" ;;
    037_repair_trainer_accounts_and_assignments.sql) printf '%s\n' unknown; return 0 ;;
    038_outbound_mail_jobs_processing_lease.sql)
      sql="select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'outbound_mail_jobs' and column_name = 'processing_started_at') then 'present' else 'absent' end" ;;
    039_uploaded_asset_document_visibility.sql)
      sql="with expected(column_name) as (values ('document_visibility'), ('training_program_id'), ('training_session_id')), matched as (select count(*) as count from expected join information_schema.columns c on c.table_schema = 'public' and c.table_name = 'uploaded_assets' and c.column_name = expected.column_name) select case when count = 0 then 'absent' when count = 3 then 'present' else 'ambiguous' end from matched" ;;
    0[4-9][0-9]_*) printf '%s\n' unknown; return 0 ;;
    *) printf '%s\n' unknown; return 0 ;;
  esac
  state="$(pg_db -c "$sql")"
  printf '%s\n' "$state"
}

apply_pending() {
  validate_multisite_forward_migration_state server/db/migrations is_applied effect_state
  apply_multisite_forward_migrations server/db/migrations is_applied apply_sql record_applied
}

version="$(pg_admin -At -c 'show server_version_num')"
case "$version" in 16*) ;; *) echo "PostgreSQL 16 is required; found $version." >&2; exit 64 ;; esac

cleanup_databases() {
  for database in \
    simghef_test_multisite_a \
    simghef_test_multisite_b \
    simghef_test_multisite_c \
    simghef_test_multisite_d \
    simghef_test_multisite_e \
    simghef_test_multisite_f
  do
    drop_database "$database"
  done
}
trap cleanup_databases EXIT

# A: expected historical base, then all forward migrations including 039.
create_legacy_base simghef_test_multisite_a
apply_pending
assert_equals "1" "$(pg_db -c "select 1 from schema_migrations where filename = '039_uploaded_asset_document_visibility.sql'")" "legacy base applies 039 once"
assert_equals "present" "$(effect_state 039_uploaded_asset_document_visibility.sql)" "039 creates its complete document visibility schema"

# B: 035-038 already tracked; only 039 is pending.
create_legacy_base simghef_test_multisite_b
for migration in $(list_multisite_forward_migrations server/db/migrations | grep -v '/039_'); do
  apply_file "$migration"
  record_applied "$(basename "$migration")"
done
before_b="$(pg_db -c 'select count(*) from schema_migrations')"
apply_pending
assert_equals "$((before_b + 1))" "$(pg_db -c 'select count(*) from schema_migrations')" "tracked 035-038 are not replayed when only 039 is missing"

# C: 039 is already tracked and no SQL is applied again.
create_legacy_base simghef_test_multisite_c
apply_pending
before_c="$(pg_db -c 'select count(*) from schema_migrations')"
apply_pending
assert_equals "$before_c" "$(pg_db -c 'select count(*) from schema_migrations')" "a complete recorded state is idempotent"

# D: later marker after an unrecorded 035 is a tracking gap and is blocked.
create_legacy_base simghef_test_multisite_d
record_applied 036_outbound_mail_jobs_idempotency_and_retry.sql
set +e
validate_multisite_forward_migration_state server/db/migrations is_applied effect_state >/dev/null 2>&1
d_status=$?
set -e
assert_equals "65" "$d_status" "a 035+ tracking gap is blocked without repair"

# E: a partial 039 effect with no marker is blocked as ambiguous.
create_legacy_base simghef_test_multisite_e
pg_db -c 'alter table uploaded_assets add column document_visibility text' >/dev/null
set +e
validate_multisite_forward_migration_state server/db/migrations is_applied effect_state >/dev/null 2>&1
e_status=$?
set -e
assert_equals "65" "$e_status" "a partial untracked 039 schema is blocked"

# F: a deliberately failing 040 stops processing and is never recorded.
create_legacy_base simghef_test_multisite_f
apply_pending
fixture_dir="$(mktemp -d "${TMPDIR:-/tmp}/simghef-multisite-pg.XXXXXX")"
trap 'rm -rf "$fixture_dir"; cleanup_databases' EXIT
printf 'select 1 / 0;\n' > "$fixture_dir/040_intentionally_broken.sql"
set +e
apply_multisite_forward_migrations "$fixture_dir" is_applied apply_sql record_applied >/dev/null 2>&1
f_status=$?
set -e
assert_equals "3" "$f_status" "a SQL failure propagates and prevents any later deploy step"
assert_equals "0" "$(pg_db -c "select count(*) from schema_migrations where filename = '040_intentionally_broken.sql'")" "a failed migration is not recorded"

echo "All PostgreSQL multisite migration review scenarios passed."
