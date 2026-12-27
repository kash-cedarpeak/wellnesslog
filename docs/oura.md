# Oura sleep and access preview

An optional, single-account integration of the [Oura API](https://api.ouraring.com/v2/docs) is available from **Sleep → Connect Oura**. The **+** button continues to log sleep manually. The demo and unconfigured installations have no connection button.

| Manual sleep | With the pilot enabled |
| --- | --- |
| ![Sleep card before enabling the preview](media/sleep-before.png) | ![Sleep card with Connect Oura](media/sleep-after.png) |

![Sleep card after a successful preview, with a checkmark and an Oura duration pill](media/oura-card.png)

[View a synthetic report](media/oura-preview.png) · [View synced sleep with a nap](media/oura-sync.png)

## Configure a private test

1. Use a single server process behind HTTPS. Turn off request query logging at every proxy and in monitoring for OAuth callbacks. Do not record headers, request bodies or response bodies. Review your privacy notice and Oura’s developer terms before connecting.
2. Register your own [Oura developer application](https://developer.ouraring.com/). Register the exact public origin followed by `/auth/oura/callback`. Keep the Google sign-in client and redirect unchanged.
3. Enable the eight scopes in the table below. Use Daily for sleep and allow the other permissions to be declined.
4. While signed in as the intended tester, open `/api/me` on the same origin. Use the returned account string without quotes. Keep this pseudonymous identifier private.
5. In the server's protected environment file, set `OURA_PILOT_ACCOUNT` to that account string and `OURA_CLIENT_ID` and `OURA_CLIENT_SECRET` to your Oura client credentials. Protect the file with mode 0600 and restrict it to the service manager. Never put them in a frontend build, a repository or a screenshot. An incomplete configuration prevents startup. Restart the server after configuring all three values.

## Enable ongoing sleep sync

The one-time test remains available without ongoing storage. To add sync, apply the current additive schema with the standard migration command. The two new tables are `oura_connections` and `oura_sleep`. Update the backup script before enabling sync. Exclude both tables’ data from backups so a restore cannot reactivate an old grant or resurrect deleted metrics. Recovery requires fresh consent. Only the moving seven-day window is fetched again.

Generate an independent 32-byte random key once on the server under a restrictive umask. Keep it outside the database, repository and backup set. Do not reuse OAuth credentials as an encryption key. For systemd, provide it through a protected service drop-in. The following example assumes an existing root-only file containing exactly 32 binary bytes.

```ini
[Service]
LoadCredential=oura-sync.key:/etc/wellnesslog/oura-sync.key
Environment=OURA_SYNC_KEY_FILE=%d/oura-sync.key
```

Reload systemd and restart the service after reviewing the settings. A missing key disables sync. Never replace a working key in place. Disconnect first, then rotate the key and authorize again. Before disabling the feature or changing the pilot account, disconnect and remove the old authorization at Oura.

## Save sleep and naps

Sync your ring in Oura and select **Sleep → Connect Oura → Connect and sync sleep**. Only grant Daily for this connection. This consent is separate from the eight-scope test. Earlier test connections cannot be reused. The service saves encrypted OAuth tokens and requests only sleep periods and daily sleep scores. It checks the most recent seven UTC dates immediately and every 30 minutes even with the app closed. Use **Sync now** after syncing the ring, allowing at least 30 seconds between checks.

The Sleep card and Log show the sum of confirmed periods for each Oura day. This includes short sleep and late naps assigned by Oura. Rejected rest and deleted periods are ignored. The service counts a period ID once, adds seconds before rounding, and replaces the checked dates in one transaction. An incomplete fetch preserves the previous snapshot. A complete correction or deletion replaces the earlier data in the window. Older dates are kept until disconnection. The score belongs to the day and is never summed.

Manual entries use source `manual`, including existing entries without a source field. They stay in the journal. Imported days use source `oura` and retain their period breakdown separately. The sources are never added together. Use **Download Oura sleep** for a separate JSON copy and protect it like other health data. The normal journal export covers manual records.

**Disconnect Oura** requires confirmation and deletes the stored connection and imported days. It leaves manual sleep untouched. An invalidated refresh grant also clears the link and imported data. Revoke authorization in Oura to remove the provider-side grant.

## Run the one-time check

Sync the ring in the Oura app, open **Connect Oura**, and authorize the desired permissions on Oura’s website. The report covers today and the preceding six UTC dates, using Oura's day labels. Sleep shows confirmed periods combined for each day, with its daily score when available. Stage durations are Oura estimates and remain separate from self-reported sleep descriptions.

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

After a successful one-time read, **Oura preview** reopens the report in the same tab. **Connected to Oura** indicates saved sleep sync. The report counts a scope as readable only when all its checks succeed. Use the checkmark to reopen the report without another data request. Choose **Reconnect to Oura** for fresh data.

When the selected date has a duration, the Oura pill opens that night's stage estimates. A date without a duration has no Oura pill. Manual entries remain editable and separate. Their total, activity log and exports exclude preview data.

## One-time preview privacy

The [authorization code flow](https://cloud.ouraring.com/docs/authentication) uses PKCE and session-bound state. Starting again replaces the previous attempt. State expires after ten minutes. A returned code is held in memory for at most 90 seconds and consumed once. Reloading or restarting can require a new connection.

During the separate one-time preview the server requests selected fields where supported. It processes the responses in memory and sends only selected measurements, dates, counts and statuses to the browser. The preview does not save tokens or Oura data to the database, change manual entries or run a background sync. Closing the dialog keeps a successful preview in page memory. Choose **Clear preview**, reload, sign out or close the tab to discard it. Clearing the preview leaves your Oura authorization unchanged. Remove access in your Oura account's connected apps to revoke the grant. To disable the feature, disconnect first, remove the Oura settings together and restart.
