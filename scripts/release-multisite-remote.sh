#!/usr/bin/env bash
set -euo pipefail
umask 077
[ "${ALLOW_RELEASE_EXECUTION:-}" = yes ] || { echo 'Release gate closed' >&2; exit 64; }
mode=${1:?prepare, activate or accept}
stage=${2:?immutable release directory}
release_root=${RELEASE_ROOT:-/srv/simghef-releases}
[[ "$stage" == "$release_root/"* && "${stage##*/}" =~ ^[a-f0-9]{40}$ ]] || exit 64
[ "$stage" = "$release_root/${stage##*/}" ] || exit 64
cd "$stage"
release=${stage##*/}
export SIMGHEF_API_ENV_FILE=${SIMGHEF_API_ENV_FILE:-/srv/simghef-multisite/ops/docker/api.env}
export MAIL_WORKER_ENABLED=false
compose=(docker compose --project-name docker --project-directory "$stage/ops/docker"
  --env-file "$SIMGHEF_API_ENV_FILE" -f ops/docker/docker-compose.multisite.yml -f release-images.yml)
fail() { echo "$*" >&2; exit 65; }
point() { echo "CHECKPOINT $*"; }
health() {
  docker exec simghef-multisite-api node --input-type=module -e "
    const r=await fetch('http://127.0.0.1:3000/health');
    const h=await r.json();
    if(!r.ok || h.ok!==true || h.mailWorkerEnabled!==$1) process.exit(1);
    if($1 && h.smtp!=='configured') process.exit(1);
  "
}
# Once services are quiesced, errors never trigger automatic restart or restore.
quiesced=no
smoke_created=no
on_exit() {
  status=$?
  if [ "$smoke_created" = yes ]; then docker rm -f "$smoke" >/dev/null 2>&1 || true; fi
  if [ "$quiesced" = yes ]; then
    printf "failed-%s\n" "$mode" > release-state
    # Prevent an unaccepted candidate worker from running after a failed check.
    docker stop --time 60 simghef-multisite-api >/dev/null 2>&1 || true
    echo 'STOP: APIs remain quiescent. Follow the documented recovery decision; no automatic restore.' >&2
  fi
  exit "$status"
}
trap on_exit EXIT
case "$mode" in
prepare)
  : "${3:?backup path}" "${4:?backup SHA-256}" "${5:?restore proof JSON path}"
  [ ! -e release-state ] || fail 'Release already prepared; use a new candidate directory'
  point P0-prerequisites
  command -v python3 >/dev/null
  docker info >/dev/null
  test -r "$SIMGHEF_API_ENV_FILE"
  docker network inspect simghef_default >/dev/null
  docker inspect simghef-api simghef-multisite-api >/dev/null
  python3 scripts/inspect-release-workers.py --inventory
  cat > release-images.yml <<YAML
services:
  api:
    image: simghef-release-api:$release
  simghef-web:
    image: simghef-release-simghef:$release
  edughef-web:
    image: simghef-release-edughef:$release
  conferences-web:
    image: simghef-release-conferences:$release
YAML
  # Config may contain secrets: retain only in a private file, never stdout.
  "${compose[@]}" config --quiet
  point P1-build
  "${compose[@]}" build > build.private.log 2>&1
  point P2-image-and-config-validation
  docker run --rm --network none --env-file "$SIMGHEF_API_ENV_FILE"     -e NODE_ENV=production -e MAIL_WORKER_ENABLED=false     --entrypoint node "simghef-release-api:$release" checkProductionConfig.js
  # Boot the actual image with no DB/SMTP network and no persistent mounts.
  smoke="simghef-release-smoke-$release"
  docker run -d --name "$smoke" --label purpose=release-smoke --network none     --env-file "$SIMGHEF_API_ENV_FILE" -e NODE_ENV=production -e MAIL_WORKER_ENABLED=false     "simghef-release-api:$release" >/dev/null
  smoke_created=yes
  smoke_ok=no
  for attempt in $(seq 1 30); do
    if docker exec "$smoke" node -e "fetch('http://127.0.0.1:3000/health').then(async r=>{const h=await r.json();process.exit(r.ok&&h.mailWorkerEnabled===false?0:1)}).catch(()=>process.exit(1))" >/dev/null 2>&1; then
      smoke_ok=yes; break
    fi
    sleep 1
  done
  docker rm -f "$smoke" >/dev/null
  smoke_created=no
  [ "$smoke_ok" = yes ] || fail 'Image smoke test failed'
  point P3-backup-proof
  # Values are paths/digests, never credentials; shell does not source evidence.
  python3 scripts/verify-release-backup.py "$3" "$4" "$5"
  printf '%s\n%s\n%s\n' "$3" "$4" "$5" > backup-reference
  # Save previous immutable image IDs before candidate recreation.
  docker inspect --format '{{.Name}} {{.Image}}' simghef-api simghef-multisite-api     simghef-multisite-simghef-web simghef-multisite-edughef-web     simghef-multisite-conferences-web > previous-images.txt
  echo prepared > release-state
  point PREPARED-no-services-stopped
  ;;
