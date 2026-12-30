<script>
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Footprints from "@lucide/svelte/icons/footprints";
  import HeartPulse from "@lucide/svelte/icons/heart-pulse";
  import Gauge from "@lucide/svelte/icons/gauge";
  import Modal from "./Modal.svelte";
  import OuraNight from "./OuraNight.svelte";
  import DayTrend from "./DayTrend.svelte";
  import Insights from "./Insights.svelte";
  import { fmt } from "./data.js";
  import { duration } from "./oura.js";
  import { sleepDuration } from "./sleep.js";
  import { eventTime, reportFor, reportBrief } from "./dayReport.js";
  let { day, today, profile, byDay, checkIn, entries, finished, link, active, open, close } = $props();

  const report = $derived(reportFor(day, entries, finished, link));
  const brief = $derived(profile && reportBrief(report, entries, finished, checkIn, today, profile, byDay));
  const { daily, avg, readiness, steps, done, total } = $derived(report);
  const withMetrics = $derived(
    report.linked && !!(link.expanded || link.metrics?.length || report.night),
  );
  const activity = $derived(daily.daily_activity);
  const stress = $derived(daily.daily_stress);
  const heart = $derived(daily.daily_cardiovascular_age);
  const number = (value, unit = "") => (value == null ? null : value.toLocaleString() + unit);
  const details = $derived(
    [
      ["Active calories", number(activity?.active_calories, " kcal")],
      ["Activity score", number(activity?.score)],
      ["Daytime stress", stress?.stress_high == null ? null : duration(stress.stress_high)],
      ["Restorative time", stress?.recovery_high == null ? null : duration(stress.recovery_high)],
      ["Overnight SpO₂", number(daily.daily_spo2?.spo2_percentage, "%")],
      ["Temperature deviation", number(daily.daily_readiness?.temperature_deviation, " °C")],
      ["Cardiovascular age", number(heart?.vascular_age, " yr")],
      ["VO₂ max", number(daily.vO2_max?.vo2_max, " mL/kg/min")],
      ["Oura tags", report.tags || null],
    ].filter(([, value]) => value != null),
  );
</script>

