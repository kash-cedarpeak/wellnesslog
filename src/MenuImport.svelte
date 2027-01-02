<script>
  import {onDestroy} from "svelte";
  import {request} from "./api.js";
  import {foodTitle} from "./nutrition.js";

  let {review, loading=$bindable(false)}=$props();
  let url=$state(""), error=$state(""), choices=$state([]);
  const controller=new AbortController();
  onDestroy(()=>controller.abort());

  function choose(food) {
    const sizes=choices.filter(item=>item.name===food.name && item.restaurant===food.restaurant && item.portion);
    choices=[];
    review(food,sizes);
  }
  async function read() {
    if (loading || !url.trim()) return;
    error=""; loading=true;
    try {
      const items=await request("nutrition/menu",{url:url.trim()},controller.signal);
      if(controller.signal.aborted)return;
      if(!Array.isArray(items) || !items.length)throw Error();
      if(items.length===1)choose(items[0]);
      else choices=items;
    } catch(e) {
      if(controller.signal.aborted)return;
      error=({
        400:"Use a public menu item link starting with https://.",
        422:"No readable nutrition found. Try a single menu item link or fill in the amounts below.",
        429:"The importer is busy. Try again in a moment.",
        502:"The restaurant page couldn’t be opened. Try a public item link or fill in the amounts below."
      })[e.status] || (e.status?e.message:"Couldn’t read that page. Try again or enter the amounts manually.");
    } finally {
      loading=false;
    }
  }
</script>

<div class="menuImport">
  <div class="linkRow">
    <label>Restaurant Nutrition Link
      <input inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="https://…" maxlength="3072" bind:value={url} disabled={loading}
        oninput={()=>{choices=[];error=""}}
        onkeydown={event=>{
          if(event.key==="Enter" && !event.isComposing){event.preventDefault();read()}
        }}/>
    </label>
    {#if url.trim()}
      <button type="button" class="outline" aria-label="Import nutrition" disabled={loading}
        onclick={read}>{loading?"Importing…":"Import"}</button>
    {/if}
  </div>
  {#if error}<small role="alert">{error}</small>{/if}
  {#if choices.length}
    <strong>Choose a serving</strong>
    <div class="servings">
      {#each choices as food}
        <button type="button" class="choice" onclick={()=>choose(food)}>
          <span>{foodTitle(food) || "Menu item"}
            <small>{food.portion || "Check serving size"}{food.nutrients.calories!=null?" · "+food.nutrients.calories+" kcal":""}</small>
          </span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .menuImport {display:grid;gap:10px;min-width:0}
  .linkRow {display:flex;align-items:end;gap:8px}
  label {flex:1;min-width:0}
  input {width:100%;min-width:0}
  .linkRow button {white-space:nowrap}
  .servings {max-height:28dvh;overflow:auto;display:grid;gap:6px}
  .choice {width:100%;text-align:left;overflow-wrap:anywhere;background:var(--bg);padding:12px}
  .choice small {display:block;margin-top:4px}
</style>
