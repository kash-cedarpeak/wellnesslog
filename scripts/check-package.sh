#!/usr/bin/env bash
# Check the exact package and its source before signing or promoting a digest.
set -euo pipefail
repo=${1:?Supply the source owner/repository}
image=${2:?Supply the untagged GHCR image}
[[ $repo =~ ^[a-z0-9._-]+/[a-z0-9._-]+$ ]]
if [[ ${3:-} == --staging ]]; then
  # Never inherit access from the public repository (including its fork CI).
  [[ $repo == kash-cedarpeak/wellnesslog && $image == ghcr.io/kash-cedarpeak/wellnesslog-staging ]]
  GH_HOST=github.com gh api users/kash-cedarpeak/packages/container/wellnesslog-staging |
    jq -e '.name=="wellnesslog-staging" and .visibility=="private" and .repository==null' >/dev/null
  exit 0
fi
[[ $# == 2 && $image == "ghcr.io/$repo-self-hosted" ]]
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
