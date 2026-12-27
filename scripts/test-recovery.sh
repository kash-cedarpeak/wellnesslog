#!/usr/bin/env bash
# Exercise deploy/backup against an isolated cluster and a disposable local Restic repository.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
# Ignore all operator configuration, including inherited PG*, RESTIC*, cloud credentials and HOME.
if [[ ${1:-} != --isolated ]]; then
  exec env -i PATH="$(pg_config --bindir):$PATH" LC_ALL=C bash scripts/test-recovery.sh --isolated
fi
work=$(mktemp -d /tmp/wl-recovery.XXXXXXXX)
cleanup() {
  if [[ -e "$work/db/postmaster.pid" ]]; then
    pg_ctl -D "$work/db" -m fast -w stop
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
export HOME="$work" TMPDIR="$work" PGHOST="$work" PGPORT=56827 PGUSER=wltest
export RESTIC_REPOSITORY="$work/repository" RESTIC_PASSWORD_FILE="$work/password"
openssl rand -hex 32 > "$RESTIC_PASSWORD_FILE"
initdb -D "$work/db" -U "$PGUSER" -E UTF8 --no-locale --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$work/db" -l "$work/postgres.log" -o "-k $work -c listen_addresses='' -p $PGPORT" -w start
createdb wellnesslog
createdb restored
sql() { psql -X -q -v ON_ERROR_STOP=1 -d "$@"; }
sql wellnesslog <<'SQL'
\i schema.sql
INSERT INTO entries(owner,kind,id,day,version,body,summary) VALUES
 ('one','wellness','same','2026-01-01',2,'{"type":"Journal","text":"First sample"}','{}'),
 ('two','wellness','same','2026-01-01',1,'{"type":"Journal","text":"Second sample"}','{}');
INSERT INTO changes(owner,kind,id,version,undo) VALUES ('one','wellness','same',2,'{"text":"Earlier sample"}');
INSERT INTO login_sessions(token,owner,expires) VALUES ('test','one',now()+interval '1 hour');
INSERT INTO oura_connections(account,credentials) VALUES ('one','test');
INSERT INTO oura_sleep(account,day,periods) VALUES ('one','2026-01-01','[]');
INSERT INTO oura_metrics(account,day,scope,collection,samples) VALUES ('one','2026-01-01','daily','daily_activity','[]');
-- Simulate an upgrade from an installation with the old forms enabled.
CREATE TABLE beta_requests(subject text, email text);
CREATE TABLE contact_messages(email text, topic text, body text);
INSERT INTO beta_requests(subject,email) VALUES ('test','test@example.invalid');
INSERT INTO contact_messages(email,topic,body) VALUES ('test@example.invalid','General','Test');
SQL
restic init --quiet
deploy/backup
restic check --read-data --quiet
restic dump latest /wellnesslog.dump > "$work/restore.dump"
pg_restore --exit-on-error --no-owner --no-acl -d restored "$work/restore.dump"
sql restored <<'SQL'
DO $$ BEGIN
  IF EXISTS (SELECT FROM login_sessions) OR EXISTS (SELECT FROM beta_requests)
    OR EXISTS (SELECT FROM contact_messages)
    OR EXISTS (SELECT FROM oura_connections) OR EXISTS (SELECT FROM oura_sleep)
    OR EXISTS (SELECT FROM oura_metrics)
  THEN RAISE EXCEPTION 'Private operational data was restored'; END IF;
END $$;
SQL
for table in entries changes; do
  for db in wellnesslog restored; do
    sql "$db" -c "COPY (SELECT * FROM $table ORDER BY owner, kind, id, version) TO STDOUT" > "$work/$db.rows"
  done
  test -s "$work/wellnesslog.rows"
  cmp "$work/wellnesslog.rows" "$work/restored.rows"
done
echo 'Two owners and revision history restored. Sessions, requests and contact messages excluded.'
