<script>
  import { Plus, Check, Layers, Dumbbell, Bike, Footprints, Wind, Leaf, PersonStanding, BicepsFlexed } from "@lucide/svelte";
  import ExercisePlay from "./ExercisePlay.svelte";
  import { exercisePlayer } from "./sources.js";
  import { catalog, exerciseGroups, makeEx } from "./data";
  import { category, fitsSession, kindOf, recoveryCategory } from "./six";
  export let allowed="",profile,
    video,
    add,
    selected = [],
    manage = null;
  let query = "",
    group = "",
    home = false;
  $: all = [...catalog,...profile.custom].filter(e => fitsSession(e, allowed));
  $: groups = [...new Set(all.flatMap((e) => exerciseGroups(e, profile)))];
  let equipment=[], rail;
  const colors = ["#bca2ff","#7dcbff","#ffac73","#b7e976","#f590ac","#ffdb69","#b9c7da","#67e3ca","#87a6ff","#ef9ee9","#93daff","#ffd0a1","#d3b5ff","#ff9183","#78dd98"]
  const labels = {"None":"No Equipment","Dual Disc Hydrator® · Cervical neck stretcher":"Neck Stretcher"}
  const label = k => labels[k] || k.replace(/\b\w/g,c=>c.toUpperCase())
  const gear = e => e.equipment?.trim() || "None"
  const known = [...new Set(catalog.map(gear))]
  const shade = k => colors[known.indexOf(k)] || "var(--accent)"
  function exerciseIcon(e) {
    if (gear(e) === "Bodyweight") return PersonStanding
    if (/bike/i.test(gear(e))) return Bike
    const group = category({kind:kindOf(e)})
    if (group === 4) return Footprints
    if (group === 1) return Wind
    if (group === recoveryCategory) return Leaf
    return gear(e) === "Cable" || gear(e) === "Machine" ? BicepsFlexed : Dumbbell
  }
  function toggleGear(k){
    equipment = !k ? [] : equipment.includes(k) ? equipment.filter(v=>v!==k) : [...equipment,k]
  }
  function filterGear(k){
    toggleGear(k)
    requestAnimationFrame(()=>rail?.querySelector("[aria-pressed=true]")?.focus({preventScroll:true}))
    rail.scrollIntoView({block:"start"})
  }
  $: types=[...new Set(all.map(gear))]
  $: candidates = all.filter(
    (e) =>
      (!group || exerciseGroups(e,profile).includes(group)) && (!home ||
        e.home ||
        ["Bodyweight", "Clubbell", "Kettlebell"].includes(e.equipment)) &&
      ([e.name, gear(e), label(gear(e)), e.keywords].join(" ")).toLowerCase().includes(query.toLowerCase()),
  );
  $: found=candidates.filter(e=>!equipment.length || equipment.includes(gear(e)))
</script>

<div class="row filters">
  <input
    type="search"
    placeholder="Search exercises or equipment"
    aria-label="Search exercises"
    bind:value={query}
  /><select aria-label="Filter group" bind:value={group}>
    <option value="">All groups</option>{#each groups as g}<option>
        {g}
      </option>{/each}
  </select><label class="row">
    <input type="checkbox" bind:checked={home} />Home
  </label>
</div>
<div class="topicGrid gearRail" bind:this={rail} role="group" aria-label="Filter by equipment">
  {#each ["",...types] as k}
    {@const count=k?candidates.filter(e=>gear(e)===k).length:candidates.length}
    {#if !k || count || equipment.includes(k)}
      <button style:--hue={shade(k)} aria-pressed={k?equipment.includes(k):!equipment.length} on:click={()=>toggleGear(k)}>{#if k && equipment.includes(k)}<Check size={14}/>{/if}{k?label(k):"All Equipment"} <span>{count}</span></button>
    {/if}
  {/each}
</div>
{#if equipment.length}<small class="gearCount" role="status">{found.length} {found.length===1?"exercise":"exercises"} · {equipment.length} equipment {equipment.length===1?"type":"types"} selected</small>{/if}
{#if !found.length}<p>No exercises match these filters. <button class="green" on:click={()=>{equipment=[];query="";home=false;group=""}}>Clear filters</button></p>{/if}
{#each groups.filter((g) => !group || g === group) as g}
  {@const matches = found.filter((e) => exerciseGroups(e, profile).includes(g))}
  {#if matches.length}
    <h2 class="laneTitle">{g} <small>{matches.length}</small></h2>
    <div class="exerciseCards">
      {#each matches as e}
        {@const chosen = selected.some((x) => x.name === e.name)}
        {@const player = exercisePlayer(e.name, e)}
        <div class="row moveCard">
          <div class="moveName gearBody" style:--hue={shade(gear(e))}>
            {#if player}
              <ExercisePlay name={e.name} {player} {video} />
            {:else}
              <span class="exerciseSymbol" aria-hidden="true">
                <svelte:component this={exerciseIcon(e)} size={21} />
              </span>
            {/if}
            <div class="gearInfo">
              <button class="gearWatch" title={"Exercise guide · "+e.name} on:click={()=>video(e.name)}>{e.name}</button>
              <div class="guideTopics gearTag"><button style:--hue={shade(gear(e))} aria-pressed={equipment.includes(gear(e))} title={(equipment.includes(gear(e))?"Remove filter · ":"Filter by ")+label(gear(e))} on:click={()=>filterGear(gear(e))}>{label(gear(e))}</button></div>
            </div>
          </div>
          {#if manage}<button
              class="compact groupAction"
              title="Manage groups"
              on:click={() => manage(e)}
            >
              <Layers size={14} />
            </button>{/if}
          <button
            disabled={chosen}
            class="green compact"
            aria-label={(chosen ? "Added " : "Add ") + e.name}
            on:click={() => add(makeEx(e.name, undefined, undefined, e.mode))}
          >
            {#if chosen}<Check />{:else}<Plus />{/if}
          </button>
        </div>
      {/each}
    </div>
  {/if}
{/each}
