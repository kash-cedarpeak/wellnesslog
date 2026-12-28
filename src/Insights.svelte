<script>
  import { list, request } from "./api.js";
  import { historyStart, insights } from "./insights.js";
  import { clock } from "./dayReport.js";

  let { day, today, profile, checkIn, report, link } = $props();
  let result = $state.raw(null);
  let failed = $state(false);
  let retry = $state(0);

  // Load only on report open. Clear old comparisons immediately on an
  // account link change, disconnection, erasure or newer import.
  const revision = $derived(
    [day, report.linked, link?.synced, retry].join("/"),
  );
  $effect(() => {
    const from = historyStart(day);
    const to = day;
    const linked = report.linked;
    const key = revision;
    let current = true;
    result = null;
    failed = false;
    Promise.all([
      list("habits", { from, to }),
      linked
        ? request("oura/sleep?from=" + from + "&to=" + to + "&metrics=baseline")
        : null,
    ])
      .then(([rows, history]) => {
        if (current) result = { rows, link: history, key };
      })
      .catch(() => {
        if (current) failed = true;
      });
    return () => {
      current = false;
    };
  });
  const data = $derived(
    result?.key === revision &&
      insights({ day, today, profile, report, ...result }),
  );
</script>

{#if failed}
  <button class="outline" onclick={() => retry++}>Retry daily insights</button>
{:else if data}
  <section class="insights">
    <h3>Daily insights</h3>
    <div class="line"><strong>Sleep</strong><b>{data.sleep.label}</b></div>
    <small>{data.sleep.detail}</small>
    {#if data.sleep.factors?.length}
      <div class="factors">
        {#each data.sleep.factors as f}
          <span>{f.name} {f.now}% <small>vs {f.usual}%</small></span>
        {/each}
      </div>
    {/if}
    {#if checkIn?.morning}<p>Morning · {checkIn.morning}</p>{/if}
    {#if report.linked && (link.expanded || report.daily.daily_stress || data.pulse)}
      <div class="line">
        <strong>Daytime stress</strong><b>{data.stress.label}</b>
      </div>
      <small>{data.stress.detail}</small>
      {#if data.pulse}
        <p>
          Resting pulse · {clock(data.pulse.start)}–{clock(data.pulse.end)} had a
          median of {data.pulse.bpm} bpm, above the earlier median of {data
            .pulse.usual} bpm.
        </p>
        <small>
          Pulse alone can’t tell how you felt. Recent activity, heat and other
          factors can affect it.
        </small>
      {/if}
    {/if}
    {#if checkIn?.evening}<p>
        Evening · {checkIn.evening}{checkIn.context
          ? " · " + checkIn.context
          : ""}
      </p>{/if}
    <details>
      <summary>How comparisons work</summary>
      <small>
        These are personal comparisons, not medical assessments. The baseline
        needs 7 previous days in the last 28 from the same source.
      </small>
      <small>
        We use the longest main Oura sleep or, if unavailable, your longest
        manual entry. A shortfall of 30 minutes is Fair, and 60 minutes is Poor.
        If two of deep sleep share, REM share and efficiency fall 5 percentage
        points below their medians, the rating drops one band. Excellent
        requires at least your usual duration and all three measures in range.
      </small>
      {#if report.linked}
        <small>
          Stress compares Oura time in high physiological stress with your usual
          full day. The band is the larger of 30 minutes and 1.5 times your
          usual variation (median absolute deviation). Today stays in progress
          unless already above the band.
        </small>
      {/if}
    </details>
    <details class="streaks">
      <summary>Streaks <span>Last 12 weeks</span></summary>
      {#each data.streaks as item}
        <div class="line">
          <div><strong>{item.name}</strong><small>{item.note}</small></div>
          <b>
            {item.count}{item.capped ? "+" : ""}
            {item.unit}{item.count === 1 ? "" : "s"}
          </b>
        </div>
      {/each}
      <small>
        Weeks start Monday. The open day or week stays pending. Explicit rest
        can pause a week without adding a win. Unscheduled routine days are
        skipped. A + means the streak reaches the edge of this window.
      </small>
      <small>
        Change weekly targets and sleep hours in Settings. Targets apply to this
        entire window.
      </small>
    </details>
  </section>
{:else}
  <small role="status">Comparing recent days…</small>
{/if}

<style>
  .insights {
    border-top: 1px solid var(--edge);
    padding-top: 16px;
  }
  .line,
  .factors {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  .line {
    margin: 12px 0 2px;
  }
  .line b {
    font-weight: 600;
    color: var(--accent);
  }
  .factors {
    font-size: 14px;
    margin-top: 8px;
  }
  .insights small {
    display: block;
    color: var(--sub);
    line-height: 1.45;
  }
  .insights p,
  .insights details small {
    margin: 6px 0;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
    padding: 12px 0;
  }
  .streaks {
    border-top: 1px solid var(--edge);
    border-bottom: 1px solid var(--edge);
  }
  .streaks summary span {
    color: var(--sub);
    font-weight: 400;
    font-size: 14px;
    float: right;
  }
  .streaks .line {
    margin: 0;
    padding: 7px 0;
    border-top: 1px solid var(--edge);
  }
  .streaks .line small {
    margin: 1px 0;
  }
</style>
