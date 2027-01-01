<script>
  import { BookOpen, ChevronDown, CirclePlay, ExternalLink } from "@lucide/svelte";
  import { homeRoutines, routineFor, guideMinutes } from "./homeMobility.js";
  import { exercisePlayer } from "./sources.js";
  export let activity, video, useRoutine = null;
  let selected;
  $: choices = homeRoutines[activity.kind];
  $: saved = activity.kind === "Stretch Session" ? null : routineFor(activity);
  $: guide = saved && selected?.id === activity.id && selected?.saved === saved
    ? selected.routine : saved;

  function choose(event) {
    selected = { id: activity.id, saved, routine: choices[event.currentTarget.selectedIndex] };
  }
</script>

{#if guide}
  {@const minutes = guideMinutes(guide)}
  {#key activity.kind}
    <details class="homeGuide">
      <summary>
        <BookOpen size={18} aria-hidden="true" />
        <span>{choices[0].title} guide</span>
        <small>{minutes} min</small>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div class="instructions">
        {#if choices.length > 1}
          <label>
            Routine
            <select value={guide.label} on:change={choose}>
              {#each choices as choice, i}
                <option value={choice.label}>{i ? "Floor · " : ""}{choice.label}</option>
              {/each}
            </select>
          </label>
          <small>Only try floor routines if you can get down and back up safely.</small>
        {/if}
        <p>{guide.setup}</p>
        <ol>
          {#each guide.moves as [name, time, cue]}
            <li>
              <div><strong>{name}</strong><small>{time} min</small></div>
              <p>{cue}</p>
              {#if exercisePlayer(name)}
                <button type="button" class="watch row" aria-label={"Watch " + name + " demo"}
                  on:click={() => video(name, true)}>
                  <CirclePlay size={17} aria-hidden="true" /> Watch demo
                </button>
              {/if}
            </li>
          {/each}
        </ol>
        <small>Times include pauses and changing sides. Stop if you feel pain, dizziness or loss of balance.</small>
        <a class="row" href={guide.link} target="_blank" rel="noopener noreferrer">
          {guide.reference}<ExternalLink size={15} aria-hidden="true" />
        </a>
        {#if useRoutine && !activity.exercises.length}
          <button type="button" class="outline" on:click={() => useRoutine(guide)}>
            Use {minutes}-minute routine
          </button>
        {/if}
      </div>
    </details>
  {/key}
{/if}

<style>
  .homeGuide{border:1px solid var(--edge);border-radius:14px;overflow:hidden}
  summary{display:flex;align-items:center;gap:10px;cursor:pointer;list-style:none;padding:14px;font-weight:600}
  summary::-webkit-details-marker{display:none}
  summary span{flex:1}
  summary :global(svg:first-child){color:var(--accent)}
  details[open] summary :global(svg:last-child){transform:rotate(180deg)}
  .instructions{padding:0 14px 15px;line-height:1.48;font-size:.94rem}
  .instructions p{margin:0}
  label{display:grid;gap:6px;min-width:0}
  select{width:100%;min-width:0}
  label+small{margin:8px 0 12px}
  ol{padding:0;list-style:none;counter-reset:movements}
  li{border-top:1px solid var(--edge);padding:13px 0 13px 28px;position:relative;counter-increment:movements}
  li::before{content:counter(movements);position:absolute;left:0;font-weight:650;color:var(--accent)}
  li div{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px}
  small{white-space:nowrap;font-weight:500}
  .instructions>small{display:block;white-space:normal}
  a{color:var(--accent);font-size:.88rem;margin-top:12px}
  .watch{color:var(--accent);font-size:.88rem;gap:6px;min-height:42px;padding:6px 0}
  .instructions>button{margin-top:14px;width:100%}
</style>
