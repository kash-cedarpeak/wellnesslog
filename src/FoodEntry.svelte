<script>
  import Modal from "./Modal.svelte";
  import { foods } from "./foodData.js";
  import { nutrients } from "./nutrition.js";
  import { untrack } from "svelte";

  let { date, source, existing, save, close, busy, error, writable, editing = false } = $props();
  let selected = $state(untrack(() => existing));
  let servings = $state(untrack(() => existing?.servings ?? 1));
  let manual = $state(false);
  let name = $state(""), portion = $state(""), query = $state("");
  let fields = $state({});
  let matches = $derived.by(()=>{
    const rows = foods.filter(f => f.name.toLowerCase().includes(query.trim().toLowerCase()));
    return source ? rows.filter(f=>f.nutrients[source.key]).sort((a,b)=>b.nutrients[source.key]-a.nutrients[source.key]) : rows;
  });
  let values = $derived(selected?.nutrients ?? Object.fromEntries(Object.entries(fields).filter(([,v])=>v>0)));
  let label = $derived(selected?.portion + (selected?.grams ? " (" + selected.grams + " g)" : ""));
  const fmt = n => n > 0 && n < 0.01 ? "<0.01" : n.toLocaleString("en-US",{maximumFractionDigits:2});
  function submit(e) {
    e.preventDefault();
    save({name:manual ? name.trim() : selected.name, portion:manual ? portion.trim() : label,
      servings, nutrients: { ...values }});
  }
</script>

<Modal title={editing ? "Edit food" : selected || manual ? "Log food" : source ? source.name + " sources" : "Add food"}
  close={()=>{if(!busy)close()}}>
  {#if !selected && !manual}
    <div class="find">
      <input type="search" placeholder="Find a food" aria-label="Find a food" bind:value={query}/>
      <button class="outline" onclick={()=>manual=true}>Use label</button>
    </div>
    {#if source}
      <small>Estimated {source.name.toLowerCase()} per portion, highest first. Select a food to log it.</small>
    {/if}
    <div class="choices">
      {#each matches as food (food.fdcId)}
        <button onclick={()=>selected=food}>
          <span><b>{food.name}</b><small>{food.portion} · {food.grams} g</small></span>
          {#if source}
            <strong>{fmt(food.nutrients[source.key])} {source.unit}</strong>
          {:else}
            <strong>{fmt(food.nutrients.calories)} kcal</strong>
          {/if}
        </button>
      {:else}
        <p>No match here. Use a package label to enter a food.</p>
      {/each}
    </div>
    <small>Portion estimates from <a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noreferrer">USDA FoodData Central</a> and <a href="https://ods.od.nih.gov/factsheets/list-all/" target="_blank" rel="noreferrer">NIH nutrient tables</a>. Missing values are unknown.</small>
  {:else}
    <form onsubmit={submit} class="entry">
      {#if manual}
        <label>Food name<input required maxlength="120" bind:value={name}/></label>
        <label>One serving<input required maxlength="120" placeholder="e.g. 1 cup (170 g)" bind:value={portion}/></label>
      {:else}
        <div>
          <h3>{selected.name}</h3>
          <small>{label} per serving</small>
        </div>
      {/if}
      <div class="portion">
        <label>Servings<input type="number" step="any" inputmode="decimal" min="0.0001" max="1000" required bind:value={servings}/></label>
        <small>{date}{#if selected?.grams && servings > 0} · {fmt(selected.grams * servings)} g total{/if}</small>
      </div>
      {#if manual}
        <small>Enter amounts per serving. Leave unlisted nutrients blank.</small>
        <div class="inputs">
          {#each nutrients as n}
            <label>{n.name} ({n.unit})<input type="number" min="0" step="any" inputmode="decimal" max="1000000" bind:value={fields[n.key]}/></label>
          {/each}
        </div>
      {:else}
        <div class="totals">
          {#each nutrients.filter(n=>values[n.key] && (n.dv===null || n.unit==="g" || n.key===source?.key)) as n}
            <div><small>{n.name}</small><b>{fmt((servings || 0)*values[n.key])} {n.unit}</b></div>
          {/each}
        </div>
        <details>
          <summary>All nutrient amounts</summary>
          {#each nutrients.filter(n=>values[n.key]) as n}
            <div class="pair"><span>{n.name}</span><span>{fmt((servings || 0)*values[n.key])} {n.unit}</span></div>
          {/each}
        </details>
        {#if selected.fdcId}
          <small>Estimates from <a href={"https://fdc.nal.usda.gov/food-details/"+selected.fdcId+"/nutrients"} target="_blank" rel="noreferrer">USDA FoodData Central</a> and selected <a href="https://ods.od.nih.gov/factsheets/list-all/" target="_blank" rel="noreferrer">NIH tables</a>.</small>
        {/if}
      {/if}
      {#if error}<small role="alert">{error}</small>{/if}
      <div class="saveFoot">
        {#if editing}
          <button disabled={busy} type="button" onclick={()=>save(null)}>Remove</button>
        {:else if !existing}
          <button type="button" disabled={busy} onclick={()=>{selected=undefined;manual=false;servings=1}}>Back</button>
        {/if}
        <button type="button" disabled={busy} onclick={close}>Cancel</button>
        <button class="bright" disabled={!writable || busy || !Object.keys(values).length || (manual && (!name.trim() || !portion.trim()))}>{editing ? "Save food" : "Log food"}</button>
      </div>
    </form>
  {/if}
</Modal>

<style>
  :global(.sparkModal:has(.choices,.entry) .modalTop){flex-wrap:nowrap}
  .entry {display:grid;grid-template-columns:minmax(0,1fr);gap:15px}
  .find,.choices button,.portion,.pair {display:flex;align-items:center;gap:12px;justify-content:space-between}
  .find input {flex:1;min-width:0}
  .choices {max-height:46dvh;overflow:auto;overscroll-behavior:contain}
  .choices button {width:100%;text-align:left;border-bottom:1px solid var(--edge);padding:11px 6px;border-radius:6px}
  .choices strong {color:var(--accent);text-align:right;flex:none;font-weight:550;max-width:42%}
  .choices small {margin-top:4px}
  a {color:inherit}
  label {display:grid;gap:5px;color:inherit;font-size:.86rem}
  input {min-width:0;width:100%;font-size:1rem}
  .portion label {max-width:42%}
  .totals,.inputs {display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));align-items:end;gap:10px}
  .totals div {background:var(--bg);padding:12px;border-radius:12px}
  .totals small {margin-bottom:5px}
  summary {cursor:pointer;color:var(--accent)}
  .pair {font-size:.87rem;margin-top:10px}
  .saveFoot {flex-wrap:wrap;gap:6px}
  [role=alert] {color:var(--orange)}
  @media(max-width:540px){.saveFoot{margin:0 -12px -12px;padding:10px 12px}.saveFoot button{padding-inline:8px;font-size:.82rem}}
</style>
