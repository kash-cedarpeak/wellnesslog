<script>
 import {fitsSession,category,cardio,mobility,variants,labels,fresh,scheduleActivities} from "./six";
  import {clockAt, recoveryOptions, recoveryMinutes, recoveryName, duration, maxSessions, nextSession, sessionsFor, validPlan} from "./recovery.js"
  import { GripVertical, ArrowUp, ArrowDown, X, Plus } from "@lucide/svelte";
  import {
    catalog,
    makeEx,
    stretchTemplates,
    categories,
    classes,
    markSet,
    dateKey,
    shift,
    scheduled,
    completeSession,
    clean,
    uid,
  } from "./data";
  import LibrarySearch from "./LibrarySearch.svelte";
  import Library from "./Library.svelte";
  import TennisDrills from "./TennisDrills.svelte";
  import HomeGuide from "./HomeGuide.svelte";
  import { homeOnly, guideMinutes } from "./homeMobility.js";
  import Modal from "./Modal.svelte";
  export let draft, templates, profile, video, close, submit, busy, error;
  let item = structuredClone(draft.body),
    picker = false,
    repeat = 0,
    drag = -1,
    template = draft.kind === "template",
    auto = true,
    problem = "";
  $: tennis = item.kind === "Tennis";
  $: canAdd = ["Strength","Tennis","Yoga","Stretch Session","Tai Chi","Step Mobility"].includes(item.kind)
  $: available = [...catalog, ...(profile.custom ?? [])].filter(
    e => fitsSession(e, item.kind) && !item.exercises.some(x => x.name === e.name)
  )
  function addExercise(exercise) {
    item.exercises = [...item.exercises, exercise];
  }
  if (item.kind === "Yoga") item.option ??= ""
  let sessions = sessionsFor(item)
  $: total = duration(sessions)
  $: separate = item.kind === "Recovery" && !template && !draft.version && sessions.length > 1
  const c=category(item)
  const allowed=c===4?cardio:c===1?mobility:['Strength']
  $: stretching = item.kind === "Stretch Session"
  $: scoped = templates.filter(t => stretching ? t.body.kind === "Stretch Session" : category(t.body) === c)
  let beforeStretch
  function move(from, to) {
    if (from < 0 || to < 0 || to >= item.exercises.length) return;
    const [e] = item.exercises.splice(from, 1);
    item.exercises.splice(to, 0, e);
    item = item;
  }
  function choose(id) {
    if (stretching) return chooseStretch(id)
    const t = scoped.find(t => t.id === id)
    if (!t) return
    item = { ...scheduled(t.body, item.date), id: item.id, time: item.time || t.body.time || "" }
    sessions = sessionsFor(item)
  }
  function chooseStretch(id) {
    // Copy the template into the draft. Keep the calendar slot and the original
    // custom session so choosing no template is reversible.
    beforeStretch ??= item
    const source = [...scoped, ...stretchTemplates].find(t => t.id === id)?.body
    const body = source ? clean(source) : beforeStretch
    item = {
      ...item,
      ...body,
      id: item.id,
      time: item.time || body.time || "",
      option: body.option || item.option,
    }
    if (!source) beforeStretch = null
  }
  function change() {
    beforeStretch = null
    const next=fresh(item.kind)
    item={...item,title:item.kind,option:next.option,minutes:next.minutes,exercises:[]}
    delete item.recovery
    sessions = sessionsFor(item)
  }
  function useRoutine(guide) {
    item.minutes = guideMinutes(guide);
    item.exercises = guide.moves.map(([name, minutes]) => makeEx(name, 1, minutes, "min"));
  }
  function changeRecovery(index, option) {
    const row = sessions[index]
    if (index === 0 && item.title === recoveryName(row.option)) item.title = recoveryName(option)
    if (!draft.version && row.minutes === recoveryMinutes[row.option]) row.minutes = recoveryMinutes[option]
    sessions[index] = {...row, option}
  }
  function removeRecovery(index) {
    if (!index && item.title === recoveryName(sessions[0].option)) item.title = recoveryName(sessions[1].option)
    sessions = sessions.filter((_, i) => i !== index)
  }
  async function commit() {
    problem = ""
    if (
      !item.title.trim() ||
      item.exercises.some((e) => !e.sets.length || e.sets.some((t) => !t.qty))
    ) {
      problem = "Check the title and all set values.";
      return;
    }
    if (!item.time) delete item.time
    if (item.kind === "Recovery") {
      item.minutes = total
      item.option = sessions[0].option
      if (sessions.length === 1) delete item.recovery
      else item.recovery = sessions
    }
    if (!validPlan(item) || item.minutes > 1440) {
      problem = "Check the start time and minutes. The total can’t exceed 24 hours."
      return
    }
    let rows = [];
    for (let n = 0; n <= repeat; n++) {
      const plan = n ? scheduled(item, shift(item.date, n * 7)) : item
      // Existing entries keep one ID and one completion, even after edits.
      const activities = template || draft.version ? [plan] : scheduleActivities(plan)
      for (let body of activities) {
        if (!template && !draft.version && auto && body.date < dateKey())
          body = completeSession(body)
        rows.push({kind: draft.kind, id: body.id, version: n ? 0 : draft.version, body})
      }
    }
    await submit(rows);
  }
