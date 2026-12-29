<script>
  import Modal from "./Modal.svelte";
  import { list } from "./api.js";
  import { matchesSupplement } from "./guide.js";
  import { intakeHistory, regimenChanges, matchesHistory } from "./regimen.js";

  export let close,
    today,
    entry = null;
  let query = "",
    changes = false,
    limit = 30;
  let request = load();
  async function load() {
    const rows = await list("supplements");
    const plans = rows.find((r) => r.kind === "regimen")?.body.plans || [];
    return {
      intakes: intakeHistory(rows, today),
      events: regimenChanges(plans),
    };
  }
  function matches(name, search) {
    return entry
      ? matchesSupplement(entry, name)
      : matchesHistory(name, search);
  }
  function filterHistory(events, search) {
    return events
      .map((event) => ({
        ...event,
        lines: event.lines.filter((line) =>
          line.schedule
            ? event.members.some((name) => matches(name, search))
            : matches(line.name, search) ||
              (line.previous && matches(line.previous, search)),
        ),
      }))
      .filter((event) => event.lines.length);
  }
  const stamp = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
</script>

<Modal title="Supplement history" {close}>
  {#if entry}
    <strong>{entry.displayName ?? entry.name}</strong>
  {:else}
    <input
      type="search"
      aria-label="Filter supplement history"
      placeholder="Find a supplement"
      bind:value={query}
      on:input={() => (limit = 30)}
    />
  {/if}
  <div class="historyTabs">
    <button
      aria-pressed={!changes}
      on:click={() => {
        changes = false;
        limit = 30;
      }}
    >
      Intake
    </button>
    <button
      aria-pressed={changes}
      on:click={() => {
        changes = true;
        limit = 30;
      }}
    >
      Regimen changes
    </button>
  </div>
  {#await request}
    <small role="status">Loading history…</small>
  {:then data}
    {#if changes}
      {@const events = filterHistory(data.events, query)}
      <small>
        Dates show when the schedule was saved. Earlier changes may be
        unavailable. A schedule doesn’t confirm intake.
      </small>
      {#each events.slice(0, limit) as event}
        <article>
          <strong>
            {event.baseline ? "Earliest saved plan" : "Schedule updated"}
          </strong>
          <small>
            {event.saved
              ? stamp.format(new Date(event.saved))
              : "Save date unknown"}
          </small>
          {#each event.lines as line}<p>{line.text}</p>{/each}
        </article>
      {:else}<p>No saved schedule changes for this selection.</p>{/each}
      {#if events.length > limit}<button
          class="outline"
          on:click={() => (limit += 30)}
        >
          Show older changes
        </button>{/if}
    {:else}
      {@const items = data.intakes.filter((i) => matches(i.name, query))}
      <small>
        Saved entries through {today}. Times are scheduled. Unlogged means
        intake is unknown. Unsaved occurrences are excluded.
      </small>
      {#if items.length}
        <div class="counts" aria-label="Saved intakes">
          {#each ["Taken", "Skipped", "Unlogged"] as state}
            <span>
              <b>{items.filter((i) => i.state === state).length}</b>{state}
            </span>
          {/each}
        </div>
      {/if}
      {#each items.slice(0, limit) as item}
        <article>
          <small>
            {item.date}
            {item.time}{item.window && item.window !== item.name
              ? " · " + item.window
              : ""}
          </small>
          <div class="intake">
            <strong>{item.name}</strong><span
              class:positive={item.state === "Taken"}
            >
              {item.state}
            </span>
          </div>
          {#if item.amount}<small>{item.amount}</small>{/if}
        </article>
      {:else}<p>No saved intakes for this selection.</p>{/each}
      {#if items.length > limit}<button
          class="outline"
          on:click={() => (limit += 30)}
        >
          Show older intakes
        </button>{/if}
    {/if}
  {:catch error}
    <p role="alert">{error.message}</p>
    <button class="outline" on:click={() => (request = load())}>Retry</button>
  {/await}
</Modal>

<style>
  .historyTabs,
  .counts,
  .intake {
    display: flex;
    gap: 8px;
    justify-content: space-between;
    align-items: center;
  }
  .historyTabs button {
    flex: 1;
    border: 1px solid var(--edge);
    border-radius: 12px;
    min-height: 44px;
  }
  .historyTabs [aria-pressed="true"] {
    background: var(--accent);
    color: #12160e;
  }
  article {
    border-top: 1px solid var(--edge);
    padding-top: 12px;
    overflow-wrap: anywhere;
  }
  article p {
    margin: 7px 0 0;
    font-size: 0.92rem;
  }
  small,
  b {
    display: block;
  }
  .intake {
    margin: 3px 0;
  }
  .intake span {
    flex: none;
    font-size: 0.85rem;
  }
  .positive {
    color: var(--accent);
  }
  .counts {
    padding: 12px 0;
    text-align: center;
    font-size: 0.85rem;
  }
  .counts span {
    flex: 1;
  }
  .counts b {
    font-size: 1.25rem;
  }
  .counts span + span {
    border-left: 1px solid var(--edge);
  }
</style>
