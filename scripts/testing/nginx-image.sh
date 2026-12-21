#!/usr/bin/env bash
set -euo pipefail
image=${1:-simghef-audit-web:20261104}
name=simghef-audit-nginx-fixture
cleanup() { docker stop "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
# No published ports, no volumes, no network access.
docker run --rm -d --name "$name" --network none -e NGINX_API_UPSTREAM=127.0.0.1:3000 "$image" >/dev/null
for attempt in {1..20}; do
  if docker exec "$name" wget -q -O /dev/null http://127.0.0.1/ 2>/dev/null; then break; fi
  sleep 0.2
done
docker exec "$name" nginx -t
docker exec "$name" wget -q -O /dev/null http://127.0.0.1/favicon.svg
docker exec "$name" wget -q -O /dev/null http://127.0.0.1/formation/programme-test
for route in /admin /compte /formateur/progression /formateur/dossier /jour-j-formateur /formateur/missions/test?exemple=1; do
  headers=$(docker exec "$name" wget -S -O /dev/null "http://127.0.0.1$route" 2>&1)
  [[ "$headers" == *'X-Robots-Tag: noindex, nofollow'* ]]
done
public_headers=$(docker exec "$name" wget -S -O /dev/null http://127.0.0.1/ 2>&1)
[[ "$public_headers" != *'X-Robots-Tag: noindex'* ]]
robots=$(docker exec "$name" wget -q -O - http://127.0.0.1/robots.txt)
[[ "$robots" == *'Disallow: /admin'* && "$robots" == *'Sitemap: https://127.0.0.1/sitemap.xml'* ]]
status=$(docker exec "$name" wget -S -O /dev/null http://127.0.0.1/this-page-does-not-exist 2>&1 || true)
[[ "$status" == *'404 Not Found'* ]]
status=$(docker exec "$name" wget -S -O /dev/null http://127.0.0.1/api/health 2>&1 || true)
[[ "$status" == *'400 Bad Request'* ]]
status=$(docker exec "$name" wget -S -O /dev/null --header 'Host: attacker.invalid' --header 'X-Forwarded-Proto: https' --header 'X-Forwarded-For: 198.51.100.10' http://127.0.0.1/api/health 2>&1 || true)
[[ "$status" == *'421'* ]]
status=$(docker exec "$name" wget -S -O /dev/null --header 'Host: simghef.tortellini.ovh' --header 'X-Forwarded-Proto: https' --header 'X-Forwarded-For: 198.51.100.10, 198.51.100.11' http://127.0.0.1/api/health 2>&1 || true)
[[ "$status" == *'400 Bad Request'* ]]
for route in / /admin /compte /formateur/progression /formations /formation/programme-test /jour-j-formateur /favicon.svg; do
  headers=$(docker exec "$name" wget -S -O /dev/null --header 'X-Forwarded-Proto: https' "http://127.0.0.1$route" 2>&1 || true)
  for expected in 'X-Frame-Options: SAMEORIGIN' 'X-Content-Type-Options: nosniff' 'Referrer-Policy: strict-origin-when-cross-origin' 'Content-Security-Policy-Report-Only:' 'Strict-Transport-Security: max-age=15552000'; do
    [[ "$headers" == *"$expected"* ]] || { echo "FAIL: '$expected' missing on $route"; exit 1; }
  done
done
plain_headers=$(docker exec "$name" wget -S -O /dev/null http://127.0.0.1/ 2>&1)
[[ "$plain_headers" != *'Strict-Transport-Security'* ]]
echo 'PASS: packaged Nginx, public routes, favicon, robots and true 404 and protected proxy headers.'
