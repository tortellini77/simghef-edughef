#!/bin/bash
set -euo pipefail
root='/volume1/DOCUMENTS DE TRAVAIL/Simghef-backup/periodic'
[ -s "$root/last-success.txt" ] || { echo 'ALERTE SIMGHEF : aucune copie NAS reussie'; exit 1; }
now=$(date -u +%s)
last=$(stat -c %Y "$root/last-success.txt")
age=$((now-last))
[ "$age" -ge -300 ] && [ "$age" -le 88200 ] || { echo 'ALERTE SIMGHEF : aucune copie NAS recente (plus de 24 h 30)'; exit 1; }
snapshot=$(sed -n 's/.*snapshot=\([0-9]*T[0-9]*Z\).*/\1/p' "$root/last-success.txt")
[[ "$snapshot" =~ ^[0-9]{8}T[0-9]{6}Z$ ]]
(cd "$root/daily/${snapshot:0:8}" && sha256sum -c SHA256SUMS)
echo 'SIMGHEF : derniere copie NAS presente, recente et integre'
