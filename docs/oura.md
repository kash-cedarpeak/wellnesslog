# Oura Integration

An optional, single-account integration of the [Oura API](https://api.ouraring.com/v2/docs) is available from **Sleep → Connect Oura**. The **+** button continues to log sleep manually. The demo and unconfigured installations have no connection button.

| Manual sleep | With the pilot enabled |
| --- | --- |
| ![Sleep card before enabling the preview](media/sleep-before.png) | ![Sleep card with Connect Oura](media/sleep-after.png) |

![Sleep card after sync, with a checkmark and an Oura duration pill](media/oura-card.png)

[Manage the integration](media/oura-integration.png) · [View a synthetic report](media/oura-preview.png) · [View synced sleep with a nap](media/oura-sync.png)

## Configure a private test

1. Use a single server process behind HTTPS. Turn off request query logging at every proxy and in monitoring for OAuth callbacks. Do not record headers, request bodies or response bodies. Review your privacy notice and Oura’s developer terms before connecting.
2. Register your own [Oura developer application](https://developer.ouraring.com/). Register the exact public origin followed by `/auth/oura/callback`. Keep the Google sign-in client and redirect unchanged.
3. Enable the eight scopes in the table below. Use Daily for sleep and allow the other permissions to be declined.
4. While signed in as the intended tester, open `/api/me` on the same origin. Use the returned account string without quotes. Keep this pseudonymous identifier private.
5. In the server's protected environment file, set `OURA_PILOT_ACCOUNT` to that account string and `OURA_CLIENT_ID` and `OURA_CLIENT_SECRET` to your Oura client credentials. Protect the file with mode 0600 and restrict it to the service manager. Never put them in a frontend build, a repository or a screenshot. An incomplete configuration prevents startup. Restart the server after configuring all three values.

## Enable ongoing sync

The one-time test remains available without ongoing storage. Apply the schema with the standard migration command and install the updated backup script and service settings. Existing sleep-only connections keep their original grant. The first protection pass includes all earlier imports even when Oura is offline. Set up [recovery keys](#recover-oura-history) before relying on backups.

Generate an independent 32-byte random key once on the server under a restrictive umask. Keep it outside the database, repository and backup set. Do not reuse OAuth credentials as an encryption key. For systemd, provide it through a protected service drop-in. The following example assumes an existing root-only file containing exactly 32 binary bytes.

```ini
[Service]
LoadCredential=oura-sync.key:/etc/wellnesslog/oura-sync.key
Environment=OURA_SYNC_KEY_FILE=%d/oura-sync.key
```

Reload systemd and restart the service after reviewing the settings. A missing sync key disables sync. Disconnect first, then rotate the sync key and reconnect. Before changing the pilot account, resolve any outstanding deletion and remove the old authorization at Oura. Never reuse an existing history for another person.

## Connect once

Sync your ring in Oura. On Home, select **Sleep → Connect Oura**, allow Daily for sleep and choose the other categories to share. Approval returns directly to the Sleep card and starts the first import. **Connected to Oura** is a status label. Tap the duration for that day’s sleep details.

Use the nine-dot **Apps → Oura Integration** menu to see the last sync and access by category. On a previous sleep-only connection, select **Add more Oura data** once to expand access without deleting existing sleep. Use **Update permissions** to change future imports. Always use the same Oura account. Delete imported history before switching Oura accounts. Disconnecting and retaining history requires your explicit choice.

The server saves encrypted OAuth tokens. It checks the latest seven UTC dates immediately and every 30 minutes with the app closed. **Sync now** uses the saved connection. Allow 30 seconds between checks. A scope can show **No records** after a successful read. **Incomplete** means an optional collection failed and its previous snapshot was kept. A failed sleep read keeps the previous import and stops that attempt.

### Daily wellness report

On Home, select today or an earlier date. Tap the full bar below the date on a phone or **View report** beside the date on a larger screen. The completion count uses the same WellnessLog entries as the activity cards. You can also open a report for logged activities without connecting a ring.

![Today on a phone with synthetic data](media/today-phone.png)

[Desktop summary](media/today-desktop.png) · [Example report and heart rate trend](media/today-report.png)

Steps and readiness use the date assigned by Oura. Average heart rate uses the available readings on the selected local day. A dash means the measurement is unavailable. The chart shows averages by hour, with gaps for missing hours. Tap, drag or use the arrow keys to inspect an hour and see the number of readings.

Shaded areas indicate approximate activity windows. WellnessLog uses the start time and duration already in your log. Only readings from the start up to, but excluding, the end contribute to the activity average. An activity without a start time stays in the list. Planned activities appear separately. If an activity extends past midnight, its overlay stops at the edge of the selected day.

When one logged activity and one detected workout or session have matching types and overlap by at least half of the longer duration, they share a timeline entry. Ambiguous matches stay separate. Oura detections never increase your completion count. Sleep and naps from the ring stay separate from manual sleep.

The report uses the same saved measurements and permissions as Oura Integration. Opening it does not call Oura, create another stored copy or change your journal. A retained history stays available with sync off. Deleting Oura history removes the source of the imported report details.

### Saved data

| Permission | Stored for each day when available |
| --- | --- |
| Daily | Sleep and naps, stages and sleep score, activity score, steps, calories, time by activity level, walking equivalent, readiness score and temperature deviations |
| Heart rate | Timestamped BPM samples and source, grouped by UTC date |
| Workouts | Activity, start and end, intensity, source, calories and distance |
| Tags | Enhanced tag codes and times, classic tag occurrences and times |
| Sessions | Type, start and end, mood |
| Blood oxygen | Average SpO₂ and breathing disturbance index |
| Stress | Daily summary, seconds stressed and restored |
| Heart health | Vascular age, pulse wave velocity and VO₂ max |

Sleep uses the existing table. Other measurements are grouped by account, day and collection in `oura_metrics`. Only complete collection windows replace earlier values. A successful empty window clears removed records. Provider IDs, raw responses, workout labels, custom tag names, tag text and comments are excluded. Saved measurements are sensitive database contents. Restrict database and disk access accordingly. Only sleep is shown on Home and in Log.

The Sleep card and Log show the sum of confirmed periods for each Oura day. This includes short sleep and late naps assigned by Oura. Rejected rest and deleted periods are ignored. The service counts a period ID once, adds seconds before rounding, and replaces the checked dates in one transaction. An incomplete fetch preserves the previous snapshot. A complete correction or deletion replaces the earlier data in the window. Older dates are kept until disconnection. The score belongs to the day and is never summed.

Manual entries use source `manual`, including existing entries without a source field. They stay in the journal. Imported days use source `oura` and retain their period breakdown separately. The sources are never added together. Use **Apps → Oura Integration → Download Oura data** for a separate JSON copy and protect it like other health data. The normal journal export covers manual records.

### Stop sync or erase imports

[View the disconnected history screen](media/oura-retained.png)

- **Disconnect Oura → Disconnect and keep history** removes the saved OAuth credentials. You agree to keep past history and its encrypted backups. Sleep and naps remain available in Home and Log. You can download or delete the history while disconnected. Reconnect the same Oura account to resume sync.
- **Delete Oura data → Permanently delete Oura data** stops sync, removes credentials, deletes all imported records and retires their recovery key. Manual entries and data in the Oura app are unaffected. A later connection gets a new key and can import the recent window again with new consent. Older backups cannot restore the erased history.
- A rejected refresh grant also initiates erasure. **Deletion pending** means local data has been cleared but key retirement still needs confirmation. The service retries each minute. Keep the service running and investigate failures immediately. Never treat a pending deletion as complete. Review the [Oura API agreement](https://cloud.ouraring.com/legal/api-agreement) and handle requests within its deadlines. Files downloaded by the user are outside server control.

For a deletion request from someone who cannot sign in, verify the request and identify the exact opaque account key. Stop the web service to prevent races. Set `OURA_ERASE_ACCOUNT` privately for that command, use the production database and live recovery directory, and run `wellnesslog oura-erase` as the service user. It uses the same erasure path as the app. Clear the variable afterwards. If retirement fails, correct key access and retry immediately. Review any independent exports or active restore drills separately.

## Recover Oura history

The scheduled Restic snapshot includes `oura_archive`. Only authenticated, encrypted day records and opaque references are stored there. The raw connection, sleep and metric tables and login sessions stay out of the dump. A separate random key protects each account’s imports. A restored history has no tokens and cannot start syncing.

### Configure the key directory

The packaged service creates `/var/lib/wellnesslog-oura` with mode 0700. **A local directory alone will not survive losing that disk.** For recovery after a host loss, use an independently durable, private filesystem that supports atomic replacement and durable sync. Restrict it to the service account. Do not let the app start on an empty fallback path if a mount is unavailable. For example, mount the volume at `/srv/oura-keys` and configure a service drop-in.

```ini
[Unit]
RequiresMountsFor=/srv/oura-keys
ConditionPathIsMountPoint=/srv/oura-keys

[Service]
Environment=OURA_RECOVERY_KEY_DIR=/srv/oura-keys
ReadWritePaths=/srv/oura-keys
```

Never include this directory in Restic, historical filesystem snapshots, soft-delete retention, versioned storage or copies that can resurrect retired keys. Its live state must survive database rollback. An erased key is replaced by a non-secret marker. Keep these markers. Missing or unreadable keys cause the restore to fail instead of silently skipping history. If a storage provider retains older versions of keys, these deletion guarantees do not hold. Protect the volume separately from both OAuth credentials and the journal backup.

When upgrading, install the new backup script, migrate the database, and provision the key directory for the service user. With the web service stopped, use the intended `DATABASE_URL` and `OURA_RECOVERY_KEY_DIR` as that user and run `wellnesslog oura-protect` to backfill the history before the first backup. The server also prepares older unprotected history on startup. A backup job that reports incomplete coverage needs investigation even if the journal snapshot succeeded. Backups made before this feature have no encrypted Oura archive.

### Restore a snapshot

1. Restore the [journal snapshot](self-hosting.md#security-and-backups) into an empty isolated database. Keep the app stopped. Confirm key retirement requests are complete and use the **current** key directory. Do not roll it back with the database.
2. Point `DATABASE_URL` at the isolated database. As the service user, run `wellnesslog oura-restore` with the live `OURA_RECOVERY_KEY_DIR`. The operation refuses a populated connection table and rolls back on a damaged record or missing key. Retired histories are discarded. Do not run `oura-protect` in place of restore.
3. Verify the expected owners and dates without exposing measurements. Ensure all restored credentials are null. Bring up only the verified replacement, or destroy the isolated copy after a drill. A decrypted drill copy must never become an unmanaged secondary store. Reconnect through **Apps → Oura Integration** to resume imports.

## Run the one-time check

On installations without a sync key, sync the ring in the Oura app, open **Connect Oura**, and authorize the desired permissions on Oura’s website. The report covers today and the preceding six UTC dates, using Oura's day labels. Sleep shows confirmed periods combined for each day, with its daily score when available. Stage durations are Oura estimates and remain separate from self-reported sleep descriptions.

| Scope | What the report shows |
| --- | --- |
| Daily (`daily`) | Sleep duration, stages, awake time, efficiency, sleep score, steps and readiness |
| Heart rate (`heartrate`) | Latest sample if it falls in the date range |
| Workouts (`workout`) | Count |
| Tags (`tag`) | Separate counts of enhanced and classic tags |
| Sessions (`session`) | Count |
| Blood oxygen (`spo2`) | Average oxygen saturation during sleep |
| Stress (`stress`) | Time stressed and restored |
| Heart health (`heart_health`) | Cardiovascular age and VO₂ max |

**No records** means a successful request returned no records in range. **Not granted** means the provider omitted the permission from an explicit grant list. If Oura omits the list, each API response determines access. A denied or unavailable endpoint, a rate limit or truncated pagination prevents that scope from counting as fully readable. Expand the scope to inspect individual checks. For troubleshooting, share only scope names and statuses. Keep values, credentials and callback URLs private.

## Return to the report

After a successful one-time read, **Oura preview** reopens the report in the same tab. A scope counts as readable only when all its checks succeed. Select **Clear preview** to start over.

When the selected date has a duration, the Oura pill opens that night's stage estimates. A date without a duration has no Oura pill. Manual entries remain editable and separate. Their total, activity log and exports exclude preview data.

## One-time preview privacy

The [authorization code flow](https://cloud.ouraring.com/docs/authentication) uses PKCE and session-bound state. Starting again replaces the previous attempt. State expires after ten minutes. A returned code is held in memory for at most 90 seconds and consumed once. Reloading or restarting can require a new connection.

During the separate one-time preview the server requests selected fields where supported. It processes the responses in memory and sends only selected measurements, dates, counts and statuses to the browser. The preview does not save tokens or Oura data to the database, change manual entries or run a background sync. Closing the dialog keeps a successful preview in page memory. Choose **Clear preview**, reload, sign out or close the tab to discard it. Clearing the preview leaves your Oura authorization unchanged. Remove access in your Oura account's connected apps to revoke the grant. To disable the feature, disconnect first, remove the Oura settings together and restart.
