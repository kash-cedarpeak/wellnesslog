#!/usr/bin/env bash
# Keep source dependencies (including Vite) distinct from the deployed executable.
set -euo pipefail
cd "$(dirname "$0")/.."
version=${1:?Supply a tag or commit identifier}
[[ "$version" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ ]]
binary=${2:-wellnesslog}
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
mkdir -p release-output "$dir"/{build,runtime}
cp go.mod go.sum package.json package-lock.json "$dir/build/"
cp "$binary" "$dir/runtime/wellnesslog"
for part in build runtime; do
  file="release-output/wellnesslog-$version-$part.cdx.json"
  args=(rootfs)
  if [[ "$part" == build ]]; then args=(fs --include-dev-deps); fi
  (cd "$dir" && trivy "${args[@]}" --offline-scan --disable-telemetry --no-progress \
    --format cyclonedx "$part") > "$file"
  node -e '
    const doc = JSON.parse(require("node:fs").readFileSync(process.argv[1]));
    const pkgs = doc.components.filter(c => c.type === "library");
    if (!pkgs.some(c => c.purl?.startsWith("pkg:golang/"))) throw Error("Missing Go modules");
    if (process.argv[2] === "build" && !pkgs.some(c => c.name === "svelte")) throw Error("Missing frontend");
    console.log(process.argv[2], pkgs.length, "library components");
  ' "$file" "$part"
done
