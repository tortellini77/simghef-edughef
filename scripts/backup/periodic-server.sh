#!/usr/bin/env bash
# Invoked locally by cron; the NAS SSH key may only read the published transfer.
set -euo pipefail
umask 077
root=/srv/simghef/backups/periodic
scripts=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$root"
exec 9>"$root/run.lock"
flock -n 9 || { echo 'A backup is already running' >&2; exit 75; }
work=$(mktemp -d "$root/.building-XXXXXXXX")
bundle=
sql_backup="/srv/simghef/backups/simghef-periodic-$(date -u +%Y%m%dT%H%M%SZ)-$$.sql.gz"
cleanup() {
  status=$?
  if [ "$status" -ne 0 ] && [ -f "$work/snapshot.private.log" ]; then
    tail -n 100 "$work/snapshot.private.log" > "$root/last-failure.private.log"
  fi
  rm -rf -- "$work"
  rm -f -- "$sql_backup"
  if [ -n "$bundle" ] && [[ "$bundle" =~ ^/srv/simghef/backups/recovery-[A-Za-z0-9]+$ ]]; then
    rm -rf -- "$bundle"
  fi
  if [ "$status" -ne 0 ]; then
    printf '%s backup_failed exit=%s\n' "$(date -Is)" "$status" > "$root/last-failure.txt"
  fi
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
[ -s /srv/simghef/backups/simghef-recovery-public.cert.pem ]
[ "$(df -Pk "$root" | awk 'NR==2 {print $4}')" -ge 5242880 ]
# Includes isolated PostgreSQL/API/frontend restore with SMTP disabled.
SIMGHEF_SNAPSHOT_SQL="$sql_backup" timeout --signal=TERM --kill-after=30s 600s bash "$scripts/coordinated-snapshot.sh" > "$work/snapshot.private.log" 2>&1
bundle=$(python3 - "$work/snapshot.private.log" <<'PY'
import json,re,sys
for line in open(sys.argv[1]):
 try: value=json.loads(line)
 except ValueError: continue
 if value.get('recovery_bundle_verified') is True:
  path=value['location']
  assert re.fullmatch(r'/srv/simghef/backups/recovery-[A-Za-z0-9]+',path)
  assert value['restoration']=='passed' and value['three_frontends_and_api_proxy']=='passed'
  print(path)
  break
else: raise SystemExit('No successful restoration proof')
PY
)
[ ! -e "$bundle/INCOMPLETE" ]
# Keep the exact scripts alongside runtime/configuration in the encrypted bundle.
mkdir "$bundle/backup-scripts"
cp "$scripts"/*.sh "$bundle/backup-scripts/"
tar -C "$bundle" --exclude=documents-copy -cf - . |
  openssl cms -encrypt -stream -binary -aes-256-gcm -outform DER \
  -out "$work/recovery.tar.cms" /srv/simghef/backups/simghef-recovery-public.cert.pem
python3 - "$bundle" "$work" <<'PY'
import datetime,hashlib,json,pathlib,sys
bundle,root=map(pathlib.Path,sys.argv[1:]); proof=json.loads((bundle/'verification.json').read_text())
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
 return h.hexdigest()
now=datetime.datetime.now(datetime.timezone.utc)
manifest={'format_version':1,'created_at':now.isoformat(),'snapshot_id':now.strftime('%Y%m%dT%H%M%SZ'),
 'archive':'recovery.tar.cms','cipher_sha256':sha(root/'recovery.tar.cms'),
 'size_bytes':(root/'recovery.tar.cms').stat().st_size,'encryption':'CMS AES-256-GCM',
 'source_restore':'passed','database_migrations':proof['api_checks']['migrations'],
 'application_restore_seconds':proof['application_restore_seconds'],
 'limitations':proof['limitations'],'private_key_location':'separate from NAS and application server'}
(root/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
(root/'SHA256SUMS').write_text(''.join(f'{sha(root/name)}  {name}\n' for name in ['recovery.tar.cms','manifest.json']))
print('SNAPSHOT_VERIFIED',manifest['snapshot_id'],manifest['cipher_sha256'])
PY
# An incomplete transfer never replaces the previous successful export.
rm "$work/snapshot.private.log"
(cd "$work" && tar -cf "$root/transfer.tar.partial" recovery.tar.cms manifest.json SHA256SUMS)
mv "$root/transfer.tar.partial" "$root/current-transfer.tar"
cp "$work/manifest.json" "$root/last-success.json.tmp"
mv "$root/last-success.json.tmp" "$root/last-success.json"
printf '%s backup_verified_and_published\n' "$(date -Is)"
