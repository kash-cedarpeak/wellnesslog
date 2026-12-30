<script>
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ChartBar from "@lucide/svelte/icons/chart-bar";
  import Modal from "./Modal.svelte";
  import { macroPlan } from "./macros.js";
  import { onMount, untrack } from "svelte";
  import FoodEntry from "./FoodEntry.svelte";
  import NutrientForm from "./NutrientForm.svelte";
  import { supplementTitle } from "./guide.js";
  import { foodTitle, coverage, dailyDoses, dailyIngredients, dailyValueGroups, dailyValues, primary, updateLabel, validFoodLog, nutrients } from "./nutrition.js";

  let { entries, value, persist, close, health, today, initialDate, library, labelsPage, foodJournal, saved=[], initialTaken=false } = $props();
  let tab = $state("Coverage");
  let editing = $state("");
  let filter = $state("Highlights");
  let busy = $state(false);
  let error = $state("");
  let root;
  let doses = $state.raw(new Map());
  let takenOnly = $state(untrack(()=>initialTaken));
  let plan = $derived(entries.filter(s => s.inPlan || doses.has(s.name)));
  let labels = $derived(value?.labels ?? []);
  let macros = $derived(macroPlan(health, today));
  let date = $state(untrack(() => initialDate ?? today));
  let dayLog = $state.raw();
  let yesterday = $state.raw([]);
  let foodDraft = $state.raw();
  let reading = $state(!!untrack(() => foodJournal));
  let readError = $state(""), writeError = $state("");
  let foods = $derived(dayLog?.body.items ?? []);
  let includedFoods = $derived(takenOnly ? foods.filter(f=>!f.planned) : foods);
  let chart = $derived(coverage(plan, value, macros, includedFoods, doses, takenOnly));
  let actives = $derived(chart.active.filter(label=>label.ingredients?.length));
  let showAllIngredients = $state(false);
  let selectedNutrient = $derived(foodDraft?.key && chart.rows.find(row=>row.key===foodDraft.key));
  const foodColor = "#50cbbb";

  onMount(()=>{if(foodJournal) loadFood(date)});
  async function loadFood(day) {
    if (!day || day > "9999-12-31" || day < "1000-01-02" || busy) return;
    reading = true;
    date = day;
    readError = "";
    dayLog = undefined;
    doses = new Map();
    yesterday = [];
    const previous = new Date(day + "T00:00:00Z");
    previous.setUTCDate(previous.getUTCDate() - 1);
    const from = previous.toISOString().slice(0,10);
    try {
      const [rows, windows] = await Promise.all([
        foodJournal.read(from,day), foodJournal.supplements?.(day) ?? [],
      ]);
      doses = dailyDoses(windows, day);
      dayLog = rows.find(r=>r.id===day);
      yesterday = rows.find(r=>r.id===from)?.body.items ?? [];
    } catch (e) {
      readError = e.message || "Couldn’t load daily entries.";
    } finally {
      reading = false;
    }
  }
  function chooseFood(options={}) {
    writeError = "";
    foodDraft = options;
  }
  async function saveFood(item) {
    if (busy || reading || readError || !foodJournal) return;
    const items = [...foods];
    if (foodDraft.index != null) {
      if (item) items[foodDraft.index] = item;
      else items.splice(foodDraft.index,1);
    } else items.push(...(Array.isArray(item) ? item : [item]));
    const body = {id:date, date, items};
    if (!validFoodLog(body)) {
      writeError = "Check the portion and nutrient amounts. A day holds up to 100 foods.";
      return;
    }
    busy = true;
    writeError = "";
    try {
      const version = await foodJournal.write(body,dayLog?.version ?? 0);
      dayLog = {body, version};
      foodDraft = undefined;
    } catch (e) {
      writeError = e.message || "Couldn’t save food. Try again.";
    } finally { busy = false; }
  }
  let products = $derived(plan.map(s => ({ ...s, label: labels.find(l => l.name===s.name) })));
  let needsSetup = $derived(!takenOnly && !foods.length && !products.some(p=>p.label));
  const relevant = name => doses.get(name)?.some(d => !d.skipped && (!takenOnly || d.taken)) ?? !takenOnly;
  let missing = $derived(products.filter(s => primary[s.name] && !s.label && relevant(s.name)));
  let other = $derived(products.filter(s => !primary[s.name] && !s.label));
  const portions=$derived(foods.map((item,index)=>({item,index})).filter(({item})=>!takenOnly || !item.planned));
  function contributions(item){
    return nutrients.filter(n=>item.nutrients[n.key]>0).map(n=>{
      const total=item.nutrients[n.key]*item.servings;
      const target=macros?.[n.key]??n.dv;
      return {...n,total,target,left:target-total>0,over:total>target};
    });
  }
  let visible = $derived(chart.rows.filter((row, i) => {
    if (filter === "All nutrients") return true;
    if (filter === "Below target") return row.left > 0;
    return i < 10 || row.parts.length && row.parts.some(p => primary[p.name] === row.key);
  }));
  const colors = ["var(--accent)", "var(--purple)", "#f7a966", "#7bb6fa", "#f58eae"];
  const color = i => colors[i % colors.length];
  const format = new Intl.NumberFormat("en-US", {maximumFractionDigits: 2});
  const number = n => n > 0 && n < 0.01 ? "<0.01" : format.format(n);
  const amount = (n, unit) => number(n) + " " + unit;
  const dailyText = name => doses.get(name)?.map(d =>
    [d.window, d.amount, d.skipped ? "Skipped" : d.taken ? "Taken" : "Planned"].filter(Boolean).join(" · ")
  ).join(" / ");
  function percent(row) {
    const pct = row.total * 100 / row.target;
    if (pct > 0 && pct < 1) return "<1%";
    if (row.left && pct > 99) return ">99%";
    if (row.over && pct < 101) return ">100%";
    return Math.round(pct).toLocaleString("en-US") + "%";
  }

  function open(next, name = "") {
    if (next==="Labels" && !name) {
      if(labelsPage) labelsPage();
      else library?.();
      return;
    }
    tab = next==="Labels" ? "Coverage" : next;
    editing = name;
    error = "";
    root.closest("dialog")?.scrollTo?.(0, 0);
  }
  async function save(data) {
    if (busy) return;
    busy = true;
    error = "";
    try {
      await persist(updateLabel(labels,editing,data));
      open("Coverage");
    } catch (e) {
      error = e.message || "Couldn’t save these changes. Try again.";
    } finally {
      busy = false;
    }
  }
