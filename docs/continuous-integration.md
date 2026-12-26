# Continuous integration and release checks

[View workflow runs](https://github.com/kash-cedarpeak/wellnesslog/actions) or inspect the [workflow files](../.github/workflows/). Each run identifies the commit it checked. A successful PR run does not publish a release or deploy a server.

## Pull requests and main

[Validate](../.github/workflows/ci.yml) calls nine prerequisites on every PR to main and push to main. Configure **Merge gate** as the required check where branch rules are available. It runs even after upstream failures and rejects any skipped, failed or cancelled job. Manual runs and schedules remain available for individual workflows. A passing job does not turn on repository protection.

[Signed release upgrade](../.github/workflows/upgrade.yml) downloads the most recently published release, including betas. Before the first release, a repository with no tags uses a synthetic database fixture and tests two migration passes and recovery with the candidate. Once a release exists, the workflow verifies the archive signature with the trusted main key and matches the version and tag commit. It tests the PR archive with an isolated PostgreSQL cluster and two synthetic accounts using the same record ID. Both migration passes must preserve records, history and usage. A separate database must restore the pre-upgrade backup and work with the previous executable. The same check runs for release candidates. The run summary reports native executable and compressed archive sizes against that release. Growth over 10% triggers a warning while we gather a baseline. Missing or empty artifacts fail. Use `scripts/test-upgrade.sh /path/to/trusted/previous /path/to/trusted/candidate` for a local rehearsal with native binaries.

The release candidate workflow checks that the newest Validate push for its exact main commit has a successful Merge gate. A failing or incomplete run stops release preparation.

The Go integration suite also runs the [JavaScript client](../tests/import-export.mjs) against a loopback Go server and the disposable PostgreSQL database. The [beta.4 fixture](../tests/beta4-export.json) came from `unpack()` at tag `v0.1.0-beta.4` using synthetic records for all six categories. It covers replacing starter templates, preserving the five supplement windows and rejecting import into a populated journal. Keep this reference independent of the current export code. Use only invented data for additional fixtures.

After a production build, `node scripts/web-size.mjs` totals the individual gzip sizes of all JavaScript and CSS files in `dist`. The reference comes from running the same measurement on a clean beta.4 build with Node 24 and its locked dependencies. Growth over 10% generates a review warning. These totals include lazy chunks and exclude images, so they do not measure an initial page load.

| Workflow | Evidence | Run locally |
| --- | --- | --- |
| Frontend tests | Svelte interactions in Vitest, Testing Library and jsdom. Uses synthetic data without external media requests. | `npm ci` then `npm run test:components` |
| Validate | Upgrades a pre-beta session, applies the schema repeatedly, checks owner isolation and failed transactions, runs Go, Node, license and build checks, and creates an AMD64 archive with inventories. | `scripts/check-release.sh` then `go vet ./...` |
| PostgreSQL and Go race tests | Runs the migration fixture and uncached Go tests with the race detector on PostgreSQL 15 and 17. Two concurrent journal saves must produce one winner, one conflict and one new revision. | `scripts/check-release.sh --race` uses the local PostgreSQL major and a C compiler. |
| Container dry run | Reuses the archive from the calling run. Checks the non-root image, executable identity and startup without credentials. Reports all severities, creates the third inventory and runs the actual image migration twice on an isolated PostgreSQL database. No registry push. | Follow the image build and scan in [the release guide](releases.md). |
| Go binary vulnerabilities | Scans the actual Linux executable in the calling job’s archive using govulncheck binary mode. Also runs on release candidates. | `govulncheck -mode binary wellnesslog` after a Linux build. |
| Security | Gitleaks examines history with redacted output. Trivy reports all severities for locked dependencies. The workflow tests how reports handle missing scans and unpatched issues. Also runs weekly. | See [security.yml](../.github/workflows/security.yml) for the scanner flags and pinned tools. |
| Workflow and documentation quality | Checks relative links and the security contact, shell errors, workflow syntax, permissions and unsafe expressions. | `node scripts/check-docs.mjs`, `actionlint` and the [other offline checks](../.github/workflows/quality.yml). |

Use Node 24, the Go version in [go.mod](../go.mod) and a local PostgreSQL installation. The validation script uses a temporary database and a local Unix socket. Never point test tools at a real journal. Treat pull requests as untrusted. PR jobs have read-only permissions and no release or deployment credentials.

[PostgreSQL and Go race tests](../.github/workflows/postgres.yml) runs as part of Validate on every PR to main and push to main. It also supports a manual run. Both pinned PostgreSQL services bind random loopback ports on the same temporary runner. Tests verify the server majors and use synthetic records. Refresh the image digests when updating PostgreSQL. The [Go race detector](https://go.dev/doc/articles/race_detector) checks executed paths for data races. The separate database assertions check conflicting writes. Release binaries still use CGO disabled.

## Backup recovery

[Backup recovery](../.github/workflows/recovery.yml) runs with Validate, weekly and on demand. With PostgreSQL, OpenSSL and Restic installed, run `scripts/test-recovery.sh` as an ordinary user. The script creates an isolated PostgreSQL cluster, two databases, a local encrypted repository and a temporary password. It invokes the real [backup script](../deploy/backup), checks all snapshot data, restores the dump and compares both accounts and their revisions. A restored session, access request or contact message fails the test.

The test has no production inputs or external storage access. Keep a separate operator recovery drill for actual backups, credentials and storage permissions. This path-filtered workflow should remain optional in branch protection.

## Release-only browser smoke tests

jsdom cannot check layout. Before signing, the manual [Release candidate](../.github/workflows/release-candidate.yml) uses a separate Playwright installation to run two Chromium checks against the production web build. One writes an invented journal entry and verifies the saved entry after a reload. The other checks that supplement windows wrap at 390 px and share a row at 1440 px without horizontal overflow.

```sh
npm ci --prefix tests/release
(cd tests/release && ./node_modules/.bin/playwright install --only-shell chromium)
scripts/check-release.sh --release-smoke
```

The test server binds to loopback, supplies a synthetic session, and uses the script's disposable PostgreSQL instance. Browser requests to other origins are blocked. The suite uses one worker and no retries. It does not exercise live Google sign-in, test external media or replace real-device testing. Normal builds and PR jobs never install the release browser.

## Release and verification

**Release candidate** produces a short-lived unsigned rehearsal. The maintainer checks the results and controls signing and publication. Release candidates also produce security notes and optionally save an unpublished draft. **Promote signed container** checks a published release against an operator-signed staging digest. Registry writes require a separate manual choice. CI tests unsigned images, wrong revisions, duplicate tags and a successful promotion on a temporary loopback registry. It uses a disposable key and no external publication. **Verify published release** independently verifies fresh downloads and the signed image by digest. See [Releases](releases.md) for requirements, manual signing and failure handling.

**Recheck latest signed release** selects the newest published release by publication time, including prereleases, weekly and on demand. It invokes the same release verifier. After signature and executable checks, Syft generates an independent CycloneDX inventory. The checker compares the complete versioned Go package URL set, normalizing the standard library version prefix. Trivy rescans the three authenticated inventories. A weekly failure can reflect new information about an unchanged release.

**Reading results.** Open the run summary or download the Markdown and JSON advisory reports. Source and dry-run image reports expire after seven days. Signed release reports and the independent SBOM expire after 30 days. High and critical findings block checks, including findings without a fix. Keep the durable [advisory register](../SECURITY.md#published-dependency-advisories) updated through reviewed PRs. Repeated matches across scopes can describe one advisory. An image can contain build metadata as well as installed packages.

To reproduce locally, use Trivy and Syft from [the tool pins](../scripts/security-tools.sh). Use a new output directory for each report. Run `scripts/scan-advisories.sh source /tmp/wl-source-report` or `scripts/scan-advisories.sh image /tmp/wl-image-report YOUR_LOCAL_IMAGE`. Only after verifying release signatures and checksums, pass the common path prefix ending in `wellnesslog-VERSION` to `scripts/compare-inventories.sh PREFIX OUTPUT.cdx.json` and `scripts/scan-advisories.sh release OUTPUT_DIRECTORY PREFIX`.

Keep secrets and actual records out of all test output. Report security concerns through the [private process](../SECURITY.md).
