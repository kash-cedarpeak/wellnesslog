<script>
  import { CirclePlay, ExternalLink } from "@lucide/svelte";
  import { exerciseSource, exercisePlayer, videoNotes } from "./sources.js";
  import { catalog } from "./data";
  import Modal from "./Modal.svelte";
  export let name, close, custom, history = null, play = false;
  $: source = exerciseSource(name, custom);
  $: player = exercisePlayer(name, custom);
  $: cue = catalog.find((e) => e.name === name)?.cue;
</script>

<Modal title={name} {close}>
  {#if cue}<p>{cue}</p>{/if}
  {#if videoNotes.has(name)}<small>{videoNotes.get(name)}</small>{/if}
  {#if player && play}
    <iframe
      class="exercisePlayer"
      title={name + " · " + player.provider}
      src={player.src}
      referrerpolicy="strict-origin"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowfullscreen
    ></iframe>
  {:else if player}
    <button class="outline row" on:click={() => play = true}>
      <CirclePlay size={18} /> Play video via {player.provider}
    </button>
  {/if}
  {#if source}
    <div class="row wrap guideLinks">
      {#if player}
        <a class="guideLink row" href={player.href} target="_blank" rel="noopener noreferrer">
          <span>Watch on {player.provider}</span>
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      {/if}
      {#if player?.href !== source.href}
        <a class="guideLink row" href={source.href} target="_blank" rel="noopener noreferrer">
          <span>Guide on {source.host}</span>
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      {/if}
    </div>
  {:else if !cue}
    <p>No exercise guide is linked.</p>
  {/if}
  {#if history}<button class="outline" on:click={() => history(name)}>
      View exercise history
    </button>{/if}
</Modal>
