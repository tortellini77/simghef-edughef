#!/usr/bin/env bash
set -euo pipefail

readonly KNOWN_TYPESCRIPT_DIAGNOSTIC_COUNT=204
readonly KNOWN_TYPESCRIPT_DIAGNOSTIC_FINGERPRINT='9bbbca323b3f4c35776d9924195b34b0934671a0d572c4ce3cd132a220166aad'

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
