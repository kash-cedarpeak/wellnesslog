<script>
  import { BedDouble, Trash2 } from "@lucide/svelte";
  import Modal from "./Modal.svelte";
  import { key } from "./api.js";
  import { sleepGroups, sleepDuration, validSleep } from "./sleep.js";

  export let draft, today, submit, close, remove, busy, error;
  const editing = draft.version > 0;
  let date = draft.body.date;
  let hours = editing ? Number((draft.body.minutes / 60).toFixed(3)) : undefined;
  let states = [...(draft.body.states || [])];
  let problem = "";
  $: minutes = Math.round(hours * 60);

  function toggle(group, state) {
    const remaining = states.filter(s => !group.choices.includes(s));
    states = states.includes(state) ? remaining : [...remaining, state];
    problem = "";
  }

  function save() {
    const body = {
      id: draft.id, type: "Sleep", title: "Sleep", source: "manual", date, minutes,
      states, status: "done", text: states.join(" · "),
    };
    if (!date || date > today) {
      problem = "Choose a wake-up date of today or earlier.";
    } else if (!states.length) {
      problem = "Choose at least one description of your sleep.";
    } else if (hours > 24 || !validSleep(body)) {
      problem = "Enter between one minute and 24 hours of sleep.";
    } else {
      problem = "";
      submit([{ ...key(draft), body }]);
    }
  }
</script>

<Modal title={editing ? "Edit sleep" : "Log sleep"} {close}>
  <form class="stack" on:submit|preventDefault={save}>
    <div class="when">
      <label>Wake-up date
        <input type="date" bind:value={date} max={today} required />
      </label>
      <label>Hours slept
        <input type="number" inputmode="decimal" min="0" max="24" step="any"
          placeholder="7.5" required bind:value={hours} aria-describedby="sleep-length" />
      </label>
    </div>
    <small id="sleep-length" aria-live="polite">
      <BedDouble size={18} />
      {minutes >= 1 && minutes <= 1440 ? sleepDuration(minutes) + " asleep" : "Enter hours, for example 7.5 for 7h 30m."}
    </small>
    <div>
      <h3>How did you sleep?</h3>
      <small>Choose what fits. One answer is enough.</small>
    </div>
    {#each sleepGroups as group}
      <fieldset>
        <legend>{group.name}</legend>
        <div class="choices">
          {#each group.choices as state}
            <button type="button" aria-pressed={states.includes(state)}
              on:click={() => toggle(group, state)}>{state}</button>
          {/each}
        </div>
      </fieldset>
    {/each}
    <small>Depth describes how sleep felt to you. Sleep stages aren’t measured here.</small>
    {#if problem || error}<p role="alert">{problem || error}</p>{/if}
    <div class="saveFoot">
      {#if editing}
        <button type="button" class="compact remove" disabled={busy} aria-label="Delete sleep entry"
          on:click={() => remove(draft)}><Trash2 size={18} /></button>
      {/if}
      <button type="button" class="outline" disabled={busy} on:click={close}>Cancel</button>
      <button class="bright" disabled={busy}>{busy ? "Saving…" : "Save sleep"}</button>
    </div>
  </form>
</Modal>

<style>
  .when {display:grid;grid-template-columns:1.3fr 1fr;gap:12px}
  label,input,fieldset {min-width:0}
  input {width:100%;box-sizing:border-box}
  #sleep-length {display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}
  h3 {margin:0 0 4px}
  fieldset {padding:0;margin:0;border:0}
  legend {padding:0;margin-bottom:7px;font-weight:600;font-size:var(--small)}
  .choices {display:flex;gap:6px}
  .choices button {
    flex:1;min-width:0;min-height:44px;padding:8px 3px;
    font-size:var(--small);border:1px solid var(--edge);border-radius:12px;
  }
  .choices button[aria-pressed=true] {
    border-color:var(--accent);color:var(--accent);
    background:color-mix(in srgb,var(--accent) 12%,var(--panel));
    font-weight:700;
  }
  .choices button:focus-visible {outline:2px solid var(--accent);outline-offset:2px}
  .remove {margin-right:auto}
  @media(max-width:365px) {
    .when {grid-template-columns:1fr}
    .choices button {font-size:.8rem}
  }
</style>
