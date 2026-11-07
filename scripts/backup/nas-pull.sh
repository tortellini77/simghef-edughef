#!/bin/bash
# Run as the existing NAS admin account from DSM Task Scheduler, daily at 03:00.
set -euo pipefail
umask 077
root='/volume1/DOCUMENTS DE TRAVAIL/Simghef-backup/periodic'
control='/volume1/DOCUMENTS DE TRAVAIL/Simghef-backup/.automation'
mkdir -p "$root/daily" "$root/weekly" "$root/quarantine"
# mkdir is portable to the older DSM without relying on flock.
mkdir /tmp/simghef-nas-backup.lock 2>/dev/null || { echo 'Another NAS copy is running' >&2; exit 75; }
quarantine() {
 destination="$root/quarantine/$2-$(date -u +%s)"
 mv "$1" "$destination"
 touch "$destination"
}
work=$(mktemp -d "$root/.incoming-XXXXXXXX")
cleanup() {
 status=$?
 rm -rf -- "$work" "$root/.weekly-new"
 rmdir /tmp/simghef-nas-backup.lock
 if [ "$status" -ne 0 ]; then
  printf '%s NAS_COPY_FAILED exit=%s\n' "$(date -Iseconds)" "$status" > "$root/last-failure.txt"
 fi
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
ssh -T -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
 -o ConnectTimeout=20 -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
 -o "UserKnownHostsFile=\"$control/known_hosts\"" -i "$control/pull.key" \
 simghef@192.168.0.136 > "$work/transfer.tar"
# Only the three flat files of this format may be extracted.
[ "$(tar -tf "$work/transfer.tar" | LC_ALL=C sort)" = "$(printf '%s\n' SHA256SUMS manifest.json recovery.tar.cms | LC_ALL=C sort)" ]
tar -tvf "$work/transfer.tar" | awk 'substr($1,1,1)!="-" {exit 1}'
tar -xf "$work/transfer.tar" -C "$work"
[ -f "$work/recovery.tar.cms" ] && [ ! -L "$work/recovery.tar.cms" ]
[ -f "$work/manifest.json" ] && [ ! -L "$work/manifest.json" ]
[ -f "$work/SHA256SUMS" ] && [ ! -L "$work/SHA256SUMS" ]
[ "$(wc -l < "$work/SHA256SUMS" | tr -d ' ')" = 2 ]
# Reject checksum paths from an unexpected/corrupt transfer.
awk 'length($1)!=64 || $1 ~ /[^a-f0-9]/ || ($2!="recovery.tar.cms" && $2!="manifest.json") {exit 1}' "$work/SHA256SUMS"
[ "$(awk '{print $2}' "$work/SHA256SUMS" | LC_ALL=C sort)" = "$(printf '%s\n' manifest.json recovery.tar.cms | LC_ALL=C sort)" ]
(cd "$work" && sha256sum -c SHA256SUMS)
# A dated server export plus its verified hash forms the copy identity.
snapshot=$(sed -n 's/.*"snapshot_id": "\([0-9]*T[0-9]*Z\)".*/\1/p' "$work/manifest.json")
[[ "$snapshot" =~ ^[0-9]{8}T[0-9]{6}Z$ ]]
day=${snapshot:0:8}
[ "$day" = "$(date -u +%Y%m%d)" ] || { echo 'Server backup is not from today' >&2; exit 65; }
rm "$work/transfer.tar"
# Verify once more at its final location after the atomic rename.
if [ -d "$root/daily/$day" ]; then
 quarantine "$root/daily/$day" "replaced-$day"
fi
mv "$work" "$root/daily/$day"
(cd "$root/daily/$day" && sha256sum -c SHA256SUMS)
# One point per ISO week, refreshed after a verified daily copy. Hardlinks do not
# duplicate archive bytes, and removal of a daily name leaves the weekly intact.
week=$(date -u +%G-W%V)
rm -rf -- "$root/.weekly-new"
cp -al "$root/daily/$day" "$root/.weekly-new"
if [ -d "$root/weekly/$week" ]; then
 quarantine "$root/weekly/$week" "weekly-$week"
fi
mv "$root/.weekly-new" "$root/weekly/$week"
# Quarantine only our managed dated directories, never the manual recovery files.
for tier in daily weekly; do
 if [ "$tier" = daily ]; then keep=7; pattern='^[0-9]{8}$'; else keep=4; pattern='^[0-9]{4}-W[0-9]{2}$'; fi
 count=0
 while IFS= read -r name; do
  [[ "$name" =~ $pattern ]] || continue
  count=$((count+1))
  if [ "$count" -gt "$keep" ]; then
   quarantine "$root/$tier/$name" "$tier-$name"
  fi
 done < <(ls -1 "$root/$tier" | LC_ALL=C sort -r)
done
# The quarantine clock starts when a version leaves rotation, not at snapshot time.
# Touch directories so their age reflects that transition.
find "$root/quarantine" -mindepth 1 -maxdepth 1 -type d ! -name '.held-*' \
 -mtime +30 -exec rm -rf -- {} +
printf '%s VERIFIED snapshot=%s retention=7_daily_4_weekly quarantine=30_days\n' "$(date -Iseconds)" "$snapshot" > "$root/last-success.txt.tmp"
mv "$root/last-success.txt.tmp" "$root/last-success.txt"
cat "$root/last-success.txt"
