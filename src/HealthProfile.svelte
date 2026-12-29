<script>
  import {
    HeartPulse,
    ChartNoAxesCombined,
    Table2,
    Plus,
    Pencil,
    Download,
    Upload,
  } from "@lucide/svelte";
  import MacroPlan from "./MacroPlan.svelte";
  import { macroFields } from "./macros.js";
  import Modal from "./Modal.svelte";
  import LabTrend from "./LabTrend.svelte";
  import LabTable from "./LabTable.svelte";
  import LabFields from "./LabFields.svelte";
  import LabReportImport from "./LabReportImport.svelte";
  import { download } from "./api.js";
  import {
    checkHealth,
    emptyHealth,
    mergeHealth,
    profileFields,
    seriesFor,
    seriesKey,
  } from "./health.js";

  export let health = undefined,
    unit = "lb",
    openCoverage = undefined,
    today,
    persist;
  let dialog = "",
    labTitle = "",
    pending = false,
    error = "",
    draft,
    result,
    additional = [],
    original,
    preview;
  let search = "",
    tableView = false,
    chosen = "",
    applyUnit = false,
    failed;
  $: data = health || emptyHealth();
  $: fields = profileFields.filter(([key]) => data[key]);
  $: groups = seriesFor(data.labs);
  $: filtered = groups.filter((g) =>
    (g.name + " " + g.unit).toLowerCase().includes(search.trim().toLowerCase()),
  );
  $: selected = filtered.find((g) => g.key === chosen) || filtered[0];

  function showCharts(group) {
    if (group) {
      chosen = group.key;
      search = "";
    }
    tableView = false;
  }

  function open(title) {
    error = "";
    failed = null;
    labTitle = "";
    dialog = title;
  }
  function close() {
    if (!pending) {
      dialog = "";
      preview = null;
      failed = null;
    }
  }
  function editProfile() {
    draft = Object.fromEntries(
      profileFields.map(([key]) => [key, data[key] || ""]),
    );
    open(health ? "Edit health profile" : "Create health profile");
  }
  function editResult(row, group) {
    original = row;
    additional = [];
    applyUnit = false;
    result = row
      ? { ...row }
      : {
          name: group?.name || "",
          unit: group?.unit || "",
          date: today,
          value: "",
          note: "",
        };
    open(row ? "Edit lab result" : "Enter lab results");
  }
  function saveDetails() {
    const next = { ...data };
    for (const [key] of profileFields)
      if (draft[key].trim()) next[key] = draft[key].trim();
      else delete next[key];
    if (Object.keys(next).length === 1 && !health) {
      error = "Fill in at least one field to create your profile.";
      return;
    }
    return commit(next);
  }
  function saveResult() {
    const entry = Object.fromEntries(
      Object.entries(result).map(([k, v]) => [k, v.trim()]),
    );
    const labs = data.labs.map((row) => {
      if (row === original) return entry;
      if (
        applyUnit &&
        original &&
        !original.unit &&
        entry.name === original.name &&
        seriesKey(row) === seriesKey(original)
      )
        return { ...row, unit: entry.unit };
      return row;
    });
    if (!original) {
      labs.push(entry);
      for (const extra of additional) {
        labs.push({
          date: entry.date,
          name: extra.name.trim(),
          value: extra.value.trim(),
          unit: extra.unit.trim(),
          note: extra.note.trim(),
        });
      }
    }
    return commit({ ...data, labs }, entry);
  }
  async function commit(next, entry) {
    if (pending) return;
    failed = null;
    error = "";
    try {
      if (next) checkHealth(next);
      pending = true;
      await persist(next);
      if (entry || !next) {
        chosen = entry ? seriesKey(entry) : "";
        search = "";
      }
      pending = false;
      close();
    } catch (e) {
      if (pending) failed = next;
      error = e.message;
      pending = false;
    }
  }
  async function readFile(file) {
    if (!file) return;
    error = "";
    preview = null;
    failed = null;
    pending = true;
    try {
      if (file.size > 2 * 1024 * 1024)
        throw Error("Choose a profile smaller than 2 MiB.");
      const incoming = JSON.parse(await file.text());
      preview = mergeHealth(data, incoming);
    } catch (e) {
      error =
        e instanceof SyntaxError ? "Choose a valid JSON file." : e.message;
    } finally {
      pending = false;
    }
  }
  function backup(value) {
    download(
      "health-" + today + ".json",
      JSON.stringify(
        { format: "WellnessLog.health.v1", health: value },
        null,
        2,
      ),
    );
  }
