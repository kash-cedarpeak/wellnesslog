<script>
  import {onDestroy,untrack} from "svelte";
  import {request} from "./api.js";
  import X from "@lucide/svelte/icons/x";
  import Modal from "./Modal.svelte";
  import {loadSurvey, searchFoods, withPortion, portionLabel} from "./foodCatalog.js";
  import {asServing, ingredient, parseImport, suggest} from "./recipes.js";
  import {foodTitle,validRecipes,validSavedFoods} from "./nutrition.js";

  let {existing, saved, save, close, busy, error}=$props();
  const initial=untrack(()=>existing);
  let name=$state(initial?.name??""), makes=$state(initial?.makes??1);
  let rows=$state((initial?.items??[]).map(item=>({item:{...item},query:item.name})));
  let active=$state(-1), query=$state(""), food=$state.raw(), index=$state(0), servings=$state(1);
  let survey=$state.raw([]), failed=$state(false), count=$state(12);
  let importing=$state(false), raw=$state(""), message=$state(""), reading=$state(false), removing=$state(false);
  let url=$state(""), controller;
  onDestroy(()=>controller?.abort());
  const matches=$derived(active<0?[]:searchFoods(query,survey,undefined,saved));
  const selected=$derived(food && withPortion(food,index));
  const candidate=$derived(food && ingredient(food,index,servings));
  const recipe=$derived({name:name.trim(),makes,items:rows.map(r=>r.item)});
  const unresolved=$derived(rows.some(r=>!r.item));
  const preview=$derived(!unresolved && rows.every(r=>r.item.servings>0) && makes>=1 && asServing({...recipe,name:recipe.name||"Preview"}));
  const n=$derived(preview?.nutrients);
  const ready=$derived(!busy && !!preview && validRecipes([recipe]));
  const fmt=n=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:1});
  $effect(()=>{
    if(active>=0 && !survey.length && !failed)
      loadSurvey().then(data=>survey=data).catch(()=>failed=true);
  });
  function find(i) {
    active=i;food=undefined;query=rows[i]?.query??"";count=12;message="";
  }
  function pick(f) {
    food=f;
    ({index,servings}=suggest(f,rows[active]??{}));
  }
  function add() {
    rows[active]={item:candidate,query:candidate.name};
    active=-1;
  }
  function back(){
    controller?.abort();
    controller=undefined;
    reading=false;importing=false;message="";
  }
  async function readURL(){
    if(!url.trim()||reading)return;
    const current=new AbortController();
    controller=current;reading=true;message="";
    try{
      const result=await request("nutrition/recipe",{url:url.trim()},current.signal);
      if(current.signal.aborted)return;
      append(JSON.stringify(result));
    }catch(e){
      if(current.signal.aborted)return;
      message=({
        400:"Enter a public recipe link starting with https://.",
        422:"No usable ingredient list found. Try Import list instead.",
        502:"Couldn’t open that page. Check the link or use Import list."
      })[e.status]??(e.status?e.message:"Can’t reach the importer. Try again or use Import list.");
    }finally{
      if(controller===current){controller=undefined;reading=false}
    }
  }
  function append(text) {
    try{
      const data=parseImport(text);
      if(rows.length+data.rows.length>50)throw Error("A recipe holds up to 50 ingredients.");
      if(!rows.length){if(!name.trim())name=data.name;if(data.makes)makes=data.makes}
      rows.push(...data.rows);
      raw="";url="";importing=false;message="";
    }catch(e){message=e.message}
  }
  async function readFile(event) {
    const file=event.currentTarget.files?.[0];
    if(!file)return;
    reading=true;message="";raw="";
    try{
      if(file.size>64000){message="Choose a file up to 64 KB.";return}
      raw=await file.text();
    }catch{message="Can’t read that file. Paste the list instead."}
    finally{reading=false}
  }
</script>

