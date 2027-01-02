<script>
  import { portionText } from "./foodPortions.js";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import IntakeBar from "./IntakeBar.svelte";
  import Modal from "./Modal.svelte";
  import { macroPlan } from "./macros.js";
  import { onMount, tick, untrack } from "svelte";
  import FoodEntry from "./FoodEntry.svelte";
  import NutrientForm from "./NutrientForm.svelte";
  import { supplementTitle } from "./guide.js";
  import { ingredientGroups } from "./ingredientIntake.js";
  import { foodTitle, coverage, intake, dailyDoses, coverageGroups, dailyValues, primary, updateLabel, validFoodLog, nutrients } from "./nutrition.js";

  let { entries, value, persist, close, health, today, initialDate, library, labelsPage, foodJournal, saved=[] } = $props();
  let tab = $state("Coverage");
  let editing = $state("");
  let belowOnly = $state(false);
  let busy = $state(false);
  let error = $state("");
  let root = $state();
  let doses = $state.raw(new Map());
  let previousScroll = 0;
  let labels = $derived(value?.labels ?? []);
  let macros = $derived(macroPlan(health, today));
  let date = $state(untrack(() => initialDate ?? today));
  let dayLog = $state.raw();
  let yesterday = $state.raw([]);
  let foodDraft = $state.raw();
  let reading = $state(!!untrack(() => foodJournal));
  let readError = $state(""), writeError = $state("");
  let foods = $derived(dayLog?.body.items ?? []);
  let chart = $derived(intake(doses, value, macros, foods));
  let ingredients = $derived(ingredientGroups(chart.active));
  let nutrientLabels = $derived(chart.active.filter(label=>Object.keys(label.nutrients).length));
  let groups = $derived(coverageGroups(chart.rows.filter(row =>
    (row.target || row.total) && (!belowOnly || row.left > 0))));
  let selectedNutrient = $derived(foodDraft?.key && chart.rows.find(row=>row.key===foodDraft.key));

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
  async function showSources(key) {
    const dialog = root.closest("dialog");
    previousScroll = dialog.scrollTop;
    chooseFood({key});
    await tick();
    dialog.scrollTop = 0;
    dialog.querySelector('[aria-label="Back to coverage"]')?.focus({preventScroll:true});
  }
  async function returnToCoverage() {
    const key = foodDraft?.key;
    foodDraft = undefined;
    if (!key) return;
    await tick();
    const dialog = root.closest("dialog");
    dialog.scrollTop = previousScroll;
    const row = root.querySelector('[data-nutrient="'+key+'"]');
    (row ?? root.querySelector("button"))?.focus({preventScroll:true});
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
      await returnToCoverage();
    } catch (e) {
      writeError = e.message || "Couldn’t save food. Try again.";
    } finally { busy = false; }
  }
  let products = $derived(entries
    .filter(s=>doses.get(s.name)?.some(d=>!d.skipped && d.taken))
    .map(s=>({...s,label:labels.find(l=>l.name===s.name)})));
  let missing = $derived(products.filter(s=>primary[s.name] && !s.label));
  let other = $derived(products.filter(s=>!primary[s.name] && !s.label));
  const portions=$derived(foods.map((item,index)=>({item,index})).filter(({item})=>!item.planned));
  const needsSetup = $derived(!portions.length && products.length>0 && !products.some(p=>p.label));
  function contributions(item){
    return nutrients.filter(n=>item.nutrients[n.key]>0).map(n=>{
      const total=item.nutrients[n.key]*item.servings;
      const target=macros?.[n.key]??n.dv;
      return {...n,total,target,left:target-total>0,over:total>target};
    });
  }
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