</script>

{#if tableView && groups.length}
  <LabTable {groups} {showCharts} edit={editResult} />
{:else}
  <div class="healthGrid">
    <div class="stack">
      <section class="panel stack">
        <div class="row spread wrap">
          <h2><HeartPulse size={21} /> My Health</h2>
          {#if health}<button class="outline" onclick={editProfile}>
              <Pencil size={15} /> Edit profile
            </button>{/if}
        </div>
        <p>
          Keep goals, conditions, medications, allergies, family history and
          exam findings here. Lab results have their own dated history.
        </p>
        {#if fields.length}
          <dl>
            {#each fields as [key, label]}
              <dt>{label}</dt>
              <dd>{data[key]}</dd>
            {/each}
          </dl>
        {:else}
          {#if !health}<button class="bright" onclick={editProfile}>
              Create health profile
            </button>{/if}
        {/if}
      </section>
      <MacroPlan {health} {today} {unit} {persist} {openCoverage} />
      <section class="panel stack storage">
        <h3>Profile data</h3>
        <p>
          The server operator can read saved profiles. Your journal’s JSON
          backup includes this profile. Keep downloaded files private.
        </p>
        <div class="row wrap">
          <button class="outline" onclick={() => open("Import health profile")}>
            <Upload size={16} />Import profile
          </button>
          {#if health}
            <button class="outline" onclick={() => backup(data)}>
              <Download size={16} />Export profile
            </button>
            <button class="remove" onclick={() => open("Clear health profile")}>
              Clear profile
            </button>
          {/if}
        </div>
      </section>
    </div>
    <section class="panel stack labs">
      <div class="row spread wrap">
        <h2><ChartNoAxesCombined size={21} /> Lab history</h2>
        {#if groups.length}
          <button class="viewTable" onclick={() => (tableView = true)}>
            <Table2 size={16} /> View as table
          </button>
        {/if}
      </div>
      {#if !groups.length}
        <div class="empty">
          <h3>Start with a test result</h3>
          <p>
            Enter a test, date, value and unit. Add another result for the same
            test and unit to see the trend.
          </p>
        </div>
      {:else}
        <div class="selectors">
          <label>
            Find a test<input
              type="search"
              placeholder="Search tests"
              bind:value={search}
            />
          </label>
          <label>
            Test and unit
            <select
              disabled={!filtered.length}
              value={selected?.key}
              onchange={(e) => (chosen = e.currentTarget.value)}
            >
              {#each filtered as group}
                <option value={group.key}>
                  {group.name} · {group.unit || "Unit unconfirmed"} ({group
                    .results.length})
                </option>
              {/each}
            </select>
          </label>
        </div>
        {#if selected}
          <LabTrend group={selected} />
          <div class="row spread wrap">
            <h3>
              {selected.results.length}
              {selected.results.length === 1 ? "result" : "results"}
            </h3>
            <button class="outline" onclick={() => editResult(null, selected)}>
              Add another reading
            </button>
          </div>
          <ol aria-label="Lab results, newest first">
            {#each selected.results as row}
              <li>
                <div>
                  <time datetime={row.date}>{row.date}</time>{#if row.note}<p>
                      {row.note}
                    </p>{/if}
                </div>
                <strong>{row.value} {row.unit}</strong>
                <button
                  class="outline"
                  aria-label={"Edit " + row.name + " " + row.date}
                  onclick={() => editResult(row)}
                >
                  <Pencil size={15} />
                </button>
              </li>
            {/each}
          </ol>
        {:else}
          <p>No tests match your search.</p>
        {/if}
      {/if}
    </section>
  </div>
{/if}
<div class="labActions">
  <button class="bright" onclick={() => open("Add lab results")}>
    <Plus size={18} />Add lab results
  </button>
</div>

{#if dialog}
  {#key dialog}
    <Modal title={labTitle || dialog} {close}>
      <datalist id="knownTests">
        {#each [...new Set(groups.map((g) => g.name))] as name}
          <option value={name}></option>
        {/each}
      </datalist>
      {#if dialog === "Add lab results"}
        <LabReportImport
          bind:title={labTitle}
          manual={() => editResult()}
          labs={data.labs}
          {close}
          {pending}
          save={(rows) =>
            commit({ ...data, labs: [...data.labs, ...rows] }, rows[0])}
        />
      {:else if dialog === "Import health profile"}
        <p>
          Choose a health profile JSON file. Review the merged profile before
          saving. Existing values are never overwritten.
        </p>
        <label>
          Profile file<input
            type="file"
            accept=".json,application/json"
            disabled={pending}
            onchange={(e) => readFile(e.currentTarget.files[0])}
          />
        </label>
        {#if preview}
          <h3>Review profile</h3>
          <dl>
            {#each [...profileFields, ...macroFields] as [key, label]}
              {#if preview[key]}<dt>{label}</dt>
                <dd>{preview[key]}</dd>{/if}
            {/each}
            {#if preview.macroSettings}
              <dt>Macro plan</dt>
              <dd>{preview.macroSettings.protein}% protein · {preview.macroSettings.carbs}% carbs · {preview.macroSettings.fat}% fat · {preview.macroSettings.reduction} kcal/day reduction</dd>
            {/if}
          </dl>
          <strong>
            {preview.labs.length - data.labs.length} new {preview.labs.length -
              data.labs.length ===
            1
              ? "result"
              : "results"} · {preview.labs.length} total
          </strong>
          {#each seriesFor(preview.labs) as group}
            <details>
              <summary>
                {group.name} · {group.unit || "Unit unconfirmed"} ({group
                  .results.length})
              </summary>
              {#each group.results as row}
                <p>{row.date} · {row.value} {row.unit} {row.note || ""}</p>
              {/each}
            </details>
          {/each}
          <button
            class="bright"
            disabled={pending}
            onclick={() => commit(preview)}
          >
            Save imported profile
          </button>
        {/if}
      {:else if dialog === "Clear health profile"}
        <p>
          Remove all health details and lab results from this journal?
          Activities, settings and downloaded backups will stay unchanged. This
          cannot be undone.
        </p>
        <button
          class="outline remove"
          disabled={pending}
          onclick={() => commit(null)}
        >
          Clear all health data
        </button>
      {:else if dialog === "Delete lab result"}
        <p>
          Delete {original.name} from {original.date} ({original.value}
          {original.unit})?
        </p>
        <button
          class="outline remove"
          disabled={pending}
          onclick={() =>
            commit({ ...data, labs: data.labs.filter((r) => r !== original) })}
        >
          Confirm deletion
        </button>
      {:else if dialog === "Edit lab result" || dialog === "Enter lab results"}
        <form
          class="stack"
          onsubmit={(e) => {
            e.preventDefault();
            saveResult();
          }}
        >
          <label>
            Collection date<input
              required
              placeholder="YYYY-MM-DD, YYYY-MM or YYYY"
              maxlength="10"
              bind:value={result.date}
            />
          </label>
          <LabFields bind:row={result} />
          {#if original && !original.unit && result.unit?.trim() && original.name === result.name}
            <label class="check">
              <input type="checkbox" bind:checked={applyUnit} />Confirm this
              unit for all {original.name} results missing units
            </label>
          {:else}
            <p>
              Leave the unit blank if unknown. Different units have separate
              histories.
            </p>
          {/if}
          {#if !original}
            {#each additional as extra, i}
              <fieldset class="stack">
                <legend>Test {i + 2}</legend>
                <LabFields bind:row={extra} />
                <button
                  type="button"
                  class="remove"
                  disabled={pending}
                  onclick={() =>
                    (additional = additional.filter((_, index) => index !== i))}
                >
                  Remove test {i + 2}
                </button>
              </fieldset>
            {/each}
            <button
              type="button"
              class="outline"
              disabled={pending}
              onclick={() =>
                (additional = [
                  ...additional,
                  { name: "", value: "", unit: "", note: "" },
                ])}
            >
              <Plus size={16} />Add another test on this date
            </button>
          {/if}
          <div class="row wrap spread">
            {#if !original}
              <button
                type="button"
                class="outline"
                disabled={pending}
                onclick={close}
              >
                Cancel
              </button>
            {/if}
            <button class="bright" disabled={pending}>
              {additional.length
                ? "Save " + (additional.length + 1) + " results"
                : "Save result"}
            </button>
            {#if original}<button
                type="button"
                class="remove"
                disabled={pending}
                onclick={() => open("Delete lab result")}
              >
                Delete result
              </button>{/if}
          </div>
        </form>
      {:else}
        <form
          class="stack"
          onsubmit={(e) => {
            e.preventDefault();
            saveDetails();
          }}
        >
          {#each profileFields as [key, label]}
            <label>
              {label}
              {#if key === "birthYear"}<input
                  inputmode="numeric"
                  maxlength="4"
                  bind:value={draft[key]}
                />
              {:else}<textarea maxlength="4000" rows="2" bind:value={draft[key]}
                ></textarea>{/if}
            </label>
          {/each}
          <button class="bright" disabled={pending}>Save profile</button>
        </form>
      {/if}
      {#if error}<div class="warning" role="alert">{error}</div>{/if}
      {#if failed}<button class="outline" onclick={() => backup(failed)}>
          Download pending profile
        </button>{/if}
      {#if pending}<p role="status">Working…</p>{/if}
    </Modal>
  {/key}
{/if}

<style>
  .viewTable {
    color: var(--accent);
    padding: 8px 0;
  }
  .viewTable:hover {
    text-decoration: underline;
  }
  .labActions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    justify-content: flex-end;
    margin: var(--gap) 0;
  }
  .labActions button {
    min-height: 44px;
  }
  fieldset {
    min-width: 0;
    border: 0;
    border-top: 1px solid var(--edge);
    padding: 14px 0 0;
    margin: 0;
  }
  @media (max-width: 520px) {
    .labActions button {
      width: 100%;
    }
  }
  .healthGrid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: start;
    gap: var(--gap);
  }
  .healthGrid > *,
  .selectors > * {
    min-width: 0;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 1.15rem;
  }
  h2 :global(svg) {
    color: var(--accent);
  }
  dl,
  dd,
  ol {
    margin: 0;
    padding: 0;
  }
  dt,
  p,
  time {
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--sub);
  }
  dd,
  li p {
    white-space: pre-wrap;
    line-height: 1.5;
  }
  dd + dt {
    margin-top: 16px;
  }
  dd,
  strong,
  p,
  summary {
    overflow-wrap: anywhere;
  }
  .selectors {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    gap: 12px;
  }
  .empty {
    border: 1px dashed var(--edge);
    border-radius: 14px;
    padding: 32px 20px;
    text-align: center;
  }
  .empty h3 {
    margin: 0 0 8px;
  }
  li {
    display: grid;
    align-items: center;
    grid-template-columns: minmax(0, 1fr) minmax(0, auto) auto;
    gap: 12px;
    border-top: 1px solid var(--edge);
    padding: 10px 0;
    font-variant-numeric: tabular-nums;
  }
  li strong {
    text-align: right;
  }
  li button {
    min-height: 44px;
    min-width: 44px;
    justify-content: center;
  }
  .check {
    flex-direction: row;
    align-items: center;
  }
  .check input {
    min-height: 18px;
    min-width: 18px;
  }
  summary {
    cursor: pointer;
  }
  .remove {
    color: var(--orange);
  }
  @media (max-width: 850px) {
    .healthGrid {
      display: flex;
      flex-direction: column;
      align-items: stretch;
    }
    .healthGrid > .stack {
      display: contents;
    }
    .storage {
      order: 3;
    }
  }
  @media (max-width: 520px) {
    .selectors {
      grid-template-columns: 1fr;
    }
    .healthGrid .panel {
      padding: 16px;
    }
  }
  :global([data-theme="light"]) .remove {
    color: #8d3700;
  }
</style>
