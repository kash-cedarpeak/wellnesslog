#!/usr/bin/env bash
# Scan every severity. A missing inventory, scanner failure or high/critical match fails CI.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
mode=${1:?Supply source, image or release}
out=${2:?Supply a new report directory}
mkdir "$out"
raw=$(mktemp -d)
trap 'rm -rf -- "$raw"' EXIT
flags=(--scanners vuln --list-all-pkgs --disable-telemetry --offline-scan --no-progress --format json)
case $mode in
  source)
    trivy fs "${flags[@]}" --include-dev-deps -o "$raw/source.json" "$root" ;;
  image)
    trivy image "${flags[@]}" --image-src docker -o "$raw/image.json" "${3:?Supply a local image}" ;;
  release)
    # The caller must authenticate all three inventories with verify-release.sh first.
    for scope in build runtime image; do
      trivy sbom "${flags[@]}" -o "$raw/$scope.json" "${3:?Supply a verified release prefix}-$scope.cdx.json"
    done ;;
  *) echo 'Expected source, image or release' >&2; exit 2 ;;
esac
result=0
node "$root/scripts/advisories.mjs" --out "$out" "$raw"/*.json || result=$?
cat "$out/advisories.md"
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  cat "$out/advisories.md" >> "$GITHUB_STEP_SUMMARY"
fi
exit "$result"
