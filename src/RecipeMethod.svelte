<script>
  import {onDestroy,untrack} from "svelte";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import X from "@lucide/svelte/icons/x";
  import {request} from "./api.js";
  import {cookingSteps,recipeLink} from "./recipeDetails.js";

  let {sourceUrl=$bindable(),steps=$bindable(),notes=$bindable(),fetchingSteps=$bindable(),busy,editMethod}=$props();
  let expanded=$state(untrack(()=>editMethod)),message=$state(""),controller;
  const link=$derived(recipeLink(sourceUrl));
  const filled=$derived(steps.filter(s=>s.trim()).length);
  const locked=$derived(busy||fetchingSteps);
  onDestroy(()=>{
    if(controller){controller.abort();fetchingSteps=false}
  });

  // Existing recipes may have predated step import. Fetch only the directions
  // into this editor and never replace the user's matches, yield or notes.
  async function loadSteps(){
    if(!link||filled||locked)return;
    const current=new AbortController();
    controller=current;fetchingSteps=true;message="";
    try {
      const data=await request("nutrition/recipe",{url:link},current.signal);
      if(current.signal.aborted)return;
      const found=cookingSteps(data.recipeInstructions);
      if(!found.length){message="No usable cooking steps found. Add them below.";return}
      steps=found;
      message="Review the imported steps before saving. Ingredients and nutrition are unchanged.";
    }catch{
      if(!current.signal.aborted)message="Couldn’t read steps from that page. Check the link or add your own steps.";
    }finally{
      if(!current.signal.aborted){controller=undefined;fetchingSteps=false}
    }
  }
  function move(i,to){
    const copy=steps.slice();
    [copy[i],copy[to]]=[copy[to],copy[i]];
    steps=copy;
  }
</script>

<div class="method">
  {#if link}
    <a href={link} rel="noopener noreferrer" target="_blank">Original recipe · {new URL(link).hostname.replace(/^www\./,"")} <ExternalLink size={14}/></a>
  {/if}
  <details bind:open={expanded}>
    <summary>{link?"Cooking steps ("+filled+") & notes":"Source, cooking steps"+(filled?" ("+filled+")":"")+" & notes"}</summary>
    <div class="edit">
      <label>Source link
        <input type="url" placeholder="https://…" autocomplete="off" maxlength="2048" bind:value={sourceUrl} disabled={locked} oninput={()=>message=""}/>
      </label>
      {#if !filled && import.meta.env.MODE!=="demo"}
        <button class="green fetch" disabled={locked||!link} onclick={loadSteps}>{fetchingSteps?"Reading steps…":"Import steps"}</button>
      {/if}
      {#if message}<small role="status">{message}</small>{/if}
      <label>My notes
        <textarea rows="2" maxlength="1500" placeholder="What would you do differently next time?" bind:value={notes} disabled={locked}></textarea>
      </label>
      {#each steps as step,i}
        <div>
          <div class="tools">
            <b>Step {i+1}</b>
            <button aria-label={"Move step "+(i+1)+" up"} disabled={locked||!i} onclick={()=>move(i,i-1)}><ArrowUp size={16}/></button>
            <button aria-label={"Move step "+(i+1)+" down"} disabled={locked||i===steps.length-1} onclick={()=>move(i,i+1)}><ArrowDown size={16}/></button>
            <button aria-label={"Remove step "+(i+1)} disabled={locked} onclick={()=>steps.splice(i,1)}><X size={16}/></button>
          </div>
          <textarea rows="3" aria-label={"Step "+(i+1)} maxlength="2000" bind:value={steps[i]} disabled={locked}></textarea>
        </div>
      {/each}
      <button class="green" disabled={locked||steps.length>=60} onclick={()=>steps.push("")}>+ Add step</button>
    </div>
  </details>
</div>

<style>
  .method,.edit,label{display:grid;gap:9px;min-width:0}
  .method{padding:12px 14px;background:var(--bg);border-radius:14px;font-size:.92rem}
  .edit{margin-top:14px}
  summary{cursor:pointer;overflow-wrap:anywhere}
  input,textarea{width:100%;min-width:0}
  textarea{resize:vertical;line-height:1.5}
  a{display:flex;align-items:center;gap:6px;color:var(--accent);overflow-wrap:anywhere;width:fit-content;max-width:100%}
  .tools{display:flex;align-items:center;gap:4px}
  .tools b{margin-right:auto}
  .tools button{padding:8px}
  .fetch{justify-self:start}
  small{color:var(--sub)}
</style>
