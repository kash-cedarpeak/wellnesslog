<script>
  import HomeGuide from "./HomeGuide.svelte"
  import { homeOnly } from "./homeMobility.js"
  import RecoveryList from "./RecoveryList.svelte"
  import {recoveryName} from "./recovery.js"
  import {variants} from "./six";
  import {
    Pencil,
    Trash2,
    BookOpen,
    Check,
    Copy,
    Layers,
    RotateCcw,
  } from "@lucide/svelte";
  import { completeSession, markSet } from "./data";
  import { exercisePlayer } from "./sources.js";
  import ExercisePlay from "./ExercisePlay.svelte";
  export let row,
    profile,
    video,
    queue = () => {},
    edit = () => {},
    remove = () => {},
    copy = () => {},
    toTemplate = () => {},
    preview = false;
  $: a=row.body;
  function changed() {
    if (a.exercises.length && !a.started)
      a.status = a.exercises.every((x) => x.sets.every((t) => t.done))
        ? "done"
        : a.exercises.some((x) => x.sets.some((t) => t.done))
          ? "active"
          : "planned";
    write();
  }
  function changeOption(value) {
    if (a.kind === "Recovery" && a.title === recoveryName(a.option)) a.title = recoveryName(value)
    a.option = value
    write()
  }
  function write() {
    row.body = a;
    queue(row);
  }
  function toggle() {
    if (a.status === "done") {
      a.status = "planned";
      delete a.started;
      delete a.elapsed;
      a.exercises = a.exercises.map((x) => ({
        ...x,
        sets: x.sets.map((t) => markSet(t, false)),
      }));
    } else {
      a = completeSession(a);
    }
    write();
  }
</script>

<article class="session">
  <div class="sessionTop row wrap" class:purple={a.kind === "Tennis"}>
    <div class="flex1">
      <h3>{a.title}</h3>
      <small>
        {a.kind}{a.time ? " · " + a.time : ""} · {a.minutes} min {preview
          ? ""
          : a.status === "done"
            ? "· Completed"
            : a.status === "active"
              ? "· In progress"
              : "· Planned"}
      </small>
    </div>
    {#if !preview}
      <div class="row tools">
        <button
          class="compact"
          title="Edit activity"
          on:click={() => edit(row)}
        >
          <Pencil />
        </button>
        <button class="compact" title="Duplicate" on:click={() => copy(row)}>
          <Copy />
        </button>
        <button
          class="compact"
          title="Save as template"
          on:click={() => toTemplate(row)}
        >
          <Layers />
        </button>
        <button
          class="compact"
          title="Delete activity"
          on:click={() => remove(row)}
        >
          <Trash2 />
        </button>
        <button class="outline compact" on:click={toggle}>
          {#if a.status === "done"}<RotateCcw /> Reopen{:else}<Check /> Complete{/if}
        </button>
      </div>
    {/if}
  </div>
  {#if a.kind === "Recovery" && a.recovery}
    <RecoveryList rows={a.recovery} start={a.time}/>
  {:else if homeOnly(a.kind)}
    <small>Location · Home</small>
  {:else if variants[a.kind]}<label class="provider">{a.kind==='Recovery'?'Recovery activity':'Location'}<select disabled={preview} value={a.option || (a.kind==="Yoga" ? "" : variants[a.kind][0])} on:change={e=>changeOption(e.currentTarget.value)}>
    {#if a.kind==="Yoga"}<option value="">Not recorded</option>{/if}
    {#each variants[a.kind] as v}<option value={v}>{recoveryName(v)}</option>{/each}
  </select></label>{/if}
  <HomeGuide {video} activity={a}/>
  {#each a.exercises as ex, i}
    {@const player = exercisePlayer(ex.name, profile.custom.find(e => e.name === ex.name))}
    <div class="exerciseLog">
      <div class="row wrap">
        <div class="row moveLabel">
          {#if !preview}<input
              aria-label={"Complete " + ex.name}
              type="checkbox"
              checked={ex.sets.every((t) => t.done)}
              on:change={(e) => {
                ex.sets = ex.sets.map((t) =>
                  markSet(t, e.currentTarget.checked),
                );
                changed();
              }}
            />{/if}
          <b class:green={!preview && ex.sets.every((t) => t.done)}>
            {ex.name}
          </b>
          {#if player}
            <ExercisePlay name={ex.name} {player} {video} />
          {:else}
            <button class="green compact" title={"Exercise guide · " + ex.name}
              aria-label={"Open guide for " + ex.name} on:click={() => video(ex.name)}>
              <BookOpen />
            </button>
          {/if}
        </div>
        {#each ex.sets as t, j}
          <div class="setBox row">
            {#if !preview}<input
                type="checkbox"
                aria-label={ex.name + " set " + (j + 1)}
                checked={t.done}
                on:change={(e) => {
                  ex.sets[j] = markSet(t, e.currentTarget.checked);
                  changed();
                }}
              />{/if}
            {#if ex.sets.length > 1}<small>S{j + 1}</small>{/if}
            {#if ex.mode === "reps"}{t.qty} reps
              {#if !preview}<input
                  type="number"
                  aria-label={ex.name + " weight " + (j + 1)}
                  min="0"
                  step="any"
                  max="250000"
                  placeholder="—"
                  value={t.weight}
                  on:blur={(e) => {
                    if (!e.target.validity.valid) e.target.value = t.weight;
                  }}
                  on:input={(e) => {
                    if (e.target.validity.valid) {
                      t.weight = e.target.value === "" ? "" : +e.target.value;
                      write();
                    }
                  }}
                />{profile.unit}
              {:else if t.weight !== ""}{t.weight} {profile.unit}{/if}
            {:else}
              {#if !preview}<input
                  type="number"
                  aria-label={ex.name + " " + ex.mode}
                  min="1"
                  max="9999"
                  value={t.qty}
                  on:change={(e) => {
                    if (+e.target.value > 0 && +e.target.value <= 9999) {
                      t.qty = +e.target.value;
                      write();
                    } else e.target.value = t.qty;
                  }}
                />{:else}{t.qty}{/if}
              {ex.mode}
            {/if}
          </div>
        {/each}
      </div>
      {#if !preview}<details open={!!ex.note}>
          <summary>{ex.note ? "Note" : "+ Add note"}</summary><textarea
            aria-label={ex.name + " note"}
            maxlength="1000"
            value={ex.note || ""}
            on:input={(e) => {
              ex.note = e.target.value;
              write();
            }}></textarea>
        </details>{/if}
    </div>
  {/each}
  {#if !preview}<label class="actNotes">
      Activity notes<textarea
        placeholder="How did it go?"
        maxlength="4000"
        value={a.notes}
        on:input={(e) => {
          a.notes = e.target.value;
          write();
        }}></textarea>
    </label>{:else if a.notes}<p class="actNotes">{a.notes}</p>{/if}
</article>
