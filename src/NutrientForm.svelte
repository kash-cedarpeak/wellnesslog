<script>
  import { untrack } from "svelte";
  import { nutrients, presets, primary } from "./nutrition.js";

  let { name, saved, save, cancel, busy } = $props();
  let template = $derived(presets[name]);
  let product = $state(untrack(() => saved?.product ?? ""));
  let units = $state(untrack(() => saved?.units ?? 1));
  let daily = $state(untrack(() => saved?.daily));
  let amounts = $state(untrack(() => ({ ...saved?.nutrients })));
  let usingTemplate = $state(false);
  let ordered = $derived(nutrients.toSorted((a,b) =>
    Number(b.key === primary[name]) - Number(a.key === primary[name])));
  let selected = $derived(Object.fromEntries(Object.entries(amounts).filter(([,n]) => n != null && n > 0)));

  function useTemplate() {
    product = template.product;
    units = template.units;
    daily = undefined;
    amounts = { ...template.nutrients };
    usingTemplate = true;
  }
  function submit(event) {
    event.preventDefault();
    save({ name, product: product.trim(), units, daily, nutrients: selected });
  }
</script>

<form onsubmit={submit}>
  <h3>{name}</h3>
  {#if template}
    <div class="example">
      <div>
        <a href={template.source} target="_blank" rel="noreferrer">{template.product}</a>
        <small>{template.units} {template.unit} per serving · Check against your label</small>
      </div>
      <button type="button" class="outline" onclick={useTemplate} disabled={usingTemplate}>Use label</button>
    </div>
  {/if}
  <label>Product name (optional)<input maxlength="120" bind:value={product}/></label>
  <div class="quantities">
    <label>Units per serving<input type="number" min="0.0001" max="1000000" step="any" required bind:value={units}/></label>
    <label>Units per day<input type="number" min="0.0001" max="1000000" step="any" required placeholder="Enter amount" bind:value={daily}/></label>
  </div>
  <small>Use the same unit for both. For a 3-caplet serving and 1 caplet a day, enter 3 and 1.</small>
  <h3>Amounts per serving</h3>
  <small>Copy the nutrient amounts on the label. Leave unlisted nutrients blank. For vitamin D, 40 IU equals 1 mcg.</small>
  <div class="amounts">
    {#each ordered as n (n.key)}
      <label>{n.name}
        <span class="unit">
          <input aria-label={n.name + " (" + n.unit + ")"} type="number" step="any" min="0" max="1000000"
            placeholder="—" bind:value={amounts[n.key]}/>
          <span>{n.unit}</span>
        </span>
      </label>
    {/each}
  </div>
  <div class="saveFoot">
    {#if saved}
      <button type="button" disabled={busy} onclick={()=>save(null)}>Remove label</button>
    {/if}
    <button type="button" disabled={busy} onclick={cancel}>Cancel</button>
    <button type="submit" class="green" disabled={busy || !Object.keys(selected).length}>
      Save label
    </button>
  </div>
</form>

<style>
  form {display:grid; gap:14px; min-width:0; grid-template-columns:minmax(0,1fr)}
  .example {display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;
    background:var(--bg); border-radius:12px; padding:14px}
  a {color:var(--accent); text-underline-offset:3px}
  .example small {margin-top:6px}
  .quantities,.amounts {display:grid; gap:12px; grid-template-columns:repeat(2,minmax(0,1fr))}
  .amounts {align-items:end}
  label {display:grid; gap:6px; font-size:.86rem; min-width:0; color:inherit}
  input {width:100%; min-width:0; font-size:1rem}
  .unit {display:flex; align-items:center; gap:6px}
  .unit span {font-size:.77rem; color:var(--sub); max-width:35px}
  .saveFoot {flex-wrap:wrap; gap:5px}
  @media (min-width:700px) {.amounts {grid-template-columns:repeat(3,minmax(0,1fr))}}
  @media (max-width:540px) {.saveFoot {margin:0 -12px -12px; padding:10px 12px} .saveFoot button {padding:8px; font-size:.81rem}}
  @media (max-width:355px) {.amounts,.quantities {grid-template-columns:1fr}}
</style>
