#!/usr/bin/env bash
set -euo pipefail

VM_TARGET="${VM_TARGET:-simghef@192.168.0.136}"
REMOTE_DIR="${REMOTE_DIR:-/srv/simghef-multisite}"
LEGACY_REMOTE_DIR="${LEGACY_REMOTE_DIR:-/srv/simghef}"
ARCHIVE_NAME="simghef-multisite-src.tar.gz"
DEPLOY_VERSION="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

cd "$(dirname "$0")/.."

echo "== SIMGHEF multisite deploy $DEPLOY_VERSION =="
echo "Target: $VM_TARGET:$REMOTE_DIR"
echo "Legacy runtime: $LEGACY_REMOTE_DIR"

echo "== Local checks =="
scripts/run-deploy-typecheck.sh
npm run lint

echo "== Build source archive =="
rm -f "$ARCHIVE_NAME"
COPYFILE_DISABLE=1 tar \
  --exclude='node_modules' \
  --exclude='dist' \
  --exclude='.vite' \
  --exclude='.git' \
  --exclude='.DS_Store' \
  --exclude='._*' \
  --exclude='.env' \
  --exclude='.env.*' \
  --exclude='simghef-dist.tar.gz' \
  --exclude='simghef-server.tar.gz' \
  --exclude="$ARCHIVE_NAME" \
  -czf "$ARCHIVE_NAME" .

echo "== Transfer archive =="
ssh "$VM_TARGET" "mkdir -p '$REMOTE_DIR'"
scp "$ARCHIVE_NAME" "$VM_TARGET:$REMOTE_DIR/"

echo "== Remote deploy =="
ssh "$VM_TARGET" \
  "REMOTE_DIR='$REMOTE_DIR' LEGACY_REMOTE_DIR='$LEGACY_REMOTE_DIR' ARCHIVE_NAME='$ARCHIVE_NAME' DEPLOY_VERSION='$DEPLOY_VERSION' bash -s" <<'REMOTE_SCRIPT'
set -euo pipefail

cd "$REMOTE_DIR"

compose_file="ops/docker/docker-compose.multisite.yml"
compose_dir="ops/docker"
api_env_path="$compose_dir/api.env"
api_env_backup=""
simghef_public_port=8083
edughef_public_port=8081
conferences_public_port=8082

echo "== Prepare directory =="
if [ -f "$api_env_path" ]; then
  api_env_backup="$(mktemp)"
  cp "$api_env_path" "$api_env_backup"
fi

find . -mindepth 1 -maxdepth 1 \
  ! -name "$(basename "$ARCHIVE_NAME")" \
  ! -name '.env' \
  -exec rm -rf {} +

tar -xzf "$ARCHIVE_NAME"
rm -f "$ARCHIVE_NAME"

if [ -n "$api_env_backup" ] && [ -f "$api_env_backup" ]; then
  cp "$api_env_backup" "$api_env_path"
  rm -f "$api_env_backup"
fi

test -f "$compose_file"
test -f "$compose_dir/api.env.example"
test -f "package.json"
test -d "src"
test -d "server"
test -f "scripts/multisite-migration-lib.sh"

# shellcheck source=multisite-migration-lib.sh
source scripts/multisite-migration-lib.sh

echo "$DEPLOY_VERSION" > deploy-version.txt

echo "== Seed api.env if needed =="
if [ ! -f "$api_env_path" ]; then
  if [ -f "$LEGACY_REMOTE_DIR/.env.api" ] || [ -f "$LEGACY_REMOTE_DIR/.env.smtp" ]; then
    {
      echo "# Seeded from legacy runtime on $DEPLOY_VERSION"
      [ -f "$LEGACY_REMOTE_DIR/.env.api" ] && cat "$LEGACY_REMOTE_DIR/.env.api"
      [ -f "$LEGACY_REMOTE_DIR/.env.smtp" ] && cat "$LEGACY_REMOTE_DIR/.env.smtp"
      echo "APP_TIMEZONE=Europe/Paris"
      echo "APP_PUBLIC_BASE_URL=https://simghef.tortellini.ovh"
      echo "GENERATED_DOCUMENTS_ROOT=/app/generated-documents"
    } > "$api_env_path"
  else
    cp "$compose_dir/api.env.example" "$api_env_path"
  fi
fi

for port_key in SIMGHEF_PUBLIC_PORT EDUGHEF_PUBLIC_PORT CONFERENCES_PUBLIC_PORT SOIREES_PUBLIC_PORT; do
  if grep -q "^${port_key}=" "$api_env_path"; then
    port_value="$(grep "^${port_key}=" "$api_env_path" | tail -n 1 | cut -d= -f2- | tr -d '[:space:]')"
    if [ -n "$port_value" ]; then
      case "$port_key" in
        SIMGHEF_PUBLIC_PORT) simghef_public_port="$port_value" ;;
        EDUGHEF_PUBLIC_PORT) edughef_public_port="$port_value" ;;
        CONFERENCES_PUBLIC_PORT) conferences_public_port="$port_value" ;;
        SOIREES_PUBLIC_PORT) conferences_public_port="$port_value" ;;
      esac
    fi
  fi
