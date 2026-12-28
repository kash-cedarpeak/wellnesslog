<script>
  import { Check, Plus, TennisBall } from "@lucide/svelte";
  import ExercisePlay from "./ExercisePlay.svelte";
  import { catalog, makeEx } from "./data";
  import { exercisePlayer } from "./sources.js";

  export let profile, video, add, selected = [];
  let query = "", focus = "";
  // These short descriptions refer to the linked drill guides.
  const topics = new Map([
    ["Warm-up Rally", ["Warm-up", "Alternating self-rally"]],
    ["Footwork Drills", ["Warm-up", "Lateral shuffle"]],
    ["Groundstrokes", ["Strokes", "Building consistency"]],
    ["Serve Practice", ["Strokes", "Varying your serve"]],
    ["Volley Practice", ["Strokes", "High stretch volley"]],
    ["Overhead Practice", ["Strokes", "Overhead technique"]],
    ["Topspin Practice", ["Strokes", "Creating topspin"]],
    ["Match Play", ["Match play", "Court positioning"]],
    ["Singles", ["Match play", "Approaching the net"]],
    ["Doubles", ["Match play", "Poaching at the net"]],
  ]);

  $: drills = [...catalog, ...(profile.custom ?? [])].filter(e => e.group === "Tennis").map(e => {
    const [topic, description] = topics.get(e.name) ?? ["Other", "Tennis drill"];
    return { ...e, topic, description };
  });
  $: groups = ["", ...new Set(drills.map(e => e.topic))];
  $: matches = drills.filter(e =>
    [e.name, e.topic, e.description].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  $: found = matches.filter(e => !focus || e.topic === focus);
</script>

<input type="search" aria-label="Search tennis drills" placeholder="Search tennis drills" bind:value={query} />
<div class="topicGrid" role="group" aria-label="Filter tennis drills">
  {#each groups as group}
    <button type="button" style:--hue="var(--accent)" aria-pressed={focus === group}
      on:click={() => focus = group}>
      {group || "All"} <span>{matches.filter(e => !group || e.topic === group).length}</span>
    </button>
  {/each}
</div>
{#if !found.length}
  <p>No drills match. <button type="button" class="green" on:click={() => { query = ""; focus = ""; }}>Clear filters</button></p>
{/if}
<div class="exerciseCards">
  {#each found as drill}
    {@const player = exercisePlayer(drill.name, drill)}
    {@const chosen = selected.some(e => e.name === drill.name)}
    <div class="row moveCard">
      <div class="moveName gearBody" style:--hue="var(--accent)">
        {#if player}
          <ExercisePlay name={drill.name} {player} {video} />
        {:else}
          <span class="exerciseSymbol" aria-hidden="true"><TennisBall size={21} /></span>
        {/if}
        <div class="gearInfo">
          <button type="button" class="gearWatch" on:click={() => video(drill.name)}>{drill.name}</button>
          <small>{drill.description}</small>
        </div>
      </div>
      <button type="button" class="green compact" aria-label={(chosen ? "Added " : "Add ") + drill.name}
        disabled={chosen} on:click={() => add(makeEx(drill.name, undefined, undefined, drill.mode))}>
        {#if chosen}<Check />{:else}<Plus />{/if}
      </button>
    </div>
  {/each}
</div>

<style>
  input{width:100%}
  small{display:block;margin-top:4px;line-height:1.35}
  @media(max-width:540px){
    .topicGrid{gap:5px}
    .topicGrid button{padding:6px 8px;font-size:.8rem;min-height:38px}
    .topicGrid button span{margin-left:2px}
  }
  @media(max-width:360px){
    .topicGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  }
</style>
