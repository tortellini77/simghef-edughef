#!/usr/bin/env bash
set -euo pipefail
umask 077
[ "${ALLOW_SERVER_RECOVERY_TEST:-}" = yes ] || { echo 'Recovery test gate closed'; exit 64; }
backup=${1:?Provide an existing server SQL gzip backup}
[[ "$backup" =~ ^/srv/simghef/backups/[a-zA-Z0-9_.-]+\.sql\.gz$ ]] || { echo 'STOP: unexpected backup location'; exit 64; }
env_file=/srv/simghef-multisite/ops/docker/api.env
[ -f "$backup" ] && [ ! -L "$backup" ] && [ -r "$env_file" ]
[ "$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)" -ge 1536 ]
[ "$(df -Pk /srv/simghef/backups | awk 'NR==2 {print $4}')" -ge 5242880 ]
bundle=$(mktemp -d /srv/simghef/backups/recovery-XXXXXXXX)
chmod 700 "$bundle"
touch "$bundle/INCOMPLETE"
pg_test="simghef-recovery-pg-${bundle##*-}"
api_test="simghef-recovery-api-${bundle##*-}"
pg_created=no
api_created=no
web_created=no
web_test="simghef-recovery-web-${bundle##*-}"
cleanup() {
  if [ "$web_created" = yes ]; then docker rm -f "$web_test" >/dev/null 2>&1 || true; fi
  if [ "$api_created" = yes ]; then docker rm -f "$api_test" >/dev/null 2>&1 || true; fi
  if [ "$pg_created" = yes ]; then docker rm -f "$pg_test" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
recovery_started=$(date +%s)
expected_migrations=$(docker exec simghef-postgres psql -XAt -U simghef -d simghef -c "select count(*) from schema_migrations")
[[ "$expected_migrations" =~ ^[0-9]+$ ]]
names=(simghef-postgres simghef-multisite-api simghef-multisite-simghef-web simghef-multisite-edughef-web simghef-multisite-conferences-web)
docker inspect --format '{{.Name}} {{.Id}} {{.State.Running}} {{.State.StartedAt}} {{.Image}}' "${names[@]}" > "$bundle/production-before.private.txt"
# Private runtime descriptors retain exact database/container configuration.
docker inspect "${names[@]}" > "$bundle/containers.private.json"
python3 - "$bundle" <<'PYR'
import json,pathlib,sys
root=pathlib.Path(sys.argv[1]); containers=json.loads((root/'containers.private.json').read_text())
roles={'simghef-multisite-api':'api','simghef-multisite-simghef-web':'simghef-web','simghef-multisite-edughef-web':'edughef-web','simghef-multisite-conferences-web':'conferences-web'}
lines=['services:']
for item in containers:
 name=item['Name'].lstrip('/')
 if name in roles: lines += ['  '+roles[name]+':','    image: '+item['Image']]
 if name == 'simghef-multisite-api':
  env=item['Config']['Env']
  if any('\n' in value or '\r' in value for value in env): raise SystemExit('Unsupported multiline runtime environment')
  (root/'runtime-api.env').write_text('\n'.join(env)+'\n')
(root/'recovery-images.yml').write_text('\n'.join(lines)+'\n')
PYR
pg_image=$(docker inspect --format '{{.Image}}' simghef-postgres)
api_image=$(docker inspect --format '{{.Image}}' simghef-multisite-api)
for image in "$pg_image" "$api_image"; do [[ "$image" =~ ^sha256:[a-f0-9]{64}$ ]]; done
source_hash=$(sha256sum "$backup" | cut -d ' ' -f 1)
env_hash=$(sha256sum "$env_file" | cut -d ' ' -f 1)
cp "$backup" "$bundle/database.sql.gz"
cp "$env_file" "$bundle/api.env"
compose_dir=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' simghef-multisite-api)
[[ "$compose_dir" == /srv/simghef-releases/*/ops/docker ]]
cp "$compose_dir/docker-compose.multisite.yml" "$bundle/docker-compose.multisite.yml"
if [ "$(docker inspect --format '{{.State.Running}}' simghef-multisite-api)" = true ]; then
  docker exec simghef-multisite-api tar -C /app/generated-documents -czf - . > "$bundle/generated-documents.tar.gz"
else
  # A maintenance wrapper can stop writes, dump SQL and copy the same files.
  mkdir "$bundle/documents-copy"
  docker cp simghef-multisite-api:/app/generated-documents/. "$bundle/documents-copy/"
  tar -C "$bundle/documents-copy" -czf "$bundle/generated-documents.tar.gz" .
fi
mapfile -t images < <(docker inspect --format '{{.Image}}' "${names[@]}" | sort -u)
docker image save "${images[@]}" | nice -n 10 gzip -1 > "$bundle/images.tar.gz"
gzip -t "$bundle/database.sql.gz" "$bundle/generated-documents.tar.gz" "$bundle/images.tar.gz"
tar -tzf "$bundle/images.tar.gz" > "$bundle/image-index.private.txt"
grep -q 'manifest.json' "$bundle/image-index.private.txt"
[ "$(sha256sum "$bundle/database.sql.gz" | cut -d ' ' -f 1)" = "$source_hash" ]
[ "$(sha256sum "$bundle/api.env" | cut -d ' ' -f 1)" = "$env_hash" ]
# Reload the saved exact image IDs. No application tag or running container is changed.
docker image load -i "$bundle/images.tar.gz" > "$bundle/image-load.private.log" 2>&1
password=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
docker run --rm -d --name "$pg_test" --label purpose=simghef-recovery-test --network none --cpus=0.6 --memory=640m --memory-swap=640m --restart=no --tmpfs /var/lib/postgresql/data:rw,size=480m,mode=0700 -e POSTGRES_PASSWORD="$password" -e POSTGRES_DB=simghef_recovery_test "$pg_image" >/dev/null
pg_created=yes
for attempt in $(seq 1 60); do
  if docker exec "$pg_test" pg_isready -U postgres -d simghef_recovery_test >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec -e AUDIT_PASSWORD="$password" "$pg_test" bash -c 'psql -X -v ON_ERROR_STOP=1 -U postgres -d simghef_recovery_test -c "create role simghef login password '\''${AUDIT_PASSWORD}'\'';"' > "$bundle/database-restore.private.log" 2>&1
gzip -dc "$bundle/database.sql.gz" | docker exec -i "$pg_test" psql -X -v ON_ERROR_STOP=1 -U postgres -d simghef_recovery_test >> "$bundle/database-restore.private.log" 2>&1
# API shares the test DB's loopback-only network namespace; it has no outside route.
docker run --rm -d --name "$api_test" --label purpose=simghef-recovery-test --network "container:$pg_test" --cpus=0.3 --memory=256m --memory-swap=256m --restart=no --tmpfs /app/generated-documents:rw,size=64m,mode=0755 --env-file "$bundle/runtime-api.env" -e NODE_ENV=production -e MAIL_WORKER_ENABLED=false -e PORT=3000 -e DATABASE_URL="postgresql://simghef:$password@127.0.0.1:5432/simghef_recovery_test" "$api_image" >/dev/null
api_created=yes
gzip -dc "$bundle/generated-documents.tar.gz" | docker exec -u 0 -i "$api_test" tar -C /app/generated-documents -xf -
docker exec -u 0 "$api_test" chown -R appuser:appgroup /app/generated-documents
for attempt in $(seq 1 60); do
  if docker exec "$api_test" node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then break; fi
  sleep 1
done
# Use a synthetic admin only inside the restored copy. No real credential is read.
docker exec -e AUDIT_EXPECTED_MIGRATIONS="$expected_migrations" -e AUDIT_LOGIN_PASSWORD="$password" -i "$api_test" node --input-type=module > "$bundle/api-test.private.log" 2>&1 <<'JS'
import assert from 'node:assert/strict';
import pg from 'pg';
import { hashPassword } from './securityUtils.js';
const pool=new pg.Pool({ connectionString:process.env.DATABASE_URL });
try {
 const health=await (await fetch('http://127.0.0.1:3000/health')).json();
 assert.equal(health.mailWorkerEnabled,false);
 const schema=await pool.query("select (select count(*)::int from pg_tables where schemaname='public') as tables,(select count(*)::int from schema_migrations) as migrations,(select count(*)::int from pg_constraint where connamespace='public'::regnamespace and not convalidated) as invalid_constraints,(select count(*)::int from pg_index i join pg_class c on c.oid=i.indexrelid where c.relnamespace='public'::regnamespace and (not i.indisvalid or not i.indisready)) as invalid_indexes");
 assert.equal(schema.rows[0].migrations,Number(process.env.AUDIT_EXPECTED_MIGRATIONS));assert.equal(schema.rows[0].invalid_constraints,0);assert.equal(schema.rows[0].invalid_indexes,0);
 await pool.query("insert into admin_accounts(username,role,label,password_hash) values($1,'admin','Recette isolée',$2) on conflict(username) do update set password_hash=excluded.password_hash",['audit-recovery-only',hashPassword(process.env.AUDIT_LOGIN_PASSWORD)]);
 const login=await fetch('http://127.0.0.1:3000/admin/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'audit-recovery-only',password:process.env.AUDIT_LOGIN_PASSWORD})});assert.equal(login.status,200);
 const cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
 const context=await fetch('http://127.0.0.1:3000/client-context',{headers:{cookie}});assert.equal((await context.json()).adminSession.username,'audit-recovery-only');assert.equal(context.headers.getSetCookie().length,0);
 assert.equal((await fetch('http://127.0.0.1:3000/db-health',{headers:{cookie}})).status,200);
 const catalog=await fetch('http://127.0.0.1:3000/formations');assert.equal(catalog.status,200);assert.equal((await catalog.json()).ok,true);
 console.log(JSON.stringify({api_authentication:'passed',admin_bootstrap:'passed',database_access:'passed',public_catalog:'passed',mail_worker_enabled:false,...schema.rows[0]}));
} finally {await pool.end();}
JS
# Verify all three saved frontends, one at a time, in the same isolated namespace.
for source in simghef-multisite-simghef-web simghef-multisite-edughef-web simghef-multisite-conferences-web; do
  web_image=$(docker inspect --format '{{.Image}}' "$source")
  [[ "$web_image" =~ ^sha256:[a-f0-9]{64}$ ]]
  docker run --rm -d --name "$web_test" --label purpose=simghef-recovery-test --network "container:$pg_test" --cpus=0.1 --memory=128m --memory-swap=128m --restart=no -e NGINX_API_UPSTREAM=127.0.0.1:3000 "$web_image" >/dev/null
  web_created=yes
  for attempt in $(seq 1 40); do
    if docker exec "$api_test" node -e "fetch('http://127.0.0.1/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then break; fi
    sleep 0.5
  done
  case "$source" in
    simghef-multisite-simghef-web) public_host=simghef.tortellini.ovh ;;
    simghef-multisite-edughef-web) public_host=edughef.tortellini.ovh ;;
    simghef-multisite-conferences-web) public_host=edughef.conferences.tortellini.ovh ;;
  esac
  docker exec -e AUDIT_PUBLIC_HOST="$public_host" -i "$api_test" node --input-type=module >> "$bundle/frontend-tests.private.log" 2>&1 <<'JSWEB'
import assert from 'node:assert/strict';
import http from 'node:http';
const request=(path,headers={})=>new Promise((resolve,reject)=>{
 const req=http.request({hostname:'127.0.0.1',port:80,path,headers},res=>{
  let body='';res.setEncoding('utf8');res.on('data',chunk=>{body+=chunk;});res.on('end',()=>resolve({status:res.statusCode,body}));
 });req.on('error',reject);req.end();
});
assert.equal((await request('/')).status,200);
assert.equal((await request('/api/health')).status,400);
const headers={Host:process.env.AUDIT_PUBLIC_HOST,'X-Forwarded-Proto':'https','X-Forwarded-For':'198.51.100.10'};
const response=await request('/api/health',headers);assert.equal(response.status,200);assert.equal(JSON.parse(response.body).mailWorkerEnabled,false);
assert.equal((await request('/api/health',{...headers,Host:'attacker.invalid'})).status,421);
assert.equal((await request('/api/health',{...headers,'X-Forwarded-For':'198.51.100.10, 198.51.100.11'})).status,400);
console.log('PASS isolated frontend and protected API proxy');
JSWEB
  docker rm -f "$web_test" >/dev/null
  web_created=no
done
unset password
[ "$(sha256sum "$env_file" | cut -d ' ' -f 1)" = "$env_hash" ]
[ "$(sha256sum "$backup" | cut -d ' ' -f 1)" = "$source_hash" ]
docker inspect --format '{{.Name}} {{.Id}} {{.State.Running}} {{.State.StartedAt}} {{.Image}}' "${names[@]}" > "$bundle/production-after.private.txt"
cmp -s "$bundle/production-before.private.txt" "$bundle/production-after.private.txt"
docker rm -f "$api_test" "$pg_test" >/dev/null
api_created=no
pg_created=no
chmod 600 "$bundle"/*
if [ -d "$bundle/documents-copy" ]; then chmod 700 "$bundle/documents-copy"; fi
python3 - "$bundle" "$source_hash" "$recovery_started" <<'PY'
import datetime,json,pathlib,sys,hashlib
root=pathlib.Path(sys.argv[1]); api=None
for line in reversed((root/'api-test.private.log').read_text().splitlines()):
 try: value=json.loads(line)
 except ValueError: continue
 if isinstance(value,dict) and value.get('api_authentication')=='passed': api=value; break
if api is None: raise SystemExit('No successful isolated API verification record')
checksums={}
for name in ['database.sql.gz','api.env','docker-compose.multisite.yml','images.tar.gz','generated-documents.tar.gz','containers.private.json','recovery-images.yml','runtime-api.env']:
 h=hashlib.sha256()
 with (root/name).open('rb') as stream:
  for chunk in iter(lambda:stream.read(1024*1024),b''):h.update(chunk)
 checksums[name]=h.hexdigest()
manifest={'verified_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'location':str(root),'restoration':'passed','logical_integrity':'passed','application_restore_seconds':int(datetime.datetime.now(datetime.timezone.utc).timestamp())-int(sys.argv[3]),'backup_sha256':sys.argv[2],'postgres_major':16,'recovery_bundle_verified':True,'source_backup_and_configuration_unchanged':True,'production_container_identities_start_times_and_images_unchanged':True,'test_containers_removed':True,'external_network':'none','cpu_limit_total':1,'memory_limit_total_mib':1024,'three_frontends_and_api_proxy':'passed','api_checks':api,'release_gate_eligible':False,'limitations':['same server, no independent copy','use a fresh database snapshot before deployment; this script does not certify release freshness','not a full business acceptance or a measured global RTO','NAS proxy and privileged host network-guard files are outside this application bundle'],'checksums':checksums}
(root/'verification.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
(root/'INCOMPLETE').unlink()
print(json.dumps({key:value for key,value in manifest.items() if key!='checksums'},ensure_ascii=False))
PY
