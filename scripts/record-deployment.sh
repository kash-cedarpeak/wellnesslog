#!/usr/bin/env bash
# Record an already running native release. This script never changes the VPS.
set -euo pipefail
cd "$(dirname "$0")/.."
tag=${1:?Supply a published release tag}
domain=${2:?Supply the public hostname}
ssh_config=${3:?Supply the SSH config containing the wellnesslog host}
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]]
[[ "$domain" =~ ^[a-z0-9][a-z0-9.-]+[a-z0-9]$ ]]
export GH_HOST=github.com
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
test "$(gh api "repos/$repo" --jq .visibility)" = private
test "$(gh release view "$tag" --json isDraft --jq .isDraft)" = false
revision=$(gh api "repos/$repo/commits/$tag" --jq .sha)
test "$revision" = "$(git rev-parse --verify "$tag^{commit}")"
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
archive="wellnesslog-$tag-linux-amd64.tar.gz"
gh release download "$tag" -D "$dir" -p "$archive" -p "$archive.sha256"
(cd "$dir" && sha256sum -c "$archive.sha256")
test "$(tar -xOf "$dir/$archive" VERSION)" = "$(printf '%s\n%s' "$tag" "$revision")"
expected=$(tar -xOf "$dir/$archive" wellnesslog | sha256sum | cut -d' ' -f1)
actual=$(ssh -F "$ssh_config" -o BatchMode=yes -o StrictHostKeyChecking=yes wellnesslog \
  'systemctl is-active --quiet wellnesslog && sha256sum "/proc/$(systemctl show -p MainPID --value wellnesslog)/exe"' | cut -d' ' -f1)
test "$expected" = "$actual" || { echo "The running release differs." >&2; exit 1; }
bash deploy/check.sh "$domain"
echo "Verified $revision, executable $actual"
existing=$(gh api "repos/$repo/deployments?environment=production&sha=$revision" --jq '.[0].id // empty')
if [[ -n "$existing" ]]; then
  echo "Existing deployment $existing, check its status before recording again." >&2
  exit 1
fi
id=$(gh api --method POST "repos/$repo/deployments" -f ref="$revision" -F auto_merge=false \
  -F production_environment=true -f environment=production -f task=record \
  -f "description=Verified existing native release $tag" -f "payload[sha256]=$actual" -f "payload[tag]=$tag" --jq .id)
[[ "$id" =~ ^[0-9]+$ ]]
echo "Deployment $id"
gh api --method POST "repos/$repo/deployments/$id/statuses" -f state=success \
  -f "environment_url=https://$domain" -f "log_url=https://github.com/$repo/releases/tag/$tag" \
  -f "description=Matched the live native executable and checked HTTPS, health and private API access." --jq .state
