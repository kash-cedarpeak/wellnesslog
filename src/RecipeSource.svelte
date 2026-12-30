<script>
  import {onDestroy} from "svelte";
  import {request} from "./api.js";
  import {cookingSteps,recipeLink} from "./recipeDetails.js";

  let {sourceUrl=$bindable(),fetchingSteps=$bindable(false),busy=false,filled=false,imported}=$props();
  let message=$state(""),controller;
  const link=$derived(recipeLink(sourceUrl));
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
      if(!found.length){message="No cooking steps found. Check the link or write your own steps.";return}
      imported(found,recipeLink(link,true));
    }catch{
      if(!current.signal.aborted)message="Couldn’t read steps from that page. Check the link or add your own steps.";
    }finally{
      if(!current.signal.aborted){controller=undefined;fetchingSteps=false}
    }
  }
</script>

<label>Source link
  <input type="url" placeholder="https://…" autocomplete="off" maxlength="2048" bind:value={sourceUrl} disabled={locked} oninput={()=>message=""}/>
</label>
{#if !filled && import.meta.env.MODE!=="demo"}
  <button class="green" disabled={locked||!link} onclick={loadSteps}>{fetchingSteps?"Reading steps…":"Import steps"}</button>
{/if}
{#if message}<small role="status">{message}</small>{/if}

<style>
  label{display:grid;gap:9px;min-width:0}
  input{width:100%;min-width:0}
  button{justify-self:start}
  small{color:var(--sub)}
</style>
