#!/usr/bin/env bash
# Run after check-release.sh. Only named distribution files enter the tarball.
set -euo pipefail
cd "$(dirname "$0")/.."
tag=${1:?Supply a version such as v0.1.0-beta.1}
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]] || exit 2
sha256sum -c SHA256SUMS
[[ -x wellnesslog ]]
out=release-output
mkdir -p "$out"
name="wellnesslog-$tag-linux-amd64.tar.gz"
[[ ! -e "$out/$name" ]] || { echo "Archive already exists: $out/$name" >&2; exit 1; }
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
files=(LICENSE NOTICES.txt README.md SECURITY.md docs/{self-hosting,architecture,releases,licensing,openbao,oura}.md
  docs/release-signing.pub public/{dm-sans,manrope}-license.txt
  deploy/openbao/{install-local.sh,read.hcl,server.hcl,start.py,wellnesslog-bao.service,wellnesslog.conf}
  deploy/{backup,backup.env.example,Caddyfile,check.sh,install.sh,signup.sh,monitor.sql,postgres.conf,wellnesslog.service,wellnesslog-backup.service,wellnesslog-backup.timer})
git archive --format=tar HEAD -- "${files[@]}" | tar -xf - -C "$stage"
install -m 0755 wellnesslog "$stage/wellnesslog"
install -m 0644 dist/third-party-licenses.txt "$stage/third-party-licenses.txt"
files+=(third-party-licenses.txt)
scripts/sbom.sh "$tag" "$stage/wellnesslog"
for part in build runtime; do
  cp "$out/wellnesslog-$tag-$part.cdx.json" "$stage/$part.cdx.json"
done
printf '%s\n%s\n' "$tag" "$(git rev-parse HEAD)" > "$stage/VERSION"
(
  cd "$stage"
  sha256sum wellnesslog VERSION build.cdx.json runtime.cdx.json "${files[@]}" > SHA256SUMS
  sha256sum -c SHA256SUMS > /dev/null
)
export COPYFILE_DISABLE=1
tar -czf "$out/$name" -C "$stage" wellnesslog VERSION SHA256SUMS build.cdx.json runtime.cdx.json "${files[@]}"
(cd "$out" && sha256sum "$name" > "$name.sha256" && sha256sum -c "$name.sha256")
