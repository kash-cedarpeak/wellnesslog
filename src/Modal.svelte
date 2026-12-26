<script>
  import { onMount } from "svelte";
  import X from "@lucide/svelte/icons/x";
  export let title, close;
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
    <h2>{title}</h2>
    <button aria-label="Close" on:click={close}><X /></button>
  </div>
  <div class="modalInside stack"><slot /></div>
</dialog>