done

if ! grep -q '^CONFERENCES_PUBLIC_PORT=' "$api_env_path"; then
  echo "CONFERENCES_PUBLIC_PORT=${conferences_public_port}" >> "$api_env_path"
fi

echo "== Verify Docker prerequisites =="
docker network inspect simghef_default >/dev/null 2>&1 || {
  echo "Docker network 'simghef_default' introuvable."
  echo "Le stack historique doit être lancé pour partager PostgreSQL avec la nouvelle API."
  exit 1
}

echo "== Initialize DB migration tracking =="
docker exec -i simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef <<'SQL'
create table if not exists schema_migrations (
  filename text primary key,
  applied_at timestamptz not null default now()
);
SQL

mark_legacy_migration_if_present() {
  local migration_name="$1"
  local probe_sql="$2"
  local present
  present="$(docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -At -U simghef -d simghef -c "$probe_sql")"
  if [ "$present" = "1" ]; then
    docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef \
      -c "insert into schema_migrations (filename) values ('$migration_name') on conflict (filename) do nothing" \
      >/dev/null
    echo "Baseline $migration_name (already present)"
  fi
}

# 033 could have been applied before schema_migrations existed. Baseline only
# when its resulting schema is already observable.
mark_legacy_migration_if_present \
  "033_rename_soirees_to_conferences.sql" \
  "select case when exists (select 1 from pg_constraint where conname = 'training_programs_site_variant_check' and pg_get_constraintdef(oid) like '%conferences%') then 1 else 0 end"
# 034 also recreated an obsolete job_kind constraint that rejects correction
# jobs introduced by 028. Do not replay it on any production state. It is
# superseded by 037, which creates/repairs every structural object from 034
# without touching outbound_mail_jobs; 036 owns that corrected constraint.
docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef \
  -c "insert into schema_migrations (filename) values ('034_trainer_accounts_and_assignments.sql') on conflict (filename) do nothing" \
  >/dev/null
echo "Baseline 034_trainer_accounts_and_assignments.sql (superseded by 037)"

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
  local migration_path="$1"
  docker exec -i simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef < "$migration_path"
}

multisite_record_migration() {
  local migration_name="$1"
  docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef \
    -c "insert into schema_migrations (filename) values ('$migration_name') on conflict (filename) do nothing" \
    >/dev/null
}

echo "== Apply pending multisite migrations (035 and later) =="
# Do not infer the state of 001-032 on installations that predate migration
# tracking. 033/034 are reconciled above; the helper deterministically finds
# every later filename, including 039 and future 040+ migrations.
validate_multisite_forward_migration_state \
  server/db/migrations \
  multisite_migration_is_applied \
  multisite_migration_effect_state
apply_multisite_forward_migrations \
  server/db/migrations \
  multisite_migration_is_applied \
  multisite_apply_migration \
  multisite_record_migration

echo "== Build multisite stack =="
docker compose -f "$compose_file" build

echo "== Start multisite stack =="
docker compose -f "$compose_file" up -d

echo "== HTTP verification =="
for url in \
  "http://127.0.0.1:${simghef_public_port}/" \
  "http://127.0.0.1:${edughef_public_port}/" \
  "http://127.0.0.1:${conferences_public_port}/" \
  "http://127.0.0.1:${simghef_public_port}/api/health"
do
  attempt=1
  until curl -fsS "$url" >/dev/null 2>&1; do
    if [ "$attempt" -ge 20 ]; then
      echo "Verification failed for $url"
      echo "== docker compose ps =="
      docker compose -f "$compose_file" ps || true
      echo "== multisite API logs =="
      docker logs simghef-multisite-api --tail 80 || true
      echo "== multisite SIMGHEF web logs =="
      docker logs simghef-multisite-simghef-web --tail 40 || true
      echo "== multisite Conferences web logs =="
      docker logs simghef-multisite-conferences-web --tail 40 || true
      exit 1
    fi
    sleep 2
    attempt=$((attempt + 1))
  done
  echo "OK $url"
done

echo "== Done =="
echo "Multisite source: $REMOTE_DIR"
echo "Ports:"
echo "  ${simghef_public_port} -> SIMGHEF"
echo "  ${edughef_public_port} -> EduGHEF"
echo "  ${conferences_public_port} -> Conferences"
REMOTE_SCRIPT

echo "== Done =="
echo "Remote source directory: $REMOTE_DIR"
