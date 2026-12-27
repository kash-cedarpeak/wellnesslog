<script>
 import {recoveryLabel,recoveryOptions} from './recovery.js'
 import Modal from './Modal.svelte'
 import {Plus,Trash2} from '@lucide/svelte'
 import {fmt,uid,shift} from './data'
 import {category,duplicate,labels,mobility,cardio,fresh,freshRecovery,scheduleActivities,variants} from './six'
 import {list} from './api'
 import {withSchedule} from "./schedule.js"
 export let profile,day,entries,templates,routines,close,submit,busy,error
 let target=shift(day,1),chosen=entries.filter(r=>r.body.type!=="Sleep").map(r=>({...structuredClone(r.body),included:true})),selected='',warning='',checking=false
 const choices=[...templates.map(t=>t.body),...routines,...[...mobility,...cardio].map(fresh),...recoveryOptions.map(freshRecovery),...['Meditation','Journal'].map(type=>({type,title:type,minutes:10,time:'19:00',text:'',option:variants[type]?.[0]}))]
 const name=b=>b.title||b.type
 function add(){chosen=[...chosen,{...structuredClone(choices[+selected]),included:true,extra:true}];selected=''}
 async function commit(){
   if(target===day){warning='Choose a different day.';return}
   checking=true
   try{
     const existing=withSchedule(await list('wellness',{from:target,to:target}),profile.daily,target,target).map(r=>r.body)
     const rows=[]
     for(let {included,extra,...source} of chosen){
       if(!included)continue
       if(source.type==='Supplement'&&existing.some(b=>b.type==='Supplement'&&b.title===source.title))continue
       let body=duplicate(source,target)
       if(body.type==='Supplement')existing.push(body)
       if(body.type && !body.text?.trim())body.text=body.title||body.type
       // An added template is a new plan. Copy existing grouped history as recorded.
       for (const entry of extra ? scheduleActivities(body) : [body])
         rows.push({kind:entry.type?'wellness':'activity',id:entry.id,body:entry})
     }
     if(!rows.length){warning='No new items to copy. Matching supplement windows are already scheduled.';return}
     await submit(rows)
   }catch(e){warning=e.message}finally{checking=false}
 }
</script>
<Modal title={'Copy '+fmt(day)} {close}>
 <form class="stack" on:submit|preventDefault={commit}>
 <label>Copy to<input type="date" required bind:value={target}/></label>
 <p>Select the plans to add. Existing entries stay in place. Matching supplement windows are skipped. Sleep, notes, journal text and checkmarks stay on the original day.</p>
 <div class="copyList">
 {#each chosen as b,i}
  <div class="row">
    <label class="row"><input type="checkbox" bind:checked={b.included}/><span>{name(b)}<small>{labels[category(b)]} · {b.time || ''}{!b.type || !b.time ? (b.time?' · ':'')+b.minutes+' min' : ''} {recoveryLabel(b)||''}</small></span></label>
    <button type="button" class="compact" title="Remove from copy" on:click={()=>chosen=chosen.filter((_,j)=>j!==i)}><Trash2/></button>
  </div>
 {/each}
 </div>
 <div class="row"><select aria-label="Additional activity" bind:value={selected}><option value="">Add another item…</option>
 {#each labels as label,c}{#if label!=="Sleep"}<optgroup label={label}>{#each choices as b,i}{#if category(b)===c}<option value={i}>{name(b)} {b.exercises?.length?'· Template':''}</option>{/if}{/each}</optgroup>{/if}{/each}
 </select><button type="button" disabled={selected===''} on:click={add}><Plus/>Add</button></div>
 {#if error||warning}<p role="alert">{error||warning}</p>{/if}
 <div class="saveFoot"><button type="button" class="outline" on:click={close}>Cancel</button><button class="bright" disabled={checking||busy||!chosen.some(b=>b.included)}>Copy selected</button></div>
 </form>
</Modal>
