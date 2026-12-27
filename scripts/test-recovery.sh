#!/usr/bin/env bash
# Exercise deploy/backup against an isolated cluster and a disposable local Restic repository.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
# Ignore all operator configuration, including inherited PG*, RESTIC*, cloud credentials and HOME.
if [[ ${1:-} != --isolated ]]; then
  build=$(mktemp -d /tmp/wl-recovery-build.XXXXXXXX)
  trap 'rm -rf -- "$build"' EXIT
  go build -o "$build/wellnesslog" .
  env -i PATH="$(pg_config --bindir):$PATH" LC_ALL=C bash scripts/test-recovery.sh --isolated "$build/wellnesslog"
  exit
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
createdb after_delete
export OURA_RECOVERY_KEY_DIR="$work/keys"
mkdir -m 700 "$OURA_RECOVERY_KEY_DIR"
app() { DATABASE_URL="postgresql:///$1?host=$work&port=$PGPORT&user=$PGUSER&sslmode=disable" "$2" "$3"; }
sql() { psql -X -q -v ON_ERROR_STOP=1 -d "$@"; }
sql wellnesslog <<'SQL'
\i schema.sql
INSERT INTO entries(owner,kind,id,day,version,body,summary) VALUES
 ('one','wellness','same','2026-01-01',2,'{"type":"Journal","text":"First sample"}','{}'),
 ('two','wellness','same','2026-01-01',1,'{"type":"Journal","text":"Second sample"}','{}');
INSERT INTO changes(owner,kind,id,version,undo) VALUES ('one','wellness','same',2,'{"text":"Earlier sample"}');
INSERT INTO login_sessions(token,owner,expires) VALUES ('test','one',now()+interval '1 hour');
INSERT INTO oura_connections(account,credentials) VALUES ('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','private-grant'),('two','other-grant');
INSERT INTO oura_sleep(account,day,periods) VALUES
 ('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','2024-05-01','[{"period":"sleep","values":{"total_sleep_duration":1800}}]'),
 ('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','2026-01-01','[{"period":"long_sleep","values":{"total_sleep_duration":24900}}]'),
 ('two','2025-01-01','[{"period":"long_sleep","values":{"total_sleep_duration":19800}}]');
UPDATE oura_sleep SET score=81 WHERE account='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
INSERT INTO oura_metrics(account,day,scope,collection,samples) SELECT 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','2026-01-01',scope,collection,'[{"values":{"test":58}}]'::jsonb
 FROM (VALUES ('daily','daily_activity'),('heartrate','heartrate'),('workout','workout'),
 ('tag','tag'),('session','session'),('spo2','daily_spo2'),('stress','daily_stress'),('heart_health','vO2_max')) t(scope,collection);
INSERT INTO oura_metrics(account,day,scope,collection,samples)
 VALUES ('two','2022-05-09','daily','daily_readiness','[{"values":{"score":77}}]');
-- Simulate an upgrade from an installation with the old forms enabled.
CREATE TABLE beta_requests(subject text, email text);
CREATE TABLE contact_messages(email text, topic text, body text);
INSERT INTO beta_requests(subject,email) VALUES ('test','test@example.invalid');
INSERT INTO contact_messages(email,topic,body) VALUES ('test@example.invalid','General','Test');
SQL
app wellnesslog "$2" oura-protect
app wellnesslog "$2" oura-protect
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
# The journal restore alone contains opaque encrypted days, never a grant.
test "$(sql restored -At -c 'SELECT count(*) FROM oura_archive')" = 4
mkdir -m 700 "$work/empty"
if OURA_RECOVERY_KEY_DIR="$work/empty" app restored "$2" oura-restore; then
  echo 'Missing keys silently skipped'; exit 1
fi
test "$(sql restored -At -c 'SELECT count(*) FROM oura_sleep')" = 0
app restored "$2" oura-restore
test "$(sql restored -At -c 'SELECT count(*) FROM oura_connections WHERE credentials IS NULL')" = 2
for table in oura_sleep oura_metrics; do
  for db in wellnesslog restored; do
    sql "$db" -c "COPY (SELECT * FROM $table ORDER BY 1,2,3,4) TO STDOUT" > "$work/$db.rows"
  done
  test -s "$work/wellnesslog.rows"
  cmp "$work/wellnesslog.rows" "$work/restored.rows"
done
# Run the real offline erasure on the original database. Then replay the
# pre-deletion snapshot with the current, independent key store.
OURA_ERASE_ACCOUNT=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA app wellnesslog "$2" oura-erase
test "$(sql wellnesslog -At -c 'SELECT count(*) FROM oura_connections')" = 1
test "$(sql wellnesslog -At -c 'SELECT count(*) FROM entries')" = 2
pg_restore --exit-on-error --no-owner --no-acl -d after_delete "$work/restore.dump"
app after_delete "$2" oura-restore
sql after_delete <<'SQL'
DO $$ BEGIN
 IF EXISTS (SELECT FROM oura_connections WHERE account='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' OR credentials IS NOT NULL)
   OR EXISTS (SELECT FROM oura_sleep WHERE account='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
   OR EXISTS (SELECT FROM oura_metrics WHERE account='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
   OR (SELECT count(*) FROM oura_sleep WHERE account='two')<>1
   OR (SELECT count(*) FROM oura_metrics WHERE account='two')<>1
   OR (SELECT count(*) FROM oura_archive)<>2
   OR (SELECT count(*) FROM entries)<>2 THEN RAISE EXCEPTION 'Erasure or isolation failed'; END IF;
END $$;
SQL
echo 'All eight scopes, naps and earlier years restored without tokens. Retired owner excluded on replay.'
for table in entries changes; do
  for db in wellnesslog restored; do
    sql "$db" -c "COPY (SELECT * FROM $table ORDER BY owner, kind, id, version) TO STDOUT" > "$work/$db.rows"
  done
  test -s "$work/wellnesslog.rows"
  cmp "$work/wellnesslog.rows" "$work/restored.rows"
done
echo 'Two owners and revision history restored. Sessions, requests and contact messages excluded.'
