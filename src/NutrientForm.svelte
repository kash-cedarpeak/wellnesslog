<script>
  import { untrack, tick } from "svelte";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import { brandSuggestions } from "./brands.js";
  import { supplementTitle } from "./guide.js";
  import { dailyIngredients, doseUnits, parseDose, ingredientUnits, labelUnit, unitText as plural, nutrients, primary, validNutrition } from "./nutrition.js";

  let { name, saved, save, cancel, busy, doses = [] } = $props();
  const options = untrack(()=>brandSuggestions[name] ?? []);
  const existing = untrack(()=>saved);
  const format = new Intl.NumberFormat("en-US",{maximumFractionDigits:3});
  const number = value=>value>0 && value<0.001 ? "<0.001" : format.format(value);
  const unitOptions = ["capsule","tablet","softgel","caplet","scoop","packet","gummy","drop","rounded teaspoon","serving","unit"];
  const ordered = untrack(()=>nutrients.toSorted((a,b)=>
    Number(b.key===primary[name])-Number(a.key===primary[name])));
  let choosing = $state(!existing && !!options.length);
  let selected = $state.raw();
  let product = $state(existing?.product ?? "");
  let units = $state(existing?.units ?? 1);
  let unit = $state(labelUnit(existing));
  let daily = $state(existing?.daily);
  let amounts = $state({ ...existing?.nutrients });
  let ingredients = $state((existing?.ingredients ?? []).map(i=>({...i})));
  let fields = $state(Object.keys(existing?.nutrients ?? {}));
  let details = $state(!existing && !options.length);
  let expanded = $state(false);
  let root;
  let draft = $derived({
    name, product: product.trim(), unit, units, daily,
    nutrients:Object.fromEntries(Object.entries(amounts).filter(([,v])=>v>0)),
    ingredients:ingredients.map(i=>({...i,name:i.name.trim()})),
  });
  let ready = $derived(validNutrition({labels:[draft]}));
  let serving = $derived(ordered.filter(n=>amounts[n.key]>0).map(n=>({
    name:n.name, amount:amounts[n.key], unit:n.unit, dv:n.dv,
  })));
  let listed = $derived([...serving,...ingredients.filter(i=>i.name && i.amount>0)]);
  let preview = $derived(ready ? [
    ...serving.map(i=>({...i,amount:i.amount*daily/units})), ...dailyIngredients(draft)
  ] : []);
  async function top() {
    await tick();
    root?.closest("dialog")?.scrollTo?.(0,0);
  }
  function choose(item) {
    selected = item;
    const label = item?.label;
    product = item ? item.brand + " · " + item.product : "";
    units = label?.units ?? (item ? undefined : 1);
    const listedDoses = doses.filter(d => !d.skipped);
    unit = label?.unit ?? parseDose(listedDoses[0]?.amount)?.unit ?? "unit";
    const counts = listedDoses.map(d => doseUnits(d.amount, {unit, units}));
    daily = counts.length && counts.every(n=>n>0) ? counts.reduce((a,b)=>a+b,0) : undefined;
    amounts = {...label?.nutrients};
    ingredients = (label?.ingredients ?? []).map(i=>({...i}));
    fields = Object.keys(amounts);
    if (!label && primary[name]) fields.push(primary[name]);
    details = !label;
    expanded = false;
    choosing = false;
    top();
  }
  function change(amount) {
    const next = Number(((daily || 0)+amount).toFixed(4));
    daily = next>0 ? next : undefined;
  }
  function submit(event) {
    event.preventDefault();
    if (ready && !choosing && !busy) save($state.snapshot(draft));
  }
</script>

