#!/usr/bin/env bash
# Signer policy belongs to the trusted checkout. Never select it from an asset.
release_identity() {
  local version=$1 revision=$2 legacy_key=$3
  [[ $revision =~ ^[0-9a-f]{40}$ ]] || return 1
  case "$version" in
    v0.1.0-beta.[678])
      VERIFY_ARGS=(--key "$legacy_key" --insecure-ignore-tlog)
      TRUST_FILE=release-signing.pub ;;
    *)
      VERIFY_ARGS=(
        --certificate-identity 'https://github.com/kash-cedarpeak/wellnesslog/.github/workflows/release-candidate.yml@refs/heads/main'
        --certificate-oidc-issuer https://token.actions.githubusercontent.com
        --certificate-github-workflow-sha "$revision"
      )
      TRUST_FILE=release-identity.txt ;;
  esac
}

write_identity() {
  printf 'identity=%s\nissuer=%s\nrevision=%s\n' "${VERIFY_ARGS[1]}" "${VERIFY_ARGS[3]}" "${VERIFY_ARGS[5]}"
}
