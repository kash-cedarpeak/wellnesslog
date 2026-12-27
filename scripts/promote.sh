#!/usr/bin/env bash
# Publish an already verified image and its Sigstore bundle without rebuilding.
set -euo pipefail
source_repo=${1:?private staging repository}
target=${2:?public release repository}
sha=${3:?signed digest}
version=${4:?release tag}
commit=${5:?release commit}
key=${6:?pinned Cosign public key}
if [[ $source_repo == ghcr.io/kash-cedarpeak/wellnesslog-staging ]]; then
  [[ $target == ghcr.io/kash-cedarpeak/wellnesslog-self-hosted ]]
  [[ -n ${STAGING_DOCKER_CONFIG:-} && $STAGING_DOCKER_CONFIG != "${DOCKER_CONFIG:-}" ]]
  publisher_config="${DOCKER_CONFIG:?Missing publisher credentials}/config.json"
elif [[ $source_repo =~ ^127[.]0[.]0[.]1:[0-9]+/candidate$ ]]; then
  [[ $key == keyless && $target == ghcr.io/kash-cedarpeak/wellnesslog-self-hosted ]]
  [[ ${GITHUB_REPOSITORY_ID:-} == 1512194026 && ${GITHUB_REF:-} == refs/heads/main ]]
  publisher_config="${DOCKER_CONFIG:?Missing publisher credentials}/config.json"
else
  [[ $source_repo =~ ^127\.0\.0\.1:[0-9]+/test/staging$ && $target == "${source_repo%/*}/server" ]]
fi
[[ $sha =~ ^sha256:[0-9a-f]{64}$ && $commit =~ ^[0-9a-f]{40}$ ]]
[[ $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]]
if [[ "$key" == keyless ]]; then
  source "$(dirname "$0")/release-identity.sh"
  release_identity "$version" "$commit" /dev/null
  [[ "$TRUST_FILE" == release-identity.txt ]]
else
  VERIFY_ARGS=(--insecure-ignore-tlog --key "$key")
fi
verify() {
  cosign verify "${VERIFY_ARGS[@]}" "$1@$sha" >/dev/null
}
# Both packages use ghcr.io. A loopback registry keeps the two credentials
# separate and holds only the exact verified objects for this invocation.
work=$(mktemp -d)
pid=''
cleanup() {
  if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
addr=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print("127.0.0.1:%d" % s.getsockname()[1])')
crane registry serve --address "$addr" >"$work/registry.log" 2>&1 &
pid=$!
for _ in {1..50}; do
  kill -0 "$pid"
  if curl --noproxy '*' -fs "http://$addr/v2/" >/dev/null; then break; fi
  sleep 0.1
done
kill -0 "$pid"
mirror="$addr/release"
# Cosign 3's OCI referrer index is addressed by the digest with a dash.
sig=${sha/:/-}
(
  if [[ -n ${STAGING_DOCKER_CONFIG:-} ]]; then export DOCKER_CONFIG="$STAGING_DOCKER_CONFIG"; fi
  verify "$source_repo"
  crane copy "$source_repo@$sha" "$mirror:input"
  crane copy "$source_repo:$sig" "$mirror:$sig"
)
test "$(crane digest "$mirror:input")" = "$sha"
verify "$mirror"
crane config "$mirror@$sha" | jq -e --arg tag "$version" --arg commit "$commit" '
  .os=="linux" and .architecture=="amd64" and .config.User=="65532:65532" and
  .config.Labels["org.opencontainers.image.revision"]==$commit and
  .config.Labels["org.opencontainers.image.version"]==$tag' >/dev/null
# Never turn a failed registry lookup into permission to overwrite a version.
tags=$(crane ls "$target")
if grep -Fxq "$version" <<< "$tags"; then
  echo 'Existing version, refusing to overwrite.' >&2
  exit 1
fi
# Publish the verified signature first, then expose only the final version tag.
# We already have the complete referrers index. Disable automatic fallback
# indexing of its children so GHCR never stores a second, intermediate index.
if ! grep -Fxq "$sig" <<< "$tags"; then
  options=(--from-plain-http --to-distribution-spec v1.1-referrers-api)
  if [[ $target == 127.0.0.1:* ]]; then
    options+=(--to-plain-http)
  else
    options+=(--to-registry-config "$publisher_config")
  fi
  oras cp "${options[@]}" "$mirror:$sig" "$target:$sig"
fi
test "$(crane digest "$target:$sig")" = "$(crane digest "$mirror:$sig")"
crane copy "$mirror@$sha" "$target:$version"
test "$(crane digest "$target:$version")" = "$sha"
verify "$target"
echo "Verified $version at $sha"
