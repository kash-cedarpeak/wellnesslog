<script>
  import Modal from "./Modal.svelte";
  import MacroEditor from "./MacroEditor.svelte";
  import { planDetails, macroRanges, measurements, withMeasurements, energySource, macroSource, levels, validMeasurement } from "./macros.js";
  import { checkHealth } from "./health.js";

  let { health, today, unit = "lb", persist, openCoverage, compact = false } = $props();
  let plan = $derived(planDetails(health, today));
  let adjusting = $state(false);
  let metric = $state(false);
  let base = $state.raw({});
  let inputs = $state({});
  let birthYear = $state(""), sex = $state(""), activityLevel = $state("");
  let editing = $state(false), busy = $state(false), error = $state("");
  let age = $derived(Number(today.slice(0,4)) - Number(birthYear));
  let draft = $derived.by(() => {
    const next = withMeasurements(base, inputs, metric);
    for (const [key,value] of Object.entries({birthYear, sex, activityLevel})) {
      if (value) next[key] = value;
      else delete next[key];
    }
    return next;
  });
  let problem = $derived(
    !metric && inputs.inches != null && inputs.feet == null ? "Enter feet as well as inches." :
    !metric && inputs.inches != null && (inputs.inches < 0 || inputs.inches >= 12) ? "Use 0 to under 12 inches." :
    draft.heightCm && !validMeasurement("heightCm",draft.heightCm) ? "Check the height and units." :
    draft.weightKg && !validMeasurement("weightKg",draft.weightKg) ? "Check the weight and units." :
    birthYear && (!/^[1-9]\d{3}$/.test(birthYear) || age < 0 || age > 120) ? "Check the year of birth." : "");
  let preview = $derived(problem ? null : planDetails(draft, today));

  function summary(health, unit) {
    const metric = unit === "kg";
    const m = measurements(health, metric);
    return [
      m.cm && (metric ? m.cm + " cm" : m.feet + "′ " + m.inches + "″"),
      m.weight && (m.weight + (metric ? " kg" : " lb")),
    ].filter(Boolean).join(" · ");
  }

  function edit() {
    metric = unit === "kg";
    base = health ?? { labs: [] };
    inputs = measurements(base, metric);
    birthYear = base.birthYear ?? "";
    sex = base.sex ?? "";
    activityLevel = base.activityLevel ?? "";
    error = "";
    editing = true;
  }
  function switchUnits(next) {
    if (metric === next || problem) return;
    base = draft;
    metric = next;
    inputs = measurements(base, metric);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || problem) return;
    error = "";
    try {
      if (!health && Object.keys(draft).length === 1) throw Error("Add your measurements to start.");
      checkHealth(draft);
      busy = true;
      await persist($state.snapshot(draft));
      editing = false;
    } catch (e) {
      error = e.message;
    } finally {
      busy = false;
    }
  }
</script>

