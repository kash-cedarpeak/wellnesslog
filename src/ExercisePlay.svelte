<script>
  import CirclePlay from "@lucide/svelte/icons/circle-play";

  export let name, player, video;
  let failed = "";
  $: showImage = player.thumbnail && player.thumbnail !== failed;
</script>

<button
  type="button"
  class={showImage ? "exerciseThumbnail" : "exerciseSymbol green compact"}
  title={"Play on " + player.provider}
  aria-label={"Play " + name + " on " + player.provider}
  on:click={() => video(name, true)}
>
  {#if showImage}
    {#key player.thumbnail}
      <img
        src={player.thumbnail}
        alt=""
        width="320"
        height="180"
        loading="lazy"
        decoding="async"
        crossorigin="anonymous"
        referrerpolicy="no-referrer"
        on:error={(event) => failed = event.currentTarget.src}
      />
    {/key}
    <span>YouTube</span>
  {:else}
    <CirclePlay size={22} />
  {/if}
</button>

<style>
  button.exerciseThumbnail {
    position: relative;
    z-index: 1;
    flex: none;
    width: clamp(72px, 6.5vw, 92px);
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--sub);
  }
  .exerciseThumbnail img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 9;
    border-radius: 8px;
    outline: 1px solid var(--edge);
  }
  .exerciseThumbnail span {
    font-size: 0.7rem;
    line-height: 1.15;
    font-weight: 600;
  }
  .exerciseThumbnail:is(:hover, :focus-visible) img {
    outline: 2px solid var(--accent);
  }
</style>
