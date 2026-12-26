# Releases, packages and deployments

WellnessLog ships first as a native Linux AMD64 archive. The GitHub Container Registry (GHCR) image carries the same executable. A release is a version people can install. A production deployment in GitHub records the version verified on the server. Publishing a version never connects Actions to the VPS.

## Private signing and software inventories

Generate a dedicated encrypted signing key once with `cosign generate-key-pair` in a protected directory outside the checkout. Keep the private key and its passphrase out of GitHub, chat and logs. Back it up securely and give operators the public key over a separate trusted channel. Set `COSIGN_KEY` and `COSIGN_PUBLIC_KEY` to absolute local file paths. The signing script checks the public key against [the project verification key](release-signing.pub). Independently confirm its SHA-256 fingerprint. For a fork, pin your own key before signing. The script disables public signing services and log submission. Verification relies on that pinned public key without the protections of a public transparency log.

The archive and image include two CycloneDX software bills of materials. `build.cdx.json` inventories npm and Go inputs, including build tools. `runtime.cdx.json` inventories the Go executable. The container workflow also inventories the image with its base OS and stores the result as an Actions artifact. Inventory generation is separate from the vulnerability checks.

The first release in a new repository has no previous tag to verify. Only an empty tag and release history permits the synthetic upgrade fixture. After publication, use the latest signed release for every upgrade check.

## Cut a beta release

Run **Release candidate** manually on the reviewed main commit with an unused version. After the merge gate, browser smoke, binary scan, migration and signed upgrade checks succeed, the workflow builds a draft from the intervening commits and the candidate's three Trivy inventories. The default creates a seven-day Markdown artifact only. Select **create_draft** to save an unpublished draft under that version. Only that optional job gets contents write. Review the generated text, known exposures and the matching final signed inventories before publishing. Never distribute rehearsal artifacts as signed releases.

