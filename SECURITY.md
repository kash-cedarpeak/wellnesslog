# WellnessLog security policy

**[Report a vulnerability privately](https://wellnesslog.fit/contact?topic=security)**. Select **Security**. You can report a problem with the software or with wellnesslog.fit without a GitHub or WellnessLog account.

Keep undisclosed security findings out of GitHub issues, pull requests, discussions and public logs. If you see another person's data, stop immediately. Record the approximate time and affected feature without opening, copying or sharing any additional records.

## How to report a problem

**First contact.** Use a reachable email address. Keep the message within the 1,000-character form limit. Begin with “Security report” and describe the affected feature, the version if known, and the possible impact. Say whether the problem is ongoing. Ask for a private follow-up channel before sending technical details.

> Security report — I found a possible account isolation problem when switching between two test accounts on self-hosted version [tag]. I used invented records. How can I share the steps privately?

The example above is fictional. Do not include passwords, OAuth codes, cookies, tokens, keys, full URLs with query strings, health records, real exports, database dumps or unredacted screenshots. If a credential was exposed, revoke or rotate it through the issuing service. Never send the credential as proof.

**Who sees the report.** The form uses HTTPS. The site owner and administrators with database access can read your email address, topic, message and submission time. Regular cleanup removes messages after 30 days. Keep your own sanitized notes. The form is reviewed manually. If you have no reply after a week, follow up with the date of the original report and a short summary.

**Private follow-up.** Once you agree on a channel with the maintainer, share only what is needed to reproduce the problem.

- Identify the release tag and commit from `VERSION`, the image digest, or the source commit from `git rev-parse HEAD`. For wellnesslog.fit, provide the approximate time and time zone instead.
- Describe the environment, relevant settings without values that identify people, and the access needed to trigger the problem.
- Give the shortest steps using synthetic records, the expected result, the actual result and who could be affected.
- Include a sanitized error or a dependency advisory ID if useful. Explain where the affected component runs. A working exploit is unnecessary.

## What to report and where

| Concern | Where to start |
| --- | --- |
| A sign-in bypass, session mix-up, cross-account read or unauthorized edit | Use the [security form](https://wellnesslog.fit/contact?topic=security). Include the affected workflow. |
| Unintended disclosure through exports, imports, backups, logs, media or public forms | Use the security form. Describe the type of information at risk without sending it. |
| A suspect release, unexpected image digest, exposed project key or compromised build | Stop using the suspect artifact. Report its version, source and observed digest privately. |
| A dependency alert with a plausible effect on users or the build | Report the affected version and impact privately. Distinguish build tools from components in the deployed application. |
| A configuration problem or exposed data on a separately operated site | Contact that operator privately. If a WellnessLog defect contributed, also report the defect to the project without identifying users. |
| Account help, privacy questions or deletion requests | Contact the operator of your installation. For wellnesslog.fit use [Contact](https://wellnesslog.fit/contact) and choose the appropriate topic. |
| A routine bug with no security impact | Follow the [contribution guide](https://github.com/kash-cedarpeak/wellnesslog/blob/main/CONTRIBUTING.md) and use sample data. If in doubt, report privately first. |

## Supported versions

WellnessLog is in beta. Security fixes target the current default branch. Check the [release notes](https://github.com/kash-cedarpeak/wellnesslog/releases) for the first published build containing a fix. A change on `main` does not update an installed server.

| Version or installation | Security maintenance |
| --- | --- |
| Current `main` | Target for investigation, regression tests and fixes. |
| Most recent tagged beta, native archive or matching container | Report issues with the exact version. Check for a newer signed release before upgrading. |
| Earlier betas and pinned image digests | Older artifacts remain unchanged. There is no separate backport commitment. |
| Forks, custom builds and third-party packages | Ask the distributor about its patches. Report defects in shared code here. |

## Safe testing and coordinated disclosure

Use an isolated installation you control, disposable accounts and invented records. Test account separation with two accounts you own. Keep the synthetic sign-in harness on loopback with a disposable database. Never publish it through a reverse proxy or shared preview.

This policy does not authorize testing wellnesslog.fit, other installations or third-party services. Avoid automated probing of live systems, denial of service, social engineering, attempts to access other accounts and destructive tests. If you encounter a problem during ordinary use, a brief description is enough to start.

Keep reproduction details private while the maintainer assesses impact and prepares a fix. Coordinate disclosure timing and any credit with the maintainer before publishing. Response and fix times depend on impact and the ability to reproduce the issue.

## What operators should protect

- **Sign-in.** For restricted access, configure [`GOOGLE_ALLOWED_EMAILS`](docs/self-hosting.md#private-sign-in). Google OAuth testing mode alone does not restrict basic sign-in to named testers. Removing an email blocks future sign-ins. Existing sessions can remain valid for up to 14 days unless the user signs out.
- **Server access.** Terminate HTTPS at the reverse proxy, keep the Go listener on loopback and use the local PostgreSQL socket. Restrict access to service configuration, database credentials, SSH keys and backup keys. Apply operating system and dependency updates.
- **Records and recovery.** Database administrators can read account records. Revisions and backups may retain deleted content. Treat JSON and CSV exports as sensitive. Configure [encrypted backups](docs/self-hosting.md#security-and-backups) separately and test restoration in isolation before relying on them.
- **Food scanning.** Barcode and nutrition label photos are processed locally. Choosing **Look up barcode** sends the product code to Open Food Facts, which also receives your IP address and browser information. The lookup omits cookies and the referrer. Saved entries can include the barcode and nutrient amounts.
- **External services.** Library and workout views fetch thumbnails directly from `i.ytimg.com` without cookies or a referrer. This exposes the IP address, browser information and requested video IDs to YouTube before playback. An explicit Play action loads the YouTube or Vimeo player. External guides open in a separate tab.

## Verifying the software

Use the [release verification instructions](docs/releases.md#install-or-inspect-a-release) before installing. Use the exact GitHub Actions workflow identity and commit from a trusted checkout. For beta.6 to beta.8 confirm the historical public key independently. Verify the Cosign signature on the archive and checksum manifest, then check the files against that manifest. For containers, verify the signature on the [immutable image digest](docs/releases.md#public-container). Stop if any check fails.

The build, runtime and image software bills of materials (SBOMs) describe different sets of dependencies. Use the inventory for the artifact you are investigating. New official releases use public transparency log verification. Only beta.6 through beta.8 use the historical pinned key without a public log.

## Published dependency advisories

This register covers already public advisories. New reports and details of unpatched WellnessLog defects stay in the private process above. [Release audits](https://github.com/kash-cedarpeak/wellnesslog/actions/workflows/release-audit.yml) recheck the most recently published version weekly. Each run includes scope, installed versions, severity and any fixes listed upstream. A scanner match alone does not establish that the affected code runs.

### Fixes shipped in v0.1.0-beta.5

The 2026-12-26 review used the signed build, runtime and container inventories with the 2026-12-25 Trivy database. The register counts the same module across inventories once.

| ID | Finding | Assessment and action | First fixed release |
| --- | --- | --- | --- |
| [CVE-2026-39824](https://pkg.go.dev/vuln/GO-2026-5024) | Low · `golang.org/x/sys` v0.20.0 | The advisory affects the Windows package. The shipped Linux AMD64 dependency graph uses `x/sys/unix` and excludes the affected package. Updated to v0.44.0. | v0.1.0-beta.5 |

No reviewed CVE in this snapshot is awaiting an upstream fix. No new WellnessLog CVE is claimed.

**Fixed in v0.1.0-beta.5.** The [container base](deploy/Dockerfile) now uses the signed Distroless Debian 13 nonroot image. Its AMD64 inventory includes `ca-certificates` 20250419+deb13u1 and `tzdata` 2026f. Trivy no longer reports the four Debian 12 advisories below. CI rejects their return even at unknown severity. The existing beta.4 image remains unchanged. Its users need a replacement image to receive the update. The native executable uses the host's system packages.

| Debian advisory IDs | Container package in beta.4 | Debian 12 fix listed in the beta.4 scan |
| --- | --- | --- |
| DLA-4845-1 | `ca-certificates` 20250419~deb12u1 | 20250419~deb12u2 |
| DLA-4792-1, DLA-4854-1, DLA-4867-1 | `tzdata` 2026b-0+deb12u1 | 2026f-0+deb12u1 |

### How we track fixes

- Record a public advisory ID, affected versions, scope, exposure assessment, interim action and review date. When no fix is available, record **awaiting upstream**, mitigation and the next check. Review pending items weekly.
- Distinguish an upstream fix, a dependency update on `main` and a verified release. Record the first shipped version and digest only after checking the signed artifacts. Retain closed entries and reference them in the release notes. A finding disappearing from a scan is insufficient evidence of a patch.
- Gitleaks checks history with redacted output. Trivy scans locked dependencies including development tools, container images and release inventories. High and critical matches fail checks even when no fix is listed. Syft independently inventories the released executable. Go binary vulnerability checks use the Go vulnerability database. These tools neither open update PRs nor prove the absence of vulnerabilities.

See the [validation checklist](https://github.com/kash-cedarpeak/wellnesslog/blob/main/VALIDATION.md) for the scope of testing. The project also publishes its reporting address in [security.txt](https://wellnesslog.fit/.well-known/security.txt).
