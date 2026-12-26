#!/usr/bin/env bash
# Local fixture only. Use an ephemeral signing key and an in-memory loopback registry.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
work=$(mktemp -d)
pid=''
cleanup() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
export HOME="$work" DOCKER_CONFIG="$work/docker" COSIGN_PASSWORD=''
unset DOCKER_HOST REGISTRY_AUTH_FILE
mkdir "$DOCKER_CONFIG"
addr=$(node -e 'const srv = require("net").createServer().listen(0, "127.0.0.1", () => { console.log("127.0.0.1:" + srv.address().port); srv.close() })')
crane registry serve --address "$addr" >"$work/server.log" 2>&1 &
pid=$!
for _ in {1..50}; do
  kill -0 "$pid"
  if curl --noproxy '*' -fs "http://$addr/v2/" >/dev/null; then break; fi
  sleep 0.1
done
kill -0 "$pid"
curl --noproxy '*' -fs "http://$addr/v2/" >/dev/null
repo="$addr/test/staging"
public="$addr/test/server"
tag=v0.0.0-test.1
rev=1111111111111111111111111111111111111111
echo synthetic > "$work/data"
tar -cf "$work/fixture.tar" -C "$work" data
crane append --new_layer "$work/fixture.tar" --new_tag "$repo:input" --platform linux/amd64 >/dev/null
crane mutate "$repo:input" --set-platform linux/amd64 --user 65532:65532 --label "org.opencontainers.image.version=$tag" \
  --label "org.opencontainers.image.revision=$rev" --tag "$repo:staging" >/dev/null
# An earlier version lets us distinguish a working registry from a lookup error.
crane copy "$repo:input" "$public:v0.0.0-test.0"
sha=$(crane digest "$repo:staging")
cosign generate-key-pair --output-key-prefix "$work/local"
promote() { ./promote.sh "$repo" "$public" "$sha" "$tag" "$1" "$work/local.pub"; }
reject() {
  if promote "$1" > "$work/refusal.log" 2>&1; then echo "Expected refusal" >&2; exit 1; fi
}
reject "$rev"
cosign sign --key "$work/local.key" --use-signing-config=false --tlog-upload=false --yes "$repo@$sha"
reject 2222222222222222222222222222222222222222
test "$(crane ls "$public")" = v0.0.0-test.0
sig=${sha/:/-}
signed_index=$(crane digest "$repo:$sig")
promote "$rev"
# Checking only the final digest misses a temporary referrers index that
# becomes an untagged GHCR version when the same tag is written again.
writes=$(grep -Fc "PUT /v2/test/server/manifests/$sig" "$work/server.log" || true)
if [[ $writes != 1 ]]; then
  echo "Expected one signature index write, got $writes" >&2
  exit 1
fi
test "$(crane digest "$public:$sig")" = "$signed_index"
reject "$rev"
grep -q 'Existing version' "$work/refusal.log"
test "$(crane digest "$public:$tag")" = "$sha"
test "$(crane ls "$public" | sort)" = "$(printf '%s\n' v0.0.0-test.0 "$tag" "$sig" | sort)"
cosign verify --key "$work/local.pub" --insecure-ignore-tlog "$public@$sha" >/dev/null
echo 'Signed promotion with a single index write, wrong revision, unsigned image and duplicate tag cases passed.'
