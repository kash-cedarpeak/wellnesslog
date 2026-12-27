#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/release-identity.sh
revision=1111111111111111111111111111111111111111
for n in 6 7 8; do
  release_identity "v0.1.0-beta.$n" "$revision" trusted.pub
  test "$TRUST_FILE" = release-signing.pub
  test "${VERIFY_ARGS[*]}" = "--key trusted.pub --insecure-ignore-tlog"
done
for version in v0.0.0-rehearsal.1 v0.1.0-beta.9 v0.1.0-beta.80 v1.0.0; do
  release_identity "$version" "$revision" untrusted.pub
  test "$TRUST_FILE" = release-identity.txt
  test "${VERIFY_ARGS[*]}" = "--certificate-identity https://github.com/kash-cedarpeak/wellnesslog/.github/workflows/release-candidate.yml@refs/heads/main --certificate-oidc-issuer https://token.actions.githubusercontent.com --certificate-github-workflow-sha $revision"
  write_identity | grep -Fx "revision=$revision"
done
if release_identity v1.0.0 shortened dummy; then exit 1; fi
echo 'Legacy and keyless signer policies are disjoint.'