</script>

<Modal title={editing?"Supplement Labels":"Nutrient coverage"} close={()=>{ if (!busy) close(); }}>
  <div class="coverage" bind:this={root}>
    {#if !editing}
      <div class="seg" role="group" aria-label="Nutrient view">
        {#each ["Coverage", "Coverage by Food"] as t}
          <button aria-pressed={t===tab} disabled={busy} onclick={()=>open(t)}>{t}</button>
        {/each}
      </div>
    {/if}
    {#if error}<p role="alert">{error}</p>{/if}
    {#if !editing && foodJournal}
      <div class="foodDay">
        <input type="date" aria-label="Food date" min="1000-01-02" max="9999-12-31" value={date}
          disabled={reading || busy} onchange={e=>{
            if (e.currentTarget.value && e.currentTarget.validity.valid) loadFood(e.currentTarget.value);
            else e.currentTarget.value=date;
          }}/>
        {#if date !== today}<button disabled={reading || busy} onclick={()=>loadFood(today)}>Today</button>{/if}
        <button class="outline" disabled={busy || reading || !!readError} onclick={()=>chooseFood()}>+ Add food</button>
      </div>
    {/if}
    {#if !editing && !reading && !readError && (foodJournal?.supplements || (foodJournal && tab==="Coverage by Food"))}
      <div class="seg" role="group" aria-label="Amounts to include">
        <button aria-pressed={!takenOnly} onclick={()=>takenOnly=false}>{tab==="Coverage"?"Daily plan":"Full plan"}</button>
        <button aria-pressed={takenOnly} onclick={()=>takenOnly=true}>{tab==="Coverage"?"Taken only":"Eaten only"}</button>
      </div>
      {#if tab==="Coverage"}
      <small>{takenOnly ? "Checked doses and eaten food for this date." : "Includes planned food. Daily list amounts replace matching plan amounts. Skipped doses are excluded."} Blank amounts use the saved daily quantity once.</small>
      {#each missing.filter(s=>doses.has(s.name) && !(tab==="Coverage" && needsSetup)) as s}
        <button class="product" onclick={()=>open("Labels",s.name)}>
          <span><b>{s.displayName ?? s.name}</b><small>{dailyText(s.name)}</small><small>Confirm the product to count this dose.</small></span>
          <span>Add label</span>
        </button>
      {/each}
      {#if chart.unmatched.size}
        <details class="notice">
          <summary>Check daily amounts · {chart.unmatched.size}</summary>
          <p>Check the unit and enter a quantity for each split dose.</p>
          {#each chart.unmatched as [name, useDefault]}
            <button class="product" onclick={()=>open("Labels",name)}>
              <span><b>{supplementTitle(name)}</b><small>{dailyText(name)}</small>
                <small>{useDefault ? "Using your saved daily amount." : "Unmatched doses excluded."}</small>
              </span><span>Check label</span>
            </button>
          {/each}
        </details>
      {/if}
      {/if}
    {/if}
    {#if reading}
      <small role="status">Loading daily entries…</small>
    {:else if readError}
      <button class="notice" onclick={()=>loadFood(date)}>{readError} · Retry</button>
    {:else if editing}
      <NutrientForm name={editing} saved={labels.find(l=>l.name===editing)} {save} {busy}
        doses={doses.get(editing)}
        cancel={()=>open("Coverage")}/>
    {:else if tab === "Coverage by Food"}
      <small>Each portion is measured against your macro goals or the FDA Daily Value. Only reported nutrients are shown.</small>
      {#each portions as {item,index}}
        <section class="portionCard" aria-label={foodTitle(item)}>
          <button class="product" onclick={()=>chooseFood({existing:item,index})}>
            <span><b>{foodTitle(item)}</b>
              <small>{[item.meal,item.planned?"Planned":"Eaten",number(item.servings)+" × "+item.portion,item.origin].filter(Boolean).join(" · ")}</small>
            </span>
            <span>Edit</span>
          </button>
          {#each contributions(item) as row (row.key)}
            <div class="foodRow">
              <span>{row.name}</span>
              <b>{amount(row.total,row.unit)}</b>
              {#if row.target}
                <span class="foodMeter" aria-hidden="true"><i style:width={Math.min(100,100*row.total/row.target)+"%"}></i></span>
                <span class="share">{percent(row)} {macros?.[row.key]?"of goal":"DV"}</span>
              {:else}
                <span class="share">No goal</span>
              {/if}
            </div>
          {/each}
        </section>
      {:else}
        <p>{takenOnly?"No eaten food for this date.":"No food logged for this date."}</p>
      {/each}
      {#if yesterday.length}
        <h3>Repeat from yesterday</h3>
        {#each yesterday as item}
          <button class="product" onclick={()=>chooseFood({existing:item})}>
            <span>{foodTitle(item)}<small>{number(item.servings)} × {item.portion}{item.origin?.startsWith("Photo estimate")?" · Photo estimate":""}</small></span><span>Repeat</span>
          </button>
        {/each}
      {/if}
    {:else}
      {#if !plan.length && !includedFoods.length}
        <div class="empty">
          <ChartBar/>
          <h3>Start tracking coverage</h3>
          <p>Log food or choose supplements in the library to see how they contribute.</p>
          <button class="green" onclick={library ?? close}>Back to library</button>
        </div>
      {:else if needsSetup}
        <h3>Confirm your supplements</h3>
        {#each products.filter(s=>relevant(s.name)) as s (s.name)}
          <button class="product" onclick={()=>open("Labels",s.name)}>
            <span><b>{s.displayName??s.name}</b><small>{dailyText(s.name)??"In plan"}</small></span>
            <span>Add label</span>
          </button>
        {/each}
      {:else}
      <div class="titleLine">
        <div>
          <h3>Daily coverage</h3>
          <small>{chart.active.length} {chart.active.length === 1 ? "label" : "labels"} counted · {includedFoods.length} logged {includedFoods.length===1 ? "food" : "foods"}</small>
        </div>
        <select aria-label="Show nutrients" bind:value={filter}>
          <option>Highlights</option><option>All nutrients</option><option>Below target</option>
        </select>
      </div>
      {@const missingPlan = missing.filter(s=>!doses.has(s.name))}
      {#if missingPlan.length}
        <button class="notice" onclick={()=>open("Labels")}>{missingPlan.length} {missingPlan.length === 1 ? "product needs a label" : "products need labels"} · Review</button>
      {/if}
      {#if actives.length}
        <section class="actives" aria-label="Other active ingredients">
          <h3>Other active ingredients</h3>
          <small>Planned per day · No Daily Value assigned</small>
          {#each showAllIngredients ? actives : actives.slice(0,3) as label (label.name)}
            <button class="product" onclick={()=>open("Labels",label.name)}>
              <span>
                <small>{label.product || supplementTitle(label.name)}</small>
                {#each dailyIngredients(label) as item}
                  <span class="ingredient"><span>{item.name}</span><b>{amount(item.amount,item.unit)}</b></span>
                {/each}
              </span>
              <ChevronRight size={16} aria-hidden="true"/>
            </button>
          {/each}
          {#if actives.length>3}
            <button aria-expanded={showAllIngredients} onclick={()=>showAllIngredients=!showAllIngredients}>
              {showAllIngredients ? "Show fewer products" : "Show all " + actives.length + " products"}
            </button>
          {/if}
        </section>
      {/if}
      <div class="legend">
        {#each chart.active as l, i}
          {#if Object.keys(l.nutrients).length}
            <button onclick={()=>open("Labels",l.name)}><i style:background={color(i)}></i>{supplementTitle(l.name)}</button>
          {/if}
        {/each}
        {#if includedFoods.length}<button onclick={()=>open("Coverage by Food")}><i style:background={foodColor}></i>Logged food</button>{/if}
        <span><i class="stripe"></i>Left to target</span>
      </div>
      <small>Bars use your macro goals where set and FDA Daily Values otherwise. Tap a nutrient for its sources.</small>
      <div class="graph" role="group" aria-label="Supplement plan and food by nutrient">
        {#each visible as row (row.key)}
          <div class="line">
            <button class="barRow" aria-haspopup="dialog" onclick={()=>chooseFood({key:row.key})}>
              <span class="name">{row.name}</span>
              <span class="pct">{percent(row)}</span>
              <span class="bar stripe" aria-hidden="true">
                {#each row.parts as p}
                  <i style:background={color(p.index)} style:width={100*p.amount/Math.max(row.target,row.total)+"%"}></i>
                {/each}
                {#if row.foodTotal}<i style:background={foodColor} style:width={100*row.foodTotal/Math.max(row.target,row.total)+"%"}></i>{/if}
              </span>
              <span class="ratio">{number(row.total)} / {amount(row.target,row.unit)}</span>
              <span class="balance">{row.over ? amount(row.over,row.unit)+" above" : row.left ? amount(row.left,row.unit)+" left" : "Target met"}</span>
              <ChevronRight size={16} aria-hidden="true"/>
            </button>
          </div>
        {:else}
          <p>The reported amounts cover all tracked targets.</p>
        {/each}
      </div>
      <small>Totals use your current labels and food logged for the selected date. Missing values can understate intake. Bars fill at 100%.</small>
      {@const untracked = other.filter(s=>relevant(s.name))}
      {#if untracked.length}
        <button class="other" onclick={()=>open("Labels")}>No tracked amounts · {untracked.map(s=>s.displayName ?? s.name).join(", ")}</button>
      {/if}
      {/if}
      {#if labelsPage}<button class="green" onclick={labelsPage}>Supplement Labels</button>{/if}
      <div class="referenceIntro">
        <h3>{chart.rows.filter(row => row.dv != null).length} FDA Daily Values</h3>
        <small><a href={dailyValues} target="_blank" rel="noreferrer">FDA Daily Values</a> are general label references.
          Tap any row to see foods ranked by amount per serving. Supplements use confirmed labels. A dash means no amount is listed.</small>
        {#if macros}
          <small>Your Macro plan sets protein, carbs and fat goals for {number(macros.calories)} kcal/day.</small>
        {/if}
      </div>
      {#each dailyValueGroups(chart.rows) as group (group.title)}
        <table aria-label={group.title} class={{withFood:includedFoods.length>0}}>
          <thead>
            <tr><th scope="col">{group.title}</th><th scope="col">FDA DV</th><th scope="col">{takenOnly ? "Taken" : "Plan"}</th>{#if includedFoods.length}<th scope="col">Food</th>{/if}</tr>
          </thead>
          <tbody>
            {#each group.items as row (row.key)}
              <tr>
                <th scope="row">
                  <button class="sourceLink" aria-label={row.name+" food sources"} aria-haspopup="dialog" onclick={()=>chooseFood({key:row.key})}>{row.name}</button>
                  {#if macros?.[row.key]}<small>Goal · {amount(row.target,row.unit)}</small>{/if}
                </th>
                <td>{amount(row.dv, row.unit)}</td>
                <td>{row.parts.length ? amount(row.supplementTotal, row.unit) : "—"}</td>
                {#if includedFoods.length}<td>{row.meals.length ? amount(row.foodTotal, row.unit) : "—"}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
      {/each}
      <small>Vitamin E is measured as alpha-tocopherol. RAE means retinol activity equivalents, NE means niacin equivalents and DFE means dietary folate equivalents.</small>
    {/if}
  </div>
</Modal>

{#if foodDraft}
  <FoodEntry {date} {today} {saved} active={coverage(plan,value,macros,foods,doses).active} source={selectedNutrient} fromPlan={!!macros?.[selectedNutrient?.key]} existing={foodDraft.existing} editing={foodDraft.index != null}
    error={writeError || readError} writable={!!foodJournal && !reading && !readError} {busy} save={saveFood} close={()=>foodDraft=undefined}/>
{/if}

<style>
  .actives {display:grid; gap:6px}
  .actives .product>span {flex:1; min-width:0; overflow-wrap:anywhere}
  .ingredient {display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-top:4px}
  .ingredient b {color:var(--accent); white-space:nowrap}
  :global(.sparkModal:has(.coverage)) {width:min(840px,96vw)}
  :global(.sparkModal:has(.coverage) .modalTop) {flex-wrap:nowrap}
  .coverage {display:flex; flex-direction:column; gap:14px; min-width:0; font-variant-numeric:tabular-nums}
  .coverage .seg {width:100%;display:flex}
  .foodDay {display:flex;gap:6px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .foodDay input {width:auto;max-width:100%;font-size:.89rem}
  .foodDay button {padding:7px 10px;font-size:.85rem}
  /* Keep the row as the hit area even on press. A transformed button would contain the overlay. */
  tbody tr {position:relative}
  tbody tr:hover,tbody tr:focus-within {background:var(--hover)}
  .sourceLink::after {content:""; position:absolute; inset:0}
  tbody tr .sourceLink {position:static;transform:none;min-height:36px;padding:0;text-align:left;text-decoration:underline;text-decoration-color:var(--sub);text-underline-offset:3px;font-size:inherit;overflow-wrap:anywhere}
  .sourceLink:hover {color:var(--accent)}
  .coverage .withFood th:first-child {width:34%}
  @media(max-width:490px){.coverage .withFood :is(th,td){font-size:.76rem;padding-inline:2px}.coverage .withFood .sourceLink {max-width:100%}}
  @media(max-width:375px){.coverage .seg button {padding-inline:1px;min-width:0}.coverage .seg button:nth-child(2){flex:1.4}}
  .seg button {flex:1; padding-inline:4px}
  .coverage .seg button:nth-child(2){flex:1.5}
  .referenceIntro{margin-top:6px;padding-top:16px;border-top:1px solid var(--edge)}
  .portionCard{background:var(--bg);border:1px solid var(--edge);border-radius:14px;padding:0 15px 12px;min-width:0}
  .portionCard .product{border:0;width:100%;padding-inline:0;border-bottom:1px solid var(--edge);border-radius:0;margin-bottom:5px}
  .foodRow{display:grid;grid-template-columns:minmax(0,1.2fr) auto minmax(56px,1fr) 95px;gap:10px;align-items:center;padding:6px 0;font-size:.88rem;overflow-wrap:anywhere}
  .foodMeter{background:var(--edge);border-radius:8px;height:6px;overflow:hidden}
  .foodMeter i{display:block;height:100%;background:#50cbbb}
  .share{grid-column:-2;text-align:right;color:var(--sub)}
  @media(max-width:540px){
    .foodRow{grid-template-columns:minmax(0,1fr) auto auto;gap:6px 8px}
    .foodMeter{grid-column:1/-1;grid-row:2;height:4px}
    .share{grid-row:1;font-size:.8rem}
  }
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
  .product:hover,.barRow:hover {background:var(--hover)}
  .product > span:last-child {color:var(--accent); flex:none}
  .product small {margin-top:4px}
  a {color:inherit; text-underline-offset:3px}
  .notice,.other {color:var(--sub); min-height:34px; padding:7px; font-size:.84rem; text-align:left; background:var(--bg)}
  .notice {color:var(--accent)}
  .empty {display:grid; justify-items:center; gap:12px; text-align:center; padding:26px 12px; max-width:470px; margin:auto}
  .empty :global(svg) {color:var(--accent); width:32px; height:32px}
  .legend,.legend span,.legend button {display:flex; align-items:center; gap:7px}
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
  .bar {grid-area:1/2/3/3; height:14px; display:flex; gap:0; border-radius:5px; overflow:hidden}
  .bar i {height:100%; border-radius:0}
  .pct {grid-area:1/3/3/4; text-align:right}
  .balance {grid-area:1/4/3/5; text-align:right; color:var(--sub); font-size:.86rem}
  .barRow :global(svg) {grid-area:1/5/3/6; color:var(--sub)}
  [role=alert] {position:sticky; top:76px; background:var(--panel); color:var(--orange); z-index:1}
  @media(max-width:720px){
    .barRow {grid-template-columns:1fr auto 16px; gap:6px 8px; padding:11px 2px}
    .bar {grid-area:2/1/3/4; height:11px}
    .pct {grid-area:1/2}
    .barRow :global(svg) {grid-area:1/3}
    .ratio {grid-area:3/1}
    .balance {grid-area:3/2/4/4; font-size:.81rem}
  }
  @media(max-width:540px){
    .coverage {gap:10px}
    .titleLine {align-items:start; flex-wrap:nowrap}
    .titleLine select {max-width:44%; padding:8px 4px; font-size:.8rem}
    .legend {gap:2px 9px}
    .legend button,.legend span {font-size:.76rem}
  }
</style>
