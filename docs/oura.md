# Oura preview

An optional, single-account test of the [Oura API](https://api.ouraring.com/v2/docs) is available from **Sleep → Connect Oura**. The **+** button continues to log sleep manually. The demo and unconfigured installations have no connection button.

| Manual sleep | With the pilot enabled |
| --- | --- |
| ![Sleep card before enabling the preview](media/sleep-before.png) | ![Sleep card with Connect Oura](media/sleep-after.png) |

![Sleep card after a successful preview, with a checkmark and an Oura duration pill](media/oura-card.png)

[View a synthetic example of the report](media/oura-preview.png)

## Configure a private test

1. Use a single server process behind HTTPS. Turn off request query logging at every proxy and in monitoring for OAuth callbacks. Do not record headers, request bodies or response bodies. Review your privacy notice and Oura’s developer terms before connecting.
2. Register your own [Oura developer application](https://developer.ouraring.com/). Register the exact public origin followed by `/auth/oura/callback`. Keep the Google sign-in client and redirect unchanged.
3. Enable the eight scopes in the table below. Use Daily for sleep and allow the other permissions to be declined.
4. While signed in as the intended tester, open `/api/me` on the same origin. Use the returned account string without quotes. Keep this pseudonymous identifier private.
5. In the server's protected environment file, set `OURA_PILOT_ACCOUNT` to that account string and `OURA_CLIENT_ID` and `OURA_CLIENT_SECRET` to your Oura client credentials. Protect the file with mode 0600 and restrict it to the service manager. Never put them in a frontend build, a repository or a screenshot. An incomplete configuration prevents startup. Restart the server after configuring all three values.

## Run the check

Sync the ring in the Oura app, open **Connect Oura**, and authorize the desired permissions on Oura’s website. The report covers today and the preceding six UTC dates, using Oura's day labels. Sleep shows the longest period for each reported day, with the separate daily score when available. Stage durations are Oura estimates and remain separate from self-reported sleep descriptions.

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

After at least one endpoint succeeds, **Connected to Oura** means this tab has a successful preview. The report counts a scope as readable only when all its checks succeed. Use the checkmark to reopen the report without another data request. Choose **Reconnect to Oura** for fresh data.

When the selected date has a duration, the Oura pill opens that night's stage estimates. A date without a duration has no Oura pill. Manual entries remain editable and separate. Their total, activity log and exports exclude preview data.

## Data and disconnection

The [authorization code flow](https://cloud.ouraring.com/docs/authentication) uses PKCE and session-bound state. Starting again replaces the previous attempt. State expires after ten minutes. A returned code is held in memory for at most 90 seconds and consumed once. Reloading or restarting can require a new connection.

The server requests selected fields where supported. It processes the responses in memory and sends only selected measurements, dates, counts and statuses to the browser. The preview does not save tokens or Oura data to the database, change manual entries or run a background sync. Closing the dialog keeps a successful preview in page memory. Choose **Clear preview**, reload, sign out or close the tab to discard it. Clearing the preview leaves your Oura authorization unchanged. Remove access in your Oura account's connected apps to revoke the grant. To disable the feature, remove all three server settings together and restart.
