<script>
  import { duration } from "./oura.js";
  export let night, expanded = false;
  const names = { long_sleep: "Sleep", sleep: "Nap", late_nap: "Late nap" };
  $: v = night.v;
</script>

<details open={expanded}>
  <summary>{night.day} · <strong>{duration(v.total_sleep_duration)}</strong>{night.score == null ? "" : " · Score " + night.score}</summary>
  {#if night.periods.length > 1 || night.naps}
    <div class="parts">
      {#each night.periods as p}
        <span>{names[p.period]} · {duration(p.values.total_sleep_duration)}</span>
      {/each}
    </div>
  {/if}
  <div class="parts">
    <span>Deep {duration(v.deep_sleep_duration)}</span>
    <span>REM {duration(v.rem_sleep_duration)}</span>
    <span>Light {duration(v.light_sleep_duration)}</span>
    <span>Awake {duration(v.awake_time)}</span>
    {#if v.efficiency != null}<span>Efficiency {v.efficiency}%</span>{/if}
  </div>
</details>

<style>
  details { border-bottom: 1px solid var(--edge); padding: .75rem 0; }
  summary { cursor: pointer; font-variant-numeric: tabular-nums; }
  .parts { display:flex; flex-wrap:wrap; gap:.4rem 1rem; margin-top:.55rem; font-size:.92rem; }
</style>