<Modal title={active>=0?"Choose ingredient":importing==="url"?"Import from URL":importing?"Import ingredients":existing?"Edit recipe":"New recipe"} close={()=>{if(!busy)close()}}>
  {#if importing==="url"}
    <label>Recipe URL<input type="url" inputmode="url" placeholder="https://…" autocomplete="off" bind:value={url} disabled={reading}/></label>
    <small>Use a public recipe page. We’ll look for the recipe name, servings and ingredients. Review the portions and match each ingredient before saving.</small>
    {#if message}
      <small role="alert">{message}</small>
      <button onclick={()=>{importing="list";message=""}}>Import list</button>
    {/if}
    <div class="saveFoot">
      <button onclick={back}>Back</button>
      <button class="bright" disabled={reading||!url.trim()} onclick={readURL}>{reading?"Importing…":"Import recipe"}</button>
    </div>
  {:else if importing}
    <small>Paste one ingredient per line or choose a text or Recipe JSON file. Match each ingredient and check the yield before saving.</small>
    <input type="file" aria-label="Recipe file" accept=".txt,.json,.jsonld,text/plain,application/json,application/ld+json" onchange={readFile} disabled={reading}/>
    <label>Ingredient list<textarea rows="7" maxlength="64000" bind:value={raw} placeholder={"200 g chicken\n1 cup rice"} disabled={reading}></textarea></label>
    {#if message}<small role="alert">{message}</small>{/if}
    <div class="saveFoot">
      <button onclick={()=>importing=false}>Back</button>
      <button class="bright" disabled={reading||!raw.trim()} onclick={()=>append(raw)}>Review ingredients</button>
    </div>
  {:else if active>=0}
    {#if rows[active]?.line}<strong>{rows[active].line}</strong>{/if}
    {#if !food}
      <label>Search foods<input type="search" bind:value={query} oninput={()=>count=12} placeholder="Search ingredients or saved foods"/></label>
      {#if failed}<small role="alert">USDA search unavailable. Try your saved foods.</small>{/if}
      <div class="results">
        {#each matches.slice(0,count) as {food:f}}
          <button class="choose" onclick={()=>pick(f)}><b>{foodTitle(f)}</b><small>{portionLabel(withPortion(f))} · {f.origin || (f.saved?"My Foods":"USDA")}</small></button>
        {:else}<small>{survey.length||failed?"No match. Try fewer words.":"Searching…"}</small>{/each}
        {#if matches.length>count}<button onclick={()=>count+=24}>More results</button>{/if}
      </div>
    {:else}
      <button class="choose" onclick={()=>food=undefined}><b>{foodTitle(food)}</b><small>Change food</small></button>
      {#if food.portions}
        <label>Ingredient size<select bind:value={index} onchange={()=>servings=undefined}>
          {#each food.portions as _,i}<option value={i}>{portionLabel(withPortion(food,i))}</option>{/each}
        </select></label>
      {:else}<small>One serving · {portionLabel(selected)}</small>{/if}
      <label>Servings in entire recipe<input type="number" min="0.0001" max="1000" step="any" inputmode="decimal" bind:value={servings}/></label>
      {#if servings>0}<small>{selected.grams?fmt(servings*selected.grams)+" g · ":""}{fmt(selected.nutrients.calories*servings || null)} kcal</small>{/if}
    {/if}
    <div class="saveFoot">
      <button onclick={()=>active=-1}>Back</button>
      <button class="bright" disabled={!food || !validSavedFoods([candidate])} onclick={add}>Use ingredient</button>
    </div>
  {:else}
    <div class="fields">
      <label>Recipe name<input maxlength="120" bind:value={name} placeholder="Sunday migas" disabled={busy}/></label>
      <label>Servings made<input type="number" min="1" max="1000" step="any" inputmode="decimal" bind:value={makes} disabled={busy}/></label>
    </div>
    <div>
      <strong>Whole recipe</strong>
      {#each rows as r,i}
        <div class="ingredient">
          <button class="choose" disabled={busy} onclick={()=>find(i)}>
            <b>{r.item?foodTitle(r.item):r.line}</b><small>{r.item?r.item.servings+" × "+r.item.portion:"Choose a food and portion"}</small>
          </button>
          {#if r.item}<input aria-label={r.item.name+" servings"} type="number" min="0.0001" max="1000" step="any" inputmode="decimal" bind:value={r.item.servings} disabled={busy}/>{/if}
          <button aria-label={"Remove "+(r.item?.name??r.line)} onclick={()=>rows.splice(i,1)} disabled={busy}><X size={17}/></button>
        </div>
      {:else}<p>Add ingredients for the entire batch. We’ll divide the totals by the servings made.</p>{/each}
      <div class="actions">
        <button disabled={busy||rows.length>=50} class="green" onclick={()=>find(rows.length)}>+ Add ingredient</button>
        {#if import.meta.env.MODE!=="demo"}
          <button disabled={busy||rows.length>=50} onclick={()=>{importing="url";message=""}}>Import from URL</button>
        {/if}
        <button disabled={busy||rows.length>=50} onclick={()=>{importing="list";message=""}}>Import list</button>
      </div>
    </div>
    {#if preview}
      <div class="summary">
        <strong>{fmt(n.calories)} kcal per serving</strong>
        <span>{fmt(n.protein)} g protein · {fmt(n.carbs)} g carbs · {fmt(n.fat)} g fat · {fmt(n.fiber)} g fiber</span>
        <small>Estimates include reported amounts only. Missing nutrients can leave totals incomplete.</small>
      </div>
    {:else if rows.length}<small>{unresolved?"Match each ingredient to calculate the recipe.":"Check the servings and amounts."}</small>{/if}
    {#if existing}
      {#if removing}
        <small>Remove this recipe? Past diary entries stay as logged.</small>
        <div class="actions"><button disabled={busy} onclick={()=>removing=false}>Keep recipe</button><button disabled={busy} onclick={()=>save(null)}>Confirm removal</button></div>
      {:else}<button disabled={busy} onclick={()=>removing=true}>Remove recipe</button>{/if}
    {/if}
    {#if error}<small role="alert">{error}</small>{/if}
    <div class="saveFoot">
      <button disabled={busy} onclick={close}>Cancel</button>
      <button class="bright" disabled={!ready || removing} onclick={()=>save(recipe)}>Save recipe</button>
    </div>
  {/if}
</Modal>

<style>
  .fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(92px,32%);gap:12px}
  .ingredient,.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .ingredient,.results button{border-bottom:1px solid var(--edge)}
  .actions{justify-content:space-between;margin-top:8px}
  .ingredient input{width:5rem;padding-inline:8px}
  .choose{display:grid;text-align:left;padding:12px 0;gap:4px;flex:1;min-width:0;justify-content:start}
  .results,.summary{display:grid;min-width:0;gap:6px}
  .summary{padding:14px;background:var(--bg);border-radius:14px;font-size:.9rem}
  p,small{color:var(--sub)}
  label{display:grid;min-width:0;gap:5px}
  input,textarea,select{width:100%;min-width:0}
  b,strong,small{overflow-wrap:anywhere;white-space:normal}
</style>
