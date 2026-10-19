#!/usr/bin/env bash
set -euo pipefail

VM_TARGET="${VM_TARGET:-simghef@192.168.0.136}"
REMOTE_DIR="${REMOTE_DIR:-/srv/simghef}"
DEPLOY_VERSION="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

cd "$(dirname "$0")/.."

echo "== SIMGHEF deploy $DEPLOY_VERSION =="
echo "Target: $VM_TARGET:$REMOTE_DIR"

echo "== Local checks =="
scripts/run-deploy-typecheck.sh
npm run lint
npm run build

echo "$DEPLOY_VERSION" > dist/deploy-version.txt
echo "$DEPLOY_VERSION" > server/deploy-version.txt

echo "== Build archives =="
COPYFILE_DISABLE=1 tar --exclude='._*' --exclude='.DS_Store' -czf simghef-server.tar.gz server
COPYFILE_DISABLE=1 tar --exclude='._*' --exclude='.DS_Store' -czf simghef-dist.tar.gz dist

echo "== Transfer archives =="
scp simghef-server.tar.gz simghef-dist.tar.gz "$VM_TARGET:$REMOTE_DIR/"

echo "== Remote deploy =="
ssh "$VM_TARGET" "REMOTE_DIR='$REMOTE_DIR' bash -s" <<'REMOTE_SCRIPT'
set -euo pipefail

cd "$REMOTE_DIR"

resolve_verify_base_url() {
  for candidate in "http://localhost" "http://127.0.0.1" "http://localhost:8080" "http://127.0.0.1:8080"; do
    if curl -fsS "$candidate/" >/dev/null 2>&1; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done

  return 1
}

echo "== Verify archives =="
tar -tzf simghef-server.tar.gz | grep "server/db/migrations/001_training_catalog.sql" >/dev/null
tar -tzf simghef-server.tar.gz | grep "server/db/migrations/030_qualiopi_evidence_stale_flag.sql" >/dev/null
tar -tzf simghef-server.tar.gz | grep "server/db/migrations/031_qualiopi_audit_campaigns.sql" >/dev/null
tar -tzf simghef-server.tar.gz | grep "server/db/migrations/" >/dev/null
tar -tzf simghef-server.tar.gz | grep "server/api/server.js" >/dev/null
tar -tzf simghef-dist.tar.gz | grep "dist/index.html" >/dev/null

echo "== Deploy API source =="
rm -rf server api
tar -xzf simghef-server.tar.gz
test -f server/api/server.js
test -f server/api/routes/accountRoutes.js
grep -Rq "/auth/login" server/api
cp -a server/api api

echo "== Apply database migrations =="
docker exec -i simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef <<'SQL'
create table if not exists schema_migrations (
  filename text primary key,
  applied_at timestamptz not null default now()
);
SQL

for migration in $(find server/db/migrations -maxdepth 1 -type f -name '*.sql' | sort); do
  migration_name="$(basename "$migration")"
  migration_applied="$(
    docker exec simghef-postgres psql -At -U simghef -d simghef \
      -c "select 1 from schema_migrations where filename = '$migration_name' limit 1"
  )"

  if [ "$migration_applied" = "1" ]; then
    echo "Skip $migration_name (already applied)"
    continue
  fi

  echo "Apply $migration_name"
  docker exec -i simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef < "$migration"
  docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef \
    -c "insert into schema_migrations (filename) values ('$migration_name') on conflict (filename) do nothing" \
    >/dev/null
done

echo "== Rebuild API container =="
docker compose build --no-cache api
docker compose up -d --force-recreate api

echo "== Deploy frontend =="
rm -rf app/* dist
tar -xzf simghef-dist.tar.gz
cp -r dist/* app/
rm -rf dist

echo "== Restart web =="
docker restart simghef-web

echo "== Frontend verification =="
REMOTE_JS_ASSET="$(grep -oE '/assets/[^"]+\.js' app/index.html | head -n 1 | cut -d/ -f3)"
REMOTE_CSS_ASSET="$(grep -oE '/assets/[^"]+\.css' app/index.html | head -n 1 | cut -d/ -f3)"
test -n "$REMOTE_JS_ASSET"
test -n "$REMOTE_CSS_ASSET"

attempt=1
VERIFY_BASE_URL=""
until VERIFY_BASE_URL="$(resolve_verify_base_url)" && curl -fsS "$VERIFY_BASE_URL/" >/tmp/simghef-homepage.html 2>/tmp/simghef-homepage.err; do
  if [ "$attempt" -ge 15 ]; then
    echo "Frontend verification failed after $attempt attempts"
    if [ -s /tmp/simghef-homepage.err ]; then
      cat /tmp/simghef-homepage.err
    fi
    echo "== simghef-web logs =="
    docker logs simghef-web --tail 60 || true
    exit 1
  fi
  echo "Homepage not ready yet (attempt $attempt/15), retrying..."
  sleep 2
  attempt=$((attempt + 1))
done

grep -q "$REMOTE_JS_ASSET" /tmp/simghef-homepage.html
grep -q "$REMOTE_CSS_ASSET" /tmp/simghef-homepage.html
echo "Frontend verified via: $VERIFY_BASE_URL"
echo "Served JS asset: $REMOTE_JS_ASSET"
echo "Served CSS asset: $REMOTE_CSS_ASSET"

echo "== Health checks =="
attempt=1
until curl -fsS "$VERIFY_BASE_URL/api/health" >/tmp/simghef-api-health.json 2>/tmp/simghef-api-health.err; do
  if [ "$attempt" -ge 15 ]; then
    echo "API health check failed after $attempt attempts"
    if [ -s /tmp/simghef-api-health.err ]; then
      cat /tmp/simghef-api-health.err
    fi
    echo "== docker ps =="
    docker ps
    echo "== simghef-api logs =="
    docker logs simghef-api --tail 60 || true
    echo "== simghef-web logs =="
    docker logs simghef-web --tail 40 || true
    exit 1
  fi
  echo "API not ready yet (attempt $attempt/15), retrying..."
  sleep 2
  attempt=$((attempt + 1))
done
cat /tmp/simghef-api-health.json
printf '\n'
echo "== Database verification =="
# /api/db-health now requires an authenticated admin session, so verify the
# database directly from the PostgreSQL container during deploy.
docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef \
  -c "select now() as now"
curl -fsS "$VERIFY_BASE_URL/api/formations" >/dev/null
curl -fsS "$VERIFY_BASE_URL/api/registrations" >/dev/null
curl -fsS "$VERIFY_BASE_URL/api/check-ins" >/dev/null
curl -fsS "$VERIFY_BASE_URL/api/check-in-session-statuses" >/dev/null

echo "== Deployed version =="
cat app/deploy-version.txt
REMOTE_SCRIPT

echo "== Done =="
echo "Open http://192.168.0.136"
