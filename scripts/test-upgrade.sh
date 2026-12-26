#!/usr/bin/env bash
# Run only with trusted binaries. This creates a fresh Unix-socket PostgreSQL cluster.
set -euo pipefail
if [[ ${1:-} != --isolated ]]; then
  exec env -i PATH="$(pg_config --bindir):$PATH" LC_ALL=C bash "$0" --isolated "${1:?previous executable}" "${2:?candidate executable}"
fi
umask 077
work=$(mktemp -d /tmp/wl-upgrade.XXXXXXXX)
trap 'if [[ -f "$work/data/postmaster.pid" ]]; then pg_ctl -D "$work/data" -m fast -w stop; fi; rm -rf -- "$work"' EXIT
export HOME="$work" TMPDIR="$work" PGHOST="$work" PGPORT=56828 PGUSER=wltest
initdb -D "$work/data" -U wltest -E UTF8 --no-locale --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$work/data" -l "$work/pg.log" -o "-k $work -c listen_addresses='' -p $PGPORT" -w start
migrate() { DATABASE_URL="postgres://wltest@localhost:$PGPORT/$2?host=$work&sslmode=disable" "$1" migrate; }
sql() { psql -XAtq -v ON_ERROR_STOP=1 -d "$@"; }
snapshot() {
  sql "$1" <<'SQL'
SELECT owner, jsonb_agg(jsonb_build_object('kind',kind,'id',id,'body',body,'version',version,'updated',updated) ORDER BY kind,id)
FROM entries WHERE body IS NOT NULL GROUP BY owner ORDER BY owner;
SELECT to_jsonb(c) FROM changes c ORDER BY owner,kind,id,version;
SELECT to_jsonb(u) FROM journal_usage u ORDER BY owner;
SQL
}
createdb before_upgrade
if [[ $2 == initial ]]; then
  sql before_upgrade -f tests/upgrade.sql
else
  migrate "$2" before_upgrade
fi
sql before_upgrade <<'SQL'
INSERT INTO entries(owner,kind,id,day,version,body,summary)
 SELECT label,'wellness','same','2026-01-01',1,
 jsonb_build_object('id','same','type','Journal','date','2026-01-01','text',label), '{}'
 FROM (VALUES ('synthetic-a'),('synthetic-b')) t(label);
INSERT INTO changes(owner,kind,id,version,undo)
 SELECT owner,kind,id,version,'{"delete":true}' FROM entries;
SQL
snapshot before_upgrade > "$work/original"
test "$(wc -l < "$work/original" | tr -d ' ')" = 6
pg_dump --format=custom --file="$work/pre.dump" before_upgrade
for pass in 1 2; do
  migrate "$3" before_upgrade
  snapshot before_upgrade > "$work/current"
  cmp "$work/original" "$work/current"
  echo "Migration $pass retained both owners' records, revisions and usage."
done
createdb restored
pg_restore --exit-on-error --single-transaction --dbname=restored "$work/pre.dump"
if [[ $2 == initial ]]; then
  migrate "$3" restored
else
  migrate "$2" restored
fi
snapshot restored > "$work/rollback"
cmp "$work/original" "$work/rollback"
echo 'Isolated restore preserved both owners, revisions and usage.'
