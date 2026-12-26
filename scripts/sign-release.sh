#!/usr/bin/env bash
# Run locally with a dedicated encrypted Cosign key, never in untrusted CI.
set -euo pipefail
cd "$(dirname "$0")/.."
tag=${1:?Supply a release tag}
image=${2:-}
: "${COSIGN_KEY:?Set COSIGN_KEY to an encrypted private signing key outside the repository}"
: "${COSIGN_PUBLIC_KEY:?Set COSIGN_PUBLIC_KEY to its trusted public key}"
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]]
name="wellnesslog-$tag-linux-amd64.tar.gz"
file="release-output/$name"
tmp=$(mktemp -d)
container=''
cleanup() {
  if [[ -n $container ]]; then docker rm "$container" >/dev/null; fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT
[[ $(cut -c67- "$file.sha256") == "$name" ]]
(cd release-output && sha256sum -c "$name.sha256")
tar -xzf "$file" -C "$tmp" VERSION SHA256SUMS wellnesslog build.cdx.json runtime.cdx.json
[[ $(sed -n '1p' "$tmp/VERSION") == "$tag" ]]
revision=$(git rev-parse HEAD)
[[ $(sed -n '2p' "$tmp/VERSION") == "$revision" ]]
cmp wellnesslog "$tmp/wellnesslog"
for part in build runtime; do
  cmp "release-output/wellnesslog-$tag-$part.cdx.json" "$tmp/$part.cdx.json"
done
# Never send a private artifact or its digest to a public timestamp or log service.
opts=(--key "$COSIGN_KEY" --use-signing-config=false --tlog-upload=false --yes)
cmp docs/release-signing.pub "$COSIGN_PUBLIC_KEY"
if [[ ! -e "$file.sigstore.json" ]]; then
  cosign sign-blob "${opts[@]}" --bundle "$tmp/signature.json" "$file"
  cosign verify-blob --key "$COSIGN_PUBLIC_KEY" --insecure-ignore-tlog \
    --bundle "$tmp/signature.json" "$file"
  cp "$tmp/signature.json" "$file.sigstore.json"
else
  cosign verify-blob --key "$COSIGN_PUBLIC_KEY" --insecure-ignore-tlog \
    --bundle "$file.sigstore.json" "$file"
fi
if [[ -n $image ]]; then
  [[ $image =~ ^ghcr\.io/[a-z0-9._-]+/[a-z0-9._-]+@sha256:[0-9a-f]{64}$ ]]
  repo=$(git remote get-url origin | sed -E 's#^(https://github.com/|git@github.com:)##;s/\.git$//' | tr '[:upper:]' '[:lower:]')
  [[ ${image%@*} == "ghcr.io/${repo}-self-hosted" && $repo =~ ^[a-z0-9._-]+/[a-z0-9._-]+$ ]]
  # Only the canonical self-hosted source may be public. The package stays private.
  if [[ $repo != kash-cedarpeak/wellnesslog ]]; then
    [[ $(GH_HOST=github.com gh api "repos/$repo" --jq .visibility) == private ]]
  fi
  endpoint="users/${repo%/*}/packages/container/${repo#*/}-self-hosted"
  GH_HOST=github.com gh api "$endpoint" | jq -e --arg origin "$repo" \
    '.visibility == "private" and .repository.full_name == $origin' >/dev/null
  docker pull --platform linux/amd64 "$image"
  [[ $(docker image inspect "$image" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$revision" ]]
  [[ $(docker image inspect "$image" --format '{{index .Config.Labels "org.opencontainers.image.version"}}') == "$tag" ]]
  container=$(docker create --platform linux/amd64 --network none "$image")
  docker cp "$container:/wellnesslog" "$tmp/image-binary"
  cmp "$tmp/wellnesslog" "$tmp/image-binary"
  cosign sign "${opts[@]}" "$image"
  cosign verify --key "$COSIGN_PUBLIC_KEY" --insecure-ignore-tlog "$image"
fi
