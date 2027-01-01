<script>
  import { onMount } from "svelte";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import X from "@lucide/svelte/icons/x";
  export let title, close;
  export let back = undefined;
  let el;
  onMount(() => {
    el.showModal();
    return () => el?.close();
  });
</script>

<dialog
  class="sparkModal"
  bind:this={el}
  on:cancel|preventDefault={close}
  aria-label={title}
>
  <div class="row spread modalTop">
    {#if back}
      <button class="return" aria-label="Back to coverage" on:click={back}><ChevronLeft size={18} aria-hidden="true"/>Back</button>
    {/if}
    <h2>{title}</h2>
    <button aria-label="Close" on:click={close}><X /></button>
  </div>
  <div class="modalInside stack"><slot /></div>
</dialog>

<style>
  .return {color:var(--accent);white-space:nowrap;padding-inline:0 4px;gap:2px}
  :global([data-theme=light]) .modalTop button {color:#192019}
  .return + h2 {flex:1;font-size:1.12rem;overflow-wrap:anywhere}
</style>
