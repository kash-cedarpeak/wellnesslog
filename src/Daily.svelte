<script>
 import Modal from './Modal.svelte'
 import {Plus,Trash2,ChevronRight} from '@lucide/svelte'
 import LibrarySearch from './LibrarySearch.svelte'
 import {matchesSupplement} from './guide'
 import {key} from './api'
 export let base,day,close,submit,busy,error
 export let initialSlot=null, entry=null
 let plan=structuredClone(base.body.daily),slot=initialSlot ?? 0,warning=''
 const empty=!plan.groups.some(g=>g.items.length)
 if(initialSlot===null && empty){plan.start=day;plan.repeat="Daily";plan.end=""}
 const name=entry?.displayName ?? entry?.name
 const matches=item=>matchesSupplement(entry,item.name)
 const existing=entry ? plan.groups.flatMap(g=>g.items.filter(matches).map(item=>({window:g.title,item}))) : []
 const removing=existing.length>0 && plan.repeat!=="Paused"
 const resuming=entry && plan.repeat==="Paused"
 const title=!entry ? (initialSlot===null?"Daily supplements":plan.groups[slot].title+" supplements")
   : removing ? "Remove "+name+" from plan?" : existing.length ? "Resume plan with "+name : "Add "+name+" to plan"
 let amount=""
 function save(){
  // Keep the open draft intact if the save fails or is retried.
  const next=structuredClone(plan)
  if(entry){
   if(removing){
    for(const g of next.groups) g.items=g.items.filter(item=>!matches(item))
    if(!next.groups.some(g=>g.items.length)) next.repeat="Paused"
   }else{
    if(resuming) next.repeat="Daily"
    if(!existing.length) next.groups[slot].items.push({name,amount:amount.trim(),done:false})
   }
  }
  if(next.repeat!=="Paused" && !next.groups.some(g=>g.items.length)){warning="Add a supplement to at least one window.";return}
  for(const [i,g] of next.groups.entries()){
   if(g.items.some(t=>!t.name.trim())){slot=i;warning='Give every item a name.';return}
   g.text=g.items.map(t=>[t.name,t.amount].join(' ')).join(', ')
  }
  submit([{...key(base),body:{...base.body,daily:next}}])
 }
</script>
<Modal {title} {close}>
<form class="stack" on:submit|preventDefault={save}>
{#if entry}
 {#if existing.length}
  <ul>{#each existing as row}
   <li>{row.window} · {row.item.name} {row.item.amount || ""}</li>
  {/each}</ul>
 {:else}
  <label>Time window
   <select bind:value={slot}>{#each plan.groups as group,i}
    <option value={i}>{group.title} · {group.time}</option>
   {/each}</select>
  </label>
  <label>Amount (optional)<input maxlength="100" bind:value={amount}/></label>
 {/if}
 {#if removing}
  <p>This removes all listed entries from your schedule. Saved checkoffs and intake history stay in your log.</p>
 {:else if resuming}
  <p>Your plan is paused. Resuming schedules all saved supplements daily.</p>
  <label>Starts<input required type="date" bind:value={plan.start}/></label>
  <label>Ends (optional)<input type="date" min={plan.start} bind:value={plan.end}/></label>
 {:else if empty}
  <label>Starts<input required type="date" bind:value={plan.start}/></label>
  <p>This starts a daily schedule. You can change it in Templates.</p>
 {:else}
  <p>{plan.repeat==="Once" ? "Once on "+plan.start : "Daily from "+plan.start+(plan.end?" through "+plan.end:"")}. Saved checkoffs stay on their original dates.</p>
 {/if}
{:else}
<div class="fields">
<label>Starts<input required type="date" bind:value={plan.start}/></label>
<label>Repeat<select bind:value={plan.repeat}><option>Daily</option><option>Once</option><option>Paused</option></select></label>
{#if plan.repeat==='Daily'}<label>Ends (optional)<input type="date" min={plan.start} bind:value={plan.end}/></label>{/if}
</div>
<p>{plan.repeat==="Paused" ? "Your schedule is paused. You can save lists without adding them to Home." : "Dates and repeat apply to all filled windows. Saved checkoffs stay on their original dates."}</p>
<div class="timeSlots">{#each plan.groups as g,i}<button type="button" class:sel={slot===i} aria-pressed={slot===i} on:click={()=>slot=i}>{g.title}<small>{g.items.length} {g.items.length===1?"item":"items"}</small></button>{/each}</div>
{#each plan.groups as g,i}
 {#if slot===i}
 <label>{g.title} · Time<input required type="time" bind:value={g.time}/></label>
 {#each g.items as item,j}
 <div class="doseLine">
  <LibrarySearch label={'Item '+(j+1)} bind:value={item.name}/>
  <input aria-label={'Amount '+(j+1)} placeholder="Amount" maxlength="100" bind:value={item.amount}/>
  <button type="button" class="compact" title="Remove item" on:click={()=>g.items=g.items.filter((_,k)=>j!==k)}><Trash2/></button>
 </div>
 {/each}
 <button type="button" class="green" on:click={()=>g.items=[...g.items,{name:'',amount:'',done:false}]}><Plus/>Add supplement</button>
 {/if}
{/each}
{/if}
{#if warning||error}<p role="alert">{warning||error}</p>{/if}
<div class="saveFoot"><button class="outline" type="button" on:click={close}>Cancel</button><button class="bright" disabled={busy}>{entry ? (removing ? "Remove from plan" : resuming ? "Resume daily plan" : "Add to plan") : initialSlot!==null && plan.repeat==="Paused" ? "Save template":"Save schedule"}</button></div>
</form>
</Modal>
