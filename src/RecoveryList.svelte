<script>
  import {clockAt, recoveryName, duration} from "./recovery.js"
  export let rows, start
</script>

<ol aria-label="Recovery sessions">
  {#each rows as row,i}
    <li>
      {#if start}<span>{clockAt(start, duration(rows.slice(0,i)))}</span>{/if}
      {recoveryName(row.option)}
      <strong>{row.minutes} min</strong>
    </li>
  {/each}
</ol>

<style>
  ol { margin: 0; padding: 0; list-style: none }
  li { display: flex; align-items: baseline; gap: .75rem; padding: .65rem 0; font-size: var(--small); font-variant-numeric: tabular-nums }
  li + li { border-top: 1px solid var(--edge) }
  span { color: var(--sub); white-space: nowrap }
  strong { margin-left: auto; white-space: nowrap }
</style>
