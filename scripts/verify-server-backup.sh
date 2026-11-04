#!/usr/bin/env bash
set -euo pipefail
umask 077
backup=${1:?Provide an existing server SQL gzip backup}
[[ "$backup" =~ ^/srv/simghef/backups/[a-zA-Z0-9_.-]+\.sql\.gz$ ]] || { echo 'STOP: unexpected backup location'; exit 64; }
[ -f "$backup" ] && [ ! -L "$backup" ]
[ "$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)" -ge 1536 ] || { echo 'STOP: insufficient available memory'; exit 65; }
image=$(docker inspect --format '{{.Image}}' simghef-postgres)
[[ "$image" =~ ^sha256:[a-f0-9]{64}$ ]]
start=$(date +%s)
scratch=$(mktemp -d /tmp/simghef-audit-restore.XXXXXXXX)
container="simghef-audit-restore-${scratch##*.}"
created=no
cleanup() {
  if [ "$created" = yes ]; then docker rm -f "$container" >/dev/null 2>&1 || true; fi
  [ -n "$scratch" ] && [[ "$scratch" == /tmp/simghef-audit-restore.* ]] && rm -rf -- "$scratch"
}
trap cleanup EXIT
# Save only identities and start times, not environment variables or data.
docker inspect --format '{{.Name}} {{.Id}} {{.State.Running}} {{.State.StartedAt}}' simghef-postgres simghef-multisite-api simghef-multisite-simghef-web simghef-multisite-edughef-web simghef-multisite-conferences-web > "$scratch/before"
gzip -t "$backup"
python3 - "$backup" <<'PY'
import gzip,re,sys
with gzip.open(sys.argv[1],'rt',errors='replace') as stream:
 for line in stream:
  if re.match(r'^(CREATE DATABASE|\\connect\s)',line):
   raise SystemExit('STOP: backup changes database context; manual review required')
PY
before_hash=$(sha256sum "$backup" | cut -d ' ' -f 1)
password=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
docker run --rm -d --name "$container" --label purpose=simghef-audit-restore --network none --cpus=1 --memory=1g --memory-swap=1g --restart=no --tmpfs /var/lib/postgresql/data:rw,size=768m,mode=0700 -e POSTGRES_PASSWORD="$password" -e POSTGRES_DB=simghef_restore_audit "$image" >/dev/null
created=yes
unset password
ready=no
for attempt in $(seq 1 60); do
  if docker exec "$container" pg_isready -U postgres -d simghef_restore_audit >/dev/null 2>&1; then ready=yes; break; fi
  sleep 1
done
[ "$ready" = yes ] || { echo 'STOP: isolated PostgreSQL failed to start'; exit 65; }
docker exec "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d simghef_restore_audit -c 'create role simghef;' > "$scratch/restore.private.log" 2>&1
if ! gzip -dc "$backup" | docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d simghef_restore_audit >> "$scratch/restore.private.log" 2>&1; then
  echo 'STOP: isolated restore failed; no production state changed'; exit 65
fi
schema=$(docker exec "$container" psql -X -At -U postgres -d simghef_restore_audit -c "select (select count(*) from pg_tables where schemaname='public'), (select count(*) from schema_migrations), (select max(filename) from schema_migrations), (select count(*) from pg_constraint where connamespace='public'::regnamespace and not convalidated), (select count(*) from pg_index i join pg_class c on c.oid=i.indexrelid where c.relnamespace='public'::regnamespace and (not i.indisvalid or not i.indisready))")
IFS='|' read -r tables migrations latest invalid_constraints invalid_indexes <<< "$schema"
[ "$tables" -gt 0 ] && [ "$migrations" = 39 ] && [ "$latest" = 039_uploaded_asset_document_visibility.sql ] && [ "$invalid_constraints" = 0 ] && [ "$invalid_indexes" = 0 ]
after_hash=$(sha256sum "$backup" | cut -d ' ' -f 1)
[ "$before_hash" = "$after_hash" ]
docker inspect --format '{{.Name}} {{.Id}} {{.State.Running}} {{.State.StartedAt}}' simghef-postgres simghef-multisite-api simghef-multisite-simghef-web simghef-multisite-edughef-web simghef-multisite-conferences-web > "$scratch/after"
cmp -s "$scratch/before" "$scratch/after"
seconds=$(( $(date +%s) - start ))
# Remove the complete restored copy and private SQL log before reporting success.
docker rm -f "$container" >/dev/null
created=no
if docker inspect "$container" >/dev/null 2>&1; then echo 'STOP: test container still exists'; exit 65; fi
python3 - "$before_hash" "$tables" "$migrations" "$seconds" <<'PY'
import datetime,json,sys
print(json.dumps({'verified_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':'existing server backup','backup_sha256':sys.argv[1],'postgres_major':16,'restoration':'passed','public_tables':int(sys.argv[2]),'migration_entries':int(sys.argv[3]),'latest_migration':'039_uploaded_asset_document_visibility.sql','invalid_constraints':0,'invalid_indexes':0,'duration_seconds':int(sys.argv[4]),'backup_unchanged':True,'production_container_identities_and_start_times_unchanged':True,'test_container_removed':True,'network':'none','cpu_limit':1,'memory_limit_gib':1,'recovery_bundle_verified':False,'limitations':['same server; no independent copy','database restore only; no full configuration/image recovery exercise','technical integrity checks; not a complete business-data certification']},ensure_ascii=False))
PY
