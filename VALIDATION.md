# What has been verified?

## Local checks for beta.6

On macOS ARM64 with Go 1.27.5, Node 24.22.1 and PostgreSQL 16.15, the release check with `--race`, the Node and Svelte component suites, `go vet ./...` and the isolated backup recovery test passed. The installer checks cover restricted access, explicit open signup and invalid or conflicting settings. The Linux AMD64 cross-build is measured in [architecture](docs/architecture.md).

Record candidate and published artifact checks separately. Real Google consent, mobile interaction and server resource limits require sign-off on the target installation.

## Reproduce the checks

For an isolated local run, install PostgreSQL and a C compiler and run `scripts/check-release.sh --race`. It creates a temporary Unix-socket cluster, checks the pre-beta upgrade twice and runs the regular and race-enabled Go suites. [CI](docs/continuous-integration.md) repeats the upgrade and race tests on PostgreSQL 15 and 17.

For manual checks, use a disposable database owned by a test role with schema creation privileges. The fixtures apply SQL, create sessions and write records. Never use a production database. Run in a clean checkout with Node.js 24, npm and Go 1.27.5.

```sh
# Set TEST_DATABASE_URL locally before running this block.
(
  set -eu
  test -n "${TEST_DATABASE_URL:-}" || { echo 'A disposable database is required'; exit 1; }
  npm ci
  node --test src/api.test.js
  npm run build
  npm run build:demo
  go mod verify
  CGO_ENABLED=0 go test -count=1 -v ./...
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -buildvcs=false -trimpath -ldflags='-s -w' -o wellnesslog .
  wc -c wellnesslog dist/assets/*.js dist/assets/*.css
  for f in dist/assets/*.js dist/assets/*.css; do echo "$f"; gzip -nc "$f" | wc -c; done
)
```

The root build creates assets embedded by Go. Check verbose output for actual passes of TestJournal and TestSecurity. Both skip without TEST_DATABASE_URL, so a green command alone is insufficient.

To measure resident memory, start a test server with GOMEMLIMIT=150MiB and GOMAXPROCS=1. After migration and startup on loopback, request `/`, `/healthz`, `/api/me` and `/auth/google` once each without following redirects. Wait three seconds and read VmRSS in `/proc/<pid>/status`. The observed value was 17,300 KiB. It is a point sample, not a capacity test.

## Release checklist

Keep the commit, browser versions, environment, steps and redacted results with the release. Use synthetic accounts throughout.

- [ ] On mobile and desktop, open Meditation and Journal directly from their Home + buttons. Save each journal type, change only the type, reload and verify text, type and time. Check that older entries appear as Thoughts and future prompts retain their selected type.
- [ ] Install on a blank Debian server. Confirm DNS, TLS, firewall, Google consent, callback, sign-out, restart and sign-in.
- [ ] Use two accounts. Verify notes, templates, exports, history and progress stay separate. Test simultaneous edits in two tabs.
- [ ] Save a set, a timed class, a supplement and two thoughts. Reload and restart the service. Compare stored values and dates.
- [ ] Test weekly navigation, an empty week, midnight across time zones, keyboard navigation, phone layouts and reduced motion.
- [ ] Open the exercise library and a workout guide. Check that only YouTube thumbnails load before Play, directly from `i.ytimg.com/vi/` without cookies or a referrer. Block that host to check the Play fallback. Verify a single tap on a thumbnail opens the player with autoplay requested. Test a link, a cue-only movement, both approved players and a custom URL.
- [ ] Export JSON to an empty account and compare records. Restore a separate encrypted server backup to an isolated host and document recovery time.
- [ ] Measure full-host memory and latency during routine use and backup on the smallest advertised machine.
- [ ] Verify every README screenshot against the installable release using sample data.

## Backend contracts

- `TestPreviousExportWithClient` drops a successful response after three activity updates commit. On retry the client checks the saved versions and bodies without submitting another write. The component tests cover an offline journal, edits in flight and conflicts. Pending edits remain in memory only while the editor is open.
- `TestSavePressureAndRecovery` exhausts the connection pool and both save slots on a disposable instance. It checks timeouts, reads during write contention, revision counts, a 32-request burst and readiness after recovery. The p95 and pool wait count are diagnostics for that run. Measure RSS and production capacity separately.

- `TestJournalAPIContract` sends HTTP requests through the application handler with real PostgreSQL fixtures. It checks session identity, cross-account rejection, save metadata, atomic conflict handling, exports, usage, progress fields and logout.
- `TestBackendReadiness` checks an uncached empty 204 from a ready service and 503 with missing tables, an unavailable pool or a cancelled probe. It confirms recovery using a working pool. No production traffic or records are used.
- Run both in the standard and race suites with `scripts/check-release.sh --race`. [CI](docs/continuous-integration.md) repeats the contract checks on PostgreSQL 15 and 17. The migration rehearsal also checks a restore with the previous executable.
