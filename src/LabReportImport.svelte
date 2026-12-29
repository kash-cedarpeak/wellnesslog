<script>
  import { onDestroy, tick } from "svelte";
  import {
    FileUp,
    PencilLine,
    ChevronRight,
    Pencil,
    ZoomIn,
    ZoomOut,
    FileText,
    ArrowLeft,
  } from "@lucide/svelte";
  import { reviewRows } from "./labReport.js";
  import { resultDate } from "./health.js";

  let { labs, save, pending, close, manual, title = $bindable() } = $props();
  let pages = $state([]),
    active = $state(0),
    progress = $state(""),
    error = $state("");
  let compare = $state(false),
    zoom = $state(false);
  let editing = $state(null),
    dateEdit = $state(false),
    newDate = $state("");
  let controller;
  let picker = $state(),
    reviewTitle = $state();
  const current = $derived(pages[active]);
  const drafts = $derived(pages.flatMap((p) => p.rows));
  const review = $derived(reviewRows(drafts, labs));
  const offset = $derived(
    pages.slice(0, active).reduce((n, p) => n + p.rows.length, 0),
  );
  const selected = $derived(review.filter((_, i) => drafts[i].include));
  const blocked = $derived(selected.filter((r) => r.issue).length);
  const unreviewed = $derived(
    pages.findIndex((p) => !p.confirmed && p.rows.some((r) => r.include)),
  );
  const busy = $derived(pending || !!editing || dateEdit);
  const ready = $derived(
    selected.length && !blocked && unreviewed === -1 && !busy,
  );
  const pageDates = $derived([
    ...new Set(current?.rows.map((r) => r.date) || []),
  ]);
  const oneDate = $derived(pageDates.length === 1 ? pageDates[0] : "");
  const needsDate = $derived(pageDates.includes(""));
  onDestroy(() => controller?.abort());

  async function read(files) {
    if (!files.length) return;
    controller = new AbortController();
    const { signal } = controller;
    progress = "Opening report…";
    title = "Reading lab reports";
    error = "";
    try {
      const { readLabReport } = await import("./readLabReport.js");
      signal.throwIfAborted();
      const found = await readLabReport(
        files,
        signal,
        (message) => (progress = message),
      );
      signal.throwIfAborted();
      const rows = found.flatMap((p) => p.rows);
      for (const row of rows) row.include = true;
      const checks = reviewRows(rows, labs);
      for (const [i, check] of checks.entries())
        if (check.issue && check.row.date) rows[i].include = false;
      pages = found.map((p) => ({ ...p, confirmed: false }));
      title = "Report summary";
      active = 0;
    } catch (e) {
      if (!signal.aborted) {
        error = e.message;
        title = "";
      }
    } finally {
      progress = "";
    }
  }
  function restart() {
    title = "";
    pages = [];
    compare = false;
    zoom = false;
  }
  async function setPage(index) {
    zoom = false;
    active = index;
    await tick();
    reviewTitle?.closest("dialog")?.scrollTo?.(0, 0);
  }
  function changeDate() {
    newDate = oneDate;
    dateEdit = true;
  }
  function applyDate() {
    if (!resultDate(newDate)) return;
    for (const row of current.rows) row.date = newDate;
    current.confirmed = false;
    dateEdit = false;
  }
  function applyEdit() {
    current.rows[editing.index] = editing.row;
    current.confirmed = false;
    editing = null;
  }
  function submit() {
    if (ready) save(selected.map((item) => item.row));
  }
</script>

