<script>
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChartBar from "@lucide/svelte/icons/chart-bar";
  import Modal from "./Modal.svelte";
  import MacroPlan from "./MacroPlan.svelte";
  import { macroPlan } from "./macros.js";
  import NutrientForm from "./NutrientForm.svelte";
  import { coverage, dailyValueGroups, dailyValues, primary, validNutrition } from "./nutrition.js";

  let { entries, value, persist, close, health, today, unit, saveHealth, library } = $props();
  let tab = $state("Coverage");
  let editing = $state("");
  let filter = $state("Highlights");
  let expanded = $state("");
  let busy = $state(false);
  let error = $state("");
  let root;
  let plan = $derived(entries.filter(s => s.inPlan));
  let labels = $derived(value?.labels ?? []);
  let macros = $derived(macroPlan(health, today));
  let chart = $derived(coverage(plan, value, macros));
  let products = $derived(plan.map(s => ({ ...s, label: included(s.name) })));
  let missing = $derived(products.filter(s => primary[s.name] && !s.label));
  let other = $derived(plan.filter(s => !primary[s.name] && !included(s.name)));
  let paused = $derived(labels.filter(l => !included(l.name)));
  let visible = $derived(chart.rows.filter((row, i) => {
    if (filter === "All nutrients") return true;
    if (filter === "Below target") return row.left > 0;
    return i < 10 || row.parts.length && row.parts.some(p => primary[p.name] === row.key);
  }));
  const colors = ["var(--accent)", "var(--purple)", "#50cbbb", "#f7a966", "#7bb6fa", "#f58eae"];
  const color = i => colors[i % colors.length];
  const format = new Intl.NumberFormat("en-US", {maximumFractionDigits: 2});
  const number = n => n > 0 && n < 0.01 ? "<0.01" : format.format(n);
  const amount = (n, unit) => number(n) + " " + unit;
  const included = name => chart.active.find(l => l.name === name);
  function percent(row) {
    const pct = row.total * 100 / row.target;
    if (pct > 0 && pct < 1) return "<1%";
    if (row.left && pct > 99) return ">99%";
    if (row.over && pct < 101) return ">100%";
    return Math.round(pct).toLocaleString("en-US") + "%";
  }

  function open(next, name = "") {
    tab = next;
    editing = name;
    error = "";
    root.closest("dialog")?.scrollTo?.(0, 0);
  }
  async function save(data) {
    if (busy) return;
    const next = { labels: [...labels] };
    const index = labels.findIndex(l => l.name === editing);
    if (index < 0) next.labels.push(data);
    else if (data) next.labels[index] = data;
    else next.labels.splice(index, 1);
    if (!validNutrition(next)) {
      error = "Check the quantities and product name.";
      return;
    }
    busy = true;
    error = "";
    try {
      await persist(next.labels.length ? next : null);
      open(!data ? "Labels" : "Coverage");
    } catch (e) {
      error = e.message || "Couldn’t save these changes. Try again.";
    } finally {
      busy = false;
    }
  }
</script>

