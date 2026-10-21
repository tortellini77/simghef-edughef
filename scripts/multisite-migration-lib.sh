#!/usr/bin/env bash

# Helpers shared by the multisite deploy script and its isolated shell tests.
# Existing multisite databases predate schema_migrations for 001-034.  Those
# migrations must never be inferred from filenames and replayed automatically.

is_multisite_forward_migration() {
  local filename="$1"
  local prefix="${filename%%_*}"

  case "$filename" in *_*.sql) ;; *) return 1 ;; esac
  case "$prefix" in ''|*[!0-9]*) return 1 ;; esac
  [ "${#prefix}" -ge 3 ] || return 1

  # Filenames are zero-padded to three digits. Lexicographical comparison is
  # therefore the project ordering and avoids shell arithmetic with 0-prefixed
  # values. 035 is the first migration safely reconciled on legacy multisite
  # installations; future files (040, 041, …) are discovered automatically.
  [ "$prefix" \> "034" ]
}

list_all_sql_migrations() {
  local migrations_dir="$1"

  find "$migrations_dir" -maxdepth 1 -type f -name '*.sql' -print | LC_ALL=C sort
}

list_multisite_forward_migrations() {
  local migrations_dir="$1"
  local migration

  while IFS= read -r migration; do
    if is_multisite_forward_migration "$(basename "$migration")"; then
      printf '%s\n' "$migration"
    fi
  done < <(list_all_sql_migrations "$migrations_dir")
}

# Arguments after the directory are callback names. Keeping database commands
# outside this helper lets the tests verify the exact stop/record semantics
# without a running PostgreSQL or Docker daemon.
apply_multisite_forward_migrations() {
  local migrations_dir="$1"
  local is_applied_callback="$2"
  local apply_callback="$3"
  local record_callback="$4"
  local migration migration_name

  while IFS= read -r migration; do
    migration_name="$(basename "$migration")"

    if "$is_applied_callback" "$migration_name"; then
      echo "Skip $migration_name (already applied)"
      continue
    fi

    echo "Apply $migration_name"
    "$apply_callback" "$migration" "$migration_name" || return $?
    "$record_callback" "$migration_name" || return $?
  done < <(list_multisite_forward_migrations "$migrations_dir")
}
