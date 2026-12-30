# Self-host WellnessLog

This guide installs the persistent app from the repository root. The demo runs the same interface using temporary sample records. Only deploy the production build.

This is an independent build for a **fresh, dedicated Debian 12 or 13 AMD64 VPS**. Choose the Blank image, without LAMP, cPanel or Webuzo. The installer deliberately stops if it finds an existing PostgreSQL, WellnessLog or Caddy installation. It changes the server's PostgreSQL configuration and installs system services. Do not run it on the old Netlify site or a server with other applications.

The packaged executable embeds the Svelte UI and schema. Exercise guides link to publisher pages. Browsers load exercise thumbnails directly from `https://i.ytimg.com/vi/` before playback. This shares IP addresses, browser information and requested video IDs with YouTube. Keep this path in the image policy if you supply extra security headers. YouTube and Vimeo players load only on request. No Node, Go compiler, container engine, or Netlify account is needed at runtime. The hostname you pass to the installer determines the site address. Replace `log.example.org` with your own hostname throughout.

## Choose a secret store

The default installer keeps the Google OAuth secret in a protected local file. For a local or existing OpenBao server, follow the [OpenBao guide](openbao.md) before installation and use `--openbao`. Neither path requires a mail delivery service or Google Secret Manager.

## Build a release

On a Linux build machine with Node.js 24, npm, Go 1.27.5, tar and sha256sum, run these commands from the repository root. The build runs tests and produces a Linux AMD64 executable. Database tests require a disposable PostgreSQL database specified by `TEST_DATABASE_URL`. Leave it unset to skip those tests.

```sh
bash build.sh
tar -czf WellnessLog-Spark-linux-amd64.tar.gz wellnesslog SHA256SUMS deploy README.md LICENSE NOTICES.txt docs/self-hosting.md
```

## Prepare the server

