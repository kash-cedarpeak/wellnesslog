#!/usr/bin/env bash
# Check the exact package and its source before signing or promoting a digest.
set -euo pipefail
repo=${1:?Supply the source owner/repository}
image=${2:?Supply the untagged GHCR image}
[[ $repo =~ ^[a-z0-9._-]+/[a-z0-9._-]+$ && $image == "ghcr.io/$repo-self-hosted" ]]
visibility=private
if [[ $repo == kash-cedarpeak/wellnesslog ]]; then
  visibility=public
fi
endpoint="users/${repo%/*}/packages/container/${repo#*/}-self-hosted"
GH_HOST=github.com gh api "$endpoint" | jq -e \
  --arg origin "$repo" --arg expected "$visibility" '
    .visibility == $expected and .repository.full_name == $origin and
    .repository.private == ($expected == "private")
  ' >/dev/null
