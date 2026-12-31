<script>
  import EstimateRange from "./EstimateRange.svelte";
  import {basePreparation,canPrepare,oilStyles,preparation,reviewFlags,swapFood,swapFor} from "./mealAdjust.js";
  import {onDestroy} from "svelte";
  import {request} from "./api.js";
  import {cupGrams, serving, totals, unit} from "./plate.js";
  import {ingredient, partOptions, emptyPart, currentParts, fromParts, fitted, weight, portionChange, correctionFor, portionUnit} from "./mealRefine.js";

  let {rows,share,catalog,review,apply,cancel}=$props();
  let index=$state(0), text=$state(""), mode=$state(""), note=$state(""), problem=$state("");
  let amount=$state(null), fraction=$state(null), cups=$state(null), parts=$state([]);
  let pending=$state(false), followup=$state("");
  const controller=new AbortController();
  onDestroy(()=>controller.abort());

  const row=$derived(rows[index]);
  const name=r=>r.food?.name||r.guess.name||"Additional food";
  let swapGrams=$state(0), style=$state("Regular"), acknowledged=$state("");
  const target=$derived(amount==null?row:{...row,amount,measure:cups?"cups":"fixed"});
  const local=$derived(portionChange(text,row));
  const swap=$derived(swapFor(basePreparation(target),local?.rest||text,catalog));
  const needsAI=$derived(!swap&&(!local||!!local.rest));
  const listMode=$derived(["ingredients","add","replace"].includes(mode));
  const grams=$derived(parts.reduce((s,p)=>s+(p.grams||0),0));
  const candidate=$derived.by(()=>{
    if(listMode){
      const result=fromParts(target,parts,mode);
      if(result&&mode==="ingredients")result.measure=target.measure;
      return result;
    }
    if(mode==="swap")return swapFood(basePreparation(target),swap,swapGrams);
    return target;
  });
  const adjustable=$derived(["ingredients","swap","fat"].includes(mode)&&canPrepare(candidate));
  const changed=$derived(adjustable?preparation(candidate,style,catalog):candidate);
  const draft=$derived(mode==="add"?[...rows,changed]:rows.map((r,i)=>i===index?changed:r));
  const before=$derived(rows.map(r=>serving(r,share,"Lunch",false)));
  const after=$derived(draft.map(r=>r&&serving(r,fraction??share,"Lunch",false)));
  const valid=$derived(!!mode&&!!changed&&!!after[index]&&draft.length<=12&&
    (mode!=="add"||!rows.some(r=>r.food?.fdcId===changed.food.fdcId)));
  const fmt=n=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:1});
  const summary=r=>r?.food&&r.amount>0?fmt(r.amount)+" "+portionUnit(r.food,r.amount):"Check portion";
  const metrics=[["calories","Calories"],["protein","Protein (g)"],["carbs","Carbs (g)"],["fat","Fat (g)"],["fiber","Fiber (g)"]];
  const initial=$derived(totals(before)), revised=$derived(totals(after));
  const cup=$derived(cupGrams(row.food));
  const flags=$derived(valid&&["swap","ingredients","replace"].includes(mode)?reviewFlags(target,changed,text):[]);
  const flagKey=$derived(flags.length?JSON.stringify([flags,revised]):"");
  const canApply=$derived(valid&&(!flagKey||acknowledged===flagKey));

  function clear(){
    parts=[];problem=mode=note=acknowledged="";amount=fraction=cups=null;
    style="Regular";swapGrams=0;
  }
  function manual(){
    clear();
    mode="ingredients";
    parts=currentParts(row);
    if(!parts.length && row.guess.ingredients?.length && !row.food?.saved)
      parts=row.guess.ingredients.map(p=>ingredient(p,catalog));
    if(!parts.length)parts=[emptyPart()];
    note="Include every ingredient in this dish. This replaces the whole dish.";
  }
  function simple(change){
    clear();
    if(change.error){problem=change.error;return}
    amount=change.amount??null;fraction=change.share??null;cups=change.cups??null;
    if(change.consumed&&share!==1){
      // The field stores a served portion. Keep the existing plate share for sides.
      amount=Math.round(amount/share*100)/100;
      cups=null;
      if(!serving({...row,amount},share,"Lunch",false)){clear();problem="Check the plate share and amount.";return}
    }
    mode="portion";
  }
  function quick(s){
    text=s;problem=followup="";
    const result=portionChange(s,row);
    if(result&&!result.rest)simple(result);
  }
  async function propose(){
    if(!text.trim()||pending)return;
    if(!needsAI){
      simple(local||{});
      if(swap&&!problem){
        style=row.preparation?.style??"Regular";
        swapGrams=swap.grams;
        mode="swap";
      }
      return;
    }
    clear();
    if(local){simple(local);mode="";if(problem)return}
    const change=local?.rest||text.trim();
    const correction=correctionFor(amount===null?row:{...row,amount},change);
    if(!correction.dish){problem="Select a dish first.";return}
    pending=true;
    try{
      const result=await request("nutrition/refine",{consent:true,review,correction},controller.signal);
      if(controller.signal.aborted)return;
      if(result.mode==="clarify"){
        followup=result.note;
        return;
      }
      followup="";
      mode=result.mode;
      note=result.note;
      parts=result.parts.map(p=>ingredient(p,catalog));
      if(mode==="ingredients"&&weight(target))parts=fitted(parts,weight(target));
    }catch(err){
      if(!controller.signal.aborted)problem=err.message;
    }finally{pending=false}
  }
  function adjustFat(next){
    if(!mode){clear();text=followup="";mode="fat"}
    style=next;
  }
  function addFat(){
    const existing=parts.find(p=>p.food?.fdcId===2710180);
    if(existing)existing.grams=Math.round((existing.grams+4.7)*100)/100;
    else parts.push(ingredient({name:"Vegetable oil",grams:4.7},catalog));
  }
