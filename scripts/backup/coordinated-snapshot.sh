#!/usr/bin/env bash
set -euo pipefail
umask 077
api=simghef-multisite-api
backup=${SIMGHEF_SNAPSHOT_SQL:-"/srv/simghef/backups/simghef-completion-$(date -u +%Y%m%d-%H%M%S).sql.gz"}
[[ "$backup" =~ ^/srv/simghef/backups/simghef-[a-zA-Z0-9_.-]+\.sql\.gz$ ]]
[ ! -e "$backup" ]
resume=no
cleanup(){ if [ "$resume" = yes ]; then docker start "$api" >/dev/null; fi; }
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
[ "$(docker inspect --format '{{.State.Running}}' "$api")" = true ]
[ "$(docker exec simghef-postgres psql -XAt -U simghef -d simghef -c "select count(*) from outbound_mail_jobs where status='processing'")" = 0 ]
resume=yes
docker stop --time 60 "$api" >/dev/null
[ "$(docker exec simghef-postgres psql -XAt -U simghef -d simghef -c "select count(*) from outbound_mail_jobs where status='processing'")" = 0 ]
docker exec simghef-postgres pg_dump --lock-wait-timeout=10s -U simghef -d simghef | gzip > "$backup"
ALLOW_SERVER_RECOVERY_TEST=yes bash "$(dirname "$0")/verify-snapshot.sh" "$backup"
docker start "$api" >/dev/null
resume=no
for attempt in $(seq 1 40); do
 if docker exec "$api" node -e "fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then break; fi
 sleep 1
done
docker exec "$api" node -e "fetch('http://127.0.0.1:3000/health').then(async r=>{const v=await r.json();if(!r.ok||!v.mailWorkerEnabled)process.exit(1)})"
echo "COORDINATED_BACKUP $backup"
echo PREVIOUS_RUNTIME_RESUMED
