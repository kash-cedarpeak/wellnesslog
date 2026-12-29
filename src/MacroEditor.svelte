<script>
  import { untrack } from "svelte";
  import Modal from "./Modal.svelte";
  import { checkHealth } from "./health.js";
  import {
    balanceMacros, defaultSplit, macroRanges, macroSource, planDetails, reductionStep,
    sameMacroSettings,
  } from "./macros.js";

  let { health, today, persist, close } = $props();
  const initial = untrack(() => planDetails(health, today));
  let split = $state({ ...initial.split });
  let reduction = $state(initial.reduction);
  let pending = $state(false), error = $state("");
  let settings = $derived({ ...split, reduction });
  let preview = $derived(planDetails({ ...health, macroSettings: settings }, today));
  // Hold the same starting point throughout a drag, even when it crosses a limit.
  let active, previous, start;
  function adjust(key, value) {
    if (key !== active) {
      previous = active;
      active = key;
      start = { ...split };
    }
    split = balanceMacros(start, key, value, previous);
  }
  function reset() {
    split = { ...defaultSplit };
    reduction = 0;
    active = previous = undefined;
    error = "";
  }
  async function save(event) {
    event.preventDefault();
    if (pending) return;
    pending = true;
    error = "";
    try {
      const next = { ...health };
      if (sameMacroSettings(settings, { ...defaultSplit, reduction: 0 })) delete next.macroSettings;
      else next.macroSettings = { ...settings };
      checkHealth(next);
      await persist($state.snapshot(next));
      close();
    } catch (e) {
      error = e.message || "Couldn’t save this plan. Try again.";
    } finally {
      pending = false;
    }
  }
</script>

