#!/usr/bin/env bash
set -euo pipefail
# Default is deliberately offline. Nothing contacts the VM without --prepare.
case "${1:---plan}" in
  --plan)
    echo 'prepare: prerequisites -> images -> image/config validation -> backup proof'
    echo 'activate: stop both APIs -> migrate -> start with worker disabled -> health'
    echo 'accept: explicit functional approval -> enable single worker -> verify'
    exit 0 ;;
  --prepare) ;;
  *) echo 'Usage: deploy-multisite-to-vm.sh [--plan|--prepare]' >&2; exit 64 ;;
esac
[ "${ALLOW_RELEASE_EXECUTION:-}" = yes ] || { echo 'Release execution not authorized' >&2; exit 64; }
: "${BACKUP_FILE:?Existing recent backup required}"
: "${BACKUP_SHA256:?Verified SHA-256 required}"
: "${RESTORE_PROOF_FILE:?Operator-reviewed JSON evidence required on VM}"
for value in "$BACKUP_FILE" "$RESTORE_PROOF_FILE"; do
  [[ "$value" =~ ^/[-a-zA-Z0-9_./]+$ ]] || exit 64
done
[[ "$BACKUP_SHA256" =~ ^[a-f0-9]{64}$ ]] || exit 64
cd "$(dirname "$0")/.."
git diff --quiet HEAD -- .
# New source files must be committed too; archive is the exact Git tree.
[ -z "$(git ls-files --others --exclude-standard server/api scripts ops)" ] || {
  echo 'Commit all release source files before packaging' >&2; exit 65;
}
scripts/run-deploy-typecheck.sh
npm run lint
npm run test:server
npm run build
release=$(git rev-parse HEAD)
stage="/srv/simghef-releases/$release"
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
git archive --format=tar HEAD | gzip > "$archive"
target="${VM_TARGET:-simghef-vm}"
ssh -o BatchMode=yes "$target" "test ! -e '$stage' && mkdir -p '$stage'"
scp -o BatchMode=yes "$archive" "$target:$stage/source.tar.gz"
ssh -o BatchMode=yes "$target" "cd '$stage' && tar -xzf source.tar.gz"
ssh -o BatchMode=yes "$target" "ALLOW_RELEASE_EXECUTION=yes bash '$stage/scripts/release-multisite-remote.sh' prepare '$stage' '$BACKUP_FILE' '$BACKUP_SHA256' '$RESTORE_PROOF_FILE'"
echo "PREPARED only. Activation is separate: $stage"
