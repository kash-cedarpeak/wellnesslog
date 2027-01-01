<script>
  let { row } = $props();
  // Above the target, preserve the split between the two sources.
  const scale = $derived(Math.max(row.total, row.target || 0) || 1);
  const format = new Intl.NumberFormat("en-US",{maximumFractionDigits:2});
  function amount(n) {
    if (!n) return "—";
    return (n < 0.01 ? "<0.01" : format.format(n)) + " " + row.unit;
  }
</script>

<span class="intake">
  {#if row.target}
    <span class="track" aria-hidden="true">
      <span class="food" style:width={100 * row.foodTotal / scale + "%"}></span>
      <span class="supplements" style:width={100 * row.supplementTotal / scale + "%"}></span>
    </span>
  {/if}
  <span class="split">
    <span><i class="food"></i>Food <b>{amount(row.foodTotal)}</b></span>
    <span><i class="supplements"></i>Supplements <b>{amount(row.supplementTotal)}</b></span>
  </span>
</span>

<style>
  .intake {display:grid;gap:7px;min-width:0;width:100%;font-variant-numeric:tabular-nums}
  .track {display:flex;height:10px;border-radius:10px;overflow:hidden;background:var(--edge)}
  .food {background:#50cbbb}
  .supplements {background:#b19afe}
  .split {display:flex;align-items:baseline;justify-content:space-between;gap:3px 9px;flex-wrap:wrap;color:var(--sub);font-size:.78rem;font-weight:450;line-height:1.35}
  .split span {display:inline-flex;align-items:baseline;gap:4px;flex-wrap:wrap}
  b {font-weight:600;color:var(--text,inherit);white-space:nowrap}
  i {display:inline-block;width:8px;height:8px;border-radius:50%}
  :global([data-theme=light]) .food {background:#08847b}
  :global([data-theme=light]) .supplements {background:#7854c7}
</style>
