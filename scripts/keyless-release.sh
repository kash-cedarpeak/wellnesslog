#!/usr/bin/env bash
# Protected main only. Keep the candidate and its signature in a loopback registry.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/release-identity.sh
[[ $GITHUB_EVENT_NAME == workflow_dispatch && $GITHUB_REF == refs/heads/main ]]
[[ $GITHUB_REPOSITORY == kash-cedarpeak/wellnesslog && $GITHUB_REPOSITORY_ID == 1512194026 ]]
[[ $GITHUB_ACTOR_ID == 268689582 && $GITHUB_ACTOR == "$GITHUB_TRIGGERING_ACTOR" ]]
[[ $GITHUB_SHA == "$(git rev-parse HEAD)" && $VERSION =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]]
case "$MODE" in
  rehearse) [[ $VERSION =~ ^v0\.0\.0-rehearsal\.[0-9]+$ ]] ;;
  publish) [[ $VERSION != *-rehearsal.* ]] ;;
  *) exit 2 ;;
esac
release_identity "$VERSION" "$GITHUB_SHA" /dev/null
[[ $TRUST_FILE == release-identity.txt ]]
api="repos/$GITHUB_REPOSITORY"
check_main() {
  test "$(gh api "$api/commits/main" --jq .sha)" = "$GITHUB_SHA"
  gh api "$api/git/matching-refs/tags/$VERSION" | jq -e --arg v "refs/tags/$VERSION" 'all(.[]; .ref != $v)' >/dev/null
}
check_main
# Local tag only, for verification against the trusted checkout.
git tag "$VERSION" "$GITHUB_SHA"
dest=ghcr.io/kash-cedarpeak/wellnesslog-self-hosted
work=$(mktemp -d)
pid=''
cleanup() {
  if [[ $pid ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
export DOCKER_CONFIG="$work/docker"
mkdir -m 700 "$DOCKER_CONFIG"
name="wellnesslog-$VERSION"
archive="$name-linux-amd64.tar.gz"
out=release-output
test "$(tar -xOzf "$out/$archive" VERSION)" = "$(printf '%s\n%s' "$VERSION" "$GITHUB_SHA")"
local_image="wellnesslog-local:$VERSION"
scripts/image.sh "$VERSION" "$local_image" "https://github.com/$GITHUB_REPOSITORY"
scripts/test-image-migration.sh "$local_image"
scripts/scan-advisories.sh image "$work/image" "$local_image"
trivy image --image-src docker --offline-scan --disable-telemetry --no-progress \
  --format cyclonedx -o "$out/$name-image.cdx.json" "$local_image"
scripts/compare-inventories.sh "$out/$name" "$work/syft.cdx.json"
scripts/scan-advisories.sh release "$work/inventories" "$out/$name"

addr=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print("127.0.0.1:%d" % s.getsockname()[1])')
crane registry serve --address "$addr" >"$work/registry.log" 2>&1 &
pid=$!
for _ in {1..50}; do
  kill -0 "$pid"
  if curl --noproxy '*' -fs "http://$addr/v2/" >/dev/null; then break; fi
  sleep 0.1
done
src="$addr/candidate"
docker save "$local_image" -o "$work/docker.tar"
crane push "$work/docker.tar" "$src:tested"
digest=$(crane digest "$src:tested")
[[ $digest =~ ^sha256:[a-f0-9]{64}$ ]]
# Inspect the upload by digest, never execute unverified registry content.
docker pull --platform linux/amd64 "$src@$digest"
test "$(docker image inspect "$local_image" --format '{{.Id}}')" = "$(docker image inspect "$src@$digest" --format '{{.Id}}')"
check_main
(
  cd "$out"
  sha256sum -c "$archive.sha256"
  printf '%s@%s\n' "$dest" "$digest" > "$name-image.txt"
  write_identity > "$TRUST_FILE"
  cosign sign-blob --yes --bundle "$archive.sigstore.json" "$archive"
  sha256sum "$archive" "$archive.sha256" "$archive.sigstore.json" \
    "$name-build.cdx.json" "$name-runtime.cdx.json" "$name-image.cdx.json" \
    "$name-image.txt" "$TRUST_FILE" > "$name-SHA256SUMS"
  cosign sign-blob --yes --bundle "$name-SHA256SUMS.sigstore.json" "$name-SHA256SUMS"
)
scripts/verify-release.sh "$VERSION" "$out" --assets-only
cosign sign --yes --sign-container-identity "$dest" "$src@$digest"
cosign verify "${VERIFY_ARGS[@]}" "$src@$digest" >/dev/null
printf 'Verified archive, signed checksums, three SBOMs and image %s for commit %s.\n' "$digest" "$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
if [[ $MODE == rehearse ]]; then
  echo "Signing rehearsal only. No release, remote tag or GHCR write." >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

check_main
scripts/check-package.sh "$GITHUB_REPOSITORY" "$dest"
echo "$GH_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
flags=(--draft --target "$GITHUB_SHA" --title "${VERSION#v}" --notes-file "$RUNNER_TEMP/notes/notes.md")
if [[ $VERSION == *-* ]]; then flags+=(--prerelease --latest=false); fi
files=("$out/$archive" "$out/$archive.sha256" "$out/$archive.sigstore.json"
       "$out/$name-"{build,runtime,image}.cdx.json "$out/$name-image.txt" "$out/$TRUST_FILE"
       "$out/$name-SHA256SUMS" "$out/$name-SHA256SUMS.sigstore.json")
gh release create "$VERSION" -R "$GITHUB_REPOSITORY" "${flags[@]}" "${files[@]}"
id=$(gh release view "$VERSION" -R "$GITHUB_REPOSITORY" --json databaseId --jq .databaseId)
[[ $id =~ ^[0-9]+$ ]]
gh api "$api/releases/$id" > "$work/draft.json"
jq -e --arg tag "$VERSION" --arg rev "$GITHUB_SHA" '.draft and .tag_name==$tag and .target_commitish==$rev and (.assets|length)==10' "$work/draft.json" >/dev/null
for f in "${files[@]}"; do
  test "$(jq -r --arg n "${f##*/}" '.assets[]|select(.name==$n and .state=="uploaded")|.digest' "$work/draft.json")" = "sha256:$(sha256sum "$f" | cut -d' ' -f1)"
done
check_main
scripts/promote.sh "$src" "$dest" "$digest" "$VERSION" "$GITHUB_SHA" keyless
gh api -X PATCH "$api/releases/$id" -F draft=false -f tag_name="$VERSION" -f target_commitish="$GITHUB_SHA" --jq .html_url
