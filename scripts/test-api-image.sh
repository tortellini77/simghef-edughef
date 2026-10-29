#!/usr/bin/env bash
set -euo pipefail
umask 077
image=${1:?Local API image tag required}
endpoint=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
[[ "$endpoint" == unix://* && "${DOCKER_HOST:-unix://local}" == unix://* ]] || {
  echo 'Image smoke test requires a local Unix Docker endpoint' >&2; exit 64;
}
fixture=$(mktemp)
container=""
cleanup() {
  if [ -n "$container" ]; then docker rm -f "$container" >/dev/null 2>&1 || true; fi
  rm -f "$fixture"
}
trap cleanup EXIT
python3 - "$fixture" <<'PY'
import pathlib,secrets,sys
env={
 'NODE_ENV':'production','PORT':'3000','MAIL_WORKER_ENABLED':'false',
 'DATABASE_URL':'postgresql://fixture:fixture@127.0.0.1:1/simghef_test_unreachable',
 'APP_PUBLIC_BASE_URL':'https://fixture.invalid','CORS_ALLOWED_ORIGINS':'https://fixture.invalid',
 'SESSION_COOKIE_SECURE':'true','TRAINER_PASSWORD':secrets.token_urlsafe(32),
 'SMTP_HOST':'smtp.invalid','SMTP_FROM_EMAIL':'fixture@fixture.invalid',
}
for name in ['SESSION_SECRET','FOLLOW_UP_QUESTIONNAIRE_SECRET','REGISTRATION_APPROVAL_SECRET']:
 env[name]=secrets.token_urlsafe(40)
pathlib.Path(sys.argv[1]).write_text(''.join(k+'='+v+'\n' for k,v in env.items()))
PY
docker run --rm --network none --env-file "$fixture" "$image" node checkProductionConfig.js
if docker run --rm --network none -e NODE_ENV=production "$image" node checkProductionConfig.js >/dev/null 2>&1; then
  echo 'Invalid production configuration was accepted' >&2; exit 1
fi
container=$(docker run -d --network none --read-only --tmpfs /tmp   --cap-drop ALL --security-opt no-new-privileges --label purpose=OPS-RELEASE-1   --env-file "$fixture" "$image")
ready=no
for attempt in $(seq 1 30); do
  if docker exec "$container" node --input-type=module -e "
    const r=await fetch('http://127.0.0.1:3000/health'); const h=await r.json();
    if(!r.ok||h.ok!==true||h.mailWorkerEnabled!==false) process.exit(1);
  " >/dev/null 2>&1; then ready=yes; break; fi
  sleep 1
done
[ "$ready" = yes ] || { echo 'API image did not reach healthy state' >&2; exit 1; }
docker exec "$container" node --input-type=module -e "
  import fs from 'node:fs';
  for(const p of ['productionConfig.js','routeAuthorization.js','mailWorkerConfig.js']) {
    if(!fs.existsSync(p)) process.exit(1);
  }
  if(fs.readdirSync('.').some(p=>p.startsWith('.env')||p.endsWith('.test.js'))) process.exit(1);
"
echo 'API image startup, health, disabled worker, packaging and invalid-config rejection passed'