<div class="report stack">
  {#if progress}
    <div class="loading stack" role="status">
      <progress aria-label="Reading report"></progress>
      <span>{progress}</span>
    </div>
  {:else if !current}
    <div class="choices">
      <button
        class="method"
        aria-label="Enter manually"
        aria-describedby="manualHint"
        onclick={manual}
      >
        <span class="icon"><PencilLine size={22} /></span>
        <span>
          <strong>Enter manually</strong><small id="manualHint">
            Type in one or more results for the same date.
          </small>
        </span>
        <ChevronRight size={18} />
      </button>
      <button
        class="method"
        aria-label="Upload a report"
        aria-describedby="uploadHint"
        onclick={() => picker.click()}
      >
        <span class="icon"><FileUp size={22} /></span>
        <span>
          <strong>Upload a report</strong><small id="uploadHint">
            Choose a PDF or screenshots and review the results we find.
          </small>
        </span>
        <ChevronRight size={18} />
      </button>
      <input
        hidden
        aria-label="Lab reports"
        type="file"
        bind:this={picker}
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        onchange={(e) => {
          read(Array.from(e.currentTarget.files));
          e.currentTarget.value = "";
        }}
      />
    </div>
    {#if error}<p class="warning" role="alert">{error}</p>{/if}
    <p>
      English reports · PDF, PNG, JPEG or WebP · Up to 12 pages and 20 MiB.
      Files stay on this device.
    </p>
  {:else}
    <div class="row spread wrap">
      <div>
        <h3 bind:this={reviewTitle}>
          {drafts.length}
          {drafts.length === 1 ? "result" : "results"} found
        </h3>
        <p>
          {pages.length}
          {pages.length === 1 ? "page" : "pages"} · {selected.length} selected{blocked
            ? " · " + blocked + " to check"
            : ""}
        </p>
      </div>
      <button
        class="outline"
        aria-expanded={compare}
        onclick={() => {
          compare = !compare;
          zoom = false;
        }}
      >
        <FileText size={16} />{compare ? "Hide original" : "View original"}
      </button>
    </div>
    {#if pages.length > 1}
      <label>
        Report page
        <select
          value={active}
          onchange={(e) => setPage(Number(e.currentTarget.value))}
          disabled={busy}
        >
          {#each pages as page, i}
            <option value={i}>
              {i + 1}. {page.label} · {page.confirmed
                ? "Reviewed"
                : page.rows.length + " found"}
            </option>
          {/each}
        </select>
      </label>
    {/if}
    {#key current}
      <div class={["summaryGrid", { compare }]}>
        {#if compare}
          <section class="source">
            <div class="row spread wrap">
              <strong>{current.label}</strong>
              <button
                class="outline"
                onclick={() => (zoom = !zoom)}
                aria-pressed={zoom}
              >
                {#if zoom}<ZoomOut size={16} /> Fit page{:else}<ZoomIn
                    size={16}
                  /> Zoom in{/if}
              </button>
            </div>
            <div class={["paper", { zoom }]}>
              <img
                src={current.image}
                alt="Original lab report for comparison"
              />
            </div>
          </section>
        {/if}
        <section class="summary">
          {#if !current.rows.length}
            <p class="warning" role="status">
              {current.failed
                ? "Image recognition was unavailable."
                : "No numeric results detected on this page."} Try a clearer image
              or a closer crop.
            </p>
          {:else}
            {#if pages.length === 1 && !compare}<p class="fileName">
                <FileText size={15} />{current.label}
              </p>{/if}
            {#if dateEdit}
              <div class="row wrap dateEditor">
                <label>
                  Collection date for this page
                  <input
                    placeholder="YYYY-MM-DD"
                    maxlength="10"
                    bind:value={newDate}
                  />
                </label>
                <button class="outline" onclick={() => (dateEdit = false)}>
                  Cancel date change
                </button>
                <button
                  class="bright"
                  disabled={!resultDate(newDate)}
                  onclick={applyDate}
                >
                  Apply to all rows
                </button>
              </div>
            {:else}
              <div class="row spread wrap">
                <strong>
                  {oneDate
                    ? "Collected " + oneDate
                    : needsDate
                      ? "Collection date missing"
                      : "Multiple collection dates"}
                </strong>
                <button class="link" disabled={busy} onclick={changeDate}>
                  {oneDate ? "Edit date" : "Set date for page"}
                </button>
              </div>
            {/if}
            <div class="readings">
              <div class="line labels" aria-hidden="true">
                <span>Test</span><span>Result</span><span>Unit</span><span
                ></span>
              </div>
              {#each current.rows as row, i}
                <div
                  role="group"
                  aria-label={"Reading " + (i + 1)}
                  class="item"
                >
                  {#if editing?.index === i}
                    <div class="correction">
                      <label class="wide">
                        Test name<input
                          maxlength="80"
                          list="knownTests"
                          bind:value={editing.row.name}
                        />
                      </label>
                      <label>
                        Result<input
                          maxlength="32"
                          bind:value={editing.row.value}
                        />
                      </label>
                      <label>
                        Unit<input
                          maxlength="32"
                          placeholder="Unknown"
                          bind:value={editing.row.unit}
                        />
                      </label>
                      <label class="date">
                        Collection date<input
                          placeholder="YYYY-MM-DD"
                          maxlength="10"
                          bind:value={editing.row.date}
                        />
                      </label>
                      <div class="row wrap actions wide">
                        <button
                          class="outline"
                          onclick={() => (editing = null)}
                        >
                          Cancel edit
                        </button>
                        <button class="bright" onclick={applyEdit}>Done</button>
                      </div>
                    </div>
                  {:else}
                    <div class="line">
                      <label class="test">
                        <input
                          type="checkbox"
                          aria-label={"Include result " + (i + 1)}
                          disabled={busy}
                          bind:checked={row.include}
                          onchange={() => (current.confirmed = false)}
                        />
                        <span>
                          {row.name || "Missing name"}{#if !oneDate}<small>
                              {row.date || "Date missing"}
                            </small>{/if}
                        </span>
                      </label>
                      <strong>{row.value || "—"}</strong>
                      <span class="unit">{row.unit || "—"}</span>
                      <button
                        class="link"
                        disabled={busy}
                        aria-label={"Edit result " + (i + 1)}
                        onclick={() =>
                          (editing = { index: i, row: { ...row } })}
                      >
                        <Pencil size={14} />Edit
                      </button>
                    </div>
                    {#if review[offset + i].issue}
                      <p class={{ warning: row.include }}>
                        {review[offset + i].issue}
                      </p>
                    {/if}
                  {/if}
                </div>
              {/each}
            </div>
            {#if current.rows.some((r) => r.include)}
              <label class="toggle">
                <input
                  type="checkbox"
                  disabled={busy}
                  bind:checked={current.confirmed}
                />
                I checked the selected results on this page against the report.
              </label>
            {/if}
          {/if}
        </section>
      </div>
    {/key}
    <div class="row spread wrap">
      <button disabled={busy} class="link" onclick={restart}>
        <ArrowLeft size={15} />Start over
      </button>
      <div class="row wrap actions">
        <button class="outline" disabled={pending} onclick={close}>
          Cancel
        </button>
        {#if pages.length > 1 && unreviewed !== -1 && unreviewed !== active}
          <button
            class="bright"
            disabled={busy}
            onclick={() => setPage(unreviewed)}
          >
            Review page {unreviewed + 1}
          </button>
        {:else if selected.length}
          <button class="bright" disabled={!ready} onclick={submit}>
            Save {selected.length}
            {selected.length === 1 ? "result" : "results"}
          </button>
        {/if}
      </div>
    </div>
  {/if}
  {#if progress}<button class="outline" onclick={close}>Cancel</button>{/if}
</div>

<style>
  .report {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  input[hidden] {
    display: none;
  }
  .choices {
    display: grid;
    gap: 12px;
  }
  .method {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 16px;
    padding: 20px;
    text-align: left;
    border: 1px solid var(--edge);
    border-radius: 14px;
  }
  .method:hover {
    border-color: var(--accent);
  }
  .icon {
    display: grid;
    place-items: center;
    color: var(--accent);
    width: 44px;
    height: 44px;
    background: var(--hover);
    border-radius: 12px;
  }
  .method strong {
    font-size: 1.02rem;
  }
  .method small {
    margin-top: 4px;
  }
  small,
  p,
  .unit,
  .labels {
    display: block;
    color: var(--sub);
    font-weight: 400;
    font-size: 0.875rem;
    line-height: 1.5;
  }
  .loading {
    align-items: center;
    padding: 24px;
    text-align: center;
  }
  h3 {
    font-size: 1.2rem;
    margin: 0 0 3px;
  }
  .summaryGrid,
  .summary,
  .source {
    display: grid;
    gap: 12px;
    align-items: start;
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
  }
  .summaryGrid.compare {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }
  .source {
    position: sticky;
    top: 80px;
  }
  .source strong {
    flex: 1;
    min-width: 0;
  }
  .paper {
    max-height: 58vh;
    overflow: auto;
    border: 1px solid var(--edge);
    border-radius: 10px;
  }
  .paper img {
    width: 100%;
    display: block;
    max-width: none;
  }
  .paper.zoom img {
    width: 220%;
  }
  .link {
    color: var(--accent);
    padding: 6px 0;
    gap: 5px;
  }
  .link:hover {
    background: none;
    text-decoration: underline;
  }
  .fileName {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dateEditor {
    align-items: end;
  }
  .dateEditor label {
    min-width: 0;
    flex: 1 1 160px;
  }
  .readings {
    border: 1px solid var(--edge);
    border-radius: 12px;
  }
  .line {
    display: grid;
    grid-template-columns:
      minmax(0, 2fr) minmax(0, 0.85fr) minmax(0, 0.9fr)
      52px;
    align-items: center;
    gap: 10px;
    padding: 4px 14px;
    min-height: 54px;
  }
  .labels {
    padding-block: 9px;
    background: var(--hover);
    border-radius: 11px 11px 0 0;
    min-height: 0;
    font-size: 0.8rem;
  }
  .item {
    border-top: 1px solid var(--edge);
  }
  .item p {
    margin: 0 12px 10px;
  }
  .line strong {
    font-variant-numeric: tabular-nums;
  }
  .correction {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(9rem, 1.4fr);
    gap: 10px;
    padding: 14px;
    background: var(--hover);
    border-radius: 10px;
  }
  .wide {
    grid-column: 1/-1;
  }
  input,
  select,
  label {
    width: 100%;
    min-width: 0;
  }
  .test,
  .toggle {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 10px;
    min-height: 40px;
  }
  .test span {
    min-width: 0;
  }
  input[type="checkbox"] {
    width: 18px;
    height: 18px;
    flex: none;
    accent-color: var(--accent);
  }
  .actions {
    justify-content: flex-end;
  }
  @media (max-width: 860px) {
    .summaryGrid.compare {
      grid-template-columns: minmax(0, 1fr);
    }
    .source {
      position: static;
    }
    .paper {
      max-height: 36vh;
    }
  }
  @media (max-width: 520px) {
    .method {
      padding: 14px;
      gap: 10px;
    }
    .icon {
      width: 34px;
      height: 34px;
    }
    .line {
      grid-template-columns: minmax(0, 1fr) 52px;
      gap: 2px 6px;
      padding: 8px 12px;
    }
    .line.labels {
      display: none;
    }
    .item:nth-child(2) {
      border: 0;
    }
    .line .link {
      grid-area: 1/2/3/3;
    }
    .line strong {
      grid-area: 2/1;
      margin-left: 28px;
    }
    .line .unit {
      grid-area: 3/1;
      margin-left: 28px;
    }
    .correction {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .date {
      grid-column: 1/-1;
    }
  }
</style>