<Modal title={selectedNutrient ? selectedNutrient.name+" sources" : editing?"Supplement Labels":"Nutrient coverage"}
  back={selectedNutrient && !busy ? returnToCoverage : undefined} close={()=>{ if (!busy) close(); }}>
  {#if selectedNutrient}
    {@render foodEditor()}
  {:else}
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
    {#if !editing && !reading && !readError && tab==="Coverage"}
      {#each needsSetup ? [] : missing as s}
        <button class="product" onclick={()=>open("Labels",s.name)}>
          <span><b>{s.displayName ?? s.name}</b><small>{dailyText(s.name)}</small><small>Confirm the product to count this dose.</small></span>
          <span>Add label</span>
        </button>
      {/each}
      {#if chart.unmatched.size}
        <details class="coverageNote">
          <summary>Check daily amounts · {chart.unmatched.size}</summary>
          <p>Check the unit and enter a quantity for each split dose.</p>
          {#each chart.unmatched as name}
            <button class="product" onclick={()=>open("Labels",name)}>
              <span><b>{supplementTitle(name)}</b><small>{dailyText(name)}</small>
                <small>Unmatched doses excluded.</small>
              </span><span>Check label</span>
            </button>
          {/each}
        </details>
      {/if}
    {/if}
    {#if reading}
      <small role="status">Loading daily entries…</small>
    {:else if readError}
      <button class="coverageNote" onclick={()=>loadFood(date)}>{readError} · Retry</button>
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
              <small>{[item.meal,portionText(item),item.origin].filter(Boolean).join(" · ")}</small>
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
        <p>No eaten food for this date.</p>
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
      <div class="titleLine">
        <h3>Daily intake</h3>
        <button class="filter" aria-pressed={belowOnly} onclick={()=>belowOnly=!belowOnly}>Below target</button>
      </div>
      <small>Only eaten food and checked supplements count. Targets use {macros ? "your Macro Plan or " : ""}<a href={dailyValues} target="_blank" rel="noreferrer">FDA Daily Values</a>. A dash means no reported amount.</small>
      {#if !products.length && !portions.length}
        <small class="coverageNote">Nothing recorded yet. Log food or check off a supplement on Home. Select a nutrient to explore food sources.</small>
      {:else if needsSetup}
        <h3>Confirm your supplements</h3>
        {#each products as s (s.name)}
          <button class="product" onclick={()=>open("Labels",s.name)}>
            <span><b>{s.displayName??s.name}</b><small>{dailyText(s.name)}</small></span>
            <span>Add label</span>
          </button>
        {/each}
      {/if}
      {#each groups as group}
        {#if group.items.length}
          <section class="graph" aria-label={group.title}>
            <h4>{group.title}</h4>
            {#each group.items as row (row.key)}
              <button class="barRow" data-nutrient={row.key} onclick={()=>showSources(row.key)}>
                <span class="nutrient">
                  <b>{row.name}</b>
                  <span class="ratio">{row.total ? number(row.total) : "—"}{row.target ? " / "+amount(row.target,row.unit) : " "+row.unit}</span>
                </span>
                <span class="balance">
                  {#if row.target}
                    <b>{row.total ? percent(row) : "—"}</b>
                    <span>{!row.total ? "No data" : row.over ? amount(row.over,row.unit)+" above" : row.left ? amount(row.left,row.unit)+" left" : "Target met"}</span>
                  {:else}
                    <span>No target</span>
                  {/if}
                </span>
                <IntakeBar {row}/>
                <ChevronRight size={16} aria-hidden="true"/>
              </button>
            {/each}
          </section>
        {/if}
      {/each}
      {#if !groups.some(group=>group.items.length)}<p>All tracked targets are covered.</p>{/if}
      {#if !belowOnly && ingredients.length}
        <div class="intakeIntro">
          <h3>Supplement ingredients</h3>
          <small>Amounts from checked doses. Only vitamins and minerals listed on the label count toward the nutrient bars above.</small>
        </div>
        {#each ingredients as group (group.title)}
          <section class="graph" aria-label={group.title}>
            <h4>{group.title}</h4>
            {#each group.items as item (item.key)}
              {#if item.sources.length === 1}
                <button class="activeProduct" onclick={()=>open("Labels",item.sources[0].label.name)}>
                  <span>{item.name}</span>
                  <b>{amount(item.total,item.unit)}</b>
                  <ChevronRight size={14} aria-hidden="true"/>
                </button>
              {:else}
                <details class="ingredientSources">
                  <summary class="activeProduct">
                    <span>{item.name}<small>{item.sources.length} contributions</small></span>
                    <b>{amount(item.total,item.unit)}</b>
                    <ChevronRight size={14} aria-hidden="true"/>
                  </summary>
                  {#each item.sources as source}
                    <button class="product" onclick={()=>open("Labels",source.label.name)}>
                      <span>{source.label.product || supplementTitle(source.label.name)}</span>
                      <span>{amount(source.amount,source.unit)}</span>
                    </button>
                  {/each}
                </details>
              {/if}
            {/each}
          </section>
        {/each}
      {/if}
      {#if nutrientLabels.length}
        <details class="coverageNote">
          <summary>Counted supplement labels · {nutrientLabels.length}</summary>
          {#each nutrientLabels as label}
            <button class="product" onclick={()=>open("Labels",label.name)}>{supplementTitle(label.name)}</button>
          {/each}
        </details>
      {/if}
      {#if !needsSetup && other.length}
        <button class="other" onclick={()=>open("Labels")}>No tracked amounts · {other.map(s=>s.displayName ?? s.name).join(", ")}</button>
      {/if}
      <small>Missing amounts can understate intake. Bars fill at 100% and keep the food and supplement proportions above target. Daily Values are general label references. Safe upper limits vary.</small>
      {#if labelsPage}<button class="green" onclick={labelsPage}>Supplement Labels</button>{/if}
    {/if}
  </div>
  {/if}
</Modal>

{#snippet foodEditor()}
  <FoodEntry {date} {today} {saved} active={coverage(doses,value,macros,foods).active} source={selectedNutrient} fromPlan={!!macros?.[selectedNutrient?.key]} existing={foodDraft.existing} editing={foodDraft.index != null}
    error={writeError || readError} writable={!!foodJournal && !reading && !readError} {busy} save={saveFood} close={returnToCoverage}/>
{/snippet}
{#if foodDraft && !selectedNutrient}
  {@render foodEditor()}
{/if}

<style>
  :global(.sparkModal:has(.coverage,.breakdown)) {width:min(840px,96vw)}
  :global(.sparkModal:has(.coverage,.breakdown) .modalTop) {flex-wrap:nowrap}
  .coverage {display:flex; flex-direction:column; gap:14px; min-width:0; font-variant-numeric:tabular-nums}
  .coverage .seg {width:100%;display:flex}
  .foodDay {display:flex;gap:6px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .foodDay input {width:auto;max-width:100%;font-size:.89rem}
  .foodDay button {padding:7px 10px;font-size:.85rem}
  @media(max-width:375px){.coverage .seg button {padding-inline:1px;min-width:0}.coverage .seg button:nth-child(2){flex:1.4}}
  .seg button {flex:1; padding-inline:4px}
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
  .titleLine,.product {display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px}
  h3 {margin-bottom:4px}
  .product {text-align:left; flex-wrap:nowrap; padding:14px; background:var(--bg); border:1px solid var(--edge); overflow-wrap:anywhere}
  .product:hover,.barRow:hover,.activeProduct:hover {background:var(--hover)}
  .product > span:last-child {color:var(--accent); flex:none}
  .product small {margin-top:4px}
  a {color:inherit; text-underline-offset:3px}
  .coverageNote,.other {color:var(--sub); min-height:34px; padding:7px; font-size:.84rem; text-align:left; background:var(--bg)}
  .coverageNote {color:var(--accent);border-radius:10px}
  small.coverageNote {color:var(--sub);padding:12px}
  .filter {border-radius:20px;padding:6px 12px;font-size:.81rem;color:var(--sub);border:1px solid var(--edge);min-height:32px}
  .filter[aria-pressed=true] {background:var(--accent);color:#14200a}
  summary {cursor:pointer;padding:5px}
  details .product {width:100%;margin-top:6px}
  h4 {margin:0;padding:10px 8px;font-size:.9rem;color:var(--accent);background:var(--bg);border-radius:8px}
  .intakeIntro {margin-top:8px}
  .activeProduct,.barRow {width:100%;display:grid;align-items:center;gap:14px;padding:14px 8px;border:0;border-bottom:1px solid var(--edge);border-radius:0;text-align:left;white-space:normal;overflow-wrap:anywhere}
  .activeProduct {grid-template-columns:minmax(0,1fr) auto 14px;font-size:.94rem;color:inherit;gap:8px}
  .activeProduct b {white-space:nowrap;font-weight:600}
  .activeProduct :global(svg) {color:var(--sub);width:14px;height:14px}
  .ingredientSources summary::-webkit-details-marker {display:none}
  .ingredientSources[open] summary :global(svg) {transform:rotate(90deg)}
  .barRow {grid-template-columns:minmax(0,1.15fr) minmax(0,2.2fr) minmax(0,.9fr) 16px;grid-template-areas:"name bar status arrow"}
  .barRow .nutrient {grid-area:name}
  .barRow :global(.intake) {grid-area:bar}
  .barRow :global(svg) {grid-area:arrow;color:var(--sub);width:14px;height:14px}
  :global([data-theme=light]) .coverage :is(.barRow,.product,.activeProduct,.foodDay button) {color:#192019}
  :global([data-theme=light]) .filter[aria-pressed=true] {color:white}
  .nutrient,.balance {display:grid;gap:4px}
  .balance {grid-area:status;text-align:right}
  .nutrient b,.balance b {font-weight:600}
  .ratio,.balance span {color:var(--sub);font-size:.82rem;line-height:1.3;font-weight:450}
  @media(max-width:720px){
    .barRow {grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) 14px;grid-template-areas:"name status arrow" "bar bar bar";gap:10px 6px;padding:13px 3px}
    .barRow b {font-size:.96rem}
    .ratio,.balance span {font-size:.78rem}
  }
</style>
