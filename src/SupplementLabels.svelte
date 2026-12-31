<script>
  import {onMount} from "svelte";
  import Modal from "./Modal.svelte";
  import NutrientForm from "./NutrientForm.svelte";
  import {supplementTitle} from "./guide.js";
  import {dailyDoses, labelAmount, updateLabel} from "./nutrition.js";

  let {entries,value,today,foodJournal,persist,showList}=$props();
  let query=$state(""),editing=$state(""),error=$state(""),loadError=$state("");
  let doses=$state.raw(new Map()),busy=$state(false);
  const labels=$derived(value?.labels??[]);
  const items=$derived.by(()=>{
    const all=new Map(entries.map(entry=>[entry.name,entry]));
    for(const label of labels)if(!all.has(label.name))all.set(label.name,{name:label.name});
    return Array.from(all.values(),entry=>({
      name:entry.name,title:entry.displayName??supplementTitle(entry.name),
      active:!!entry.inPlan||doses.has(entry.name),label:labels.find(l=>l.name===entry.name)
    }));
  });
  const matches=$derived(items.filter(item=>[item.title,item.name,item.label?.product].join(" ").toLowerCase().includes(query.trim().toLowerCase())));
  const groups=$derived([
    {title:"In plan or listed today",rows:matches.filter(r=>r.active)},
    {title:"Out of Plan",rows:matches.filter(r=>!r.active && r.label)},
    {title:"Other supplements",rows:matches.filter(r=>!r.active && !r.label)}
  ]);
  async function load(){
    loadError="";
    try{doses=dailyDoses(await foodJournal?.supplements?.(today)??[],today)}
    catch{loadError="Couldn’t load today’s doses."}
  }
  onMount(()=>{load()});
  function close(){if(!busy){editing="";error=""}}
  async function save(data){
    if(busy)return;
    busy=true;error="";
    try{await persist(updateLabel(labels,editing,data));editing=""}
    catch(e){error=e.message||"Couldn’t save the label. Try again."}
    finally{busy=false}
  }
</script>

<section class="panel stack supplementPage">
  <div class="heading">
    <h2>Supplement Labels</h2>
    <small>{labels.length} saved</small>
  </div>
  <small>Your daily amount fills in a blank dose on the schedule. Saving a label or marking In plan never adds a dose.</small>
  <input type="search" aria-label="Search supplement labels" placeholder="Search supplements or products" bind:value={query}/>
  {#if loadError}<button onclick={load}>{loadError} Retry</button>{/if}
  {#if !groups[0].rows.length && !query && !loadError}
    <button class="green" onclick={showList}>Choose supplements in List</button>
  {/if}
  {#each groups as group}
    {#if group.rows.length}
      <section class="labelGroup">
        <h3>{group.title} · {group.rows.length}</h3>
        {#each group.rows as item (item.name)}
          <button class="labelItem" onclick={()=>editing=item.name} aria-haspopup="dialog">
            <span>
              <b>{item.title}</b>
              {#if item.label}
                <small>{[item.label.product,labelAmount(item.label)+" per day"].filter(Boolean).join(" · ")}</small>
              {/if}
              {#each doses.get(item.name)??[] as dose}
                <small>{[dose.window,dose.amount,dose.skipped?"Skipped":dose.taken?"Taken":"Planned"].filter(Boolean).join(" · ")}</small>
              {/each}
            </span>
            <span>{item.label?"Edit":"Add label"}</span>
          </button>
        {/each}
      </section>
    {/if}
  {/each}
  {#if !matches.length}<p role="status">No matching supplements.</p>{/if}
</section>
{#if editing}
  <Modal title="Supplement Labels" {close}>
    {#if error}<p role="alert">{error}</p>{/if}
    <NutrientForm name={editing} saved={labels.find(l=>l.name===editing)} doses={doses.get(editing)}
      {save} {busy} cancel={close}/>
  </Modal>
{/if}

<style>
  .heading,.labelItem{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .labelItem{width:100%;padding:15px 4px;text-align:left;white-space:normal;border-radius:0;border-top:1px solid var(--edge)}
  .labelItem:hover{background:var(--hover)}
  .labelItem span:first-child{min-width:0;overflow-wrap:anywhere}
  .labelItem span:last-child{color:var(--accent);flex:none}
  small{display:block;color:var(--sub);margin-top:3px}
  h3{font-size:.92rem;color:var(--sub);margin:6px 0 12px}
  h2{font-size:1.15rem;margin:0}
  input{min-width:0;width:100%}
  [role=alert]{color:var(--orange)}
</style>