<Modal title="Edit macro plan" close={()=>{ if (!pending) close(); }}>
  <form onsubmit={save} class="macroEditor">
    <section class="summary" aria-label="Daily calorie goal">
      <div>
        <small>Daily plan</small>
        <strong>{preview.amounts.calories.toLocaleString("en-US")}</strong> kcal
      </div>
      <div>
        <small>Est. maintenance</small>
        <b>{preview.maintenance.toLocaleString("en-US")}</b> kcal
      </div>
    </section>
    <div class="control calories">
      <div class="line">
        <label for="calorieCut">Calorie reduction</label>
        <b>{reduction ? "−" + reduction + " kcal/day" : "Maintain"}</b>
      </div>
      <input type="range" id="calorieCut" min="0" max={preview.maxReduction} step={reductionStep}
        bind:value={reduction} disabled={pending || !preview.maxReduction}
        aria-valuetext={reduction ? reduction + " fewer calories per day" : "Maintain"}
        style:--fill={(preview.maxReduction ? reduction / preview.maxReduction * 100 : 0) + "%"} />
      {#if preview.maxReduction}
        <div class="line ends"><span>0</span><span>{preview.maxReduction} kcal</span></div>
      {/if}
      {#if preview.maxReduction < 500}
        <small>The slider stops before lowering the plan below <a href="https://www.niddk.nih.gov/bwp" target="_blank" rel="noreferrer">1,000 kcal/day</a>.</small>
      {/if}
    </div>
    <section class="distribution" aria-label="Macro percentages">
      <div class="line"><h3>Macro split</h3><b>{split.protein + split.carbs + split.fat}%</b></div>
      <div class="track" aria-hidden="true">
        {#each macroRanges as item}
          <i style:flex={split[item.key]} style:background={item.color}></i>
        {/each}
      </div>
      <small>Move a slider and the others adjust to keep the total at 100%.</small>
    </section>
    {#each macroRanges as item (item.key)}
      <div class="control" style:--tone={item.color}>
        <div class="line">
          <label for={"share-" + item.key}>{item.name}</label>
          <span class="numbers">{preview.amounts[item.key]} g <b>{split[item.key]}%</b></span>
        </div>
        <input type="range" id={"share-" + item.key} disabled={pending}
          min={item.min} max={item.max} step="1" value={split[item.key]}
          aria-valuetext={split[item.key] + " percent, " + preview.amounts[item.key] + " grams"}
          style:--fill={((split[item.key] - item.min) / (item.max - item.min) * 100) + "%"}
          oninput={e=>adjust(item.key,e.currentTarget.valueAsNumber)} />
        <div class="line ends"><span>{item.min}%</span><span>{item.max}%</span></div>
      </div>
    {/each}
    <small>Sliders use <a href={macroSource} target="_blank" rel="noreferrer">adult macro ranges</a>. Grams update with your daily calories.</small>
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="buttons">
      <button type="button" disabled={pending} onclick={reset}>Reset</button>
      <button type="button" disabled={pending} onclick={close}>Cancel</button>
      <button class="bright" disabled={pending}>Save plan</button>
    </div>
  </form>
</Modal>

<style>
  :global(.sparkModal:has(.macroEditor)) {width:min(530px,96vw)}
  .macroEditor {display:grid; gap:15px; font-variant-numeric:tabular-nums; grid-template-columns:minmax(0,1fr)}
  .summary,.buttons,.line {display:flex; align-items:center; justify-content:space-between; gap:8px}
  .summary {background:var(--bg); padding:14px 16px; border-radius:14px; font-size:.85rem; color:var(--sub)}
  .summary div:last-child {text-align:right}
  .summary strong {color:var(--accent); font-size:1.85rem; letter-spacing:-.04em}
  .summary b {font-size:1.12rem}
  .distribution {display:grid; gap:8px; border-top:1px solid var(--edge); padding-top:15px}
  .track {height:9px; border-radius:8px; overflow:hidden; display:flex; gap:3px}
  .line b {font-size:.96rem}
  .control {--tone:var(--accent)}
  .control b {color:var(--tone)}
  :global([data-theme=light]) .macroEditor {--macro-fat:#086c64}
  .control label {font-size:.93rem; font-weight:600; color:inherit}
  .numbers,.ends {color:var(--sub); font-size:.85rem}
  .numbers b {display:inline-block; min-width:46px; text-align:right; color:var(--tone); font-size:1rem}
  .ends {font-size:.76rem; margin-top:1px}
  .macroEditor .control input[type="range"] {
    display:block; appearance:none; width:100%; height:32px; min-height:0; margin:0; padding:0;
    border:0; box-shadow:none; border-radius:9px; cursor:pointer; touch-action:pan-y;
    background:linear-gradient(to right,var(--tone) 0 var(--fill),var(--edge) var(--fill) 100%) center / 100% 6px no-repeat;
  }
  .macroEditor input[type="range"]:focus {outline:2px solid var(--tone); outline-offset:-2px}
  input[type="range"]::-webkit-slider-thumb {
    appearance:none; width:20px; height:20px; border-radius:50%; background:var(--tone);
    border:3px solid var(--panel); box-shadow:0 0 0 1px var(--tone)
  }
  input[type="range"]::-moz-range-thumb {
    width:15px; height:15px; border-radius:50%; background:var(--tone);
    border:3px solid var(--panel); box-shadow:0 0 0 1px var(--tone)
  }
  input:disabled {opacity:.5; cursor:default}
  a {color:inherit; text-underline-offset:3px}
  .buttons {border-top:1px solid var(--edge); padding-top:12px}
  .buttons button:first-child {margin-right:auto; color:var(--sub)}
  [role=alert] {color:var(--orange)}
  @media(max-width:540px){
    .macroEditor {gap:12px}
    .summary {padding:11px}
    .buttons button {padding-inline:10px}
    .distribution {padding-top:12px}
  }
  @media(max-width:360px){
    .buttons {gap:4px}
    .buttons button {padding-inline:7px}
    .summary small {font-size:.74rem}
  }
</style>