<Modal title="Nutrient coverage" close={()=>{ if (!busy) close(); }}>
  <div class="coverage" bind:this={root}>
    {#if !editing}
      <div class="seg" role="group" aria-label="Nutrient view">
        {#each ["Coverage", "Daily Values", "Labels"] as t}
          <button aria-pressed={t===tab} disabled={busy} onclick={()=>open(t)}>{t}</button>
        {/each}
      </div>
    {/if}
    {#if error}<p role="alert">{error}</p>{/if}
    {#if !editing && tab === "Coverage" && saveHealth}
      <MacroPlan compact {health} {today} {unit} persist={saveHealth}/>
    {/if}
    {#if editing}
      <NutrientForm name={editing} saved={labels.find(l=>l.name===editing)} {save} {busy}
        cancel={()=>open("Labels")}/>
    {:else if tab === "Daily Values"}
      <div class="referenceIntro">
        <h3>{chart.rows.filter(row => row.dv != null).length} FDA Daily Values</h3>
        <small><a href={dailyValues} target="_blank" rel="noreferrer">FDA Daily Values</a> are general label references.
          In Plan totals use confirmed labels only. A dash means no amount is listed.</small>
        {#if macros}
          <small>Your Macro plan sets protein, carbs and fat goals for {number(macros.calories)} kcal/day.</small>
        {/if}
      </div>
      {#each dailyValueGroups(chart.rows) as group (group.title)}
        <table aria-label={group.title}>
          <thead>
            <tr><th scope="col">{group.title}</th><th scope="col">FDA DV</th><th scope="col">In Plan</th></tr>
          </thead>
          <tbody>
            {#each group.items as row (row.key)}
              <tr>
                <th scope="row">{row.name}
                  {#if macros?.[row.key]}<small>Goal · {amount(row.target,row.unit)}</small>{/if}
                </th>
                <td>{amount(row.dv, row.unit)}</td>
                <td>{row.parts.length ? amount(row.total, row.unit) : "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/each}
      <small>Food and logged doses are excluded. Vitamin E is measured as alpha-tocopherol. RAE means retinol activity equivalents, NE means niacin equivalents and DFE means dietary folate equivalents.</small>
    {:else if !plan.length && (tab === "Coverage" || !paused.length)}
      <div class="empty">
        <ChartBar/>
        <h3>Build your plan</h3>
        <p>Open a supplement in the library and switch on <b>In plan</b>. Then confirm its label here to see how much it contributes.</p>
        <button class="green" onclick={library ?? close}>Back to library</button>
      </div>
    {:else if tab === "Labels" || !chart.active.length}
      <div>
        <h3>In Plan · {plan.length}</h3>
        <p>Confirm the label and your planned daily quantity for each product you want to include.</p>
      </div>
      {#each products.filter(s => s.label || primary[s.name]) as {name, displayName, label} (name)}
        <button class="product" onclick={()=>open("Labels", name)}>
          <span><b>{displayName ?? name}</b>
            <small>{label ? [label.product, number(label.daily / label.units) + (label.daily === label.units ? " serving" : " servings") + " per day"].filter(Boolean).join(" · ") : "Label needed"}</small>
          </span>
          <span>{label ? "Edit" : "Add label"}</span>
        </button>
      {/each}
      {#if other.length}
        <div>
          <h3>Other supplements</h3>
          <p>These ingredients have no matching daily target here. Add a label only if it lists tracked nutrients.</p>
        </div>
        {#each other as s (s.name)}
          <button class="product" onclick={()=>open("Labels", s.name)}><b>{s.displayName ?? s.name}</b><span>Add label</span></button>
        {/each}
      {/if}
      {#if paused.length}
        <h3>Out of Plan · Excluded</h3>
        {#each paused as l}
          <button class="product" onclick={()=>open("Labels", l.name)}><b>{l.name}</b><span>Edit</span></button>
        {/each}
      {/if}
    {:else}
      <div class="titleLine">
        <div>
          <h3>Daily coverage</h3>
          <small>{chart.active.length} confirmed {chart.active.length === 1 ? "label" : "labels"} · Food and intake logs excluded</small>
        </div>
        <select aria-label="Show nutrients" bind:value={filter}>
          <option>Highlights</option><option>All nutrients</option><option>Below target</option>
        </select>
      </div>
      {#if missing.length}
        <button class="notice" onclick={()=>open("Labels")}>{missing.length} {missing.length === 1 ? "product needs a label" : "products need labels"} · Review</button>
      {/if}
      <div class="legend">
        {#each chart.active as l, i}
          <button onclick={()=>open("Labels",l.name)}><i style:background={color(i)}></i>{l.name}</button>
        {/each}
        <span><i class="stripe"></i>Left to target</span>
      </div>
      <div class="graph" role="group" aria-label="Planned contribution by nutrient">
        {#each visible as row (row.key)}
          <div class={["line", {show: expanded === row.key}]}>
            <button class="barRow" aria-expanded={expanded === row.key} onclick={()=>expanded=expanded === row.key ? "" : row.key}>
              <span class="name">{row.name}</span>
              <span class="pct">{percent(row)}</span>
              <span class="bar stripe" aria-hidden="true">
                {#each row.parts as p}
                  <i style:background={color(p.index)} style:width={100*p.amount/Math.max(row.target,row.total)+"%"}></i>
                {/each}
              </span>
              <span class="ratio">{number(row.total)} / {amount(row.target,row.unit)}</span>
              <span class="balance">{row.over ? amount(row.over,row.unit)+" above" : row.left ? amount(row.left,row.unit)+" left" : "Target met"}</span>
              <ChevronDown size={16}/>
            </button>
            {#if expanded === row.key}
              <div class="details">
                <div class="sources">
                  <strong>{macros?.[row.key] ? "Macro plan" : "FDA Daily Value"} · {amount(row.target,row.unit)}</strong>
                  {#each row.parts as p}
                    <div><i style:background={color(p.index)}></i><span>{p.product || p.name}</span><b>{amount(p.amount,row.unit)}</b></div>
                  {:else}
                    <small>No confirmed label lists this nutrient.</small>
                  {/each}
                </div>
                {#if row.left}
                  <div class="food">
                    <strong>One food example</strong>
                    <p><a href={row.source} target="_blank" rel="noreferrer">{row.food}</a> adds about {amount(row.portion,row.unit)}.</p>
                    <small>{row.left > row.portion ? amount(row.left-row.portion,row.unit)+" left with this serving" : "This serving would cover the balance."}</small>
                  </div>
                {:else}
                  <p>These labels already cover the target. Daily targets and safe upper limits differ.</p>
                {/if}
              </div>
            {/if}
          </div>
        {:else}
          <p>All tracked targets are covered by your plan.</p>
        {/each}
      </div>
      <small>Select a nutrient for sources and food examples. Meals and other products may already cover the balance. Bars fill at 100%.</small>
      {#if other.length}
        <button class="other" onclick={()=>open("Labels")}>No tracked amounts · {other.map(s=>s.displayName ?? s.name).join(", ")}</button>
      {/if}
      <small><a href={dailyValues} target="_blank" rel="noreferrer">FDA Daily Values</a> are general label references. Macro estimates use your Health Profile when complete. A value above 100% alone doesn’t establish safety or risk.</small>
    {/if}
  </div>
</Modal>

<style>
  :global(.sparkModal:has(.coverage)) {width:min(840px,96vw)}
  :global(.sparkModal:has(.coverage) .modalTop) {flex-wrap:nowrap}
  .coverage {display:flex; flex-direction:column; gap:14px; min-width:0; font-variant-numeric:tabular-nums}
  .coverage .seg {width:100%; display:flex}
  .seg button {flex:1; padding-inline:5px}
  .referenceIntro small + small {margin-top:7px}
  table {border-collapse:collapse; width:100%; table-layout:fixed; font-size:.9rem}
  th,td {padding:11px 9px; text-align:right; overflow-wrap:anywhere}
  th:first-child {text-align:left; width:42%}
  thead {background:var(--bg); color:var(--sub); font-size:.83rem}
  thead th:first-child {color:var(--accent)}
  tbody tr {border-bottom:1px solid var(--edge)}
  tbody th {font-weight:550}
  tbody td:first-of-type {color:var(--sub)}
  tbody small {color:var(--accent); font-size:.78rem; margin-top:3px}
  @media(max-width:490px){
    table {font-size:.82rem}
    th,td {padding:10px 3px}
    thead {font-size:.78rem}
    th:first-child {width:40%}
    .coverage .seg button {padding-inline:3px; font-size:.79rem}
  }
  .titleLine,.product {display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px}
  h3 {margin-bottom:4px}
  select {width:auto; font-size:.88rem; padding:9px 12px}
  .product {text-align:left; flex-wrap:nowrap; padding:14px; background:var(--bg); border:1px solid var(--edge); overflow-wrap:anywhere}
  .product:hover,.barRow:hover,.show {background:var(--hover)}
  .product span:last-child {color:var(--accent); flex:none}
  .product small {margin-top:4px}
  a {color:inherit; text-underline-offset:3px}
  .notice,.other {color:var(--sub); min-height:34px; padding:7px; font-size:.84rem; text-align:left; background:var(--bg)}
  .notice {color:var(--accent)}
  .empty {display:grid; justify-items:center; gap:12px; text-align:center; padding:26px 12px; max-width:470px; margin:auto}
  .empty :global(svg) {color:var(--accent); width:32px; height:32px}
  .legend,.legend span,.legend button,.sources div {display:flex; align-items:center; gap:7px}
  .legend {flex-wrap:wrap; gap:3px 15px; color:var(--sub)}
  .legend button,.legend span {font-size:.81rem; padding:0; min-height:26px; text-align:left}
  .legend button:hover {color:var(--accent)}
  i {width:10px; height:10px; border-radius:3px; flex:none}
  .stripe {background:repeating-linear-gradient(-55deg,var(--edge) 0 4px,var(--hover) 4px 7px)}
  .graph {border-block:1px solid var(--edge)}
  .line+.line {border-top:1px solid var(--edge)}
  .barRow {display:grid; grid-template-columns:150px minmax(0,1fr) 70px 150px 18px; gap:4px 12px; width:100%;
    align-items:center; text-align:left; padding:12px 6px; border-radius:6px}
  .name,.pct {font-weight:640; font-size:.97rem}
  .name {grid-area:1/1}
  .ratio {grid-area:2/1; color:var(--sub); font-weight:450; font-size:.81rem}
  .bar {grid-area:1/2/3/3; height:14px; display:flex; border-radius:5px; overflow:hidden}
  .bar i {height:100%; border-radius:0}
  .pct {grid-area:1/3/3/4; text-align:right}
  .balance {grid-area:1/4/3/5; text-align:right; color:var(--sub); font-size:.86rem}
  .barRow :global(svg) {grid-area:1/5/3/6; color:var(--sub)}
  .show :global(svg) {transform:rotate(180deg)}
  .details {display:grid; gap:14px; grid-template-columns:1fr 1fr; padding:4px 12px 14px; font-size:.86rem; line-height:1.45}
  .sources,.food {display:grid; align-content:start; gap:6px; overflow-wrap:anywhere}
  .sources b {margin-left:auto; white-space:nowrap}
  .food {border-left:1px solid var(--edge); padding-left:18px}
  .food strong {color:var(--accent)}
  .food p {font-size:.87rem}
  [role=alert] {position:sticky; top:76px; background:var(--panel); color:var(--orange); z-index:1}
  @media(max-width:720px){
    .barRow {grid-template-columns:1fr auto 16px; gap:6px 8px; padding:11px 2px}
    .bar {grid-area:2/1/3/4; height:11px}
    .pct {grid-area:1/2}
    .barRow :global(svg) {grid-area:1/3}
    .ratio {grid-area:3/1}
    .balance {grid-area:3/2/4/4; font-size:.81rem}
    .details {grid-template-columns:1fr}
    .food {border:0; padding:0}
  }
  @media(max-width:540px){
    .coverage {gap:10px}
    .titleLine {align-items:start; flex-wrap:nowrap}
    .titleLine select {max-width:44%; padding:8px 4px; font-size:.8rem}
    .legend {gap:2px 9px}
    .legend button,.legend span {font-size:.76rem}
  }
</style>
