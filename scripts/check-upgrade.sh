#!/usr/bin/env bash
# Authenticate the last published archive before extracting or running its binary.
set -euo pipefail
prior=${1:?previous tag}
candidate=${2:?candidate tag}
dir=${3:?previous release directory}
version='^v[0-9]+[.][0-9]+[.][0-9]+(-[a-z]+[.][0-9]+)?$'
[[ $candidate =~ $version && ( $prior == initial || $prior =~ $version ) ]]
base="$dir/wellnesslog-$prior-linux-amd64.tar.gz"
next="release-output/wellnesslog-$candidate-linux-amd64.tar.gz"
test "$(tar -xOzf "$next" VERSION)" = "$(printf '%s\n%s' "$candidate" "$(git rev-parse HEAD)")"
(cd release-output && sha256sum -c "wellnesslog-$candidate-linux-amd64.tar.gz.sha256")
if [[ $prior == initial ]]; then
  # Only a new repository without a version tag can use the synthetic baseline.
  test -z "$(git tag -l 'v*')"
  mkdir -p "$dir"
  tar -xOzf "$next" wellnesslog > "$dir/current"
  chmod 700 "$dir/current"
  scripts/test-upgrade.sh initial "$dir/current"
  echo "Initial release. Verified the migration fixture and restore with the candidate." >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  exit 0
fi
source scripts/release-identity.sh
release_identity "$prior" "$(git rev-parse "refs/tags/$prior^{commit}")" "$dir/trusted.pub"
cosign verify-blob "${VERIFY_ARGS[@]}" --bundle "$base.sigstore.json" "$base"
test "$(tar -xOzf "$base" VERSION)" = "$(printf '%s\n%s' "$prior" "$(git rev-parse "refs/tags/$prior^{commit}")")"
for target in previous current; do
  file=$base
  if [[ $target == current ]]; then file=$next; fi
  tar -xOzf "$file" wellnesslog > "$dir/$target"
  chmod 700 "$dir/$target"
done
scripts/test-upgrade.sh "$dir/previous" "$dir/current"
sizes() {
  local before after
  before=$(wc -c < "$2")
  after=$(wc -c < "$3")
  (( before > 0 && after > 0 ))
  printf '| %s | %d | %d | %+d |\n' "$1" "$before" "$after" "$((after-before))"
  if (( after*100 > before*110 )); then echo "::warning::$1 grew more than 10% since $prior" >&2; fi
}
{
  echo "### Verified upgrade from $prior"
  echo '| Artifact | Previous bytes | Candidate bytes | Change |'
  echo '| --- | ---: | ---: | ---: |'
  sizes 'Linux AMD64' "$dir/previous" "$dir/current"
  sizes 'Compressed archive' "$base" "$next"
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
