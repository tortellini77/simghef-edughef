#!/usr/bin/env bash
set -euo pipefail

readonly KNOWN_TYPESCRIPT_DIAGNOSTIC_COUNT=108
readonly KNOWN_TYPESCRIPT_DIAGNOSTIC_FINGERPRINT='f7e718f3e17e1240387afc6233bc4052f7943516bd3e9385e3c5233c1aeced11'

report_log="$(mktemp)"
cleanup() {
  rm -f "$report_log"
}
trap cleanup EXIT

if npm run typecheck:report >"$report_log" 2>&1; then
  cat "$report_log"
  echo "TypeScript validation passed with no diagnostics."
  exit 0
else
  report_status=$?
fi

cat "$report_log"

reported_count="$(sed -n 's/^TypeScript debt report: \([0-9][0-9]*\) diagnostic(s) across .*/\1/p' "$report_log")"
reported_fingerprint="$(sed -n 's/^TypeScript debt fingerprint: \([[:xdigit:]]\{64\}\)$/\1/p' "$report_log")"
reported_completion="$(sed -n 's/^TypeScript report execution: \(complete\)$/\1/p' "$report_log")"

if [ "$report_status" -eq 1 ] &&
  [ "$reported_count" = "$KNOWN_TYPESCRIPT_DIAGNOSTIC_COUNT" ] &&
  [ "$reported_fingerprint" = "$KNOWN_TYPESCRIPT_DIAGNOSTIC_FINGERPRINT" ] &&
  [ "$reported_completion" = 'complete' ]; then
  echo "WARNING: allowing the approved temporary TypeScript debt (${reported_count} diagnostics)."
  echo "Any diagnostic count or fingerprint change blocks deployment."
  exit 0
fi

echo "TypeScript diagnostics differ from the approved temporary baseline; deployment is blocked."
exit "$report_status"
