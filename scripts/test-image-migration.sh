#!/usr/bin/env bash
# Run the actual image on a throwaway database without host ports, volumes or outbound access.
set -euo pipefail
image=${1:?Supply a local Linux AMD64 image}
dbimage=postgres:15-bookworm@sha256:d779f60c7ab018259d986f11f14f5ab741e76f94d2d8781019d1b946bb4bd4f7
docker image inspect "$image" >/dev/null
network="wl-migrate-$(openssl rand -hex 8)"
docker network create --internal "$network" >/dev/null
db=''
cleanup() {
  if [[ -n $db ]]; then docker rm -fv "$db" >/dev/null; fi
  docker network rm "$network" >/dev/null
}
trap cleanup EXIT
db=$(docker create --tmpfs /var/lib/postgresql/data:rw,size=256m --network "$network" --network-alias database \
  -e POSTGRES_USER=wltest -e POSTGRES_PASSWORD=disposable -e POSTGRES_DB=wltests "$dbimage")
docker start "$db" >/dev/null
for _ in {1..60}; do
  if docker exec "$db" pg_isready -q -h 127.0.0.1 -U wltest -d wltests; then break; fi
  sleep 1
done
docker exec "$db" pg_isready -q -h 127.0.0.1 -U wltest -d wltests
sql() { docker exec "$db" psql -XAtq -v ON_ERROR_STOP=1 -U wltest -d wltests -c "$1"; }
migrate() {
  docker run --rm --pull=never --platform linux/amd64 --network "$network" \
    --read-only --cap-drop ALL --security-opt no-new-privileges \
    -e "DATABASE_URL=postgres://wltest:disposable@database:5432/wltests?sslmode=disable" "$image" migrate
}
migrate
sql "INSERT INTO login_sessions(token,owner,expires) VALUES ('sample','synthetic',now()+interval '1 day')"
migrate
test "$(sql "SELECT count(*) FROM login_sessions WHERE owner='synthetic' AND display_name IS NULL")" = 1
test "$(sql 'SELECT count(*) FROM entries')" = 0
echo 'Image migration and reapplication retained the synthetic session.'
