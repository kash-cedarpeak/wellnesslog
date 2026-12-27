<script>
  import HeartPulse from "@lucide/svelte/icons/heart-pulse";
  import { clock } from "./dayReport.js";
  let { report } = $props();
  let selection = $state(null);
  const { hours, start, end } = $derived(report);
  const spans = $derived(report.events.filter((e) => e.end > start && e.start < end));
  const index = $derived(
    selection ??
      Math.max(
        0,
        hours.findLastIndex((h) => (report.count ? h.count : h.events.length)),
      ),
  );
  const current = $derived(hours[index]);
  const averages = $derived(hours.filter((h) => h.count).map((h) => h.avg));
  const low = $derived(Math.floor((Math.min(...averages) - 4) / 10) * 10);
  const high = $derived(Math.ceil((Math.max(...averages) + 4) / 10) * 10);
  const ticks = $derived(
    [0, 6, 12, 18, 24].map((h) => ({
      time: new Date(report.day + "T00:00:00").setHours(h),
      label: String(h).padStart(2, "0"),
    })),
  );
  const percent = (t, from, to) => (100 * (t - from)) / (to - from);
  const center = (h) => (h.at + h.until) / 2;
  const width = (from, to) => (100 * (Math.min(end, to) - Math.max(start, from))) / (end - start);
  const describe = (h) =>
    clock(h.at) +
    "–" +
    clock(h.until) +
    (h.count
      ? " · " + h.avg + " bpm · " + h.count + (h.count === 1 ? " reading" : " readings")
      : report.linked
        ? " · No readings"
        : "");
</script>

<section aria-label="Heart rate throughout the day">
  <div class="heading">
    {#if report.linked}<HeartPulse />Heart rate <small>Hourly average · bpm</small>
    {:else}Activity windows{/if}
  </div>
  {#if report.count || spans.length}
    <div class={["hrPlot", { noPulse: !report.count }]}>
      {#if report.count}
        {#each [high, (high + low) / 2, low] as tick}
          <div class="gridline" style:top={percent(tick, high, low) + "%"}><span>{tick}</span></div>
        {/each}
      {/if}
      {#each spans as event}
        <span
          class="band"
          style:left={percent(Math.max(start, event.start), start, end) + "%"}
          style:width={width(event.start, event.end) + "%"}
        ></span>
      {/each}
      <span
        class="focus"
        style:left={percent(current.at, start, end) + "%"}
        style:width={width(current.at, current.until) + "%"}
      ></span>
      {#if report.count}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {#each hours as h, i}
            {#if h.count && hours[i - 1]?.count}
              <line
                x1={percent(center(hours[i - 1]), start, end)}
                x2={percent(center(h), start, end)}
                y1={percent(hours[i - 1].avg, high, low)}
                y2={percent(h.avg, high, low)}
              />
            {/if}
          {/each}
        </svg>
        {#each hours as h}
          {#if h.count}
            <i
              class={{ selected: current === h }}
              style:left={percent(center(h), start, end) + "%"}
              style:top={percent(h.avg, high, low) + "%"}
            ></i>
          {/if}
        {/each}
      {/if}
      {#each ticks as tick}
        <small style:left={percent(tick.time, start, end) + "%"}>{tick.label}</small>
      {/each}
      <input
        type="range"
        min="0"
        max={hours.length - 1}
        step="1"
        value={index}
        oninput={(e) => (selection = e.currentTarget.valueAsNumber)}
        aria-label="Explore hours of the day"
        aria-valuetext={describe(current) + " " + current.events.map((e) => e.name).join(", ")}
      />
    </div>
    <div class="readout" aria-live="polite">
      <strong>{describe(current)}</strong>
      {#if current.events.length}<div>{current.events.map((e) => e.name).join(" · ")}</div>{/if}
    </div>
    <small class="key">
      {#if spans.length}<span></span> Activity windows ·
      {/if}Tap or slide to explore
    </small>
  {/if}
  {#if report.linked && !report.count}<small>No heart rate readings for this day.</small>{/if}
</section>

<style>
  section {
    --pulse: light-dark(#b72c50, #ff8899);
    font-variant-numeric: tabular-nums;
    margin-top: 18px;
  }
  .heading {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
    font-weight: 600;
  }
  .heading :global(svg) {
    color: var(--pulse);
    width: 19px;
  }
  small {
    font-size: 0.8rem;
    color: var(--sub);
    font-weight: 400;
  }
  .heading small {
    margin-left: auto;
  }
  .hrPlot {
    position: relative;
    height: 137px;
    margin: 22px 11px 30px 33px;
    isolation: isolate;
  }
  .noPulse {
    height: 48px;
    margin-left: 10px;
  }
  .gridline,
  .band,
  .focus,
  svg,
  i,
  .hrPlot small {
    position: absolute;
  }
  .gridline {
    width: 100%;
    border-top: 1px solid var(--edge);
  }
  .gridline span,
  .hrPlot small {
    font-size: 0.72rem;
    color: var(--sub);
    white-space: nowrap;
  }
  .gridline span {
    position: absolute;
    right: calc(100% + 7px);
    transform: translateY(-53%);
  }
  .hrPlot small {
    top: calc(100% + 5px);
    transform: translateX(-50%);
  }
  .band,
  .focus {
    height: 100%;
    background: color-mix(in srgb, var(--accent) 19%, transparent);
  }
  .band {
    border-bottom: 3px solid var(--accent);
    min-width: 2px;
  }
  .focus {
    background: color-mix(in srgb, var(--pulse) 12%, transparent);
  }
  svg {
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  line {
    stroke: var(--pulse);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  i {
    width: 6px;
    height: 6px;
    transform: translate(-50%, -50%);
    background: var(--pulse);
    border-radius: 50%;
  }
  i.selected {
    width: 10px;
    height: 10px;
    box-shadow: 0 0 0 3px var(--panel);
  }
  .hrPlot input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: none;
    margin: 0;
    cursor: crosshair;
  }
  .hrPlot:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
  }
  .readout {
    font-size: 0.88rem;
    overflow-wrap: anywhere;
  }
  .readout div {
    color: var(--accent);
    margin-top: 3px;
  }
  .key {
    display: block;
    margin: 5px 0;
  }
  .key span {
    display: inline-block;
    width: 10px;
    height: 10px;
    background: var(--accent);
    border-radius: 2px;
  }
</style>
