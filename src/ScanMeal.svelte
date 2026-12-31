<script>
  import { onDestroy, untrack } from "svelte";
  import EstimateRange from "./EstimateRange.svelte";
  import RefineMeal from "./RefineMeal.svelte";
  import PhotoPreferences from "./PhotoPreferences.svelte";
  import {validPhotoMatches} from "./photoPreferences.js";
  import {resolvePhoto,photoOptions,evidence} from "./photoEstimate.js";
  import MealPortions from "./MealPortions.svelte";
  import {currentParts, scaledEntries, portionUnit} from "./mealRefine.js";
  import Camera from "@lucide/svelte/icons/camera";
  import Images from "@lucide/svelte/icons/images";
  import X from "@lucide/svelte/icons/x";
  import { request } from "./api.js";
  import { loadSurvey, overlap } from "./foodCatalog.js";
  import { foodTitle, mealNames, nutrients } from "./nutrition.js";
  import { previewMeal, identify, choose, serving, totals, unit, source, recipeServing } from "./plate.js";

  let {date,today,meal,back,close,active,saved,save,saveRecipe,busy:parentBusy,error,writable,photoMatches=[],saveMatches}=$props();
  let updating=$state(false), preferenceError=$state(""), reviewed=$state("");
  const busy=$derived(parentBusy||updating);
  async function commit(ref,remember){
    if(!saveMatches||busy)return;
    const next=photoMatches.filter(p=>p.query!==ref.query);
    if(remember)next.unshift(ref);
    if(!validPhotoMatches(next)){
      preferenceError=next.length>100?"Forget a match before adding another. You can keep 100.":"This match cannot be remembered.";
      return;
    }
    updating=true;
    preferenceError="";
    try{await saveMatches(next)}
    catch{preferenceError="Couldn’t update remembered matches. Try again."}
    finally{updating=false}
  }
  let camera=$state(), library=$state(), photo=$state(""), hint=$state("");
  let waiting=$state(""), problem=$state(""), review=$state(false);
  let catalog=$state.raw([]), rows=$state([]), share=$state(1);
  let slot=$state(untrack(()=>meal)), planned=$state(untrack(()=>date>today));
  let accepted=$state(false), recipeName=$state(""), savedAs=$state("");
  let reviewing=$state(false), reviewKey=$state(""), history=$state.raw([]);
  let original=$state.raw(null);
  function apply(next,fraction){
    history=[...history.slice(-9),$state.snapshot({rows,share})];
    rows=$state.snapshot(next);
    share=fraction;
    accepted=reviewing=false;
  }
  function undo(){
    if(!history.length)return;
    ({rows,share}=history.at(-1));
    history=history.slice(0,-1);
    accepted=false;
  }
  async function remember(){
    if(incomplete || !recipeName.trim() || busy)return;
    const full=rows.flatMap(row=>row.parts?scaledEntries(currentParts(row),1,slot,false):[serving(row,1,slot,false)]);
    if(full.some(item=>!item)||full.length>50){
      problem="Use up to 50 ingredients with positive quantities for a recipe.";
      return;
    }
    problem="";
    const items=full.map(({meal,...item})=>item);
    if(await saveRecipe({name:recipeName.trim(),makes:1,items}))savedAs=recipeName.trim();
  }
  const controller=new AbortController();
  onDestroy(()=>controller.abort());

  const entries=$derived(rows.map(row=>serving(row,share,slot,planned)));
  const amounts=$derived(totals(entries));
  const extra=$derived(nutrients.filter(n=>amounts[n.key] && !["calories","protein","carbs","fat","fiber"].includes(n.key)));
  const overlaps=$derived([...new Set(rows.flatMap((row,i)=>row.parts?row.parts.map(p=>p.food.name):[entries[i]?.name])
    .filter(name=>name&&overlap(name,active)))]);
  const incomplete=$derived(!entries.length || entries.some(entry=>!entry));
  const hasEstimate=$derived(entries.some(Boolean));
  const oneRecipe=$derived(rows.length===1 && recipeServing(rows[0].food) && !rows[0].food.adjusted);
  const aiReview=$derived(JSON.stringify(rows.filter(r=>r.food?.ai&&!r.editing).map(r=>[r.food.name,r.amount,share,r.food.per100])));
  const needsReview=$derived(aiReview!=="[]");
  const ready=$derived((!needsReview||reviewed===aiReview) && !busy && writable && !incomplete && (!overlaps.length || accepted));
  const display=n=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:1});

  async function pick(event) {
    const file=event.target.files?.[0];
    if (!file || waiting) return;
    event.target.value="";
    waiting="Preparing photo on this device…";
    problem=photo="";
    try { photo=await previewMeal(file); }
    catch { problem="Choose a JPG, PNG or supported phone photo up to 20 MB."; }
    finally { waiting=""; }
  }

  async function scan() {
    if (waiting || !photo || !writable || busy) return;
    const {signal}=controller;
    problem="";
    try {
      waiting="Opening food library…";
      if (!catalog.length) catalog=await loadSurvey();
      if (signal.aborted) return;
      waiting="Estimating foods and portions…";
      const data=await request("nutrition/scan", {consent:true,jpeg:photo.split(",")[1],hint:hint.trim()},signal);
      if (signal.aborted) return;
      if (!data.foods.length) {
        problem="No clear food found. Try a closer photo or use food search.";
        return;
      }
      reviewKey=data.review||"";
      history=[];
      reviewed="";
      rows=data.foods.map(guess=>resolvePhoto(guess,catalog,saved,photoMatches));
      const scanEntries=rows.map(r=>serving(r,1,slot,false));
      original={...totals(scanEntries),partial:scanEntries.includes(null),recipe:rows.some(row=>recipeServing(row.food))};
      accepted=false;
      share=1;
      review=true;
    } catch (err) {
      if (!signal.aborted) problem=catalog.length?err.message:"Couldn’t open the food library. Try again.";
    } finally { waiting=""; }
  }
