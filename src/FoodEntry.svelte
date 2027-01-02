<script>
  import Modal from "./Modal.svelte";
  import { foodTitle, mealNames, nutrients, menuFacts } from "./nutrition.js";
  import { searchFoods, filterSavedFoods, loadSurvey, withPortion, portionLabel, overlap, sameFood } from "./foodCatalog.js";
  import { exceedsWeight, fromHundred, foodMeasure, portionUnits, servingBasis, unitsPerServing, validMeasure } from "./foodPortions.js";
  import { untrack } from "svelte";
  import ScanMeal from "./ScanMeal.svelte";
  import Camera from "@lucide/svelte/icons/camera";
  import { canScanMeals } from "./api.js";
  import MenuImport from "./MenuImport.svelte";
  import FoodScan from "./FoodScan.svelte";
  import ScanBarcode from "@lucide/svelte/icons/scan-barcode";
  import ScanText from "@lucide/svelte/icons/scan-text";
  import PenLine from "@lucide/svelte/icons/pen-line";
  import Search from "@lucide/svelte/icons/search";
  import Bookmark from "@lucide/svelte/icons/bookmark";

  let { date, today=date, source, fromPlan, existing, save, close, busy, error, writable,
    editing=false, saved=[], meal, active=[], changeDate=false, saveOnly, saveRecipe, photoMatches=[], saveMatches }=$props();
  const initial=untrack(()=>existing);
  let selected=$state.raw(initial);
  let restaurant=$state(initial?.restaurant??"");
  let intake=$state(foodMeasure(initial)), sizes=$state.raw([]), editLabel=$state(false);
  const reference=$derived(manual ? portion.trim() : label??"");
  const basis=$derived(servingBasis(reference));
  const needsWeight=$derived(intake.unit!=="serving" && !!(basis.g || basis.mL) && !unitsPerServing(basis,intake.unit));
  const weightUnit=$derived(basis.g ? intake.unit : (["cup","tbsp","tsp","fl oz","mL","L"].find(u=>basis[u])??"tsp"));
  const teaspoons=$derived(unitsPerServing({mL:5},weightUnit));
  const measure=$derived({unit:intake.unit,...(intake.gramsPerTsp>0?{gramsPerTsp:intake.gramsPerTsp}:{})});
  const per=$derived(unitsPerServing(basis,intake.unit,measure.gramsPerTsp));
  const servings=$derived(per && intake.amount>0 ? +(intake.amount/per).toPrecision(12) : 0);
  let mealName=$state(untrack(()=>meal ?? initial?.meal ?? "Breakfast"));
  let day=$state(untrack(()=>date));
  let planned=$state(untrack(()=>editing ? !!initial?.planned : date>today));
  let manualEntry=$state(false), importingMenu=$state(false);
  let manual=$state(false), scan=$state(""), query=$state(""), name=$state(""), portion=$state("");
  let origin=$state(""), barcode=$state(""), fields=$state({}), confirmed=$state(false);
  let shown=$state([]);
  let survey=$state.raw([]), catalogError=$state(""), tab=$state("Search"), count=$state(30);
  let portionIndex=$state(0);
  let matches=$derived(searchFoods(query,survey,source?.key,saved));
  let results=$derived(tab==="My Foods"?filterSavedFoods(saved,query):matches.slice(0,count).map(({food})=>withPortion(food)));
  let values=$derived(selected?.nutrients ?? Object.fromEntries(Object.entries(fields).filter(([,v])=>v>0)));
  let extras=$state({});
  const extraValues=$derived(manual ? Object.fromEntries(Object.entries(extras).filter(([,v])=>v!=null)) : selected?.menuFacts??{});
  const fromMenu=$derived(manual && origin==="Restaurant menu");
  let label=$derived(selected && portionLabel(selected));
  const isRecipe=$derived(["My Recipes","Photo estimate · My Recipes"].includes(manual?origin:selected?.origin));
  let duplicate=$derived(!editing && overlap(selected?.name || name, active));
  const updating=$derived((manual || selected) && saved.some(f=>sameFood(f,{
    barcode:manual?barcode:selected.barcode,name:manual?name.trim():selected.name,
    portion:manual?portion.trim():label,restaurant:restaurant.trim()
  })));
  const fromLabel=$derived(manual && (origin==="Label scan" || origin==="Open Food Facts"));
  const facts=$derived(manual ? fields : values);
  const weightConflict=$derived(exceedsWeight(values,basis.g));
  const measurable=$derived(!sizes.length && !!(basis.g || basis.mL));
  const scanWarning=$derived(fromLabel && values.calories &&
    (9*(values.fat??0)+4*(values.protein??0)>values.calories*1.25+15));
  let ready=$derived(writable && !busy && !importingMenu && !weightConflict && validMeasure(measure) && servings>=0.0001 && servings<=1000 && Object.keys(values).length>0 &&
    Object.values(extraValues).every(v=>v>=0 && v<=1000000) &&
    (!manual || (name.trim() && portion.trim() && Object.values(fields).every(v=>v==null || (v>=0 && v<=1000000)))));
  $effect(()=>{
    if(tab==="Search" && query.trim() && !survey.length && !catalogError)
      loadSurvey().then(rows=>survey=rows).catch(()=>catalogError="USDA search unavailable. Try a label or saved food.");
  });
  const compact = text=>Array.from(text).length>120?Array.from(text).slice(0,119).join("").trimEnd()+"…":text;
  function review(data) {
    editLabel=!data.portion || !Object.values(data.nutrients??{}).some(n=>n>0);
    restaurant=data.restaurant??restaurant;
    extras={...data.menuFacts};
    name=data.name??""; portion=data.portion??""; fields={...data.nutrients};
    shown=nutrients.filter(n=>["calories","protein","carbs","fat",source?.key].includes(n.key) || fields[n.key]!=null);
    origin=data.origin??""; barcode=data.barcode??""; scan=""; selected=undefined; manual=true;
  }
  function reviewScan(data) {
    review(data);
    const unit=Object.keys(servingBasis(data.portion))[0];
    intake=foodMeasure(data.measure || !unit ? data : {...data,measure:{unit}});
  }
  function editSelected() {
    review({...selected,restaurant,origin:selected.fdcId || selected.url ? "" : selected.origin,portion:label});
    editLabel=true;
  }
  function useHundredGrams() {
    if(selected)editSelected();
    fields=fromHundred(fields,basis.g);
    extras=fromHundred(extras,basis.g);
    editLabel=false;
  }
  function applyMenu(food,options=[]) {
    sizes=options.length>1 ? options : [];
    intake=foodMeasure();
    review({...food, origin:"Restaurant menu",
      name:!fromMenu && name.trim() ? name : food.name,
      restaurant:!fromMenu && restaurant.trim() ? restaurant : food.restaurant,
    });
  }
  function back() {
    manualEntry=false;importingMenu=false;
    selected=undefined;manual=false;intake=foodMeasure();sizes=[];editLabel=false;confirmed=false;scan="";portionIndex=0;
    fields={};extras={};restaurant="";origin="";name="";portion="";barcode="";
  }
  const fmt = n => n > 0 && n < 0.01 ? "<0.01" : n.toLocaleString("en-US",{maximumFractionDigits:2});
  function share(amount, target) {
    const percent = 100 * amount / target;
    return percent < 1 ? "<1%" : Math.round(percent) + "%";
  }
  function item(){
    const sourceName=manual ? origin : selected.origin || (selected.fdcId?"USDA "+selected.fdcId:"");
    const code=manual ? barcode : selected.barcode;
    return {name:manual?name.trim():compact(selected.name),portion:manual?portion.trim():label,
      servings, nutrients:{...values}, meal:mealName,
      ...(measure.unit!=="serving" || measure.gramsPerTsp?{measure}:{}),
      ...(Object.keys(extraValues).length ? {menuFacts:{...extraValues}} : {}),
      ...(!isRecipe && restaurant.trim()?{restaurant:restaurant.trim()}:{}),
      ...(planned||day>today?{planned:true}:{}), ...(sourceName?{origin:sourceName}:{}), ...(code?{barcode:code}:{})};
  }
  function submit(e) {
    e.preventDefault();
    if(ready && (!duplicate || confirmed)) save(item(),day);
  }
