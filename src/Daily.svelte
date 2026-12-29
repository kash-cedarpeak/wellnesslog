<script>
 import Modal from './Modal.svelte'
 import {Plus,Trash2,ChevronRight} from '@lucide/svelte'
 import SupplementFields from './SupplementFields.svelte'
 import {windowLabel} from './regimen.js'
 import {key} from './api'
 export let base,day,close,submit,busy,error
 export let initialSlot=null
 let plan=structuredClone(base.body.daily),slot=initialSlot ?? 0,warning=''
 if(initialSlot===null && !plan.groups.some(g=>g.items.length)){plan.start=day;plan.repeat="Daily";plan.end=""}
 function save(){
  if(plan.repeat!=="Paused" && !plan.groups.some(g=>g.items.length)){warning="Add a supplement to at least one window.";return}
  for(const [i,g] of plan.groups.entries()){
   if(g.items.some(t=>!t.name.trim())){slot=i;warning='Give every item a name.';return}
   g.text=g.items.map(t=>[t.name,t.amount].join(' ')).join(', ')
  }
  submit([{...key(base),body:{...base.body,daily:plan}}])
 }
</script>
<Modal title={initialSlot===null?"Daily supplements":windowLabel(plan.groups[slot].title)+" supplements"} {close}>
<form class="stack" on:submit|preventDefault={save}>
<div class="fields">
<label>Starts<input required type="date" bind:value={plan.start}/></label>
<label>Repeat<select bind:value={plan.repeat}><option>Daily</option><option>Once</option><option>Paused</option></select></label>
{#if plan.repeat==='Daily'}<label>Ends (optional)<input type="date" min={plan.start} bind:value={plan.end}/></label>{/if}
</div>
<p>{plan.repeat==="Paused" ? "Your schedule is paused. You can save lists without adding them to Home." : "Dates and repeat apply to all filled windows. Saved checkoffs stay on their original dates."}</p>
<div class="timeSlots">{#each plan.groups as g,i}<button type="button" class:sel={slot===i} aria-pressed={slot===i} on:click={()=>slot=i}>{windowLabel(g.title)}<small>{g.items.length} {g.items.length===1?"item":"items"}</small></button>{/each}</div>
{#each plan.groups as g,i}
 {#if slot===i}
 <label>{windowLabel(g.title)} · Time<input required type="time" bind:value={g.time}/></label>
 {#each g.items as item,j (item)}
 <div class="doseLine">
  <SupplementFields profile={base.body} nameLabel={'Item '+(j+1)} amountLabel={'Amount '+(j+1)}
    otherItems={plan.groups.flatMap(group=>group.items.filter(other=>other!==item))}
    bind:name={item.name} bind:amount={item.amount}/>
  <button type="button" class="compact" title="Remove item" on:click={()=>g.items=g.items.filter((_,k)=>j!==k)}><Trash2/></button>
 </div>
 {/each}
 <button type="button" class="green" on:click={()=>g.items=[...g.items,{name:'',amount:'',done:false}]}><Plus/>Add supplement</button>
 {/if}
{/each}
{#if warning||error}<p role="alert">{warning||error}</p>{/if}
<div class="saveFoot"><button class="outline" type="button" on:click={close}>Cancel</button><button class="bright" disabled={busy}>{initialSlot!==null && plan.repeat==="Paused" ? "Save template":"Save schedule"}</button></div>
</form>
</Modal>
