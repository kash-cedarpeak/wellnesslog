#!/usr/bin/env bash
# Independent read of the authenticated Linux executable. Nothing here executes that file.
set -euo pipefail
prefix=${1:?Supply a verified release prefix}
report=${2:?Supply a new Syft report path}
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
tar -xOzf "$prefix-linux-amd64.tar.gz" wellnesslog > "$work/wellnesslog"
SYFT_CHECK_FOR_APP_UPDATE=false syft scan --quiet "file:$work/wellnesslog" -o "cyclonedx-json=$report"
# Compare versioned Go package URLs, including the standard library. Both tools omit
# the application version. Syft writes stdlib@1.x while Trivy writes stdlib@v1.x.
modules() {
  jq -er '
    if .bomFormat != "CycloneDX" then error("expected CycloneDX") else . end |
    [.components[].purl // empty | select(startswith("pkg:golang/") and contains("@"))
      | sub("^pkg:golang/stdlib@v"; "pkg:golang/stdlib@")] | unique |
    if (length > 1 and any(.[]; startswith("pkg:golang/stdlib@"))) then .[]
    else error("missing module or standard library inventory") end' "$1"
}
modules "$prefix-runtime.cdx.json" > "$work/trivy"
modules "$report" > "$work/syft"
diff -u "$work/trivy" "$work/syft"
echo "Syft and Trivy agree on $(wc -l < "$work/syft" | tr -d ' ') Go components."