</script>

<Modal
  title={(draft.version ? "Edit " : template ? "New " : "Plan ") +
    (template ? labels[c]+" template" : labels[c])}
  {close}
>
  <form class="stack" on:submit|preventDefault={commit}>
    {#if !draft.version && (stretching || (!template && scoped.length))}
      <label>
        Start from a template
        <select on:change={e => choose(e.currentTarget.value)}>
          <option value="">{stretching ? "No template" : "Choose a template"}</option>
          {#if stretching}
            {#if scoped.length}
              <optgroup label="My templates">
                {#each scoped as t}
                  <option value={t.id}>{t.body.title} · {t.body.minutes} min</option>
                {/each}
              </optgroup>
            {/if}
            <optgroup label="Stretch templates">
              {#each stretchTemplates as t}
                <option value={t.id}>{t.body.title} · {t.body.minutes} min</option>
              {/each}
            </optgroup>
          {:else}
            {#each scoped as t}<option value={t.id}>{t.body.title}</option>{/each}
          {/if}
        </select>
      </label>
    {/if}
    <label>
      {separate ? "First activity title" : "Title"}<input required maxlength="120" bind:value={item.title} />
    </label>
    <div class="fields">
      {#if !template}<label>
          Date<input type="date" required bind:value={item.date} />
        </label>{/if}
      <label>Start time <input type="time" bind:value={item.time} aria-label="Start time (optional)" /></label>
      {#if item.kind !== "Recovery"}
      <label>
        Activity<select
          bind:value={item.kind}
          on:change={() => queueMicrotask(change)}
        >
          {#each allowed as k}<option>{k}</option>{/each}
        </select>
      </label>
      {#if homeOnly(item.kind)}
        <div class="stack"><small>Location</small>Home</div>
      {:else if variants[item.kind]}
        <label>Location<select bind:value={item.option}>
          {#if item.kind==="Yoga"}<option value="">Not recorded</option>{/if}
          {#each variants[item.kind] as v}<option>{v}</option>{/each}
        </select></label>
      {/if}
      <label>
        Minutes<input
          type="number"
          required
          min="1"
          max="1440"
          bind:value={item.minutes}
        />
      </label>
      {/if}
    </div>
    {#if item.kind === "Recovery"}
      <section class="recovery">
        <div class="row spread wrap">
          <h3>{draft.version && item.recovery && !template ? "Recovery sessions" : "Recovery activities"}</h3>
          <strong aria-live="polite">{total} min{item.time && total <= 1440 ? " · Ends " + clockAt(item.time,total) : ""}</strong>
        </div>
        {#if sessions.length > 1}
          {#if !template && draft.version}
            <small>These sessions count as one activity on the original start date.</small>
          {:else}
            <small>Each activity is logged separately. With a start time, activities run back to back.</small>
          {/if}
        {/if}
        {#each sessions as session, i}
          <div class="segment">
            <label>{item.time ? clockAt(item.time,duration(sessions.slice(0,i))) : "Activity " + (i+1)}
              <select aria-label={"Recovery type " + (i+1)} value={session.option} on:change={e=>changeRecovery(i,e.currentTarget.value)}>
                {#each recoveryOptions as option}<option value={option}>{recoveryName(option)}</option>{/each}
              </select>
            </label>
            <label>Minutes
              <input aria-label={"Session " + (i+1) + " minutes"} type="number" min="1" max="1440" required bind:value={session.minutes}/>
            </label>
            {#if sessions.length > 1}
              <button type="button" class="icon" aria-label={"Remove session " + (i+1)} on:click={()=>removeRecovery(i)}><X/></button>
            {/if}
          </div>
        {/each}
        {#if template || !draft.version || item.recovery}
        <button type="button" class="green" disabled={sessions.length>=maxSessions} on:click={()=>sessions=[...sessions,nextSession(sessions)]}><Plus/> {draft.version && !template ? "Add session" : "Add another activity"}</button>
        {/if}
      </section>
    {/if}
    {#if !template && !draft.version}<div class="row wrap">
        <label>
          Repeat weekly <select bind:value={repeat}>
            {#each [0, 1, 2, 3, 4, 7, 11] as n}<option value={n}>
                {n ? n + " more weeks" : "Once"}
              </option>{/each}
          </select>
        </label>{#if item.date < dateKey()}<label class="row">
            <input type="checkbox" bind:checked={auto} />Complete past
            activities
          </label>{/if}
      </div>{/if}
    <HomeGuide {video} activity={item} {useRoutine}/>
    <div class="row spread">
      {#if item.exercises.length || canAdd}<h3>{tennis ? "Drills" : "Exercises"}</h3>{/if}
      {#if canAdd}<button type="button" class="green" on:click={() => (picker = true)}>
        <Plus /> {tennis ? "Add drill" : "Add exercise"}
      </button>{/if}
    </div>
    {#if canAdd}
      {#key item.kind}
        <div class="stack">
          <LibrarySearch label={tennis ? "Find a drill" : "Find an exercise"}
            placeholder={tennis ? "Find a tennis drill" : undefined} exercises={available}
            add={e => addExercise(makeEx(e.name, undefined, undefined, e.mode))} />
        </div>
      {/key}
    {/if}
    {#each item.exercises as ex, i (ex)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="editMove"
        on:dragover|preventDefault
        on:drop|preventDefault={() => {
          move(drag, i);
          drag = -1;
        }}
      >
        <div class="row">
          <button
            type="button"
            draggable="true"
            aria-label="Drag exercise"
            class="compact"
            on:dragstart={(event) => {
              drag = i;
              event.dataTransfer.setData("text/plain", String(i));
            }}
            on:dragend={() => (drag = -1)}
          >
            <GripVertical />
          </button>
          <b class="flex1">{ex.name}</b>
          <button
            type="button"
            aria-label="Move up"
            class="compact"
            disabled={!i}
            on:click={() => move(i, i - 1)}
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            aria-label="Move down"
            class="compact"
            disabled={i === item.exercises.length - 1}
            on:click={() => move(i, i + 1)}
          >
            <ArrowDown />
          </button>
          <button
            type="button"
            aria-label="Remove exercise"
            class="compact"
            on:click={() =>
              (item.exercises = item.exercises.filter((x) => x !== ex))}
          >
            <X />
          </button>
        </div>
        {#each ex.sets as t, j}
          <div class="row setedit">
            <small>Set {j + 1}</small>
            <label class="flex1">
              {ex.mode}<input
                type="number"
                required
                min="1"
                max="9999"
                bind:value={t.qty}
              />
            </label>
            {#if ex.mode === "reps"}<label class="flex1">
                Weight ({profile.unit})<input
                  type="number"
                  min="0"
                  max="250000"
                  step="any"
                  value={t.weight}
                  on:input={(e) =>
                    (t.weight = e.target.value === "" ? "" : +e.target.value)}
                />
              </label>{/if}
            <button
              type="button"
              disabled={ex.sets.length === 1}
              class="compact"
              aria-label="Remove set"
              on:click={() => (ex.sets = ex.sets.filter((x) => x !== t))}
            >
              <X />
            </button>
          </div>
        {/each}
        <button
          type="button"
          class="green"
          disabled={ex.sets.length >= 60}
          on:click={() =>
            (ex.sets = [...ex.sets, markSet(ex.sets.at(-1), false)])}
        >
          + Add set
        </button>
      </div>
    {/each}
    <label>
      {separate || (template && item.kind === "Recovery" && sessions.length > 1) ? "Notes for the first activity" : "Notes"}<textarea maxlength="4000" bind:value={item.notes}></textarea>
    </label>
    <div class="saveFoot">
      {#if problem || error}<p role="alert">{problem || error}</p>{/if}<button
        type="button"
        class="outline"
        on:click={close}
      >
        Cancel
      </button><button class="bright" disabled={busy}>
        Save {template ? "template" : separate ? "activities" : "activity"}
      </button>
    </div>
  </form>
</Modal>
{#if picker}
  <Modal title={tennis ? "Tennis Drills" : "Choose exercises"} close={() => (picker = false)}>
    {#if tennis}
      <TennisDrills {profile} {video} selected={item.exercises} add={addExercise} />
    {:else}
      <Library allowed={item.kind} {profile} {video} selected={item.exercises} add={addExercise} />
    {/if}
    <div class="saveFoot">
      <button class="bright" on:click={() => (picker = false)}>
        Done ({item.exercises.length})
      </button>
    </div>
  </Modal>
{/if}

<style>
  .recovery { display:grid; gap:12px; min-width:0 }
  .recovery strong { color:var(--sub); font-size:var(--small); font-variant-numeric:tabular-nums }
  .segment { display:grid; grid-template-columns:minmax(0,1fr) 5.25rem auto; align-items:end; gap:8px }
  .segment label, .segment select, .segment input { min-width:0; width:100% }
  .segment button { min-height:42px; min-width:36px }
  .recovery > button { justify-self:start; min-height:38px }
  @media(max-width:450px) {
    .segment { grid-template-columns:minmax(0,1fr) 4.5rem auto; gap:5px }
    .segment select, .segment input { padding-inline:7px }
  }
</style>