{#if profile || total || withMetrics || active}
  <button class={["reportBar", { withMetrics }]} type="button" onclick={open} aria-haspopup="dialog">
    <span class="sr">Daily wellness report. </span>
    <span class="summaryStats">
      <span class="stat">
        <strong>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><circle
              cx="12"
              cy="12"
              r="9"
              pathLength="100"
              stroke-dasharray={(total ? (100 * done) / total : 0) + " 100"}
            />
          </svg>
          {total ? done + "/" + total : "0"}
        </strong><small>{total ? "Complete" : "Activities"}</small>
      </span>
      {#if withMetrics}
        <span class="stat">
          <strong><Footprints />{number(steps) ?? "—"}</strong><small>Steps</small>
        </span>
        <span class="stat pulse">
          <strong><HeartPulse />{avg ?? "—"}</strong><small>Avg HR<span class="sr"> in bpm</span></small>
        </span>
        <span class="stat readiness">
          <strong><Gauge />{readiness ?? "—"}</strong><small>Readiness</small>
        </span>
      {/if}
      <span class="label">View report</span>
      {#if !brief}<ChevronRight />{/if}
    </span>
    {#if brief}
      <span class="previewText"><span>{brief}</span><ChevronRight /></span>
    {/if}
  </button>
{/if}

{#if active}
  <Modal title="Daily wellness report" {close}>
    <div class="report">
      <div class="date">
        <strong>
          {fmt(day, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
        </strong>
        <span>{total ? done + "/" + total + " complete" : "No activities"}</span>
      </div>
      {#if brief}<p class="fullBrief">{brief}</p>{/if}
      {#if report.linked}
        <small>
          {report.retained ? "Oura sync off" : "Oura"}
          {#if report.synced}
            · Last sync {new Date(report.synced).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}{/if}
        </small>
        {#if report.partial}<p role="status">
            Latest Oura sync incomplete. Some values may be missing or from an earlier sync.
          </p>{/if}
      {:else if link?.failed}<p role="status">Oura data unavailable.</p>{/if}
      {#if withMetrics}
        <div class="totals">
          <div>Steps<strong>{number(steps) ?? "—"}</strong></div>
          <div>Avg HR<strong>{number(avg, " bpm") ?? "—"}</strong></div>
          <div>Readiness<strong>{readiness ?? "—"}</strong></div>
        </div>
      {/if}
      {#if withMetrics || report.events.some((e) => e.end)}
        {#key day}<DayTrend {report} />{/key}
      {/if}
      {#if report.night || report.manual.length}
        <section>
          <h3>Sleep</h3>
          {#if report.night}
            <small>Oura{report.night.naps ? " · Includes naps" : ""}</small>
            <OuraNight night={report.night} />
          {/if}
          {#each report.manual as sleep}
            <p>Manual · {sleepDuration(sleep.minutes)} · {sleep.states.join(" · ")}</p>
          {/each}
        </section>
      {/if}
      {#if profile}
        {#key day}
          <Insights {day} {today} {profile} {checkIn} {link} {report}/>
        {/key}
      {/if}
      {#if report.events.length}
        <section>
          <h3>Activity timeline</h3>
          <small>Approximate windows from start time and duration. Local time.</small>
          {#each report.events as event}
            <div class="event">
              <div class="eventTitle">
                <strong>{event.name}</strong><small>{eventTime(event, day)}</small>
              </div>
              <small>
                {event.source}{event.duration
                  ? " · " + sleepDuration(event.duration)
                  : ""}{event.calories != null
                  ? " · " + number(event.calories, " kcal")
                  : ""}{event.distance != null ? " · " + number(event.distance, " m") : ""}
              </small>
              {#if withMetrics && event.end}
                <div class="reading">
                  {event.count
                    ? event.avg +
                      " bpm · " +
                      event.count +
                      (event.count === 1 ? " reading" : " readings")
                    : "No readings in this window"}
                </div>
              {/if}
            </div>
          {/each}
        </section>
      {/if}
      {#if details.length}
        <section>
          <h3>Oura daily metrics</h3>
          <dl>
            {#each details as [name, value]}<div>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>{/each}
          </dl>
        </section>
      {/if}
      {#if report.planned.length}
        <section>
          <h3>Planned</h3>
          {#each report.planned as event}
            <div class="eventTitle">
              <span>{event.name}</span><small>{eventTime(event, day)}</small>
            </div>
          {/each}
        </section>
      {/if}
    </div>
  </Modal>
{/if}

<style>
  .reportBar,
  .report {
    font-variant-numeric: tabular-nums;
  }
  .reportBar {
    display: block;
    width: 100%;
    text-align: left;
    background: var(--panel);
    border: 1px solid var(--edge);
    border-radius: 15px;
    color: light-dark(#192019, #f6f6f8);
    padding: 8px 12px;
    gap: 6px;
  }
  .summaryStats, .previewText {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .previewText {
    border-top: 1px solid var(--edge);
    padding: 8px 0 2px;
    margin-top: 8px;
    font-size: 0.91rem;
    font-weight: 400;
    line-height: 1.4;
    justify-content: space-between;
    white-space: normal;
  }
  .withMetrics .previewText { margin-inline: 8px; }
  .previewText > span {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
  .previewText :global(svg) { flex: 0 0 19px; color: var(--accent); }
  .report .fullBrief { margin: 12px 0; color: inherit; }
  .reportBar:hover {
    background: var(--hover);
    border-color: var(--accent);
  }
  .withMetrics .summaryStats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
    gap: 0;
  }
  .reportBar.withMetrics {
    padding: 8px 7px;
  }
  .stat {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .withMetrics .stat {
    flex-direction: column;
    gap: 3px;
  }
  .stat + .stat {
    border-left: 1px solid var(--edge);
  }
  .stat strong {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 1rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .stat :global(svg) {
    width: 17px;
    height: 17px;
    color: var(--accent);
    flex: none;
  }
  .pulse :global(svg) {
    color: light-dark(#b72c50, #ff8899);
  }
  .readiness :global(svg) {
    color: light-dark(#5e4ba8, #b4bffc);
  }
  .stat circle {
    fill: none;
    stroke: var(--edge);
    stroke-width: 3;
  }
  .stat circle + circle {
    stroke: var(--accent);
    transform-origin: center;
    transform: rotate(-90deg);
  }
  .label {
    margin-left: auto;
    font-weight: 500;
    color: var(--accent);
  }
  .withMetrics .label {
    display: none;
  }
  .summaryStats > :global(svg) {
    width: 19px;
    color: var(--sub);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .reportBar small,
  .report small {
    color: var(--sub);
    font-size: 0.81rem;
    font-weight: 400;
  }
  .report {
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .date,
  .eventTitle,
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 3px 10px;
    flex-wrap: wrap;
    align-items: baseline;
  }
  .date span {
    font-size: 0.85rem;
    color: var(--accent);
  }
  .totals {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    background: var(--bg);
    border-radius: 13px;
    text-align: center;
    padding: 12px 0;
    margin-top: 14px;
    font-size: 0.8rem;
    color: var(--sub);
  }
  .totals strong {
    display: block;
    color: light-dark(#172018, #f6f6f8);
    font-size: 1.08rem;
  }
  .report section {
    margin-top: 18px;
  }
  .report h3 {
    font-size: 1.03rem;
    margin: 0 0 5px;
  }
  .report p,
  .event,
  .eventTitle,
  .reading,
  dl {
    font-size: 0.92rem;
  }
  .report p,
  .eventTitle {
    margin: 6px 0 0;
  }
  .event {
    border-left: 2px solid var(--accent);
    padding-left: 10px;
    margin-top: 13px;
  }
  .reading {
    margin-top: 2px;
  }
  dl,
  dd {
    margin: 0;
  }
  dl div {
    padding: 7px 0;
    border-bottom: 1px solid var(--edge);
  }
  dd {
    font-weight: 600;
  }
  @media (max-width: 500px) {
    .reportBar.withMetrics {
      padding: 7px 4px;
    }
    .withMetrics .stat strong {
      font-size: 0.88rem;
      gap: 3px;
    }
    .stat :global(svg) {
      width: 15px;
      height: 15px;
    }
    button.reportBar small {
      font-size: 0.72rem;
    }
    .summaryStats > :global(svg) {
      width: 15px;
    }
  }
  @media (max-width: 365px) {
    .withMetrics .stat strong {
      font-size: 0.8rem;
    }
    button.reportBar small {
      font-size: 0.67rem;
    }
    .totals strong {
      font-size: 0.92rem;
    }
  }
</style>
