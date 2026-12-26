#!/usr/bin/env bash
# Tag a verified OCI manifest by digest. Never rebuild it or update an existing version.
set -euo pipefail
repo=${1:?Supply the image repository}
sha=${2:?Supply the immutable digest}
version=${3:?Supply the version tag}
commit=${4:?Supply the release commit}
key=${5:?Supply a trusted Cosign public key}
[[ $repo == ghcr.io/kash-cedarpeak/wellnesslog-self-hosted || $repo =~ ^127\.0\.0\.1:[0-9]+/test/server$ ]]
[[ $sha =~ ^sha256:[0-9a-f]{64}$ && $commit =~ ^[0-9a-f]{40}$ ]]
[[ $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]]
pinned="$repo@$sha"
test "$(crane digest "$pinned")" = "$sha"
cosign verify --insecure-ignore-tlog --key "$key" "$pinned" >/dev/null
crane config --platform linux/amd64 "$pinned" | jq -e --arg tag "$version" --arg commit "$commit" '
  .os=="linux" and .architecture=="amd64" and .config.User=="65532:65532" and
  .config.Labels["org.opencontainers.image.revision"]==$commit and
  .config.Labels["org.opencontainers.image.version"]==$tag' >/dev/null
# Any lookup failure stops promotion. Never treat authentication or registry errors as absence.
tags=$(crane ls "$repo")
if grep -Fxq "$version" <<< "$tags"; then
  echo 'Existing version, refusing to overwrite.' >&2
  exit 1
fi
crane tag "$pinned" "$version"
test "$(crane digest "$repo:$version")" = "$sha"
cosign verify --insecure-ignore-tlog --key "$key" "$repo@$sha" >/dev/null
echo "Verified $version at $sha"