</script>

{#snippet entryMethods()}
  <div class={["methods",{photos:canScanMeals()}]}>
    {#if canScanMeals()}
      <button onclick={()=>scan="Meal Photo"}><Camera/>Meal Photo</button>
    {/if}
    <button onclick={()=>scan="Scan barcode"}><ScanBarcode/>Scan barcode</button>
    <button onclick={()=>scan="Scan label"}><ScanText/>Scan label</button>
    <button onclick={()=>{manualEntry=true;review({})}}><PenLine/>Enter manually</button>
  </div>
{/snippet}

{#snippet content()}
  {#if scan==="Meal Photo"}
    <ScanMeal {saveRecipe} {photoMatches} {saveMatches} {date} {today} {back} {close} {saved} {active} {save} {busy} {writable} {error} meal={mealName}/>
  {:else if scan}
    <FoodScan barcode={scan==="Scan barcode"} review={reviewScan} {saved} {back}/>
  {:else if !selected && !manual}
    {#if source}
      <details class="breakdown" open>
        <summary>
          <span>Breakdown · {source.total ? fmt(source.total) : "—"}{source.target ? " / " + fmt(source.target) : ""} {source.unit}</span>
        </summary>
        {#if source.target}
          <small>{fromPlan ? "Macro plan" : "FDA Daily Value"} · {fmt(source.target)} {source.unit}
            {#if fromPlan && source.dv} · FDA Daily Value {fmt(source.dv)} {source.unit}{/if}
          </small>
        {/if}
        {#each source.parts as part}
          <div class="pair"><span>{part.product || part.name} · Supplement</span><b>{fmt(part.amount)} {source.unit}</b></div>
        {/each}
        {#each source.meals as meal}
          <div class="pair"><span>{meal.name} · Food</span><b>{fmt(meal.amount)} {source.unit}</b></div>
        {/each}
        {#if !source.total}<small>No amount reported.</small>{/if}
        {#if source.target && !source.left}
          <small>The reported amounts cover this target. Daily targets and safe upper limits differ.</small>
        {/if}
      </details>
      <div class="suggestions">
        <h3>Suggested foods</h3>
        {#if source.left && !query.trim()}
          <p><a href={source.source} target="_blank" rel="noreferrer">{source.food}</a> adds about {fmt(source.portion)} {source.unit}.</p>
          <small>{source.left > source.portion ? fmt(source.left-source.portion)+" "+source.unit+" left with this serving" : "This serving would cover the balance."}</small>
        {/if}
      </div>
    {/if}
    <div class="find">
      <Search size={19}/><input type="search" placeholder={tab==="My Foods"?"Search by food or restaurant":"Search foods and dishes"} aria-label="Find a food" bind:value={query} oninput={()=>count=30}/>
    </div>
    {#if source}
      <small>{query.trim()?"Matching foods.":"Highest amount per serving first."} {#if source.target}Percentages use {fromPlan ? "your Macro plan" : "the FDA Daily Value"}.{/if}</small>
    {:else}
      {@render entryMethods()}
      <div class="browse">
        <button aria-pressed={tab==="Search"} onclick={()=>tab="Search"}>{query.trim()?"Results":"Popular foods"}</button>
        <button aria-pressed={tab==="My Foods"} onclick={()=>tab="My Foods"}><Bookmark size={15}/>My Foods</button>
      </div>
    {/if}
    {#if catalogError}<small role="alert">{catalogError}</small>{/if}
    <div class="choices">
      {#each results as food}
        <button onclick={()=>{selected=food;restaurant=food.restaurant??"";intake=foodMeasure(food)}}>
          <span><b>{foodTitle(food)}</b><small>{portionLabel(food)}{food.origin==="My Recipes"?" · My Recipes":food.saved?" · Saved":food.origin?" · "+food.origin:food.fdcId?" · USDA estimate":""}</small></span>
          {#if source}
            <strong>{fmt(food.nutrients[source.key])} {source.unit}
              {#if source.target}<small>{share(food.nutrients[source.key],source.target)} of goal</small>{/if}
            </strong>
          {:else}
            <strong>{food.nutrients.calories ? fmt(food.nutrients.calories)+" kcal" : "Review"}
              {#if food.nutrients.protein}<small>{fmt(food.nutrients.protein)} g protein</small>{/if}
            </strong>
          {/if}
        </button>
      {:else}
        <p>{tab==="My Foods"?(saved.length?"No saved foods match your search.":"Save a diary entry to reuse it here."):query && !survey.length && !catalogError?"Searching…":"No match. Try another name or scan a label."}</p>
      {/each}
      {#if tab==="Search" && matches.length>count}
        <button onclick={()=>count+=30}>Show more results</button>
      {/if}
    </div>
    {#if source}{@render entryMethods()}{/if}
    <small>Portion estimates from <a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noreferrer">USDA FoodData Central</a> and <a href="https://ods.od.nih.gov/factsheets/list-all/" target="_blank" rel="noreferrer">NIH nutrient tables</a>. Missing values are unknown.</small>
  {:else}
    <form onsubmit={submit} class="entry">
      {#if manual}
        <label>Food name<input required maxlength="120" bind:value={name}/></label>
        {#if sizes.length}
          <label>Published serving size
            <select value={portion} onchange={e=>applyMenu(sizes[e.currentTarget.selectedIndex],sizes)}>
              {#each sizes as size}
                <option value={size.portion}>{size.portion}{size.nutrients.calories!=null?" · "+fmt(size.nutrients.calories)+" kcal":""}</option>
              {/each}
            </select>
          </label>
          <small>Check the size and any add-ons against your order.</small>
        {/if}
      {:else}
        <div>
          <h3>{selected.name}</h3>
          <small>{isRecipe?"My Recipes":label+" per serving"}</small>
        </div>
      {/if}
      {#if !isRecipe && (!fromLabel || editLabel || restaurant.trim())}
        <label>Restaurant (optional)<input maxlength="120" bind:value={restaurant} placeholder="Restaurant name"/></label>
        {#if manualEntry}
          <MenuImport review={applyMenu} bind:loading={importingMenu}/>
        {/if}
      {/if}
      {#if restaurant.trim() && selected?.fdcId}
        <small>This is a USDA estimate. Edit the amounts if you have the restaurant’s nutrition facts.</small>
      {/if}
      {#if selected?.url}
        <small><a href={selected.url} target="_blank" rel="noreferrer">{selected.origin}</a> · {selected.notes??"Eggs, tortilla chips, cheese and salsa. Restaurant portions vary. Log sides separately."}</small>
      {/if}
      {#if selected?.portions}
        <label>Serving size<select bind:value={portionIndex} onchange={e=>{selected=withPortion(selected,Number(e.currentTarget.value));intake=foodMeasure(selected)}}>
          {#each selected.portions as [desc,g],i}<option value={i}>{desc}{desc===g+" g"?"":" ("+g+" g)"}</option>{/each}
        </select></label>
      {/if}
      {#if manual}
        <div class={["labelPanel",{expanded:editLabel}]}>
          <div class="pair">
            <small>{fromLabel ? origin : fromMenu ? "Menu" : "Nutrition facts"}{!editLabel && reference ? " · per "+reference : ""}</small>
            <button type="button" class="green" aria-expanded={editLabel}
              disabled={editLabel && (!reference || !Object.keys(values).length || weightConflict)}
              onclick={()=>editLabel=!editLabel}>{editLabel?"Done":"Edit label"}</button>
          </div>
          {#if editLabel}
            {#if !sizes.length}
              <label>Values per<input required maxlength="120" placeholder="e.g. 100 g or 1 cup (170 g)"
                bind:value={portion} onchange={()=>{if(!measurable)intake=foodMeasure()}}/></label>
            {/if}
            <small>Copy the amounts from the label. Leave unlisted nutrients blank.</small>
            {#snippet fieldList(list)}
              <div class="inputs">
              {#each list as n}
                <label>{n.name} ({n.unit})<input type="number" min="0" step="any" inputmode="decimal" max="1000000" bind:value={fields[n.key]}/></label>
              {/each}
              </div>
            {/snippet}
            {@render fieldList(shown)}
            {#if Object.keys(extras).length}
              <div class="inputs">
                {#each menuFacts as [key,title,unit]}
                  {#if key in extras}
                    <label>{title} ({unit})<input type="number" min="0" step="any" inputmode="decimal" max="1000000" bind:value={extras[key]}/></label>
                  {/if}
                {/each}
              </div>
            {/if}
            {#if shown.length<nutrients.length}
              <details>
                <summary>More nutrients</summary>
                {@render fieldList(nutrients.filter(n=>!shown.some(s=>s.key===n.key)))}
              </details>
            {/if}
          {/if}
        </div>
      {/if}
      {#if weightConflict}
        <div class="conflict" role="alert">
          <span>A nutrient weighs more than the {fmt(basis.g)} g serving. Check the label before logging.</span>
          {#if basis.g<100 && !exceedsWeight(values,100)}
            <button type="button" class="outline" onclick={useHundredGrams}>Use these values per 100 g</button>
          {/if}
        </div>
      {:else if scanWarning}
        <small role="alert">The fat and protein amounts look high for these calories. Check for misread digits or units.</small>
      {/if}
      <div class="portionEditor">
        <div class="quantity">
          <label>{measurable?"Amount":"Servings"}<input type="number" step="any" inputmode="decimal" min="0" required bind:value={intake.amount}/></label>
          {#if measurable}
            <label>Unit<select bind:value={intake.unit}>
              {#each portionUnits as unit}
                <option value={unit}>{unit==="serving" ? "serving ("+reference+")" : unit==="oz"?"oz (weight)":unit}</option>
              {/each}
            </select></label>
          {/if}
        </div>
        {#if needsWeight}
          <label>Grams per {weightUnit==="tsp"?"teaspoon":weightUnit}
            <input type="number" min="0" max="1000000" step="any" inputmode="decimal" required
              placeholder={"Weight of 1 "+weightUnit+" in g"}
              bind:value={()=>intake.gramsPerTsp ? +(intake.gramsPerTsp/teaspoons).toPrecision(12) : undefined,
                value=>intake.gramsPerTsp=value>0?value*teaspoons:undefined}/>
          </label>
          {#if !intake.gramsPerTsp}<small>Use this food’s label or a scale. The weight of 1 {weightUnit} varies by food.</small>{/if}
        {/if}
      </div>
      {#if !weightConflict && servings>0 && Object.keys(values).length}
        <div class="menuSummary" aria-live="polite" aria-atomic="true">
          <div class="pair">
            <b>Your portion</b>
            {#if facts.calories!=null}
              <strong>{fmt(facts.calories*servings)} kcal</strong>
            {/if}
          </div>
          <div class="menuMacros">
            {#each [["protein","Protein"],["carbs","Carbs"],["fat","Fat"],["fiber","Fiber"]] as [key,title]}
              <div><small>{title}</small><b>{facts[key]!=null ? fmt(facts[key]*servings)+" g" : "—"}</b></div>
            {/each}
          </div>
          {#each nutrients.filter(n=>n.key===source?.key && !["g","kcal"].includes(n.unit) && values[n.key]) as n}
            <div class="pair"><span>{n.name}</span><b>{fmt(servings*values[n.key])} {n.unit}</b></div>
          {/each}
        </div>
        <details>
          <summary>All nutrient amounts</summary>
          {#each menuFacts as [key,title,unit]}
            {#if extraValues[key]!=null}
              <div class="pair"><span>{title}</span><span>{fmt(servings*extraValues[key])} {unit}</span></div>
            {/if}
          {/each}
          {#each nutrients.filter(n=>facts[n.key]!=null) as n}
            <div class="pair"><span>{n.name}</span><span>{fmt(servings*facts[n.key])} {n.unit}</span></div>
          {/each}
        </details>
      {/if}
      {#if selected?.fdcId}
        <small>Estimates from <a href={"https://fdc.nal.usda.gov/food-details/"+selected.fdcId+"/nutrients"} target="_blank" rel="noreferrer">USDA FoodData Central</a> and selected <a href="https://ods.od.nih.gov/factsheets/list-all/" target="_blank" rel="noreferrer">NIH tables</a>.</small>
      {/if}
      {#if selected}
        <button type="button" onclick={editSelected}>Edit nutrient amounts</button>
      {/if}
      <div class="pairFields">
        <label>Meal<select bind:value={mealName}>{#each mealNames as meal}<option>{meal}</option>{/each}</select></label>
        {#if changeDate && !editing}
          <label>Date<input type="date" required min="1000-01-02" max="9999-12-31" bind:value={day}/></label>
        {:else}
          <small>{day}</small>
        {/if}
      </div>
      <div class="portion">
        {#if day>today}<small>Planned · Future meal</small>
        {:else}
          <div class="seg" role="group" aria-label="Food status">
            <button type="button" aria-pressed={!planned} onclick={()=>planned=false}>Eaten</button>
            <button type="button" aria-pressed={planned} onclick={()=>planned=true}>Planned</button>
          </div>
        {/if}
      </div>
      {#if duplicate}
        <label class="duplicate"><input type="checkbox" bind:checked={confirmed}/>Count an extra serving. {duplicate.name} already contributes to your supplement plan.</label>
      {/if}
      {#if error}<small role="alert">{error}</small>{/if}
      <div class="saveFoot">
        {#if editing}
          <button disabled={busy} type="button" onclick={()=>save(null)}>Remove</button>
        {:else if !existing}
          <button type="button" disabled={busy} onclick={back}>Back</button>
        {/if}
        {#if saveOnly && !editing && (manual || !updating)}
          <button type="button" disabled={!ready} onclick={()=>saveOnly(item())}>{updating?"Update My Foods":"Save to My Foods"}</button>
        {/if}
        <button type="button" disabled={busy} onclick={close}>Cancel</button>
        <button class="bright" disabled={!ready || (duplicate && !confirmed)}>{editing ? "Save food" : planned||day>today?"Plan food":"Log food"}</button>
      </div>
    </form>
  {/if}
{/snippet}

{#if source}
  {@render content()}
{:else}
  <Modal title={editing ? "Edit food" : scan || (fromMenu ? "Review menu item" : fromLabel ? "Review label" : manualEntry ? "Enter manually" : selected || manual ? "Log food" : "Add food")}
    close={()=>{if(!busy)close()}}>
    {@render content()}
  </Modal>
{/if}

<style>
  :global(.sparkModal:has(.choices,.entry) .modalTop){flex-wrap:nowrap}
  .breakdown {background:var(--bg);padding:12px 14px;border-radius:12px;overflow-wrap:anywhere}
  .breakdown summary {font-size:.91rem;font-weight:600}
  .breakdown small {margin-top:8px}
  .suggestions {display:grid;gap:5px}
  .suggestions h3,.suggestions p {margin:0}
  .suggestions p {font-size:.9rem}
  .breakdown .pair b {white-space:nowrap}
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
  .quantity {display:flex;gap:8px;align-items:end;min-width:0}
  .quantity label {flex:1;min-width:0}
  .labelPanel.expanded,.conflict {display:grid;gap:10px;border:1px solid var(--edge);padding:12px;border-radius:12px}
  .labelPanel .pair,.menuSummary .pair {margin-top:0}
  .labelPanel small {overflow-wrap:anywhere}
  .labelPanel button {flex:none}
  .conflict {font-size:.9rem}
  .portionEditor {display:grid;gap:10px;min-width:0}
  .quantity select {min-width:0;width:100%;font-size:1rem}
  .portion .seg {width:100%}
  .inputs {display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));align-items:end;gap:10px}
  .menuSummary {background:var(--bg);padding:14px;border-radius:12px;overflow-wrap:anywhere}
  .menuSummary strong {color:var(--accent);white-space:nowrap;font-size:1.15rem}
  .menuMacros {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:10px}
  .menuMacros small {display:block;margin-bottom:3px}
  .menuMacros b {font-weight:550}
  summary {cursor:pointer;color:var(--accent)}
  .pair {font-size:.87rem;margin-top:10px}
  .saveFoot {flex-wrap:wrap;gap:6px}
  [role=alert] {color:var(--orange)}
  @media(max-width:540px){.saveFoot{margin:0 -12px -12px;padding:10px 12px}.saveFoot button{padding-inline:8px;font-size:.82rem}}

  .find {background:var(--bg);border:1px solid var(--edge);padding:0 13px;border-radius:13px;color:var(--sub);gap:7px}
  .find input {background:none;border:none;padding:14px 3px;color:var(--text,inherit)}
  .find:focus-within {border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
  .find input:focus{outline:none}
  .browse button:focus-visible{outline:2px solid var(--accent)}
  details .inputs{margin-top:12px}
  .methods {display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .methods.photos{grid-template-columns:repeat(2,minmax(0,1fr))}
  .methods.photos button{flex-direction:row;padding:12px 5px}
  .methods button {background:var(--bg);min-width:0;flex-direction:column;text-align:center;gap:8px;padding:15px 4px;font-size:.88rem;white-space:normal;line-height:1.25}
  .methods button :global(svg){color:var(--accent);width:24px;height:24px}
  .methods button:hover,.choices button:hover{background:var(--hover)}
  .browse{display:flex;gap:19px;border-bottom:1px solid var(--edge)}
  .browse button{padding:7px 1px 11px;border-radius:0;color:var(--sub);font-size:.93rem;border-bottom:2px solid transparent}
  .browse button[aria-pressed=true]{color:var(--accent);border-bottom-color:currentColor}
  .choices button span{overflow-wrap:anywhere}
  .choices strong small{color:var(--sub);font-weight:400}
  .pairFields{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:end}
  .pairFields>*,.entry select,.pairFields input{min-width:0;width:100%}
  .entry select{font-size:1rem}
  .duplicate{display:flex;align-items:center;gap:9px;color:var(--orange)}
  .duplicate input{width:auto;flex:none}
  .entry .seg button[aria-pressed=true]{background:var(--accent);color:#14200a}
  @media(max-width:460px){.methods button{font-size:.78rem}.portion{flex-wrap:wrap}.pairFields{gap:7px}.pairFields input,.pairFields select{padding-inline:5px}.choices{max-height:40dvh}}
</style>
