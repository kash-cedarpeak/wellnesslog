<script>
import {CalendarDays, ChevronLeft, ChevronRight} from "@lucide/svelte"
import {dates, shift,fmt,weekStart,span} from "./data"
import Modal from "./Modal.svelte"
export let day,today,weekly=false,select
let month=''
const first=d=>d.slice(0,7)+'-01'
const moveMonth=n=>first(shift(month,n<0?-1:32))
const full=d=>fmt(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
$: unit=weekly?'week':'day'
$: current=weekly?weekStart(day)===weekStart(today):day===today
$: period=weekly?span(day):full(day)
function pick(d){month='';select(d)}
</script>
<div class="period">
 {#if !current}<button class="returnNow" on:click={()=>pick(today)}>{weekly?'This week':'Today'}</button>{/if}
 <div class="periodBox">
  <button aria-label={'Previous '+unit} on:click={()=>pick(shift(day,weekly?-7:-1))}><ChevronLeft/></button>
  <button class="dateText" aria-haspopup="dialog" title={'Choose '+unit} on:click={()=>month=first(day)}><CalendarDays/><span aria-live="polite">{period}</span></button>
  <button aria-label={'Next '+unit} disabled={weekly&&current} on:click={()=>pick(shift(day,weekly?7:1))}><ChevronRight/></button>
 </div>
</div>
{#if month}
 <Modal title={weekly?'Choose a week':'Choose a day'} close={()=>month=''}>
  <div class="monthView">
    <div class="row spread">
     <button aria-label="Previous month" on:click={()=>month=moveMonth(-1)}><ChevronLeft/></button>
     <strong aria-live="polite">{fmt(month,{month:'long',year:'numeric'})}</strong>
     <button aria-label="Next month" disabled={weekly&&month>=first(today)} on:click={()=>month=moveMonth(1)}><ChevronRight/></button>
    </div>
    <div class="monthDays">
     {#each ['Mo','Tu','We','Th','Fr','Sa','Su'] as d}<small>{d}</small>{/each}
     {#each Array(42) as _,i}
      {@const d=shift(weekStart(month),i)}
      {#if i<28||first(shift(weekStart(month),Math.floor(i/7)*7))===month}
       <button class:outside={first(d)!==month} class:realToday={d===today} aria-label={full(d)} aria-pressed={weekly?weekStart(d)===weekStart(day):d===day} disabled={weekly&&d>today} on:click={()=>pick(d)}>{+d.slice(-2)}</button>
      {/if}
     {/each}
    </div>
    <button class="green" on:click={()=>pick(today)}>{weekly?'This week':'Today'}</button>
  </div>
 </Modal>
{/if}
