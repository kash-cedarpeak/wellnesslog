<script>
  import {uncertainty} from "./mealAdjust.js";
  let {rows,share,catalog}=$props();
  const range=$derived(uncertainty(rows,share,catalog));
  const fmt=n=>n.toLocaleString("en-US",{maximumFractionDigits:1});
</script>

{#if range && (range.oil||range.photo||range.cups) && range.high.calories}
  <details class="range">
    <summary>Estimated range · {Math.floor(range.low.calories)}–{Math.ceil(range.high.calories)} kcal</summary>
    {#each [["protein","Protein"],["carbs","Carbs"],["fat","Fat"],["fiber","Fiber"]] as [key,label]}
      {#if range.high[key] && fmt(range.low[key])!==fmt(range.high[key])}
        <div><span>{label}</span><b>{fmt(range.low[key])}–{fmt(range.high[key])} g</b></div>
      {/if}
    {/each}
    <small>These scenarios show how the total could change.
      {#if range.photo}Photo portions vary by ±20%.{/if}
      {#if range.cups}Cup estimates vary by ±10%.{/if}
      {#if range.oil}Cooking fat varies from Light to Rich (up to ±1 tsp per 375 g or per listed serving).{/if}
      Other recipe differences can fall outside this range.
    </small>
  </details>
{/if}
<style>
  .range{font-variant-numeric:tabular-nums}
  summary{color:var(--accent);font-size:.88rem;cursor:pointer}
  small{display:block;margin-top:7px;line-height:1.4}
  div{display:flex;justify-content:space-between;margin-top:6px;gap:8px;font-size:.88rem}
</style>
