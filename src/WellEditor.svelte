<script>
  import {entryTitle, markIntake} from "./regimen.js";
  import SupplementFields from "./SupplementFields.svelte";
  import Modal from "./Modal.svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Check from "@lucide/svelte/icons/check";
  import { uid, shift, dateKey } from "./data";
  import {onDestroy} from "svelte";import { key } from "./api";
  import { autosaver } from "./autosave.js";
  const journalSave = autosaver();
  import { journalOptions, journalOption } from "./six";
  export let draft, close, submit, busy, error, base;
  export let windows = [];
  const routine = draft.routine,
    existing = draft.version > 0;
  let b = structuredClone(draft.body),
    repeat = 1,
    interval = 1,
    saveCopy = false;
  let items = b.items || [
    {
      name: b.type === "Supplement" ? b.text : "",
      amount: b.dose || "",
      done: b.status === "done",
    },
  ];
  let notes = b.items ? b.notes || "" : b.type === "Supplement" ? "" : b.text;
  let title = entryTitle(b) || "",
    done = b.status === "done",
    problem = "";
  $: supp = b.type === "Supplement";
  $: otherWindows = !supp || routine ? [] : windows.filter(r =>
    r.id !== draft.id && r.body.date === b.date && r.body.type === "Supplement" && !r.body.skipped
  ).flatMap(r=>r.body.items ?? []);
  const journal = b.type==="Journal" && !routine && b.date<=dateKey()
  const placeholders = {
    Thoughts: "What’s on your mind?",
    Gratitude: "What are you grateful for today?",
    Quote: "Write a quote and who said it…",
  }
  let entryType = journalOption(b), savedType = entryType
  const editing = journal && existing && b.status==="done"
  const prompt = journal && !editing ? b.text : ""
  if(journal && !editing) notes=""
  export let afterJournal
  let timer, saving=false, finishing=false, version=draft.version, originalTime=editing?b.time:""
  let savedText=editing?notes.trim():"", savedAt=editing?draft.updated:"", changed=false
  function stamp(value){
    return new Date(value).toLocaleString(undefined,{year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit"})
  }
  function schedule(){
    problem=""
    clearTimeout(timer)
    timer=setTimeout(persist,650)
  }
  onDestroy(()=>clearTimeout(timer))
  async function persist(){
    if(saving)return
    saving=true
    try{
      await journalSave.resume()
      while(notes.trim() && (notes.trim()!==savedText || entryType!==savedType)){
        const text=notes.trim(),time=originalTime||new Date().toTimeString().slice(0,5)
        const body={...b,id:draft.id,status:"done",title:"Journal",option:entryType,minutes:0,time,text,notes:text}
        await journalSave.write([{id:draft.id,version,kind:"wellness",body}], [body], ([result])=>{
          originalTime=time
          version=result.version
          savedAt=result.updated
          savedText=text
          savedType=body.option
          changed=true
          problem=""
        })
      }
      if(finishing){
        clearTimeout(timer)
        close()
        if(changed)await afterJournal(b.date)
      }
    }catch(e){problem=e.status===409?"Changed in another tab. Copy your edits before reloading.":"Couldn’t save. Select Done to retry.";finishing=false}
    finally{saving=false}
  }
  function finish(){
    if(!journal)return close()
    clearTimeout(timer)
    finishing=true
    persist()
  }
  function commit() {
    if(journal)return finish()
    problem = "";
    if (supp && items.some((i) => !i.name.trim())) {
      problem = "Enter a name for every supplement.";
      return;
    }
    const body = {
      ...b,
      ...(b.type === "Journal" ? {option: entryType} : {}),
      title:
        title.trim() ||
        (supp ? (items.length === 1 ? items[0].name : "Supplements") : b.type),
      text: supp
        ? items
            .map((i) => [i.name, i.amount].filter(Boolean).join(" · "))
            .join(", ")
        : notes.trim() || title.trim() || b.type,
      notes: notes.trim(),
      dose: supp
        ? items
            .map((i) => i.amount)
            .filter(Boolean)
            .join(", ")
        : "",
      status: done ? "done" : "planned",
    };
    if (supp) {
      if (items.every((i) => i.done)) body.status = "done";
      body.items = items.map((i) => done ? markIntake(i, "Taken") : i);
    }
    if (body.text.length > 4000) {
      problem = "Shorten the entry or split the list.";
      return;
    }
    const rows = [];
    if (!routine)
      for (let i = 0; i < repeat; i++) {
        const id = i ? uid() : draft.id;
        let entry = { ...body, id, date: shift(body.date, i * interval) };
        if (i) {
          entry.status = "planned";
          if (supp) entry.items = items.map((v) => markIntake(v, "Unlogged"));
        }
        rows.push({
          kind: "wellness",
          id,
          version: i ? 0 : draft.version,
          body: entry,
        });
      }
    if (routine || saveCopy) {
      const copy = {
        ...body,
        id: routine ? draft.id : uid(),
        status: "planned",
      };
      delete copy.date;
      if (supp) copy.items = items.map((v) => markIntake(v, "Unlogged"));
      const routines = [
        ...(base.body.routines || []).filter((v) => v.id !== copy.id),
        copy,
      ];
      rows.push({ ...key(base), body: { ...base.body, routines } });
    }
    submit(rows);
  }
</script>

<Modal
  title={journal ? (editing?"Edit entry":"Journal") : routine
    ? existing
      ? "Edit template"
      : "New template"
    : existing
      ? "Edit entry"
      : supp
        ? "Supplement list"
        : b.type}
  close={finish}
>
  <form class="stack" on:submit|preventDefault={commit}>
    {#if b.type === "Journal"}
      <div class="journalOptions" role="group" aria-label="Journal entry type">
        {#each journalOptions as option}
          <button type="button" aria-pressed={entryType===option} disabled={finishing}
            on:click={() => {
              entryType = option
              if (journal) schedule()
            }}>{option}</button>
        {/each}
      </div>
    {/if}
    {#if journal}
      <textarea class="thought" on:input={schedule} readonly={finishing} aria-label={entryType + " entry"} placeholder={prompt || placeholders[entryType]} maxlength="4000" bind:value={notes} rows="12"></textarea>
      <small class="journalStamp" role="status">
        {#if problem}{problem}
        {:else if !notes.trim() && savedText}Empty edits won’t replace your saved entry.
        {:else if saving || (notes.trim() && (notes.trim()!==savedText || entryType!==savedType))}Saving…
        {:else if savedAt}Auto-saved · {stamp(savedAt)}
        {:else}Your entry saves automatically as you type.{/if}
      </small>
      <button class="bright" disabled={finishing}><Check/>Done</button>
    {:else}
    <label>
      {supp ? "List name" : "Title"}<input
        bind:value={title}
        maxlength="100"
        placeholder={supp ? "Upon Waking supplements" : b.type}
      />
    </label>
    <div class="fields">
      {#if !routine}<label>
          Date<input type="date" required bind:value={b.date} />
        </label>{/if}
      <label>Time<input type="time" required bind:value={b.time} /></label>
      {#if b.type === "Meditation"}<label>
          Minutes<input
            type="number"
            min="1"
            max="1440"
            required
            bind:value={b.minutes}
          />
        </label>{/if}
    </div>
    {#if b.type==="Meditation"}<label>Method<select bind:value={b.option}><option>Self Guided</option><option>Meditation App</option></select></label>{/if}
    {#if supp}
      <h3>Supplements</h3>
      {#each items as item, i (item)}
        <div class="doseLine">
          <SupplementFields profile={base.body} captions
            otherItems={[...otherWindows,...items.filter(other=>other!==item)]}
            bind:name={item.name} bind:amount={item.amount}/>
          <button
            type="button"
            aria-label="Remove supplement"
            class="compact"
            disabled={items.length === 1}
            on:click={() => (items = items.filter((_, j) => i !== j))}
          >
            <Trash2 />
          </button>
        </div>
      {/each}
      <button
        type="button"
        class="green"
        disabled={items.length >= 30}
        on:click={() =>
          (items = [...items, { name: "", amount: "", done: false }])}
      >
        <Plus />Add supplement
      </button>
    {/if}
    <label>
      {b.type === "Journal" ? "Journal prompt" : "Notes"}<textarea
        bind:value={notes}
        maxlength="4000"
        rows="3"></textarea>
    </label>
    {#if !routine}
      {#if !existing}
        <div class="fields">
          <label>
            Schedule<select bind:value={interval}>
              <option value={1}>Daily</option><option value={7}>Weekly</option>
            </select>
          </label>
          <label>
            Occurrences<input
              type="number"
              required
              min="1"
              max="30"
              bind:value={repeat}
            />
          </label>
        </div>
      {/if}
      <label class="row">
        <input
          type="checkbox"
          bind:checked={done}
          on:change={(e) => {
            items = items.map((i) => markIntake(i, e.currentTarget.checked ? "Taken" : "Unlogged"));
          }}
        />
        {repeat > 1 ? "First entry completed" : "Completed"}
      </label>
      <label class="row">
        <input type="checkbox" bind:checked={saveCopy} /> Save as a reusable template
      </label>
    {/if}
    {#if problem || error}<p role="alert">{problem || error}</p>{/if}
    <button class="bright" disabled={busy}>
      <Check />{routine
        ? "Save template"
        : repeat > 1
          ? "Schedule entries"
          : "Save entry"}
    </button>
    {/if}
  </form>
</Modal>
