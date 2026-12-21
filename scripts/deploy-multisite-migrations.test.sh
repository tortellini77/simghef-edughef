#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=multisite-migration-lib.sh
source "$repo_root/scripts/multisite-migration-lib.sh"

failures=0

assert_equals() {
  local expected="$1"
  local actual="$2"
  local message="$3"
  if [ "$expected" != "$actual" ]; then
    echo "not ok - $message" >&2
    echo "  expected: $expected" >&2
    echo "  actual:   $actual" >&2
    failures=$((failures + 1))
  else
    echo "ok - $message"
  fi
}

assert_status() {
  local expected="$1"
  local actual="$2"
  local message="$3"
  assert_equals "$expected" "$actual" "$message"
}

fixture_dir="$(mktemp -d "${TMPDIR:-/tmp}/simghef-multisite-migrations.XXXXXX")"
cleanup() { rm -rf "$fixture_dir"; }
trap cleanup EXIT

for filename in \
  029_qualiopi_evidence_items.sql \
  029_training_program_site_variant.sql \
  030_fix_site_variant_backfill.sql \
  030_qualiopi_evidence_stale_flag.sql \
  033_rename_soirees_to_conferences.sql \
  034_trainer_accounts_and_assignments.sql \
  035_training_sessions_meal_included.sql \
  036_outbound_mail_jobs_idempotency_and_retry.sql \
  037_repair_trainer_accounts_and_assignments.sql \
  038_outbound_mail_jobs_processing_lease.sql \
  039_uploaded_asset_document_visibility.sql \
  040_future_contract.sql
do
  : > "$fixture_dir/$filename"
done

all_project_migrations="$(list_all_sql_migrations "$repo_root/server/db/migrations" | sed 's#.*/##')"
# Discovery must return exactly the versioned migrations: none skipped, no stray file.
tracked_project_migrations="$(git -C "$repo_root" ls-files 'server/db/migrations/*.sql' | sed 's#.*/##' | LC_ALL=C sort)"
assert_equals "$tracked_project_migrations" "$all_project_migrations" "discovery returns exactly the versioned SQL migrations"
assert_equals "029_qualiopi_evidence_items.sql
029_training_program_site_variant.sql" "$(printf '%s\n' "$all_project_migrations" | grep '^029_')" "duplicate 029 prefixes retain full filenames and lexical order"
assert_equals "030_fix_site_variant_backfill.sql
030_qualiopi_evidence_stale_flag.sql" "$(printf '%s\n' "$all_project_migrations" | grep '^030_')" "duplicate 030 prefixes retain full filenames and lexical order"

forward_names="$(list_multisite_forward_migrations "$fixture_dir" | sed 's#.*/##')"
assert_equals "035_training_sessions_meal_included.sql
036_outbound_mail_jobs_idempotency_and_retry.sql
037_repair_trainer_accounts_and_assignments.sql
038_outbound_mail_jobs_processing_lease.sql
039_uploaded_asset_document_visibility.sql
040_future_contract.sql" "$forward_names" "forward discovery orders 035 through a future 040 and includes 039"

declare -a applied_names=()
declare -a recorded_names=()
declare -a applied_sql=()
applied_state=""
fail_on=""
effect_state=""

is_applied() {
  case ":${applied_state}:" in
    *":$1:"*) return 0 ;;
    *) return 1 ;;
  esac
}

apply_sql() {
  local path="$1"
  local name="$2"
  applied_sql+=("$name")
  if [ "$name" = "$fail_on" ]; then
    return 42
  fi
  applied_names+=("$name")
}

record_applied() {
  local name="$1"
  recorded_names+=("$name")
  applied_state="${applied_state:+$applied_state:}$name"
}

schema_effect_state() {
  local name="$1"
  case ":${effect_state}:" in
    *":$name=present:"*) printf '%s\n' present ;;
    *":$name=ambiguous:"*) printf '%s\n' ambiguous ;;
    *) printf '%s\n' absent ;;
  esac
}

# A previously recorded migration is not executed again.
applied_state="035_training_sessions_meal_included.sql"
effect_state=""
apply_multisite_forward_migrations "$fixture_dir" is_applied apply_sql record_applied
assert_equals "036_outbound_mail_jobs_idempotency_and_retry.sql
037_repair_trainer_accounts_and_assignments.sql
038_outbound_mail_jobs_processing_lease.sql
039_uploaded_asset_document_visibility.sql
040_future_contract.sql" "$(printf '%s\n' "${applied_names[@]}")" "already applied migrations are skipped and filenames are recorded after execution"

first_apply_count="${#applied_names[@]}"
apply_multisite_forward_migrations "$fixture_dir" is_applied apply_sql record_applied
assert_equals "$first_apply_count" "${#applied_names[@]}" "a second run does not execute any recorded migration"

# A missing marker followed by a recorded migration is a tracking gap, not an
# invitation to infer/repair history. Known untracked schema effects similarly
# stop deployment before any SQL or restart step.
applied_state="036_outbound_mail_jobs_idempotency_and_retry.sql"
effect_state=""
set +e
validate_multisite_forward_migration_state "$fixture_dir" is_applied schema_effect_state >/dev/null 2>&1
gap_status=$?
set -e
assert_status "65" "$gap_status" "a recorded migration after an unrecorded one blocks ambiguous tracking"

applied_state=""
effect_state="035_training_sessions_meal_included.sql=present"
set +e
validate_multisite_forward_migration_state "$fixture_dir" is_applied schema_effect_state >/dev/null 2>&1
effect_status=$?
set -e
assert_status "65" "$effect_status" "an untracked known schema effect blocks re-execution"

applied_state="035_training_sessions_meal_included.sql:036_outbound_mail_jobs_idempotency_and_retry.sql:037_repair_trainer_accounts_and_assignments.sql:038_outbound_mail_jobs_processing_lease.sql:039_uploaded_asset_document_visibility.sql"
effect_state="035_training_sessions_meal_included.sql=present:036_outbound_mail_jobs_idempotency_and_retry.sql=present:038_outbound_mail_jobs_processing_lease.sql=present:039_uploaded_asset_document_visibility.sql=present"
validate_multisite_forward_migration_state "$fixture_dir" is_applied schema_effect_state
assert_status "0" "$?" "a complete tracked state is accepted without re-execution"

# A SQL failure returns before the marker callback. A deploy invokes compose
# only after this function returns successfully, so this proves it cannot reach
# the restart step on failure.
applied_names=()
recorded_names=()
applied_sql=()
applied_state=""
fail_on="037_repair_trainer_accounts_and_assignments.sql"
set +e
apply_multisite_forward_migrations "$fixture_dir" is_applied apply_sql record_applied >/dev/null
failure_status=$?
set -e
assert_status "42" "$failure_status" "SQL failure propagates without being masked"
assert_equals "035_training_sessions_meal_included.sql
036_outbound_mail_jobs_idempotency_and_retry.sql" "$(printf '%s\n' "${recorded_names[@]}")" "failed migration is never recorded"
assert_equals "035_training_sessions_meal_included.sql
036_outbound_mail_jobs_idempotency_and_retry.sql
037_repair_trainer_accounts_and_assignments.sql" "$(printf '%s\n' "${applied_sql[@]}")" "migration processing stops at the first SQL failure before any restart callback"

if [ "$failures" -ne 0 ]; then
  exit 1
fi

echo "All multisite migration safety tests passed."
