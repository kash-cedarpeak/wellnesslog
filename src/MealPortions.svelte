<script>
  import {portionOptions,unit} from "./plate.js";

  let {food,missing,busy,select}=$props();
  let expanded=$state(false);
  const sizes=$derived(portionOptions(food));
  const grams=$derived(unit(food)==="g");
  const fmt=n=>n.toLocaleString("en-US",{maximumFractionDigits:1});
</script>

{#if sizes.length && (missing || food.per100)}
  <div class="sizes">
    {#if missing}
      <small>{grams?"Choose the portion on the plate or enter grams.":"Choose a portion or enter the amount above."}</small>
    {:else}
      <button class="green toggle" disabled={busy} aria-expanded={expanded} onclick={()=>expanded=!expanded}>{expanded?"Hide portion sizes":"Choose portion size"}</button>
    {/if}
    {#if missing || expanded}
      {#each sizes as size}
        <button class="size" disabled={busy} onclick={()=>{select(size.amount);expanded=false}}>
          <span>{size.label}</span>
          <small>
            {#if grams && size.label!==size.amount+" g"}{fmt(size.amount)} g{/if}
            {#if size.calories>0}{grams && size.label!==size.amount+" g"?" · ":""}{fmt(size.calories)} kcal{/if}
          </small>
        </button>
      {/each}
    {/if}
  </div>
{:else if missing}
  <small role="alert">Check the amount served or remove this food.</small>
{/if}

<style>
  .sizes{display:grid;gap:6px;min-width:0}
  .size{display:flex;gap:4px 10px;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:10px 12px;min-height:44px;
    border:1px solid var(--edge);border-radius:12px;white-space:normal;text-align:left;font-size:.9rem}
  .size small{color:var(--accent)}
  .toggle{justify-self:start;padding:6px 0;font-size:.9rem}
</style>