Include a **Security** section with each release. Use the [advisory register](../SECURITY.md#published-dependency-advisories) to list fixed IDs, dependency versions, remaining public advisories and mitigations. Review the signed archive and image audit before calling a fix shipped. Keep undisclosed findings private.

**Verify published release** runs on publication and can also check an existing signed version manually from `main`. It checks the archive, manifest, three inventories, revision and signed image digest, then compares the container executable without starting it. It needs read access to the package. If publishing through a different workflow, explicitly dispatch verification as well. An unverified release needs investigation before recommending it.

With a current trusted checkout containing the release tag, Cosign, jq, Docker and read access to the registry, verify an empty directory populated only with that release's assets by running `scripts/verify-release.sh "$tag" "$download_directory"`. See [the CI guide](https://github.com/kash-cedarpeak/wellnesslog/blob/main/docs/continuous-integration.md) for the local browser rehearsal.

1. Use a clean checkout of the reviewed commit on `main`. Confirm the intended repository visibility and a successful **Validate** workflow. Use the same personal GitHub account for Git and the GitHub CLI. Review the [release checklist](../VALIDATION.md) and identify outstanding manual checks in the release notes.
2. Use Node.js 24, Go from `go.mod`, and a local PostgreSQL installation with `pg_config`, `initdb` and `pg_ctl`. Run the checks as an ordinary user. Tests use a disposable database on a private socket. Packaging requires Git, tar, sha256sum and Trivy. Use Cosign 3 for private signing.
3. Choose a new tag. For a release matching a live installation, use its original build toolchain and compare the executable hash with the server before publishing. Never replace an existing tag or archive.

```sh
export GH_HOST=github.com
tag=v0.1.0-beta.6 # example only, choose an unused tag when publishing
scripts/check-release.sh
scripts/package.sh "$tag"
scripts/sign-release.sh "$tag"
stage=ghcr.io/kash-cedarpeak/wellnesslog-staging
public=ghcr.io/kash-cedarpeak/wellnesslog-self-hosted
image="$stage:staging-$(git rev-parse HEAD)"
scripts/image.sh "$tag" "$image" https://github.com/kash-cedarpeak/wellnesslog
scripts/test-image-migration.sh "$image"
scripts/scan-advisories.sh image "release-output/scan-$tag" "$image"
trivy image --image-src docker --offline-scan --disable-telemetry --format cyclonedx -o "release-output/wellnesslog-$tag-image.cdx.json" "$image"
git tag -a "$tag" -m "WellnessLog $tag"
git push origin "refs/tags/$tag"
```

Staging is private. The public [self-hosted package](https://github.com/kash-cedarpeak/wellnesslog/pkgs/container/wellnesslog-self-hosted) gets the signed manifest and version tag only after approval. Keep the staging package unlinked, with no repository Actions grants. Do not attach a source label that could cause automatic inheritance. Never give fork CI the staging credential.

Authenticate locally with package write access. Push only to the verified private destination. Sign that immutable staging digest and use the **same digest under the public name** in the signed release inventory. Keep the signing key outside Actions.

```sh
scripts/check-package.sh kash-cedarpeak/wellnesslog "$stage" --staging
scripts/check-package.sh kash-cedarpeak/wellnesslog "$public"
docker push "$image"
digest=$(crane digest "$image")
scripts/sign-release.sh "$tag" "$stage@$digest"
image_digest="$public@$digest"
cd release-output
name="wellnesslog-$tag"
printf '%s\n' "$image_digest" > "$name-image.txt"
cp "$COSIGN_PUBLIC_KEY" release-signing.pub
sha256sum "$name-linux-amd64.tar.gz" "$name-linux-amd64.tar.gz.sha256" "$name-linux-amd64.tar.gz.sigstore.json" \
  "$name-build.cdx.json" "$name-runtime.cdx.json" "$name-image.cdx.json" "$name-image.txt" release-signing.pub > "$name-SHA256SUMS"
cosign sign-blob --key "$COSIGN_KEY" --use-signing-config=false --tlog-upload=false --yes \
  --bundle "$name-SHA256SUMS.sigstore.json" "$name-SHA256SUMS"
cd ..
scripts/verify-release.sh "$tag" release-output --staged
```

Use the candidate draft or create an unpublished draft for the reviewed tag. Attach only the eight files named in the checksum inventory, the inventory and its signature bundle. Review the diff, notes and signatures and publish when approved. There is no automatic publication. The release event verifies signed files and inventories before container promotion. Wait for these checks to pass. The new public image becomes available after promotion.

### Promote a signed digest

Configure the `container-release` environment with required maintainer review, no administrator bypass, and a deployment branch policy allowing only `main`. Store a dedicated expiring classic token with only `read:packages` as the environment secret `STAGING_READ_TOKEN`. This token can read packages available to its account. Use a separate, minimally privileged reader where possible. Keep the public package’s Actions Write grant limited to this project.

Run **Promote signed container** on main with a published tag and the exact `sha256:…` digest. Leave **promote** unchecked to verify without writing. Review the workflow revision and inputs before approving the environment. The job checks the signed public destination, authenticates the private digest, compares the executable with the archive, scans the image and tests migration on a disposable database.

Only an explicitly approved promotion uses the repository token with package write permission. A loopback registry separates the reader and publisher credentials. The publisher rechecks the signature and release labels, refuses existing versions and copies the exact signed image and Cosign 3 referrer index without rebuilding. A final job verifies the public download. If a check fails, investigate before retrying. Never overwrite an existing version.

The publisher uses ORAS to copy the complete signature index in one write. It disables automatic fallback indexing during that copy so the registry never needs to replace a temporary index. Keep the `sha256-` tags and the untagged signature bundles they reference. Removing those bundles can break signature verification.

## Install or inspect a release

Download the archive, checksum and signature bundle from the GitHub release into an empty directory. Use your independently trusted public key before extracting it.

```sh
tag=v0.1.0-beta.6 # example only, choose an unused tag when publishing
archive="wellnesslog-$tag-linux-amd64.tar.gz"
cosign verify-blob --key "$COSIGN_PUBLIC_KEY" --insecure-ignore-tlog --bundle "$archive.sigstore.json" "$archive"
# Run these two commands with all release assets downloaded.
cosign verify-blob --key "$COSIGN_PUBLIC_KEY" --insecure-ignore-tlog --bundle "wellnesslog-$tag-SHA256SUMS.sigstore.json" "wellnesslog-$tag-SHA256SUMS"
sha256sum -c "wellnesslog-$tag-SHA256SUMS"
sha256sum -c "$archive.sha256"
tar -xzf "$archive"
sha256sum -c SHA256SUMS
cat VERSION
```

The first line of `VERSION` is the tag and the second is its source commit. Follow the [native install or upgrade procedure](self-hosting.md). The initial installer is only for a fresh server.

## Public container

The [self-hosted container](https://github.com/kash-cedarpeak/wellnesslog/pkgs/container/wellnesslog-self-hosted) supports anonymous pulls starting with `v0.1.0-beta.6`. Use an explicit version tag for testing. Use only signed release digests. Staging is private.

```sh
docker pull --platform linux/amd64 ghcr.io/kash-cedarpeak/wellnesslog-self-hosted:v0.1.0-beta.6
```

For installation, [verify the release manifest](#install-or-inspect-a-release) first. Its signed checksums authenticate the image digest file. Use the digest below for migration and startup. The image is Linux AMD64, uses a non-root user, and contains neither PostgreSQL nor a web proxy. On a dedicated Linux host the server binds to loopback on port 8787. This example shares the host network so the existing host Caddy can reach it. It expects a TCP database URL reachable from that host. Set the same configuration as the native service, using a private environment file outside the repository.

```sh
tag=v0.1.0-beta.6
# Run from the verified release directory.
image=$(cat "wellnesslog-$tag-image.txt")
cosign verify --key "$COSIGN_PUBLIC_KEY" --insecure-ignore-tlog "$image"
docker pull --platform linux/amd64 "$image"
docker run --rm --network host --read-only --cap-drop ALL --env-file /etc/wellnesslog/container.env "$image" migrate
docker run --rm --network host --read-only --cap-drop ALL --env-file /etc/wellnesslog/container.env "$image"
```

Use a separate test database for trials. Verify a backup before any upgrade. Bind-mount any configured verification file or country database read-only at its configured path, readable by UID 65532. Do not run the native service and a container on the same port. The deployed site uses systemd and the native binary.

## Record the running version

After a manual upgrade and verification, run the following from the tagged source checkout. Use a local SSH configuration with a pinned `wellnesslog` host and an unlocked key. No SSH keys or production secrets belong in GitHub Actions.

```sh
scripts/record-deployment.sh "$tag" journal.example.org "/path/to/pinned-ssh-config"
```

The script downloads and checks the release, verifies the running process over SSH, tests public and protected endpoints, and records a successful `production` deployment on the matching commit. It stops on a mismatch. For rollback, follow the [upgrade notes](self-hosting.md#upgrades), recheck the running version and document the rollback in GitHub. A GitHub deployment status alone cannot change the server.
