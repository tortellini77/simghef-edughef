#!/usr/bin/env bash
set -euo pipefail

# Deliberately inert unless an operator explicitly opts in to a local,
# disposable database. Never use this against a shared or production database.
: "${TEST_DATABASE_URL:?TEST_DATABASE_URL must identify an isolated PostgreSQL database}"
: "${ALLOW_EPHEMERAL_POSTGRES_TESTS:?Set ALLOW_EPHEMERAL_POSTGRES_TESTS=yes to continue}"

if [ "$ALLOW_EPHEMERAL_POSTGRES_TESTS" != "yes" ]; then
  echo "Refusing to run: ALLOW_EPHEMERAL_POSTGRES_TESTS must equal yes." >&2
  exit 64
fi

case "$TEST_DATABASE_URL" in
  postgresql://*@127.0.0.1:*/*simghef_preprod_*|postgresql://*@localhost:*/*simghef_preprod_*|\
  postgresql://*@127.0.0.1:*/*simghef_test_*|postgresql://*@localhost:*/*simghef_test_*) ;;
  *)
    echo "Refusing to run: TEST_DATABASE_URL must target localhost and a simghef_preprod_* or simghef_test_* database." >&2
    exit 64
    ;;
esac

command -v psql >/dev/null || { echo "psql is required." >&2; exit 69; }

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo_root"

database_name="$(psql -v ON_ERROR_STOP=1 -At "$TEST_DATABASE_URL" -c 'select current_database()')"
case "$database_name" in
  simghef_preprod_*|simghef_test_*) ;;
  *)
    echo "Refusing to run: connected database name is not disposable." >&2
    exit 64
    ;;
esac

psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -c "create table if not exists schema_migrations (filename text primary key, applied_at timestamptz not null default now());"

apply_migration() {
  local path="$1"
  local filename="$(basename "$path")"
  local applied
  applied="$(psql -v ON_ERROR_STOP=1 -At "$TEST_DATABASE_URL" -c "select 1 from schema_migrations where filename = '$filename' limit 1")"
  if [ "$applied" = "1" ]; then
    echo "Skip $filename (already recorded)"
    return
  fi
  echo "Apply $filename"
  psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f "$path"
  psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -c "insert into schema_migrations (filename) values ('$filename')"
}

for migration in \
  server/db/migrations/035_training_sessions_meal_included.sql \
  server/db/migrations/036_outbound_mail_jobs_idempotency_and_retry.sql \
  server/db/migrations/037_repair_trainer_accounts_and_assignments.sql \
  server/db/migrations/038_outbound_mail_jobs_processing_lease.sql
do
  apply_migration "$migration"
done

echo "Migrations 035-038 applied to isolated database '$database_name'."
echo "Run the SQL assertions in docs/preproduction-validation-runbook.md before accepting this validation."
