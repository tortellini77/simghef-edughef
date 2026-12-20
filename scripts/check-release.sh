#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for script in scripts/deploy-multisite-to-vm.sh scripts/release-multisite-remote.sh   scripts/apply-release-migrations.sh scripts/test-api-image.sh; do bash -n "$script"; done
python3 -m unittest discover -s scripts -p 'test_release_*.py' -v
bash scripts/deploy-multisite-migrations.test.sh
for script in ops/release/network-guard.sh ops/release/check-synology-requests.sh; do bash -n "$script"; done
python3 -m unittest discover -s ops/release -p 'test_*.py' -v
