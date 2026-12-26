#!/usr/bin/env bash
# CI and local release validation. Never run the integration tests on a real journal.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  ""|--release-smoke|--race) ;;
  *) echo "Usage: scripts/check-release.sh [--release-smoke|--race]" >&2; exit 2 ;;
esac
bash scripts/test-signup.sh
pgbin=$(pg_config --bindir)
export PATH="$pgbin:$PATH"
work=$(mktemp -d)
cleanup() {
  if [[ -f "$work/data/postmaster.pid" ]]; then
    pg_ctl -D "$work/data" -m fast -w stop
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
initdb -D "$work/data" -U wltest -E UTF8 --no-locale --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$work/data" -l "$work/postgres.log" -o "-k $work -c listen_addresses='' -p 56826" -w start
createdb -h "$work" -p 56826 -U wltest wltests
export TEST_DATABASE_URL="postgres://wltest@localhost:56826/wltests?host=$work&sslmode=disable"
psql -X -q -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f tests/upgrade.sql
bash build.sh
if [[ ${1:-} == --race ]]; then
  CGO_ENABLED=1 go test -race -count=1 -timeout=3m -v ./...
fi
node scripts/check-licenses.mjs
npm run build:demo
if [[ ${1:-} == --release-smoke ]]; then
  (cd tests/release && ./node_modules/.bin/playwright test)
fi
