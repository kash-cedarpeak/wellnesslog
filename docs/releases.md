# Releases, packages and deployments

WellnessLog ships first as a native Linux AMD64 archive. The GitHub Container Registry (GHCR) image carries the same executable. A release is a version people can install. A production deployment in GitHub records the version verified on the server. Publishing a version never connects Actions to the VPS.

## Signing and software inventories

The official archive, signed checksum inventory and OCI image digest use the same trusted release identity. Versions `v0.1.0-beta.6`, `v0.1.0-beta.7` and `v0.1.0-beta.8` require the historical [public key](release-signing.pub). Keep an independently verified copy for those versions. Later official releases require a GitHub Actions certificate from the exact release workflow on main and the tagged source commit. Verification never falls back to an older key.

The new signer uses short-lived GitHub OIDC credentials with Cosign. The signing certificate and hashes appear in the public Sigstore log, including for rehearsal builds. Only public release candidates belong here. New checksum inventories cover `release-identity.txt`. Its content must match the trusted policy. Never use downloaded metadata to choose the issuer, workflow or commit.

The build SBOM covers development inputs. The runtime SBOM covers the Go executable. The image SBOM also covers the operating system packages. Review the authenticated CycloneDX inventories, independent Syft check and current vulnerability scan for every release.

## Cut a beta release

1. Review the merged commit and confirm the main branch passed its merge gate. In [Release candidate](https://github.com/kash-cedarpeak/wellnesslog/actions/workflows/release-candidate.yml), choose **Run workflow** on main. Use a new version. Leave **create_draft** unchecked for keyless signing.
2. Choose **none** for unsigned validation, **rehearse** with a reserved version such as `v0.0.0-rehearsal.1` for a signing test, or **publish** for an official version. Only the owner on the original repository can request signing. The existing draft checkbox belongs to the unsigned path.
3. Review the commit, version, mode, notes, smoke results, migration, vulnerability checks and inventories in the same run. Use **Review deployments → container-release → Approve and deploy** to authorize that run. A phone browser works. The approval protects the signing job. It does not install a server.
4. The signer takes the exact Linux archive from this run, builds the image, compares the executable, runs the migration and scanner checks, and stages the image in a temporary registry on the runner. It uses no long-lived private signing key or staging credential. The rehearsal has read-only repository and package permissions and exits after verifying all three signatures. It creates no remote tag, GitHub release or GHCR version.
5. Publication checks every uploaded draft asset against its digest. It copies the completed signature index once, then publishes the version tag and GitHub release. Check **verify-publication** for a fresh download and registry verification. A failed job can leave a draft or partial publication. Inspect existing assets and registry digests before any recovery. Never replace an already published version.

### Promote a signed digest

The older **Promote signed container** workflow remains available for checking existing private staging objects. Its read-only credential stays in the protected environment. The new keyless path stages and promotes in one protected run. Both paths preserve the complete signature index and its referenced bundle.

## Install or inspect a release

Use a trusted full checkout of main with the published tags and Cosign 3, Docker, GitHub CLI and jq. In the following example, replace the tag with the version you intend to verify. The verifier checks the archive, signed inventory, version, source revision, SBOMs, registry digest and matching executable. It does not start the downloaded application.

```sh
tag=v0.1.0-beta.8
download=$(mktemp -d)
gh release download "$tag" --repo kash-cedarpeak/wellnesslog --dir "$download"
scripts/verify-release.sh "$tag" "$download"
```

For a native-only inspection use `--assets-only` as the last argument. Stop on any error. Extract into an empty directory only after signature verification and check `sha256sum -c SHA256SUMS` there. The first line of `VERSION` is the tag and the second is its source commit. Follow the [native install or upgrade procedure](self-hosting.md). Use the initial installer only on a fresh server.

## Public container

The [self-hosted container](https://github.com/kash-cedarpeak/wellnesslog/pkgs/container/wellnesslog-self-hosted) supports anonymous pulls starting with `v0.1.0-beta.6`. Use an explicit version tag for testing. Use only signed release digests. Candidates remain in private or runner-local staging until promotion.

```sh
docker pull --platform linux/amd64 ghcr.io/kash-cedarpeak/wellnesslog-self-hosted:v0.1.0-beta.6
```

For installation, [verify the release manifest](#install-or-inspect-a-release) first. Its signed checksums authenticate the image digest file. Use the digest below for migration and startup. The image is Linux AMD64, uses a non-root user, and contains neither PostgreSQL nor a web proxy. On a dedicated Linux host the server binds to loopback on port 8787. This example shares the host network so the existing host Caddy can reach it. It expects a TCP database URL reachable from that host. Set the same configuration as the native service, using a private environment file outside the repository.

```sh
cd "$download"
image=$(cat "wellnesslog-$tag-image.txt")
# Verify the complete release above before using this authenticated digest.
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