1. **If migrating**, sign into the current site. In **Data & export**, download a **JSON** backup. Keep an encrypted copy somewhere separate from this server. CSV omits settings and is not an import format. Each member should export their own journal. If the Netlify site is paused, recover access first. Never point the new server at the old database.
2. Select the final domain you control. If testing on a subdomain, use that exact subdomain throughout. Add an A record to the VPS public address. Only add AAAA if the VPS serves IPv6. Leave the existing production DNS untouched during testing. This setup expects direct traffic to Caddy, without another CDN proxy.
3. In Google's [Auth Platform](https://console.cloud.google.com/auth/clients), set up branding, contact information and the authorized domain. Create a Web application client with the exact redirect URI **https://log.example.org/auth/callback** for your host. Save the client credentials securely. Leave JavaScript origins empty. Review privacy disclosures before opening registration.

   Google [exempts basic identity scopes](https://support.google.com/cloud/answer/15549945?hl=en) from its test-user limit. WellnessLog requests `openid`, `email` and `profile`. Configure private sign-in below before exposing the server.
4. Keep your SSH session open and confirm a second SSH key login. Restrict SSH at the firewall to trusted management addresses when possible. If using UFW on a clean host, explicitly allow your actual SSH port before enabling the firewall. Open TCP 80 and 443. Do not open 5432, 8787 or Caddy's admin port. Allow outbound HTTPS and DNS. Apply Debian security updates. Keep provider console recovery available. The installer leaves SSH and firewall policy alone.
5. For the 1 GB plan, check free memory and swap. Consider 1 GB swap on encrypted storage if none exists. Run builds elsewhere. Keep at least 4 GB of disk free. Plan for a second location for encrypted backups.

## Optional meal estimates

See [meal photos](meal-photos.md) for privacy, costs and operator setup. The scanner stays off unless you supply a server-side key.

## Private sign-in

The [Community license](../LICENSE) requires no registration or approval. Sign-in protects access to journals. For personal use, enter your own Google address. For an eligible public-benefit program, enter only authorized participants' addresses, separated by commas without spaces.

For unattended installation or a container, set `GOOGLE_ALLOWED_EMAILS` to the permitted addresses. The legacy `OPEN` or `GOOGLE_OPEN_SIGNUP=true` option admits any verified account. Leave it disabled. Keep addresses outside Git. To switch policies on an installed server, replace the old setting in `/etc/wellnesslog/app.env` and run `systemctl restart wellnesslog`. A conflicting configuration prevents startup.

- A configured list admits exact, case-insensitive matches for verified Gmail accounts and verified Google Workspace accounts with a hosted domain claim. Google [may no longer control third-party mailbox verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Use primary addresses and review the list when addresses change hands.
- The email check controls new sign-ins. Google's subject ID still owns each journal. Removing an address leaves existing sessions valid for up to 14 days. An empty or malformed list prevents startup. For compatibility, servers without either setting still admit all verified Google accounts. Review existing configuration before an upgrade.
- Verify one allowed and one denied login before opening the site. Use two approved test accounts for isolation checks.

## First installation

Transfer the release tarball to the new server over SSH. As root, in its containing directory, run the following after replacing the example domain.

```sh
mkdir WellnessLog-Spark
cd WellnessLog-Spark
tar -xzf ../WellnessLog-Spark-linux-amd64.tar.gz
sha256sum -c SHA256SUMS
bash deploy/install.sh log.example.org
bash deploy/check.sh log.example.org
```

The install script prompts locally for the Google client ID and secret. Do not send credentials in chat. It installs PostgreSQL, Caddy and restic, uses PostgreSQL peer authentication over a local Unix socket, creates an unprivileged wellnesslog user, and stores settings in /etc/wellnesslog/app.env with root-only permissions. Debian 12 uses PostgreSQL 15 and Debian 13 uses 17. The database role owns only the new wellnesslog database. Caddy obtains and renews TLS certificates once DNS and ports are ready. If TLS is pending, inspect Caddy's logs and repeat the check. If setup stops after creating resources, diagnose the failed step and resume manually. Do not delete any existing database.

```sh
systemctl status wellnesslog caddy postgresql
journalctl -u wellnesslog -u caddy -n 50 --no-pager
curl -i http://127.0.0.1:8787/healthz
runuser -u wellnesslog -- psql -d wellnesslog <deploy/monitor.sql
df -h /
free -h
```

The uncached health endpoint returns 204 when PostgreSQL can resolve the session, entry, history and usage columns within two seconds. A database failure, missing column or timeout returns an empty 503. It does not test writes, OAuth or backup freshness. The public check verifies anonymous routing and the Google redirect. Complete a real Google login in a private browser session before launch. Test logging out and back in, domain cookies, mobile layout, exercise playback and sign-in from a second Google account. A fresh account starts with 11 templates and no invented sessions. Check that accounts cannot see each other's data.

## Migrate and verify an existing account (optional)

Use an empty account on the new site. From Data & export choose the old JSON file. Confirm the activity count. Import is atomic and replaces the starter settings and templates. It refuses to merge into a journal that already contains activities or wellness entries. Previously deleted records may still have versioned tombstones. Prefer a genuinely new account. With two sites active, avoid editing both. Check dates, completion, units, records, notes, custom exercises and templates. Export again and compare. Keep the old site and backups until all members have verified the migration. Roll back by returning to the prior origin. Entries added on the new server will not sync back.

Account cookies, Netlify user IDs, historical Netlify save snapshots, provider settings and DNS are not migrated. The source of truth for the new account is Google's subject ID. Reuse the same Google project and client when changing hostnames. For a later domain change update the OAuth redirect, DNS, ORIGIN in app.env and site address in /etc/caddy/Caddyfile together. Validate Caddy, reload it and restart wellnesslog. Users sign in again. For a visible name change rebuild the source with VITE_BRAND=WellnessLog. Existing exports remain readable.

## Security and backups

The Go service binds only to 127.0.0.1. Caddy replaces X-Real-IP. Login uses authorization code flow, PKCE, state and nonce checks, signed ID-token verification, verified email and 14-day Secure HttpOnly host cookies. Session tokens are stored as hashes. API access is scoped by the authenticated session and a tab account check. State changes require a same-origin JSON request. The server limits each IP to 900 requests/minute on web routes and 100/10 seconds on API routes, with short-lived scanner blocking. These counters reset on restart. The controls are local to this server.

**Country filtering needs a local country database.** To preserve the existing CN, RU, IR and KP blocks, obtain a current licensed GeoLite2 Country MMDB, install it at /etc/wellnesslog/country.mmdb, readable by the wellnesslog group, and add COUNTRY_DB=/etc/wellnesslog/country.mmdb to /etc/wellnesslog/app.env. Restart wellnesslog and arrange periodic updates followed by a restart. Filtering is inactive without this file and unknown addresses pass. The server does not download IP data. The old Netlify edge configuration does not apply here.

**Backups are not enabled automatically.** Provision a separate private restic repository. The bundled example uses S3-compatible storage. Keep the repository password in a password manager independent of the VPS. Use restricted storage credentials and protect previous backups against deletion. On the VPS as root, run these once for a new repository.

```sh
install -m 600 deploy/backup.env.example /etc/wellnesslog/backup.env
editor /etc/wellnesslog/backup.env
systemd-run --wait --pipe --uid=wellnesslog --property=EnvironmentFile=/etc/wellnesslog/backup.env /usr/bin/restic --no-cache init
systemctl start wellnesslog-backup.service
systemctl enable --now wellnesslog-backup.timer
systemctl list-timers wellnesslog-backup.timer
journalctl -u wellnesslog-backup.service --no-pager
```

If you enable Oura, configure [independent recovery key storage](oura.md#recover-oura-history). The default local key directory survives a database restore but needs a separate durable volume for a whole-host loss. Never include historical key copies in a backup.

The daily 03:20 server-time job writes a private temporary compressed pg_dump, checks the archive directory and sends it to encrypted restic storage. It excludes login session data. Monitor the job, verify retention with your storage provider, and periodically perform a full test restore. It never prunes automatically. An off-site repository and database backup alone cannot restore your OAuth secret or domain settings. Securely back those up separately.

For a recovery drill, use a separate clean server with a wellnesslog role, a new wellnesslog_restore database owned by that role, private permissions and enough temporary storage. Set the restic environment securely. Select an explicit snapshot ID from restic snapshots.

```sh
umask 077
restic --no-cache dump SNAPSHOT_ID /wellnesslog.dump > wellnesslog.dump
pg_restore --list wellnesslog.dump
runuser -u wellnesslog -- pg_restore --no-owner --no-acl --exit-on-error --single-transaction -d wellnesslog_restore <wellnesslog.dump
runuser -u wellnesslog -- psql -d wellnesslog_restore <deploy/monitor.sql
```

For snapshots containing Oura history, complete the [Oura restore](oura.md#restore-a-snapshot) against the isolated database before starting the server. Sync remains off until reconnection.

Never restore over the primary database in place. Verify the isolated copy before switching the service connection.

## Resource and data model

- Four application connections, two concurrent write requests, 96 MB PostgreSQL shared buffers, 2 MB work memory, local sockets only, 150 MiB soft Go memory limit and a 300 MB systemd service ceiling. These are starting values. Monitor swap, CPU, query latency, session counts and disk usage before opening a larger beta.
- Each activity, activity template, wellness entry and profile has its own optimistic version. Wellness templates are saved within the account profile. Set and note changes send field paths after 550 ms of quiet time. The server locks and rewrites the affected activity's JSONB row and its summary. It never traverses all other activities for a normal edit. Reordering and structural edits submit a single activity. Bulk import, full backup and unit conversion are deliberately account-wide. A stale update returns 409 and preserves the stored version. The pending edit download is for manual recovery.
- Home fetches one selected week. Log fetches one day of training and wellness entries. Progress uses SQL aggregation over per-activity summaries. Supplemental logs record what was taken, dose, date and time. Meditation logs include minutes and an optional reflection. Journal entries allow 4,000 characters. These are manual records without clinical advice or reminders.
- The database retains the latest 30 inverse changes per record with a checkpoint every 20 versions. Undo operates on the latest change to a record. A second undo reverses the undo. Undo across a unit conversion is disabled for training records. Revision rows and deletion tombstones remain private. Undo is not a substitute for backups.
- A configurable 12 MiB live logical allowance per account protects a small server. See measure_entry in schema.sql. It excludes revision data, indexes and database overhead. A single request is limited to 16 MiB, 15,000 mutations and 2 MiB per document. Actual disk use is higher. Track overall and per-account logical usage. Video files are separate from the database. Third-party exercise providers can change their links and embedding policies.
- The current frontend uses Svelte 5 compatibility syntax. Pinned dependencies produce deprecation notices. Runtime has no React, Node.js, npm, or Netlify requirement.

## Display names and sign-in

The Google profile name is stored with the login session. A name saved in Settings takes priority. Existing sessions can sign out and back in to request the profile scope. The schema adds a nullable `login_sessions.display_name` column. Apply the migration before starting the new binary. Older binaries can continue using the same table. This change leaves journal records and account IDs intact.

Visitors open the Google sign-in screen directly at `/` or `/signin`. Returning users with a valid session open their journal at `/`. The sign-in link works without JavaScript. The journal needs JavaScript. To change the displayed name, set `VITE_BRAND` at build time.

The server marks every response `noindex` and asks crawlers to skip the site. Use the [email allowlist](#private-sign-in) to restrict who can sign in. Crawler directives do not restrict access.

**Upgrading from a version with public forms.** This edition no longer serves the tour, access requests, contact forms, site verification files or public policies. Remove the obsolete `BETA_REQUESTS`, `CONTACT_FORM` and `GOOGLE_SITE_VERIFICATION_FILE` settings. Review pending submissions before upgrading. Existing tables remain in place, their rows still expire after 30 days, and the backup script continues to exclude those rows. New installations do not create these tables. The upgrade leaves your allowlist, sessions and journal intact.

## Upgrades

For upgrades, take and verify a backup first. Review schema changes before applying them. Copy the previous binary to a private rollback path. Stage the new binary at /opt/wellnesslog/wellnesslog.next and use an atomic rename. Run the migrate subcommand as wellnesslog with DATABASE_URL from the service environment before restarting. The current migration is idempotent and does not reset the database. Roll back the binary only when the schema remains compatible. Never rerun the initial installer over a populated server.

## Plan a day

Home opens on the current date. Select a date, then use **+** on an activity card to add an entry or choose a saved template. Copy day lets you select the items to carry over. From the nine-dot menu, select **Templates → Supplements → Schedule** to configure a recurring checklist. See the [product guide](../PRODUCT.md) for details.
