#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tag=${1:?Supply a release tag}
image=${2:?Supply a container image reference}
source_url=${3:?Supply the GitHub source URL}
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]] || exit 2
name="wellnesslog-$tag-linux-amd64.tar.gz"
dir=$(mktemp -d)
container=''
cleanup(){
  if [[ -n "$container" ]]; then docker rm "$container" >/dev/null; fi
  rm -rf -- "$dir"
}
trap cleanup EXIT
(cd release-output && sha256sum -c "$name.sha256")
tar -xzf "release-output/$name" -C "$dir" wellnesslog LICENSE NOTICES.txt VERSION SHA256SUMS build.cdx.json runtime.cdx.json \
  third-party-licenses.txt public/{dm-sans,manrope}-license.txt docs/licensing.md
[[ "$(sed -n 1p "$dir/VERSION")" == "$tag" ]]
revision=$(git rev-parse HEAD)
source_labels=(--label "org.opencontainers.image.source=$source_url")
case "$image" in
  ghcr.io/kash-cedarpeak/wellnesslog-self-hosted:*) echo "Use signed promotion to publish images." >&2; exit 1 ;;
  ghcr.io/kash-cedarpeak/wellnesslog-staging:*)
    [[ $image == "ghcr.io/kash-cedarpeak/wellnesslog-staging:staging-$revision" ]]
    # GHCR can automatically grant access to the repository in an OCI source label.
    source_labels=(--label "org.opencontainers.image.url=$source_url") ;;
esac
[[ "$(sed -n 2p "$dir/VERSION")" == "$revision" ]]
(cd "$dir" && for f in wellnesslog build.cdx.json runtime.cdx.json; do
  awk -v file="$f" '$2==file {print $1 "  " file}' SHA256SUMS | sha256sum -c -
done)
docker build --platform linux/amd64 -f deploy/Dockerfile -t "$image" \
  "${source_labels[@]}" \
  --label "org.opencontainers.image.revision=$revision" \
  --label "org.opencontainers.image.version=$tag" \
  --label "org.opencontainers.image.title=WellnessLog" "$dir"
container=$(docker create --platform linux/amd64 --network none "$image")
docker cp "$container:/wellnesslog" "$dir/image-binary"
cmp "$dir/wellnesslog" "$dir/image-binary"
# With no environment and no network the app must stop before opening a database.
if docker run --rm --platform linux/amd64 --read-only --network none --cap-drop ALL "$image" >"$dir/startup" 2>&1; then
  exit 1
fi
grep -Fq 'Missing DATABASE_URL' "$dir/startup" || { cat "$dir/startup"; exit 1; }
echo 'Container executable matches the archive and fails closed without configuration.'
