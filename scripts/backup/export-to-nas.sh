#!/usr/bin/env bash
# Forced SSH command. Never interprets SSH_ORIGINAL_COMMAND or accepts paths.
set -euo pipefail
export_file=/srv/simghef/backups/periodic/current-transfer.tar
[ -s "$export_file" ] && [ ! -L "$export_file" ]
# Do not silently distribute an archive after a missed daily backup.
[ "$(find "$export_file" -mmin -1560 -print)" = "$export_file" ]
cat "$export_file"