{#snippet breakdown(result)}
  <div class="energy">
    <strong>{result.amounts.calories.toLocaleString("en-US")}</strong> kcal/day
    <span>{result.reduction ? "−" + result.reduction + " kcal/day" : "Maintenance"}</span>
  </div>
  {#if result.reduction}
    <small>Estimated maintenance · {result.maintenance.toLocaleString("en-US")} kcal/day</small>
  {/if}
  <div class="split" aria-hidden="true">
    {#each macroRanges as item}
      <i style:background={item.color} style:flex={result.split[item.key]}></i>
    {/each}
  </div>
  <div class="figures">
    {#each macroRanges as item}
      <div><small>{item.name} · {result.split[item.key]}%</small><b>{result.amounts[item.key]} g</b></div>
    {/each}
  </div>
{/snippet}

<section class={["macro", compact ? "compact" : "panel"]} aria-label="Macro plan">
  <div class="headline">
    <h3>Macro plan</h3>
    {#if plan}
      <button class="outline" onclick={()=>adjusting=true}>Edit plan</button>
    {:else}
      <button class="outline" onclick={edit}>Set up macro plan</button>
    {/if}
  </div>
  {#if plan}
    {#if compact}
      <small>{plan.amounts.calories.toLocaleString("en-US")} kcal/day · {plan.reduction ? plan.reduction + " kcal below maintenance" : "Estimated maintenance"} · Health Profile</small>
    {:else}
      {@render breakdown(plan)}
    {/if}
    {#if health.macroSettings?.reduction > plan.reduction}
      <small>The calorie reduction is limited for your current estimate. Edit the plan to update it.</small>
    {/if}
    <div class="measurements">
      <small>{summary(health, unit)} · {health.activityLevel}</small>
      <button onclick={edit}>Edit measurements</button>
    </div>
    {#if adjusting}
      <MacroEditor {health} {today} {persist} close={()=>adjusting=false}/>
    {/if}
  {:else}
    {#if health?.heightCm || health?.weightKg}<b>{summary(health, unit)}</b>{/if}
    <small>Estimate maintenance calories, protein, carbs and fat from your Health Profile. For adults 19 and older.</small>
  {/if}
  {#if !compact && openCoverage}
    <button class="green" onclick={openCoverage}>Nutrient coverage</button>
  {/if}
</section>

{#if editing}
  <Modal title="Macro plan" close={()=>{if (!busy) editing=false}}>
    <form class="macroForm" onsubmit={submit}>
      <div class="headline">
        <h3>Health Profile</h3>
        <div class="seg" role="group" aria-label="Measurement units">
          <button type="button" aria-pressed={!metric} onclick={()=>switchUnits(false)}>US</button>
          <button type="button" aria-pressed={metric} onclick={()=>switchUnits(true)}>Metric</button>
        </div>
      </div>
      <div class="fields">
        {#if metric}
          <label>Height (cm)<input type="number" step="any" inputmode="decimal" bind:value={inputs.cm}/></label>
        {:else}
          <div class="height">
            <label>Height (ft)<input type="number" step="1" inputmode="numeric" bind:value={inputs.feet}/></label>
            <label>Inches<input type="number" step="any" inputmode="decimal" bind:value={inputs.inches}/></label>
          </div>
        {/if}
        <label>Weight ({metric ? "kg" : "lb"})<input type="number" step="any" inputmode="decimal" bind:value={inputs.weight}/></label>
        <label>Year of birth<input inputmode="numeric" maxlength="4" bind:value={birthYear}/></label>
        <label>Sex for estimate<select bind:value={sex}>
          <option value="">Select</option><option>Female</option><option>Male</option>
        </select></label>
      </div>
      <label>Usual activity<select bind:value={activityLevel}>
        <option value="">Select</option>{#each levels as level}<option>{level}</option>{/each}
      </select></label>
      {#if problem}
        <p role="alert">{problem}</p>
      {:else if preview}
        <div class="macro compact" aria-live="polite">{@render breakdown(preview)}</div>
      {:else}
        <small>{birthYear && age < 19 ? "Adult estimates start at age 19." : "Complete all five profile fields for an estimate. You can save partial measurements."}</small>
      {/if}
      <small>Uses <a href={energySource} target="_blank" rel="noreferrer">adult energy equations and activity categories</a> with age estimated from birth year. The default <a href={macroSource} target="_blank" rel="noreferrer">macro split</a> is a balanced example. Pregnancy, breastfeeding and medical diets need separate guidance.</small>
      {#if error}<p role="alert">{error}</p>{/if}
      <button class="green" disabled={busy || !!problem}>Save to Health Profile</button>
    </form>
  </Modal>
{/if}

<style>
  .macro,.macroForm {display:grid; gap:14px; grid-template-columns:minmax(0,1fr); min-width:0}
  .macro.compact {background:var(--bg); border-radius:14px; padding:14px; gap:9px}
  .headline,.energy {display:flex; align-items:center; flex-wrap:wrap; gap:8px; justify-content:space-between}
  .headline button {font-size:.83rem; padding:7px 10px; min-height:36px}
  .energy {justify-content:flex-start; font-size:.86rem; color:var(--sub)}
  .energy strong {font-size:1.65rem; letter-spacing:-.04em; color:var(--accent)}
  .energy span {margin-left:auto}
  .split {height:9px; display:flex; gap:3px; overflow:hidden; border-radius:6px}
  .measurements {display:flex; gap:4px 10px; justify-content:space-between; align-items:center; flex-wrap:wrap}
  .measurements button {padding:4px 0; font-size:.8rem; color:var(--accent); min-height:34px}
  .figures,.fields,.height {display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px}
  .figures small {font-size:.76rem; margin-bottom:4px}
  .figures b {font-size:1.13rem}
  .fields,.height {grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px}
  .fields {align-items:end}
  .macroForm label {display:grid; gap:5px; font-size:.87rem; color:inherit; min-width:0}
  .macroForm :is(input,select) {min-width:0; width:100%; font-size:1rem}
  .macroForm .seg {width:auto}
  .macroForm a {color:inherit; text-underline-offset:3px}
  [role=alert] {color:var(--orange)}
  @media(max-width:490px) {
    .fields {grid-template-columns:1fr 1fr}
    .height {grid-column:span 2}
    .macroForm .fields label:last-child:nth-child(4){grid-column:span 2}
    .headline button {font-size:.78rem; padding-inline:8px}
  }
</style>
