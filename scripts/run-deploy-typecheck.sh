#!/usr/bin/env bash
set -euo pipefail

readonly KNOWN_TYPESCRIPT_DIAGNOSTIC_COUNT=0
readonly KNOWN_TYPESCRIPT_DIAGNOSTIC_FINGERPRINT='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

report_log="$(mktemp)"
cleanup() {
  rm -f "$report_log"
}
trap cleanup EXIT

if npm run typecheck:report >"$report_log" 2>&1; then
  report_status=0
else
  report_status=$?
fi

cat "$report_log"

reported_count="$(sed -n 's/^TypeScript debt report: \([0-9][0-9]*\) diagnostic(s) across .*/\1/p' "$report_log")"
reported_fingerprint="$(sed -n 's/^TypeScript debt fingerprint: \([[:xdigit:]]\{64\}\)$/\1/p' "$report_log")"
reported_completion="$(sed -n 's/^TypeScript report execution: \(complete\)$/\1/p' "$report_log")"

if [ "$report_status" -eq 0 ] &&
  [ "$reported_count" = "$KNOWN_TYPESCRIPT_DIAGNOSTIC_COUNT" ] &&
  [ "$reported_fingerprint" = "$KNOWN_TYPESCRIPT_DIAGNOSTIC_FINGERPRINT" ] &&
  [ "$reported_completion" = 'complete' ]; then
  echo "TypeScript validation passed with zero approved diagnostics."
  exit 0
fi

echo "TypeScript validation result differs from the zero-diagnostic baseline; deployment is blocked."
exit 1