</script>

{#if !review}
  <div class="preview">
    {#if photo}
      <img src={photo} alt="Meal preview"/>
    {:else}
      <Camera size={34}/>
      <strong>Fit the whole plate in the photo</strong>
      <small>Keep faces and personal information out of the frame.</small>
    {/if}
  </div>
  <div class="pair">
    <button class="outline" onclick={()=>camera.click()} disabled={!!waiting}><Camera size={18}/>Take photo</button>
    <button class="outline" onclick={()=>library.click()} disabled={!!waiting}><Images size={18}/>Choose image</button>
  </div>
  <input type="file" hidden accept="image/*" capture="environment" bind:this={camera} aria-label="Take meal photo" onchange={pick}/>
  <input type="file" hidden accept="image/*" bind:this={library} aria-label="Meal image" onchange={pick}/>
  <label>Food description (optional)
    <input bind:value={hint} type="text" maxlength="160" placeholder="Chicken biryani with raita" disabled={!!waiting}/>
  </label>
  {#if saveMatches}
    <PhotoPreferences matches={photoMatches} {commit} disabled={busy||!!waiting}/>
    {#if preferenceError}<small role="alert">{preferenceError}</small>{/if}
  {/if}
  <small>Up to 10 meal photos a day per account. Resets at midnight UTC. Each submission for analysis counts, including retries.</small>
  <small>Only <b>Send to OpenAI</b> shares the resized photo and description. OpenAI may keep them for safety checks. WellnessLog does not save your photo. It counts submissions and saves foods and matches you confirm. <a href="https://developers.openai.com/api/docs/guides/your-data/" rel="noreferrer" target="_blank">Data policy</a></small>
  {#if waiting}<small role="status">{waiting}</small>{/if}
  {#if problem}<small role="alert">{problem}</small>{/if}
  <div class="saveFoot">
    <button onclick={back}>{waiting?"Cancel":"Back"}</button>
    <button class="bright" disabled={!!waiting||!photo||busy||!writable} onclick={scan}>Send to OpenAI</button>
  </div>
{:else}
  <div class="summary" aria-live="polite">
    <img src={photo} alt="Meal to review"/>
    {#if !hasEstimate}
      <div class="resolve">
        {#if !rows.length}
          <b>Add a food</b><small>Add a food below to calculate nutrition.</small>
        {:else if rows.some(row=>row.editing)}
          <b>Choose a match</b><small>Select a food or recipe below to see nutrition.</small>
        {:else}
          <b>Choose a portion</b>
          {#if rows.length===1 && rows[0].food?.per100?.calories}
            <small>{foodTitle(rows[0].food)} · {display(rows[0].food.per100.calories)} kcal per 100 g</small>
          {:else}
            <small>Set the amount below to see nutrition.</small>
          {/if}
        {/if}
      </div>
    {:else}
      <div>
        {#if oneRecipe}
          <small>Recipe estimate · {display(entries[0].servings)} {portionUnit(rows[0].food,entries[0].servings)}</small>
        {:else}
          <small>{incomplete?"Partial estimate":"Photo estimate"} · {share*100}% of plate</small>
        {/if}
        <strong>{display(amounts.calories)} kcal</strong>
        <div class="macros">
          <span>Protein<b>{display(amounts.protein)} g</b></span>
          <span>Carbs<b>{display(amounts.carbs)} g</b></span>
          <span>Fiber<b>{display(amounts.fiber)} g</b></span>
          <span>Fat<b>{display(amounts.fat)} g</b></span>
        </div>
      </div>
    {/if}
  </div>
  {#if original?.calories && (reviewing||history.length||rows.some(r=>r.measure==="fixed")||share!==1||amounts.calories!==original.calories)}
    <small>{original.recipe?"Original estimate":"Original photo"} · {original.partial?"Matched items":"Full plate"} · {display(original.calories)} kcal · {display(original.protein)} g protein</small>
  {/if}
  {#if reviewing}
    <RefineMeal {rows} {share} {catalog} review={reviewKey} {apply} cancel={()=>reviewing=false}/>
  {:else}
  <EstimateRange {rows} {share} {catalog}/>
  <div class="line">
    <button class="green" disabled={busy||!rows.length||!writable} onclick={()=>reviewing=true}>Refine estimate</button>
    {#if history.length}<button disabled={busy} onclick={undo}>Undo refinement</button>{/if}
  </div>
  <div class="when">
    <label>Meal<select bind:value={slot} disabled={busy}>{#each mealNames as name}<option>{name}</option>{/each}</select></label>
    <small>{date}</small>
    {#if date>today}<small>Planned</small>
    {:else}
      <div class="seg" role="group" aria-label="Meal status">
        <button disabled={busy} onclick={()=>planned=false} aria-pressed={!planned}>Eaten</button>
        <button disabled={busy} onclick={()=>planned=true} aria-pressed={planned}>Planned</button>
      </div>
    {/if}
  </div>
  <div class="foods">
    <b>Review the plate</b>
    {#if !oneRecipe}<small>Check portions and add any missing sides or oil. Missing nutrient values are unknown.</small>{/if}
    {#each rows as row,i (row)}
      <div class="food">
        <div class="line">
          <b>{row.guess.name || "Additional food"}{row.guess.uncertain?" · Check estimate":""}</b>
          <button disabled={busy} aria-label={"Remove "+(row.guess.name||"food")} onclick={()=>{rows.splice(i,1);accepted=false}}><X size={16}/></button>
        </div>
        {#if row.food && !row.editing}
          <div class="evidence">
            <span class={evidence(row).level}>{evidence(row).title}</span>
            {#if row.guess.preparation}<small>{row.guess.preparation}</small>{/if}
          </div>
        {/if}
        {#if row.editing}
          <input type="search" bind:value={row.query} disabled={busy} placeholder="Find a food or recipe" aria-label={"Find match for "+(row.guess.name||"additional food")}/>
          {#if row.query.trim()}
            <div class="results">
              {#each photoOptions(row,catalog,saved) as food}
                <button disabled={busy} onclick={()=>{choose(row,food);accepted=false}}>{foodTitle(food)}
                  <small>{source(food)}{food.nutrients?.calories?" · "+display(food.nutrients.calories)+" kcal per "+(recipeServing(food)?"serving":food.portion):food.per100?.calories?" · "+display(food.per100.calories)+" kcal per 100 g":""}</small>
                  {#if food.reviewOnly}<small>Use as a base only. Check toppings and preparation.</small>{/if}
                </button>
              {:else}<small>No match. Try a shorter name or choose a similar food.</small>{/each}
            </div>
          {/if}
          {#if row.food}<button disabled={busy} onclick={()=>row.editing=false}>Keep {foodTitle(row.food)}</button>{/if}
        {:else}
          <div class="portion">
            <button class="change" disabled={busy} onclick={()=>{row.query=row.guess.name||row.food.name;row.editing=true;accepted=false}}>
              <span>{foodTitle(row.food)}</span>
              <small>{source(row.food)} · Change</small>
            </button>
            <label>{recipeServing(row.food)?"Servings":unit(row.food)==="servings"?row.food.portion:unit(row.food)}
              <input type="number" min="0.01" max={unit(row.food)==="g"?5000:100} inputmode="decimal" step="any"
                aria-label={row.food.name+" in "+unit(row.food)} bind:value={row.amount} oninput={()=>row.measure="fixed"} disabled={busy}/>
            </label>
          </div>
          {#if row.food.ai}
            <small>No reliable database match. Review the estimated calories, macros and weight. Micronutrients are unknown.</small>
          {:else if row.food.basis}
            <small>Estimated from {row.food.fdcId?"USDA ":""}{row.food.basis}. Check the portion.</small>
          {:else if recipeServing(row.food) && row.measure==="recipe" && row.amount===1}
            <small>Using 1 recipe serving for the full plate. Adjust servings if needed.</small>
          {:else if row.measure==="listed" && row.amount===1}
            <small>Using the listed portion ({row.food.portion}) for the full plate. Adjust the amount if needed.</small>
          {:else if row.measure==="saved" && row.amount===1}
            <small>Using 1 saved serving ({row.food.portion}) for the full plate. Adjust the amount if needed.</small>
          {/if}
          {#if row.adjustment}
            <small>Last swap · {display(row.amount*row.adjustment.ratio)} g of {row.adjustment.minus} replaced with {row.adjustment.plus}</small>
          {/if}
          {#if row.preparation}<small>{row.preparation.style} preparation · {row.preparation.deltaPerUnit>0?"+":""}{display(row.amount*row.preparation.deltaPerUnit)} g cooking fat</small>{/if}
          {#if row.parts}
            <details>
              <summary>{row.parts.length} estimated ingredients</summary>
              {#each currentParts(row) as part}
                <div class="line"><span>{part.food.name}</span><b>{display(part.grams)} g</b></div>
              {/each}
            </details>
          {/if}
          {#if row.food.reviewOnly}<small>Base food only. Add any toppings or extra ingredients separately.</small>{/if}
          {#if saveMatches}
            <PhotoPreferences {row} matches={photoMatches} {commit} disabled={busy||!writable}/>
          {/if}
          <MealPortions food={row.food} missing={!entries[i]} {busy}
            select={amount=>{row.amount=amount;row.measure="fixed";accepted=false}}/>
        {/if}
      </div>
    {/each}
    {#if rows.length<12}
      <button class="green" disabled={busy} onclick={()=>rows.push(identify({name:"",grams:null,cups:null},catalog,saved))}>+ Add missing food</button>
    {/if}
  </div>
  <div class="when">
    <b>{planned?"Planned share":"How much did you eat?"}</b>
    <div class="seg" role="group" aria-label="Share of plate">
      {#each [0.25,0.5,0.75,1] as f,i}
        <button aria-pressed={share===f} disabled={busy} onclick={()=>share=f}>{["¼","½","¾","All"][i]}</button>
      {/each}
    </div>
  </div>
  {#if extra.length}
    <details><summary>More nutrients</summary>
      {#each extra as n}
        <div class="line"><span>{n.name}</span><span>{display(amounts[n.key])} {n.unit}</span></div>
      {/each}
    </details>
  {/if}
  {#if preferenceError}<small role="alert">{preferenceError}</small>{/if}
  {#if needsReview}
    <label class="confirm"><input type="checkbox" checked={reviewed===aiReview} disabled={busy||incomplete}
      onchange={e=>reviewed=e.currentTarget.checked?aiReview:""}/>I reviewed the AI nutrition estimate and portion.</label>
  {/if}
  {#if saveRecipe}
    <details>
      <summary>Save the full plate to My Recipes</summary>
      <small>Save the reviewed foods as one serving. Your diary will use the share you choose above.</small>
      <label>Recipe name<input maxlength="120" bind:value={recipeName} disabled={busy}/></label>
      <button class="green" disabled={!ready||!recipeName.trim()||recipeName.trim()===savedAs} onclick={remember}>Save recipe</button>
      {#if problem}<small role="alert">{problem}</small>{/if}
      {#if savedAs}<small role="status">Saved {savedAs} in My Recipes.</small>{/if}
    </details>
  {/if}
  {#if overlaps.length}
    <label class="confirm"><input type="checkbox" bind:checked={accepted}/>{overlaps.join(", ")} may already count as supplements. Count these extra servings.</label>
  {/if}
  {#if error}<small role="alert">{error}</small>{/if}
  <div class="saveFoot">
    <button disabled={busy} onclick={()=>review=false}>Back</button>
    <button disabled={busy} onclick={close}>Cancel</button>
    <button class="bright" disabled={!ready} onclick={()=>{if(ready)save(entries)}}>{planned?"Plan meal":"Log meal"}</button>
  </div>
  {/if}
{/if}

<style>
  input[hidden]{display:none}
  .preview,.summary{background:var(--bg);padding:14px;border-radius:14px}
  .preview{display:grid;justify-items:center;text-align:center;gap:8px}
  .evidence{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
  .evidence span{padding:4px 9px;border:1px solid currentColor;font-size:.76rem;font-weight:600;border-radius:16px}
  .evidence .saved{color:var(--accent)}
  .evidence .estimated{color:#f7d57e}
  .evidence .ai{color:#ffb291}
  .preview :global(svg),.summary strong,.change small,summary{color:var(--accent)}
  .preview img{width:100%;max-height:210px;object-fit:contain}
  .pair,.when,.line,.portion,.macros,.confirm{display:flex;gap:8px;align-items:center;justify-content:space-between}
  .pair,.when,.macros,.saveFoot{flex-wrap:wrap}
  .pair button{flex:1}
  label,.change,.foods,.food{display:grid;min-width:0;gap:5px;grid-template-columns:minmax(0,1fr)}
  label,.change{font-size:.9rem}
  label input:not([type=checkbox]),select,.food input[type=search]{width:100%;min-width:0;font-size:1rem}
  label.confirm{display:flex;color:var(--orange)}
  .confirm input{width:18px;flex:none}
  .summary{display:grid;grid-template-columns:24% minmax(0,1fr);align-items:center;gap:12px}
  .summary img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px}
  .summary strong{display:block;font-size:1.6rem}
  .resolve{display:grid;gap:5px}
  .macros{font-size:.8rem}
  .macros b{display:block;font-size:.9rem}
  .food{border-bottom:1px solid var(--edge);padding:4px 0 12px;overflow-wrap:anywhere}
  .line button{padding:5px;min-width:40px}
  .change{white-space:normal;text-align:left;padding:4px 0;overflow-wrap:anywhere}
  .portion label{flex:0 0 31%}
  .results{max-height:175px;overflow:auto}
  .results button{width:100%;display:grid;gap:4px;text-align:left;white-space:normal;border-bottom:1px solid var(--edge)}
  .results button small{color:var(--accent)}
  details .line{margin-top:8px}
  summary{cursor:pointer}
  a{color:inherit}
  [role=alert]{color:var(--orange)}
  @media(max-width:410px){
    .summary{grid-template-columns:20% minmax(0,1fr);padding:10px}
    .pair button,.saveFoot button{font-size:.83rem;padding-inline:8px}
    .when .seg{width:100%}
  }
</style>
