<script>
  import { ArrowLeft, Table2 } from "@lucide/svelte";
  let { groups, showCharts, edit } = $props();
  let search = $state("");
  let start = $state(0);
  let scroller = $state();
  const count = $derived(groups.reduce((sum, g) => sum + g.results.length, 0));
  const rows = $derived(
    groups.map((group) => ({
      group,
      readings: new Map(group.results.map((row) => [row.date, row])),
    })),
  );
  const dates = $derived(
    [
      ...new Set(
        groups.flatMap((group) => group.results.map((row) => row.date)),
      ),
    ]
      .sort()
      .reverse(),
  );
  const visible = $derived(
    rows.filter(({ group }) =>
      (group.name + " " + group.unit)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ),
  );
  // Limit the number of cells rendered for unusually sparse histories.
  const size = $derived(Math.floor(10000 / groups.length));
  const offset = $derived(
    Math.min(start, Math.floor((dates.length - 1) / size) * size),
  );
  const columns = $derived(dates.slice(offset, offset + size));

  function page(delta) {
    start = offset + delta;
    scroller.scrollTo(0, 0);
  }
</script>

<section class="panel stack">
  <div class="row spread wrap">
    <h2><Table2 size={20} /> Lab history</h2>
    <button class="back" onclick={() => showCharts()}>
      <ArrowLeft size={16} /> Back to charts
    </button>
  </div>
  <div class="row spread wrap">
    <input
      type="search"
      aria-label="Find a test"
      placeholder="Search tests"
      bind:value={search}
    />
    <span>
      {count}
      {count === 1 ? "result" : "results"} · {dates.length}
      {dates.length === 1 ? "date" : "dates"} · Newest first
    </span>
  </div>
  {#if visible.length}
    <p>
      Choose a test to see its chart or a value to edit it. A dash means no
      result was recorded.
    </p>
    {#if dates.length > size}
      <div class="row spread wrap">
        <button class="outline" disabled={!offset} onclick={() => page(-size)}>
          Newer dates
        </button>
        <span>
          Dates {offset + 1}–{offset + columns.length} of {dates.length}
        </span>
        <button
          class="outline"
          disabled={offset + size >= dates.length}
          onclick={() => page(size)}
        >
          Older dates
        </button>
      </div>
    {/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Arrow keys scroll the two-dimensional table.) -->
    <div
      class="scroll"
      bind:this={scroller}
      role="region"
      aria-label="Lab history by date"
      tabindex="0"
    >
      <table aria-label="Lab results">
        <thead>
          <tr>
            <th scope="col">Test and unit</th>
            {#each columns as date}
              <th scope="col"><time datetime={date}>{date}</time></th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each visible as { group, readings } (group.key)}
            <tr>
              <th scope="row">
                <button onclick={() => showCharts(group)}>
                  {group.name}
                  <small>{group.unit || "Unit unconfirmed"}</small>
                </button>
              </th>
              {#each columns.map((date) => readings.get(date)) as row}
                <td>
                  {#if row}
                    <button
                      aria-label={`Edit ${group.name} ${row.date}, ${row.value} ${group.unit}`.trim()}
                      title={row.note || "Edit result"}
                      onclick={() => edit(row)}
                    >
                      {row.value}
                    </button>
                  {:else}
                    <span>—</span>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p>No tests match your search.</p>
  {/if}
</section>

<style>
  section {
    min-width: 0;
  }
  h2 {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  input {
    width: min(100%, 19rem);
  }
  span,
  p,
  small {
    color: var(--sub);
    font-size: 0.87rem;
  }
  .back,
  th button {
    color: var(--accent);
  }
  .back {
    padding: 8px 0;
  }
  button:hover {
    text-decoration: underline;
  }
  .scroll {
    min-width: 0;
    overflow: auto;
    max-height: 60vh;
    border: 1px solid var(--edge);
    border-radius: 12px;
  }
  table {
    width: 100%;
    font-variant-numeric: tabular-nums;
    border-spacing: 0;
    font-size: 0.89rem;
  }
  th,
  td {
    padding: 0;
    text-align: right;
    border-bottom: 1px solid var(--edge);
    white-space: nowrap;
  }
  th {
    position: sticky;
    background: var(--panel);
    z-index: 1;
  }
  thead th {
    top: 0;
    z-index: 2;
    background: var(--hover);
    padding: 13px 12px;
  }
  tr > th:first-child {
    left: 0;
    text-align: left;
    border-right: 1px solid var(--edge);
  }
  thead th:first-child {
    z-index: 3;
  }
  tbody tr:is(:hover, :focus-within) > * {
    background: var(--hover);
  }
  table button {
    display: block;
    font-size: inherit;
    padding: 9px 12px;
  }
  th button {
    width: clamp(7.25rem, 34vw, 14rem);
    white-space: normal;
    overflow-wrap: anywhere;
    text-align: left;
  }
  small {
    display: block;
    font-size: 0.77rem;
    font-weight: 400;
    margin-top: 3px;
  }
  td button {
    text-align: right;
    width: 100%;
    min-height: 44px;
  }
  td span {
    margin-right: 12px;
  }
</style>
