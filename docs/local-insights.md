# Daily insights

## Check in on Home

On the day you wake up, tap an answer to **How rested do you feel?** under Sleep. From 5 pm on your device, **How did today feel?** opens under Journal. Either question is available all day. Tap the collapsed label to answer outside its usual time. A stressful day offers one optional context choice. Tap a saved answer to change or clear it, including when viewing a past day. Missing answers never cost you a streak.

The bar under **Today** previews up to three lines. It highlights a weekly goal you just reached, a plan that would close a gap, or how a session changed this week’s total. Sleep duration is compared with your own goal and your morning check-in. These comparisons use the loaded Monday-to-date activity log, exclude skipped entries and ignore later days. They do not infer why you felt a certain way. Tap anywhere on it, including the arrow, to see the full text, daily insights and streaks. The preview uses only information already loaded, omits free text and product names, and makes no additional requests. You can also open it on a past day. The report uses that date as its cutoff. Check-ins are your own observations, separate from physiological readings.

## Understand the comparisons

The browser calculates these comparisons on demand. No AI service, new sensor permission, scheduled analysis or external key is involved. The ratings describe variation relative to your own records. They cannot establish healthy sleep, diagnose stress, attribute changes to supplements or prescribe training.

* **Sleep.** Compare the longest Oura main sleep with prior main sleeps. If unavailable, use the longest manual sleep and compare it only with manual records. Oura naps remain in the existing sleep total. Manual entries have no nap flag. We never add the two sources. The baseline is the median of at least seven comparable nights in the previous 28 calendar days. A shortfall of 30 minutes is Fair and 60 minutes is Poor. Otherwise the starting band is Good. Two or more measures at least five percentage points below their own medians lower the band by one. The measures are deep and REM shares of sleep and efficiency, each requiring seven prior readings. Excellent requires at least the baseline duration and all three measures within range. No HRV, bedtime consistency or overnight pulse is inferred from missing fields.
* **Daytime stress.** Compare time Oura reports as high physiological stress with the preceding 28 days, requiring at least seven nonmissing days. A difference of at least 30 minutes or 1.5 times the median absolute deviation, whichever is greater, is outside the usual band. Today remains in progress unless already above that band. Missing values are never converted to zero. Incomplete syncs can make a comparison unavailable.
* **Pulse context.** A separate observation looks for three or more distinct resting readings over at least ten minutes with no gap over ten minutes. Each must exceed or meet the earlier same-day median plus the larger of 10 bpm and three median absolute deviations, after at least eight earlier resting readings. Exclude timed activities and the following hour. Omit the observation when a completed workout has no usable window. This observation never changes the stress band. [Oura explains](https://support.ouraring.com/hc/en-us/articles/21205822135315-Daytime-Stress) why physical and perceived stress can differ.

These thresholds are transparent product choices. They are not clinical cutoffs or a reproduction of Oura's scores.

## Streaks

The window includes the selected week and eleven preceding weeks, beginning Monday. A plus sign marks a streak reaching the window boundary. An open day or week can add a success but does not break a streak while pending.

* Strength, Cardio and Mobility count weeks. Set individual session targets in **Settings → Personal streak goals** or leave blank to require all logged sessions in a nonempty week. Rest pauses a below-target week when no scheduled sessions were left outstanding. An unmarked empty week breaks a weekly streak.
* Sleep counts consecutive logged main nights, optionally meeting a duration target. Journal counts days with at least one completed entry.
* Supplements require all scheduled intakes and dose items to be checked. Recovery and Meditation require all sessions on a scheduled day. Days without an opportunity are skipped. Current supplement scheduling rules apply when no dated override exists.

The current targets apply across the displayed window. The existing Progress streak is unchanged.

## Data and upgrades

No database migration or historical rewrite is required. Check-ins use one versioned journal record per owner and local date. The record contains a date, fixed choices and no free text. Check-ins use normal journal backups, quota, revision history and undo. Clearing a choice removes it from the current entry. Older revisions and backups follow the existing journal retention policy. JSON exports include optional check-ins and streak goals. The exercise CSV remains unchanged. Oura records stay outside the journal export. Comparisons are computed on demand and are never saved.

Old exports without these fields still import. Back up before upgrading. To roll back, restore the previous executable and retain the database. Earlier clients cannot display or safely round-trip the new check-in records. Use a matching or newer version to export or restore them.
