<script>
  import { prompts } from "./checkIn.js";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Check from "@lucide/svelte/icons/check";
  let { slot, value, onanswer, disabled, current } = $props();
  let editing = $state(false);
  let offerContext = $state(false);
  let saving = $state(false);
  let problem = $state("");
  const saved = $derived(value?.[slot]);
  const prompt = $derived(prompts[slot]);
  const followUp = $derived(slot === "evening" && saved === "Stressful");

  async function choose(field, choice) {
    if (saving || disabled) return;
    saving = true;
    problem = "";
    try {
      await onanswer(field, choice);
      offerContext = choice === "Stressful";
      editing = false;
    } catch (error) {
      problem = error.message;
    } finally {
      saving = false;
    }
  }
</script>

<div class="checkin" aria-busy={saving}>
  {#if !editing && (saved || !current)}
    <button
      class="answer"
      disabled={disabled || saving}
      onclick={() => (editing = true)}
    >
      {#if saved}<Check />{/if}
      {slot === "morning" ? "Morning" : "Evening"}{saved
        ? " · " + saved
        : " check-in"}
      {#if followUp && value.context}
        · {value.context}{/if}
      <Pencil />
    </button>
  {:else}
    <div role="group" aria-label={prompt.question}>
      <div class="question">
        {prompt.question}
        {#if editing}
          <button
            disabled={disabled || saving}
            onclick={() => (editing = false)}
          >
            Cancel
          </button>
        {/if}
      </div>
      <div class="choices">
        {#each prompt.options as option}
          <button
            disabled={disabled || saving}
            aria-pressed={saved === option}
            onclick={() => choose(slot, option)}
          >
            {option}
          </button>
        {/each}
      </div>
      {#if saved}<button
          disabled={disabled || saving}
          onclick={() => choose(slot, null)}
        >
          Clear answer
        </button>{/if}
    </div>
  {/if}
  {#if followUp && ((!value.context && (offerContext || current)) || editing)}
    <div role="group" aria-label={prompts.context.question}>
      <div class="question">{prompts.context.question}</div>
      <div class="choices">
        {#each prompts.context.options as option}
          <button
            disabled={disabled || saving}
            aria-pressed={value.context === option}
            onclick={() =>
              choose("context", value.context === option ? null : option)}
          >
            {option}
          </button>
        {/each}
      </div>
    </div>
  {/if}
  {#if problem}<small role="alert">{problem}</small>{/if}
  <span class="sr" role="status">
    {saving ? "Saving…" : saved ? "Saved " + saved : ""}
  </span>
</div>

<style>
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .checkin {
    border-top: 1px solid color-mix(in srgb, var(--tone) 22%, transparent);
    padding-top: 7px;
    margin-top: 8px;
    font-size: 14px;
    min-width: 0;
  }
  .question,
  .answer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 31px;
    font-weight: 600;
  }
  button {
    font: inherit;
    background: none;
    color: inherit;
    min-height: 36px;
    border: 0;
    padding: 0;
  }
  .answer {
    justify-content: flex-start;
    flex-wrap: wrap;
    width: 100%;
    text-align: left;
  }
  .answer :global(svg) {
    width: 15px;
    height: 15px;
    color: var(--tone);
  }
  .answer :global(svg:last-child) {
    margin-left: auto;
    width: 13px;
    color: inherit;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .choices button {
    font-size: 13px;
    flex: 1 0 auto;
    border-radius: 11px;
    background: color-mix(in srgb, var(--tone) 9%, transparent);
    padding: 4px 7px;
  }
  .choices button[aria-pressed="true"],
  .choices button:hover {
    background: var(--tone);
    color: #111;
  }
  .question button,
  .checkin [role="group"] > button {
    font-size: 13px;
    text-decoration: underline;
  }
  @media (pointer: coarse) {
    button,
    .answer {
      min-height: 44px;
    }
  }
</style>