<form bind:this={root} onsubmit={submit}>
  <h3>{supplementTitle(name)}</h3>
  {#if choosing}
    <small>Choose your product</small>
    <div class="choices">
      {#each options as item (item.asin)}
        <button type="button" class="choice" onclick={()=>choose(item)}>
          <span>
            <b>{item.brand}</b>
            <small>{item.product}</small>
            <span class="strength">{item.strength ?? "Enter from your bottle"}</span>
          </span>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>
      {/each}
      <button type="button" class="choice" onclick={()=>choose(null)}>
        Other / custom label <ChevronRight size={18} aria-hidden="true"/>
      </button>
    </div>
  {:else}
    <section class="labelCard">
      <div class="line">
        <b>{product || "Custom label"}</b>
        {#if options.length}
          <button type="button" class="link" disabled={busy} onclick={()=>{choosing=true; top()}}>Change</button>
        {/if}
      </div>
      {#if selected?.manual}
        <small>{selected.manual}</small>
      {:else if units && listed.length}
        <small>Per serving · {number(units)} {plural(unit, units)}</small>
        {#each listed.slice(0, expanded ? listed.length : 3) as item}
          <div class="line"><span>{item.name}</span><strong>{number(item.amount)} {item.unit}</strong></div>
        {/each}
        {#if listed.length>3}
          <button class="link" type="button" onclick={()=>expanded=!expanded}>
            {expanded ? "Show less" : "View all " + listed.length + " amounts"}
          </button>
        {/if}
      {/if}
      {#if selected?.source}
        {#if selected.note}<small>{selected.note}</small>{/if}
        <small>Check your bottle against the <a href={selected.source} target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">manufacturer’s label</a>.</small>
      {/if}
    </section>
    <div class="daily">
      <label for="plannedQty">How many {plural(unit,2)} do you take daily?</label>
      {#if doses.length}
        <small>Daily list · {doses.map(d=>[d.window,d.amount,d.skipped ? "Skipped" : ""].filter(Boolean).join(" ")).join(" / ")}. Matching list amounts take priority for this date.</small>
      {/if}
      <div class="stepper">
        <button type="button" class="outline" aria-label="Decrease daily amount" disabled={busy || !daily} onclick={()=>change(-1)}>−</button>
        <input id="plannedQty" required type="number" inputmode="decimal" min="0.0001" max="1000000" step="any"
          placeholder="Amount" bind:value={daily}/>
        <button type="button" class="outline" aria-label="Increase daily amount" disabled={busy || daily>=1000000} onclick={()=>change(1)}>+</button>
      </div>
    </div>
    {#if ready}
      <section class="contribution" aria-live="polite">
        <b>Your daily contribution</b>
        {#each preview.slice(0,expanded ? preview.length : 3) as item}
          <div>
            <div class="line">
              <span>{item.name}</span>
              <strong>{number(item.amount)} {item.unit}
                {#if item.dv}
                  <span class="dv">· {item.amount*100/item.dv<1 ? "<1" : Math.round(item.amount*100/item.dv)}% DV</span>
                {/if}
              </strong>
            </div>
            {#if item.dv}
              <div class="track"><i style:width={Math.min(100,item.amount*100/item.dv)+"%"}></i></div>
            {/if}
          </div>
        {/each}
      </section>
    {/if}
    <details bind:open={details}>
      <summary>Edit label details</summary>
      <div class="edit">
        <label>Product name (optional)<input maxlength="120" bind:value={product}/></label>
        <div class="pair">
          <label>Serving size<input type="number" min="0.0001" max="1000000" step="any" inputmode="decimal" required bind:value={units}/></label>
          <label>Unit<select bind:value={unit}>
            {#each unitOptions.includes(unit) ? unitOptions : [...unitOptions,unit] as u}
              <option value={u}>{u}</option>
            {/each}
          </select></label>
        </div>
        <b>Amounts per serving</b>
        <small>Use the amounts per serving on your label. Leave unlisted nutrients blank. Extract weights count only as ingredients.</small>
        <div class="pair">
          {#each ordered.filter(n=>fields.includes(n.key)) as n (n.key)}
            <label>{n.name} ({n.unit})
              <input type="number" inputmode="decimal" step="any" min="0" max="1000000" placeholder="—" bind:value={amounts[n.key]}/>
            </label>
          {/each}
        </div>
        {#if fields.length<ordered.length}
          <select aria-label="Add nutrient" onchange={e=>{fields.push(e.currentTarget.value);e.currentTarget.value=""}}>
            <option disabled selected value="">+ Add nutrient</option>
            {#each ordered.filter(n=>!fields.includes(n.key)) as n (n.key)}
              <option value={n.key}>{n.name} ({n.unit})</option>
            {/each}
          </select>
        {/if}
        {#each ingredients as item,index}
          <div class="ingredient">
            <label>Active ingredient<input placeholder="Name" maxlength="120" required bind:value={item.name}/></label>
            <div class="pair">
              <label>Amount<input type="number" required inputmode="decimal" min="0.0001" max="1000000" step="any" bind:value={item.amount}/></label>
              <label>Ingredient unit<select bind:value={item.unit}>
                {#each ingredientUnits as u}<option>{u}</option>{/each}
              </select></label>
            </div>
            <button type="button" class="link" onclick={()=>ingredients.splice(index,1)}>Remove ingredient</button>
          </div>
        {/each}
        {#if ingredients.length<20}
          <button type="button" class="outline" onclick={()=>ingredients.push({name:"",amount:undefined,unit:"mg"})}>+ Add active ingredient</button>
        {/if}
      </div>
    </details>
  {/if}
  <div class="saveFoot">
    {#if saved && !choosing}
      <button type="button" disabled={busy} onclick={()=>save(null)}>Remove label</button>
    {/if}
    <button type="button" disabled={busy} onclick={cancel}>Cancel</button>
    {#if !choosing}
      <button type="submit" class="bright" disabled={busy || !ready}>Save label</button>
    {/if}
  </div>
</form>

<style>
  form,.choices,.daily,.labelCard,.contribution,.edit,.ingredient {display:grid; gap:12px; min-width:0; grid-template-columns:minmax(0,1fr)}
  form {gap:16px; font-variant-numeric:tabular-nums}
  .choices {gap:9px}
  .line,.choice {display:flex; align-items:center; justify-content:space-between; gap:10px; overflow-wrap:anywhere}
  .choice,.labelCard {background:var(--bg); border:1px solid var(--edge); border-radius:14px; padding:14px; text-align:left}
  .choice {font-size:.94rem; white-space:normal; font-weight:500}
  .choice:hover,.choice:focus-visible {border-color:var(--accent)}
  .choice :global(svg) {flex-shrink:0; color:var(--sub)}
  .choice small,.strength {display:block; margin-top:4px; font-size:.84rem}
  .strength,.link,a {color:var(--accent)}
  .labelCard {gap:7px}
  .line {font-size:.91rem}
  .line strong {font-weight:600; text-align:right}
  .line b,.daily label {font-size:1rem; font-weight:600}
  .link {padding:4px 0; min-height:0; font-size:.85rem; justify-self:start; background:none; white-space:nowrap}
  .stepper {display:grid; grid-template-columns:48px minmax(0,1fr) 48px; gap:9px}
  .stepper input {text-align:center; font-size:1.1rem; font-weight:600; appearance:textfield}
  .stepper input::-webkit-inner-spin-button {appearance:none}
  .stepper button {font-size:1.3rem; padding:6px; min-height:44px}
  .track {background:var(--edge); height:6px; border-radius:4px; margin-top:6px; overflow:hidden}
  .track i {display:block; height:100%; background:var(--accent)}
  .dv {color:var(--accent); white-space:nowrap}
  .contribution {gap:10px; background:color-mix(in srgb,var(--accent) 5%,var(--bg)); padding:14px; border-radius:14px}
  .contribution strong {color:var(--accent)}
  details {border-top:1px solid var(--edge); padding-top:12px}
  summary {cursor:pointer; font-weight:600; font-size:.9rem}
  .edit {margin-top:12px}
  .pair {display:grid; gap:12px; grid-template-columns:repeat(2,minmax(0,1fr))}
  .ingredient {padding:10px; border-radius:12px; background:var(--bg)}
  label {display:grid; gap:6px; font-size:.86rem; min-width:0; color:inherit}
  input,select {width:100%; min-width:0; font-size:1rem}
  .saveFoot {flex-wrap:wrap; gap:5px}
  @media(max-width:540px) {.saveFoot {margin:0 -12px -12px; padding:10px 12px} .saveFoot button {padding:8px; font-size:.81rem}}
</style>
