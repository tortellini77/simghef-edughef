#!/usr/bin/env bash
set -euo pipefail
case "${1:---plan}" in
 --plan)
  echo 'No action: inspect DNAT -> snapshot -> check syntax -> test rollback timer -> arm 300s rollback -> filter -> Mac HTTPS/direct tests -> explicit confirmation.'
  exit 0 ;;
 --inspect|--diagnose|--apply) mode="$1" ;;
 *) echo 'Usage: network-guard.sh [--plan|--inspect|--diagnose|--apply]' >&2; exit 64 ;;
esac
cd "$(dirname "$0")/../.."
target=simghef-vm
helper=/home/simghef/.simghef-release-private/network-guard-admin.py
# New helper only, never an active service/configuration.
scp -o BatchMode=yes ops/release/network-guard-admin.py "$target:$helper"
digest=$(shasum -a 256 ops/release/network-guard-admin.py | awk '{print $1}')
remote_digest=$(ssh -o BatchMode=yes "$target" "sha256sum '$helper'" | awk '{print $1}')
[ "$digest" = "$remote_digest" ] || { echo 'Helper digest mismatch' >&2; exit 65; }
if [ "$mode" = --inspect ] || [ "$mode" = --diagnose ]; then
 ssh -t "$target" "sudo python3 '$helper' ${mode#--}"
 exit $?
fi
# Prove Mac requests arrive from a different host, without displaying its address.
ssh -o BatchMode=yes "$target" 'python3 -c '"'"'import os,sys; ip=os.environ.get("SSH_CONNECTION","").split();sys.exit(0 if ip and ip[0] not in ("192.168.0.3","127.0.0.1","::1","192.168.0.136") else 1)'"'"''
https_check() {
 local host
 for host in simghef.tortellini.ovh edughef.tortellini.ovh edughef.conferences.tortellini.ovh; do
  curl --fail --silent --show-error --connect-timeout 4 --max-time 8    "https://$host/api/health" | python3 -c 'import sys,json; d=json.load(sys.stdin);sys.exit(0 if d.get("ok") is True and d.get("service")=="simghef-api" else 1)'
 done
}
https_check
# Baseline direct access must work, otherwise a failed route could masquerade as a block.
for port in 8081 8082 8083; do
 code=$(curl --silent --show-error --connect-timeout 3 --max-time 4   --output /dev/null --write-out '%{http_code}' "http://192.168.0.136:$port/api/health")
 [ "$code" = 200 ] || { echo 'Direct baseline not established; no rule applied' >&2; exit 65; }
done
id="$(date -u +%Y%m%dT%H%M%SZ)-$$"
retained=no
rollback_needed=no
cleanup() {
 status=$?
 if [ "$retained" = no ] && [ "$rollback_needed" = yes ]; then
  # No password captured or requested by this emergency attempt; timer is fallback.
  ssh -o BatchMode=yes -o ConnectTimeout=5 "$target" "sudo -n python3 '$helper' rollback '$id'" >/dev/null 2>&1 || true
  echo 'Not confirmed: rollback requested. If application occurred, the pre-armed 300-second timer remains the fallback.' >&2
 fi
 exit "$status"
}
trap cleanup EXIT
if ssh -t "$target" "sudo python3 '$helper' apply '$id'"; then
 rollback_needed=yes
else
 status=$?
 if [ "$status" = 65 ]; then
  echo 'Preflight refused before any new rule or timer; no rollback requested.' >&2
 else
  # A lost SSH session can hide successful application: keep rollback fallback.
  rollback_needed=yes
 fi
 exit "$status"
fi
https_check
for port in 8081 8082 8083; do
 # New curl process = new TCP flow; an HTTP 403 is not a network block.
 if curl --silent --connect-timeout 3 --max-time 4 --output /dev/null    "http://192.168.0.136:$port/api/health"; then
  echo "Direct access still reachable on $port; rollback" >&2
  exit 65
 else
  result=$?
  [ "$result" = 28 ] || [ "$result" = 7 ] || { echo 'Inconclusive direct test; rollback' >&2; exit 65; }
 fi
done
# Recheck after direct tests, so an unrelated outage cannot pass validation.
https_check
printf 'HTTPS NAS OK; three direct ports blocked. Type CONSERVER to retain, otherwise rollback: '
IFS= read -r answer
[ "$answer" = CONSERVER ] || exit 65
ssh -t "$target" "sudo python3 '$helper' confirm '$id'"
retained=yes
echo 'VALIDATED: runtime filter retained. No deployment, migration or service restart. Boot persistence not configured.'
