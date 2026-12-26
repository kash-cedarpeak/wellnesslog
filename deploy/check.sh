#!/bin/bash
set -euo pipefail
origin="https://${1:?pass domain only}"
for url in / /signin /robots.txt /logo.svg /healthz /api/me /api/list /auth/google; do
 case "$url" in
 /healthz) want=204;;
 /api/*) want=401;;
 /auth/*) want=302;;
 *) want=200;;
 esac
 status=$(curl --max-time 15 -sS -o /dev/null -w '%{http_code}' "$origin$url")
 echo "$url $status"
 [[ $status = "$want" ]] || exit 1
done
