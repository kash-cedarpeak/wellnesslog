<script>
  import {untrack} from "svelte";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import X from "@lucide/svelte/icons/x";
  import RecipeSource from "./RecipeSource.svelte";
  import {recipeLink} from "./recipeDetails.js";

  let {sourceUrl=$bindable(),steps=$bindable(),notes=$bindable(),fetchingSteps=$bindable(),busy,editMethod}=$props();
  let expanded=$state(untrack(()=>editMethod)),imported=$state(false);
  const link=$derived(recipeLink(sourceUrl));
  const filled=$derived(steps.filter(s=>s.trim()).length);
  const locked=$derived(busy||fetchingSteps);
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
      <RecipeSource bind:sourceUrl bind:fetchingSteps {busy} {filled} imported={found=>{steps=found;imported=true}}/>
      {#if imported && filled}<small role="status">Review the imported steps before saving. Ingredients and nutrition are unchanged.</small>{/if}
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
  textarea{width:100%;min-width:0;resize:vertical;line-height:1.5}
  a{display:flex;align-items:center;gap:6px;color:var(--accent);overflow-wrap:anywhere;width:fit-content;max-width:100%}
  .tools{display:flex;align-items:center;gap:4px}
  .tools b{margin-right:auto}
  .tools button{padding:8px}
  small{color:var(--sub)}
</style>
