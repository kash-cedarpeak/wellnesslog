<script>
  import { labTrend } from "./labTrend.js";
  let { group } = $props();
  let latest = $derived(group.results[0]);
  let trend = $derived(labTrend(group.results));
</script>

<figure>
  <figcaption>
    <h3>{group.name}</h3>
    <span>Latest · {latest.date}</span>
  </figcaption>
  <div><strong>{latest.value}</strong> {group.unit || "Unit unconfirmed"}</div>
  {#if trend}
    <span>{trend.range} {group.unit}</span>
    <svg viewBox="0 0 500 104" aria-hidden="true">
      <path d="M8 10H492 M8 52H492 M8 94H492" stroke="var(--edge)" />
      {#each trend.segments as segment}
        <path
          d={segment.d}
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-dasharray={segment.gap ? "5 5" : undefined}
          stroke-linecap="round"
          vector-effect="non-scaling-stroke"
        />
      {/each}
      {#each trend.points as [x, y], i}
        <circle
          cx={x}
          cy={y}
          r={i === trend.points.length - 1 ? 6 : trend.points.length > 35 ? 2 : 4}
          fill="currentColor"
        />
      {/each}
    </svg>
    <div class="axis">
      <span>{group.results.at(-1).date}</span><span>{latest.date}</span>
    </div>
    <small>
      Oldest to newest, spaced by date. Dots mark recorded results.
      {#if trend.segments.some((s) => s.gap)}Dashed curves span more than a year
        between tests.{/if}
      {#if trend.partial}Partial dates use the start of the month or year.{/if}
      {#if !group.unit}Check units before comparing.{/if}
    </small>
  {:else if group.results.length === 1}
    <small>Another result in this unit will show a trend.</small>
  {:else}
    <small>A trend needs numeric readings on distinct dates.</small>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
    border-radius: 14px;
    padding: 18px;
    background: var(--bg);
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
  figcaption,
  .axis {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    flex-wrap: wrap;
    align-items: baseline;
  }
  span,
  small {
    color: var(--sub);
    font-size: 0.82rem;
  }
  small {
    display: block;
    margin-top: 10px;
  }
  strong {
    font-size: 1.85rem;
  }
  svg {
    display: block;
    width: 100%;
    margin: 14px 0 6px;
    color: var(--accent);
  }
  h3 {
    margin: 0;
  }
</style>
