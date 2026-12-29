<script>
  import { tick } from "svelte";
  import { supplements } from "./supp.js";

  let { label, placeholder, caption = "", value = $bindable(""), exercises = null, planned = [], add } = $props();
  const id = $props.id();
  const list = id + "-options";
  const name = (entry) => entry.displayName ?? entry.name;
  const normalize = (text) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();

  let editing = $state(false);
  let active = $state(-1);
  let options = $state();
  const query = $derived(normalize(value));
  const shortlist = $derived(exercises ? [] : supplements.filter(entry => planned.includes(entry.name)));
  const open = $derived(editing && (!!query || shortlist.length > 0));
  const matches = $derived.by(() => {
    if (!open) return [];
    if (!query) return shortlist;
    const words = query.split(" ");
    return (exercises ?? supplements)
      .map((entry) => {
        const title = normalize(name(entry));
        const terms = normalize(
          [title, entry.name, entry.equipment, entry.keywords].join(" "),
        );
        const rank =
          title === query
            ? 0
            : title.startsWith(query)
              ? 1
              : title.includes(query)
                ? 2
                : 3;
        return { entry, rank, terms };
      })
      .filter(({ terms }) => words.every((word) => terms.includes(word)))
      .sort((a, b) => a.rank - b.rank || name(a.entry).localeCompare(name(b.entry)))
      .map(({ entry }) => entry);
  });

  function dismiss() {
    editing = false;
    active = -1;
  }

  async function showPlanned() {
    if (query || !shortlist.length) return;
    editing = true;
    await tick();
    // Keep the choices above the schedule editor's sticky Save bar.
    options?.parentElement?.scrollIntoView?.({ block: "nearest" });
  }

  function choose(entry) {
    dismiss();
    if (exercises) {
      value = "";
      add(entry);
    } else {
      value = name(entry);
    }
  }

  function navigate(event) {
    if (event.isComposing) return;
    if (event.key === "Enter" && (open || exercises)) {
      event.preventDefault();
      if (matches[active]) choose(matches[active]);
      else if (exercises && matches.length) choose(matches[0]);
      else dismiss();
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    } else if (["ArrowDown", "ArrowUp"].includes(event.key) && (query || shortlist.length)) {
      event.preventDefault();
      editing = true;
      if (!matches.length) return;
      const last = matches.length - 1;
      active =
        event.key === "ArrowDown"
          ? (active + 1) % matches.length
          : active <= 0
            ? last
            : active - 1;
      requestAnimationFrame(() =>
        options?.children[active]?.scrollIntoView?.({ block: "nearest" }),
      );
    }
  }
</script>

<label>
  {caption}
  <input
    role="combobox"
    aria-label={label}
    aria-expanded={open}
    aria-autocomplete="list"
    aria-controls={open ? list : undefined}
    aria-activedescendant={open && matches[active] ? list + "-" + active : undefined}
    autocomplete="off"
    placeholder={placeholder ?? (exercises ? "Find an exercise or equipment" : "Supplement")}
    required={!exercises}
    maxlength="120"
    bind:value
    onfocus={showPlanned}
    oninput={() => {
      editing = true;
      active = -1;
    }}
    onkeydown={navigate}
    onblur={dismiss}
  />
</label>
{#if open}
  <div class="suggestions">
    {#if !query}<small>In Plan</small>{/if}
    <ul role="listbox" id={list} aria-label={label + " suggestions"} bind:this={options}>
      {#each matches as entry, index}
        <li
          role="option"
          aria-selected={active === index}
          id={list + "-" + index}
          tabindex="-1"
          onmousedown={(event) => event.preventDefault()}
          onclick={() => choose(entry)}
          onkeydown={(event) => {
            if (event.key === "Enter") choose(entry);
          }}
        >
          {name(entry)}
          {#if exercises && entry.equipment}<small>{entry.equipment}</small>{/if}
        </li>
      {/each}
    </ul>
    {#if !matches.length}
      <small role="status">
        {exercises
          ? "No matching exercises available for this activity."
          : "No library match. You can keep this name."}
      </small>
    {/if}
  </div>
{/if}

<style>
  label,
  input {
    width: 100%;
    min-width: 0;
  }
  .suggestions {
    scroll-margin-bottom: 5rem;
    grid-column: 1 / -1;
    order: 1;
    min-width: 0;
    background: var(--panel);
    border: 1px solid var(--edge);
    border-radius: 12px;
    overflow: hidden;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    max-height: min(12rem, 30dvh);
    overflow-y: auto;
  }
  li,
  .suggestions > small {
    padding: 11px 13px;
    display: block;
    overflow-wrap: anywhere;
  }
  li {
    cursor: pointer;
    min-height: 44px;
  }
  li + li {
    border-top: 1px solid var(--edge);
  }
  li:hover,
  li[aria-selected="true"] {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  small {
    color: var(--sub);
  }
  li small {
    display: inline;
    margin-left: 8px;
  }
</style>
