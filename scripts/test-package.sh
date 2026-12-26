#!/usr/bin/env bash
# Exercise the actual check against package metadata without registry access.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/gh" <<'STUB'
#!/usr/bin/env bash
set -eu
[[ $1 == api && $2 == "$ENDPOINT" ]]
printf '%s\n' "$METADATA"
STUB
chmod +x "$tmp/gh"
export PATH="$tmp:$PATH"
source_repo=kash-cedarpeak/wellnesslog
fork=example/journal
check() {
  local want=$1 repo=$2 visibility=$3 origin=$4 private=$5 result=deny
  export ENDPOINT="users/${repo%/*}/packages/container/${repo#*/}-self-hosted"
  export METADATA
  METADATA=$(jq -n --arg v "$visibility" --arg r "$origin" --argjson p "$private" \
    '{visibility:$v,repository:{full_name:$r,private:$p}}')
  if scripts/check-package.sh "$repo" "${6:-ghcr.io/$repo-self-hosted}"; then result=allow; fi
  [[ $result == "$want" ]] || { echo "Unexpected $result for $repo ($visibility, $origin, $private)" >&2; exit 1; }
}
check allow "$source_repo" public "$source_repo" false
check deny "$source_repo" private "$source_repo" false
check deny "$source_repo" public "$fork" false
check deny "$source_repo" public "$source_repo" true
check deny "$source_repo" public "$source_repo" null
check deny "$source_repo" public "$source_repo" false "ghcr.io/$fork-self-hosted"
check allow "$fork" private "$fork" true
check deny "$fork" public "$fork" false
check deny "$fork" private "$fork" false
stage=ghcr.io/kash-cedarpeak/wellnesslog-staging
export ENDPOINT=users/kash-cedarpeak/packages/container/wellnesslog-staging
export METADATA='{"name":"wellnesslog-staging","visibility":"private"}'
scripts/check-package.sh "$source_repo" "$stage" --staging
reject_stage() {
  if scripts/check-package.sh "$source_repo" "$1" --staging; then
    echo 'Accepted an unsafe staging destination' >&2
    exit 1
  fi
}
reject_stage "ghcr.io/$source_repo-self-hosted"
METADATA='{"name":"wellnesslog-staging","visibility":"public"}'
reject_stage "$stage"
METADATA='{"name":"wellnesslog-staging","visibility":"private","repository":{"private":false}}'
reject_stage "$stage"
echo "Package ownership and visibility checks passed."