</script>

{#snippet fatPicker(base)}
  <div class="fat">
    <b>Cooking fat</b>
    <div role="group" aria-label="Cooking fat" class="seg">
      {#each oilStyles as option}
        <button disabled={pending||!preparation(base,option,catalog)}
          aria-pressed={(mode?style:row.preparation?.style??"Regular")===option}
          onclick={()=>adjustFat(option)}>{option}</button>
      {/each}
    </div>
    {#if mode&&changed?.preparation}
      {#if mode==="ingredients"}<small>The editable weights show the Regular recipe. The final estimate includes the selected adjustment.</small>{/if}
      <small>{changed.preparation.style} · {fmt(Math.abs(changed.preparation.deltaPerUnit*changed.amount))} g {changed.preparation.deltaPerUnit>0?"more":"less"} cooking fat for the full portion. {base.parts?"Other ingredients scale to keep the weight fixed.":""}</small>
    {:else}
      <small>Regular uses the existing estimate. Light and Rich adjust by up to 1 tsp per {weight(base)?"375 g":"serving"}.</small>
    {/if}
    {#if mode&&!changed}<small role="alert">Choose Regular or review the ingredients.</small>{/if}
  </div>
{/snippet}

<div class="refine">
  <div class="line"><h3>Refine estimate</h3><button onclick={cancel}>Cancel</button></div>
  {#if !mode}
    {#if rows.length>1}
      <label>Food to adjust
        <select bind:value={index} disabled={pending} onchange={()=>{followup=problem=text=""}}>
          {#each rows as r,i}<option value={i}>{name(r)} · {summary(r)}</option>{/each}
        </select>
      </label>
    {:else}
      <b>{name(row)} · {summary(row)}</b>
    {/if}
    {#if cup}<small>1 cup ≈ {fmt(cup)} g for this dish</small>{/if}
    {#if share!==1}<small>Adjust the full serving. Your current share is {share*100}%.</small>{/if}
    <label>What would you change?
      <input maxlength="240" placeholder={cup?"About two cups":"More rice and less chicken"} disabled={pending}
        bind:value={text} oninput={()=>problem=""}/>
    </label>
    <div class="chips">
      {#if cup||unit(row.food??{})==="cups"}
        <button disabled={pending} onclick={()=>quick("About two cups")}>About 2 cups</button>
      {/if}
      <button disabled={pending} onclick={()=>quick("Half the plate")}>Half the plate</button>
      {#if swapFor(row,"More rice and less chicken",catalog)}
        <button disabled={pending} onclick={()=>quick("More rice and less chicken")}>More rice, less chicken</button>
      {/if}
      <button disabled={pending} onclick={()=>quick("Estimate the ingredients, including likely cooking fat")}>Suggest ingredients</button>
      {#if row.parts&&swapFor(row,"More chicken and less rice",catalog)}
        <button disabled={pending} onclick={()=>quick("More chicken and less rice")}>More chicken, less rice</button>
      {/if}
    </div>
    {#if followup}<small role="status">{followup} Add the detail to your correction.</small>{/if}
    {#if needsAI&&text.trim()}
      <small>Send only the selected dish, portion, existing ingredient amounts and correction to OpenAI. No photo. Up to 3 text requests within 30 minutes of a scan.</small>
    {/if}
    {#if problem}<small role="alert">{problem}</small>{/if}
    <button class="bright" disabled={!text.trim()||pending||(needsAI&&!review)} onclick={propose}>
      {pending?"Estimating ingredients…":needsAI&&text.trim()?"Send text to OpenAI":"Preview change"}
    </button>
    {#if canPrepare(row)}{@render fatPicker(row)}{/if}
    <button class="green" disabled={pending} onclick={manual}>{row.parts?"Edit ingredients":"Enter ingredients manually"}</button>
  {:else}
    {#if mode==="swap"&&swap}
      <div class="swap">
        <label>Replace {swap.minus.name} with {swap.plus.name}
          <b>{swapGrams} g each · {summary(target)} total</b>
          <input type="range" aria-label="Grams to swap" min="1" max={swap.max} step="1" bind:value={swapGrams}/>
        </label>
        <small>{target.parts?"Using the reviewed ingredients.":"Estimated exchange within the original dish. The photo cannot tell us the exact ingredient weights."}</small>
        <small>Less · {swap.minus.food.name}<br/>More · {swap.plus.food.name}</small>
      </div>
      {#if !changed}<small role="alert">This swap exceeds the estimated nutrients. Try a smaller amount.</small>{/if}
    {/if}
    {#if listMode}
      <b>{mode==="add"?"Add a side":mode==="replace"?"Replace food":"Ingredient breakdown"} · {name(row)}</b>
      <small>{note}</small>
      <small>Check all estimates and matches. Weights are for the full serving before your plate share.</small>
      {#each parts as part,i (part)}
        <div class="part">
          {#if part.editing}
            <label>Find ingredient
              <input type="search" bind:value={part.query} placeholder="Search foods" aria-label={"Find ingredient "+(i+1)}/>
            </label>
            {#if part.query.trim()}
              <div class="hits">
                {#each partOptions(part.query,catalog) as food}
                  <button onclick={()=>{part.food=food;part.editing=false;part.name=food.name}}>{food.name}</button>
                {:else}<small>Try a shorter name or remove this item.</small>{/each}
              </div>
            {/if}
            {#if part.food}<button onclick={()=>part.editing=false}>Keep {part.food.name}</button>{/if}
          {:else}
            <button class="match" onclick={()=>{part.query=part.name;part.editing=true}}>
              {#if part.name!==part.food.name}<small>{part.name} · Suggested match</small>{/if}
              <span>{part.food.name}</span><small>USDA {part.food.fdcId} · Change</small>
            </button>
          {/if}
          <div class="line">
            <label>Grams
              <input type="number" min="0.1" max="5000" step="any" inputmode="decimal" bind:value={part.grams}
                aria-label={"Grams for "+(part.name||"ingredient "+(i+1))}/>
            </label>
            {#if mode==="ingredients"}<button onclick={()=>parts.splice(i,1)}>Remove</button>{/if}
          </div>
        </div>
      {/each}
      {#if mode==="ingredients"}
        <div class="chips">
          <button disabled={parts.length>=10} onclick={()=>parts.push(emptyPart())}>+ Ingredient</button>
          <button disabled={parts.length>=10} onclick={addFat}>+ 1 tsp oil (~4.7 g)</button>
        </div>
        <div class="line"><b>Total {fmt(grams)} g</b>
          {#if weight(target)&&grams>0&&Math.abs(grams-weight(target))>.01}
            <button onclick={()=>parts=fitted(parts,weight(target))}>Scale to {fmt(weight(target))} g</button>
          {/if}
        </div>
      {/if}
      {#if !changed}<small role="alert">Match each ingredient once and check the weights. Total must be between 0.1 and 5,000 g.</small>
      {:else if !valid}<small role="alert">Check for duplicate foods, missing portions or a full plate (12 foods).</small>{/if}
    {/if}
    {#if adjustable}{@render fatPicker(candidate)}{/if}
    {#if mode==="portion"&&fraction!=null}
      <b>Plate share · {share*100}% → {fraction*100}%</b>
    {:else if mode!=="add"}
      <b>{name(row)} · {summary(row)} → {cups&&cup&&changed?.amount===amount?fmt(cups)+" cups ≈ ":""}{summary(changed)}</b>
    {/if}
    {#if share!==1&&amount&&mode!=="add"&&changed}
      <small>Your share · {fmt(changed.amount*share)} {unit(changed.food)}</small>
    {/if}
    {#if valid}
      <div class="compare" aria-live="polite">
        <div class="tr"><b>{before.includes(null)||after.includes(null)?"Partial plate":"Your share"}</b><small>Before</small><small>After</small></div>
        {#each metrics as [key,title]}
          <div class="tr"><span>{title}</span><span>{fmt(initial[key])}</span><b>{fmt(revised[key])}</b></div>
        {/each}
      </div>
    {/if}
    {#if valid}<EstimateRange rows={draft} share={fraction??share} {catalog}/>{/if}
    {#if flags.length}
      <div class="warning" role="alert">
        <b>Check this change</b>
        {#each flags as flag}<span>{flag}</span>{/each}
        <label class="ack"><input type="checkbox" checked={acknowledged===flagKey}
          onchange={e=>acknowledged=e.currentTarget.checked?flagKey:""}/>I reviewed the change</label>
      </div>
    {/if}
    <div class="line">
      <button onclick={clear}>Back</button>
      <button class="bright" disabled={!canApply} onclick={()=>{if(canApply)apply(draft,fraction??share)}}>Use estimate</button>
    </div>
  {/if}
</div>

<style>
  .refine,.part,.match,label,.hits,.compare{display:grid;gap:9px;min-width:0;grid-template-columns:minmax(0,1fr)}
  .refine{gap:12px;overflow-wrap:anywhere}
  .swap,.fat,.warning{display:grid;gap:7px;min-width:0}
  .fat .seg{width:100%}
  .fat button{flex:1;min-width:0;padding-inline:3px}
  .swap b{color:var(--accent)}
  .warning{background:var(--bg);padding:12px;border-radius:12px;font-size:.9rem}
  .warning b{color:var(--orange)}
  .ack{display:flex;align-items:center;gap:8px;min-height:40px}
  .ack input{width:18px;height:18px}
  .line,.chips{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
  .line{justify-content:space-between}
  .line h3{margin:0}
  .line label{display:flex;align-items:center}
  input,select{width:100%;min-width:0;font-size:1rem}
  .line input{width:105px}
  .part,.compare{background:var(--bg);border-radius:14px;padding:12px}
  .part button,.chips button{white-space:normal;text-align:left;font-size:.9rem}
  .match{padding:0;gap:3px}
  .match small,.compare .tr:not(:first-child) b{color:var(--accent)}
  .chips button{padding:7px 10px;border-radius:20px;border:1px solid var(--edge)}
  .hits{max-height:160px;overflow:auto}
  .hits button{justify-content:start;overflow-wrap:anywhere;border-bottom:1px solid var(--edge)}
  .tr{display:grid;grid-template-columns:1.45fr 1fr 1fr;gap:6px;font-variant-numeric:tabular-nums}
  .tr :not(:first-child){text-align:right}
  [role=alert]{color:var(--orange)}
</style>
