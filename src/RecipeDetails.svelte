<script>
  import {untrack} from "svelte";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import RecipeSource from "./RecipeSource.svelte";
  import Modal from "./Modal.svelte";
  import {foodTitle} from "./nutrition.js";
  import {recipeLink} from "./recipeDetails.js";

  let {recipe,items,food,edit,log,close}=$props();
  let showSteps=$state(untrack(()=>!!recipe.steps?.length));
  const link=$derived(recipeLink(recipe.sourceUrl));
  let sourceUrl=$state(untrack(()=>link)),fetchingSteps=$state(false);
  const facts=$derived(food?.nutrients);
  const format=n=>n.toLocaleString("en-US",{maximumFractionDigits:2});
</script>

<Modal title="My Recipes" {close}>
  <div class="intro">
    <h3>{recipe.name}</h3>
    <div class="meta">
      <span>Makes {format(recipe.makes)} {recipe.makes===1?"serving":"servings"}</span>
      {#if link}
        <a href={link} target="_blank" rel="noopener noreferrer">Original recipe · {new URL(link).hostname.replace(/^www\./,"")} <ExternalLink size={14}/></a>
      {:else}
        <button class="green" onclick={()=>edit()}>Add source</button>
      {/if}
    </div>
  </div>
  {#if facts}
    <div class="facts">
      <small>Per serving</small>
      {#each [["calories"," kcal"],["protein"," g protein"],["carbs"," g carbs"],["fat"," g fat"],["fiber"," g fiber"]] as [key,unit]}
        {#if facts[key]!=null}<span><b>{format(facts[key])}</b>{unit}</span>{/if}
      {/each}
    </div>
  {/if}
  {#if recipe.notes}
    <div class="personal"><strong>My notes</strong><p>{recipe.notes}</p></div>
  {/if}
  <div class="sections" role="group" aria-label="Recipe sections">
    <button aria-pressed={!showSteps} onclick={()=>showSteps=false}>Ingredients ({items.length})</button>
    <button aria-pressed={showSteps} onclick={()=>showSteps=true}>Cooking steps{recipe.steps?.length?" ("+recipe.steps.length+")":""}</button>
  </div>
  {#if showSteps}
    {#if recipe.steps?.length}
      <ol>
        {#each recipe.steps as step,i}
          <li><span class="number" aria-hidden="true">{i+1}</span><p>{step}</p></li>
        {/each}
      </ol>
    {:else}
      <div class="directions">
        {#if import.meta.env.MODE!=="demo"}
          {#if !link}<p>No source link was saved. Paste the original recipe link to get the steps.</p>{/if}
          <RecipeSource bind:sourceUrl bind:fetchingSteps imported={(steps,url)=>edit({steps,sourceUrl:url})}/>
          <small>Review before saving. Your ingredients, servings and nutrition stay the same.</small>
        {/if}
        <button class="green" disabled={fetchingSteps} onclick={()=>edit({steps:[""]})}>Write my own steps</button>
      </div>
    {/if}
  {:else}
    <ul>
      {#each items as item}
        <li>{item.line??(format(item.servings)+" × "+item.portion+" · "+foodTitle(item))}</li>
      {/each}
    </ul>
  {/if}
  <div class="saveFoot">
    <button onclick={()=>edit()}>Edit recipe</button>
    <button class="bright" disabled={!food} onclick={log}>Log serving</button>
  </div>
</Modal>

<style>
  .intro{display:grid;gap:8px;min-width:0}
  h3,p,ul,ol{margin:0;overflow-wrap:anywhere}
  h3{font-size:1.22rem;line-height:1.25}
  .meta,.facts,a{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px}
  .meta,.facts,.personal{font-size:.89rem;color:var(--sub)}
  .meta button{padding:0}
  a{color:var(--accent);gap:6px;overflow-wrap:anywhere}
  .facts,.personal,.sections{background:var(--bg);border-radius:14px;padding:12px 14px}
  .facts small{width:100%;font-size:.85rem}
  .facts b,.personal strong{color:#e3e5eb}
  .personal p{margin-top:5px}
  .sections{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px}
  .sections button{font-size:.88rem;padding:10px 4px;color:var(--sub);border-radius:10px;line-height:1.3;white-space:normal}
  .sections [aria-pressed=true]{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
  ol,ul{padding:0;list-style:none}
  li{display:flex;align-items:flex-start;gap:12px;padding:14px 0;border-bottom:1px solid var(--edge);line-height:1.55}
  li:first-child{padding-top:0}
  li:last-child{border-bottom:none}
  .number{border-radius:50%;font-weight:600;font-size:.84rem;display:grid;place-items:center;flex:0 0 28px;height:28px;background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
  ul li{padding:10px 0}
  p{white-space:pre-wrap;line-height:1.55;color:#d7dce0}
  .directions{display:grid;gap:12px;font-size:.92rem}
  .directions small{color:var(--sub)}
  .directions button{justify-self:start}
  .saveFoot{flex-wrap:wrap}
</style>
