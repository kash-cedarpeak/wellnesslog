#!/usr/bin/env bash
# Verify downloaded release assets against the trusted checkout, never the bundled key alone.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tag=${1:?supply a release tag}
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]]
revision=$(git -C "$root" rev-parse --verify "refs/tags/$tag^{commit}")
git -C "$root" merge-base --is-ancestor "$revision" HEAD
key="$root/docs/release-signing.pub"
source "$root/scripts/release-identity.sh"
release_identity "$tag" "$revision" "$key"
repo=${GITHUB_REPOSITORY:-kash-cedarpeak/wellnesslog}
name="wellnesslog-$tag"
archive="$name-linux-amd64.tar.gz"
sums="$name-SHA256SUMS"
cd "${2:?supply the download directory}"
verify_blob() {
  cosign verify-blob "${VERIFY_ARGS[@]}" --bundle "$1.sigstore.json" "$1"
}
verify_blob "$archive"
verify_blob "$sums"
if [[ $TRUST_FILE == release-signing.pub ]]; then
  cmp "$TRUST_FILE" "$key"
else
  write_identity | cmp - "$TRUST_FILE"
fi
# Require exactly the expected inventory before following any paths in the manifest.
expected=("$archive" "$archive.sha256" "$archive.sigstore.json" "$name-build.cdx.json"
  "$name-runtime.cdx.json" "$name-image.cdx.json" "$name-image.txt" "$TRUST_FILE")
awk 'NF!=2 || length($1)!=64 || $1!~/^[0-9a-f]+$/ {exit 1} {print $2}' "$sums" |
  LC_ALL=C sort | cmp - <(printf '%s\n' "${expected[@]}" | LC_ALL=C sort)
sha256sum -c "$sums"
sha256sum "$archive" | cmp - "$archive.sha256"
tar -xOzf "$archive" VERSION | cmp - <(printf '%s\n%s\n' "$tag" "$revision")
for kind in build runtime image; do
  file="$name-$kind.cdx.json"
  jq -e '.bomFormat=="CycloneDX" and any(.components[]; (.purl // "") | startswith("pkg:golang/"))' "$file" >/dev/null
  if [[ $kind != image ]]; then
    tar -xOzf "$archive" "$kind.cdx.json" | cmp - "$file"
  fi
done
image=$(cat "$name-image.txt")
[[ ${image%@*} == "ghcr.io/$repo-self-hosted" && ${image##*@} =~ ^sha256:[0-9a-f]{64}$ ]]
# The signed manifest always names the final public digest. Before promotion
# the exact same content is accessible only under the private staging name.
case ${3:-} in
  --assets-only)
    echo "Verified the signed release files for $tag. Registry verification runs during promotion."
    exit 0 ;;
  --staged)
    [[ $repo == kash-cedarpeak/wellnesslog ]]
    image="ghcr.io/kash-cedarpeak/wellnesslog-staging@${image##*@}" ;;
  '') ;;
  *) exit 2 ;;
esac
cosign verify "${VERIFY_ARGS[@]}" "$image" > /dev/null
docker pull --platform linux/amd64 "$image"
[[ $(docker image inspect "$image" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$revision" ]]
[[ $(docker image inspect "$image" --format '{{index .Config.Labels "org.opencontainers.image.version"}}') == "$tag" ]]
# Inspect the image without starting it or executing downloaded code.
dir=$(mktemp -d)
container=''
cleanup() {
  if [[ -n $container ]]; then docker rm "$container" >/dev/null; fi
  rm -rf -- "$dir"
}
trap cleanup EXIT
container=$(docker create --platform linux/amd64 --network none "$image")
docker cp "$container:/wellnesslog" "$dir/program"
tar -xOzf "$archive" wellnesslog | cmp - "$dir/program"
echo "Verified $tag at $revision including all inventories and $image"