activate)
  [ "$(cat release-state)" = prepared ] || fail 'Expected prepared state'
  # Attestation covers maintenance routes, root cron/external automations, prior
  # release/config/documents recovery bundle, and retirement of the legacy API.
  [ "${RELEASE_MAINTENANCE_APPROVED:-}" = yes ] || fail 'Maintenance and legacy retirement not approved'
  { IFS= read -r backup_file; IFS= read -r backup_hash; IFS= read -r backup_proof; } < backup-reference
  python3 scripts/verify-release-backup.py "$backup_file" "$backup_hash" "$backup_proof"
  point P4-stop-both-APIs
  quiesced=yes
  docker stop --time 60 simghef-api simghef-multisite-api >/dev/null
  for api in simghef-api simghef-multisite-api; do
    [ "$(docker inspect --format '{{.State.Running}}' "$api")" = false ] || fail 'API not stopped'
  done
  python3 scripts/inspect-release-workers.py --require-disabled
  # Read-only state check: do not reset stuck processing tasks or replay mail.
  [ "$(docker exec simghef-postgres psql -X -At -U simghef -d simghef -c "select count(*) from outbound_mail_jobs where status='processing'")" = 0 ] || fail 'Processing jobs require manual reconciliation'
  point P5-migrate
  echo migration-started > release-state
  ALLOW_RELEASE_MIGRATIONS=yes bash scripts/apply-release-migrations.sh
  docker exec -i simghef-postgres psql -X -v ON_ERROR_STOP=1 -U simghef -d simghef < scripts/release-schema-check.sql > schema-check.private.log 2>&1
  point P6-start-without-worker
  "${compose[@]}" up -d --no-build api simghef-web edughef-web conferences-web > start.private.log 2>&1
  for attempt in $(seq 1 30); do
    if health false >/dev/null 2>&1; then break; fi
    sleep 1
  done
  health false
  python3 scripts/inspect-release-workers.py --require-disabled
  for port in 8083 8081 8082; do curl --fail --silent --output /dev/null "http://127.0.0.1:$port/"; done
  echo healthy-worker-disabled > release-state
  quiesced=no
  point P7-await-functional-approval-worker-disabled
  ;;
accept)
  [ "$(cat release-state)" = healthy-worker-disabled ] || fail 'Candidate not healthy'
  [ "${RELEASE_FUNCTIONAL_APPROVAL:-}" = yes ] || fail 'External HTTPS, authorization and rollback checks not accepted'
  [ "$(docker inspect --format '{{.State.Running}}' simghef-api)" = false ] || fail 'Legacy API running'
  health false
  python3 scripts/inspect-release-workers.py --require-disabled
  point P8-enable-single-worker
  quiesced=yes
  export MAIL_WORKER_ENABLED=true
  "${compose[@]}" up -d --no-build --no-deps api > worker-start.private.log 2>&1
  for attempt in $(seq 1 30); do
    if health true >/dev/null 2>&1; then break; fi
    sleep 1
  done
  health true
  python3 scripts/inspect-release-workers.py --require-single-enabled
  echo accepted > release-state
  quiesced=no
  point P9-accepted-monitor-processing-and-mail
  ;;
*) fail 'Unknown phase' ;;
esac
