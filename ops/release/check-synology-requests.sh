#!/usr/bin/env bash
set -euo pipefail
nonce=${1:?Nonce identique a celui de la capture administrateur}
[[ "$nonce" =~ ^[a-zA-Z0-9-]{12,80}$ ]] || exit 64
for host in simghef.tortellini.ovh edughef.tortellini.ovh edughef.conferences.tortellini.ovh; do
 for kind in normal spoof duplicate; do
  # Bash 3.2 treats an empty array as unset under nounset. Keep the curl
  # arguments nonempty, including for the normal request without headers.
  args=(--fail --silent --show-error --max-time 8 --output /dev/null)
  if [ "$kind" != normal ]; then
   args+=(-H 'X-Forwarded-For: 203.0.113.8' -H 'X-Forwarded-Proto: http'
            -H 'X-Forwarded-Host: untrusted.invalid')
  fi
  if [ "$kind" = duplicate ]; then
   args+=(-H 'X-Forwarded-For: 198.51.100.9' -H 'X-Forwarded-Proto: http')
  fi
  curl "${args[@]}" "https://$host/api/health?ops_nonce=$nonce&case=$kind"
 done
done
