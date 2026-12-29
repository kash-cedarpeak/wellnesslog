<script>
  import { studyGuide, evidenceTypes } from "./evidence.js";
  export let entry;
  $: study = studyGuide(entry.name);
</script>

{#if study}
  <section class="guideText">
    <h3>What the studies looked at</h3>
    <p>{study.outcome}</p>
    <small>
      {evidenceTypes[study.evidence]} · Based on the references below
    </small>
    <h3>What you can track</h3>
    {#if study.measure}
      <p>{study.measure}</p>
      <p>{study.guidance}</p>
      <small>Also consider {study.context.toLowerCase()}.</small>
      {#if study.reviewDays}
        <small>
          Review after {study.reviewDays} days of logs. This is a reminder to look
          for patterns, not a prediction of benefit.
        </small>
      {/if}
    {:else if study.evidence === "verify"}
      <p>Confirm the exact product before matching a study to it.</p>
    {:else}
      <p>
        Track intake consistency. Activity and sleep logs alone can’t establish
        this outcome.
      </p>
    {/if}
  </section>
{/if}

<style>
  small {
    display: block;
    margin-top: 7px;
  }
  h3:not(:first-child) {
    margin-top: 16px;
  }
</style>
