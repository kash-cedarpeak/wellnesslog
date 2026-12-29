<script>
  import CalendarDays from "@lucide/svelte/icons/calendar-days"
  import CalendarPlus from "@lucide/svelte/icons/calendar-plus"
  import Coffee from "@lucide/svelte/icons/coffee"
  import Eye from "@lucide/svelte/icons/eye"
  import Moon from "@lucide/svelte/icons/moon"
  import Pencil from "@lucide/svelte/icons/pencil"
  import Plus from "@lucide/svelte/icons/plus"
  import Sun from "@lucide/svelte/icons/sun"
  import Sunrise from "@lucide/svelte/icons/sunrise"
  import Sunset from "@lucide/svelte/icons/sunset"
  import Trash2 from "@lucide/svelte/icons/trash-2"
  import { recoverySummary } from "./recovery.js"
  import { supplementQuantity } from "./schedule.js"
  import { windowLabel } from "./regimen.js"
  import { fmt } from "./data.js"

  let { name, icon: Icon, category, cards, plan, openDaily, previewTemplate,
    add, editCard, removeCard, scheduleCard } = $props()

  const light = [Sunrise, Coffee, Sun, Sunset, Moon]
  const supplements = $derived(category === 3)
  const entries = $derived(cards.map(card => ({
    minutes: !card.body.items && card.body.minutes ? card.body.minutes + " min" : "",
    card, b:card.body, phase:card.slot !== undefined, count:card.body.items?.length || 0,
    title:(card.slot !== undefined ? windowLabel(card.body.title) : card.body.title) || card.body.type || card.body.kind,
    PhaseIcon:light[card.slot] || Icon
  })))
  function description(b, title, minutes) {
    const kind = b.kind !== name && b.kind !== title ? b.kind : ""
    return [b.time && minutes, kind, summary(b)].filter(Boolean).join(" · ")
  }

  function summary(b) {
    if (b.kind === "Recovery") return recoverySummary(b)
    const items = b.items || b.exercises || []
    if (!items.length) return b.notes || b.text || b.option || ""
    const count = b.items ? 2 : 3
    return items.slice(0,count).map(i => i.name).join(" · ") +
      (items.length > count ? " +" + (items.length-count) : "")
  }
</script>

<section aria-labelledby={"lane-"+category} class={cards.length ? "" : "noTemplates"}>
  <div class="bar">
    <h2 id={"lane-"+category}>
      <Icon class={"sym sym"+category} size={21}/>
      {name} {#if cards.length}<small>{cards.length}</small>{/if}
    </h2>
    {#if !cards.length}
      <button class="green" aria-label={"New "+name+" template"} onclick={add}><Plus size={17}/> New template</button>
    {:else}
      {#if supplements}
        <button class="timing" aria-label={"Daily supplements schedule · "+plan.repeat} onclick={()=>openDaily()} title={"Daily supplements · From "+fmt(plan.start)}>
          <CalendarDays size={16}/> <span class="scheduleLabel">Schedule ·</span> {plan.repeat}
        </button>
      {:else}
        <button class="new" aria-label={"New "+name+" template"} title="New template" onclick={add}><Plus size={19}/></button>
      {/if}
    {/if}
  </div>
  {#if cards.length}
    <div class="templateGrid">
      {#each entries as {card,b,phase,count,title,PhaseIcon,minutes}}
        <article class="panel">
          {#if phase}
            <button class="window" aria-label={"Edit "+title+" supplements at "+b.time} aria-describedby={"window-info-"+card.slot} onclick={()=>openDaily(card.slot)}>
              <span class="phaseTime"><PhaseIcon size={19}/>{b.time}<Pencil size={15}/></span>
              <span class="cardBody" id={"window-info-"+card.slot}>
                <span class="phaseTitle">
                  <strong title={title}>{title}</strong>
                  {#if count}<small>{supplementQuantity(b.items)}</small>{/if}
                </span>
                <span class="description">{count ? summary(b) : "No supplements yet"}</span>
              </span>
            </button>
            {#if count}
              <button class="action" aria-label={"Use "+title+" once"} onclick={()=>scheduleCard(card)}><CalendarPlus size={16}/> Use once</button>
            {:else}
              <button class="action" aria-label={"Add to "+title} onclick={()=>openDaily(card.slot)}><Plus size={16}/> Add supplement</button>
            {/if}
          {:else}
            <div class="cardTop">
              <small>{b.time || minutes || b.type || b.kind}</small>
              <div class="cardTools">
                <button title="Preview" aria-label={"Preview "+title} onclick={()=>previewTemplate(card)}><Eye size={17}/></button>
                <button title="Edit" aria-label={"Edit "+title} onclick={()=>editCard(card)}><Pencil size={17}/></button>
                <button title="Delete" aria-label={"Delete "+title} onclick={()=>removeCard(card)}><Trash2 size={17}/></button>
              </div>
            </div>
            <div class="cardBody">
              <h3 title={title}>{title}</h3>
              <div class="description">{description(b, title, minutes)}</div>
            </div>
            <button class="action" aria-label={"Schedule "+title} onclick={()=>scheduleCard(card)}><CalendarPlus size={16}/> Schedule</button>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</section>

<style>
  section { margin-top:26px; min-width:0 }
  .bar,h2,.cardTools,.cardTop,.phaseTime { display:flex; align-items:center }
  .bar { gap:10px; margin-bottom:10px; min-height:36px }
  h2 { gap:9px; margin:0 auto 0 0; font-size:1.15rem }
  small,.description,.cardTools { color:var(--sub) }
  small { font-size:var(--caption); font-weight:500; letter-spacing:normal }
  .timing,.new,.cardTools button { padding:0; min-height:36px; min-width:34px }
  .timing { font-size:var(--caption); gap:5px; color:var(--sub) }
  .timing :global(svg),.new { color:var(--accent) }
  .templateGrid {
    display:grid;
    grid-template-columns:repeat(5,minmax(0,1fr));
    grid-auto-rows:11.75rem;
    gap:14px;
  }
  article.panel {
    display:grid;
    grid-template-rows:2.25rem minmax(0,1fr) 2.8rem;
    gap:4px; min-width:0; margin:0; padding:8px 16px 0;
    border-radius:16px; overflow-wrap:anywhere;
  }
  .cardTop,.phaseTime { justify-content:space-between; gap:4px; font-variant-numeric:tabular-nums }
  .cardTools { flex-shrink:0; margin-right:-7px }
  .cardTop small { min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  .cardBody,.window { display:grid; align-content:start; text-align:left; min-width:0 }
  .window {
    grid-row:span 2; grid-template-rows:2.25rem 1fr; gap:4px; padding:0;
    justify-content:stretch; align-items:start; white-space:normal;
  }
  .phaseTime { align-self:center; justify-content:start; gap:7px; color:#98d9ff; font-size:var(--caption); font-weight:600 }
  .phaseTime :global(svg:last-child) { margin-left:auto; color:var(--sub) }
  :global([data-theme=light]) .phaseTime { color:#165f88 }
  h3,.window strong,.description { margin:0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden }
  h3,.window strong { font-size:1.04rem; font-weight:650; line-height:1.3; letter-spacing:-.02em }
  .cardBody { gap:5px }
  .phaseTitle { display:flex; flex-wrap:wrap; gap:1px 8px; align-items:baseline }
  .phaseTitle small { white-space:nowrap }
  .description { font-size:var(--small); line-height:1.4; font-weight:400 }
  .action { padding:0; border-top:1px solid var(--edge); border-radius:0; color:var(--accent); justify-content:flex-start; font-size:var(--small) }
  .noTemplates { border-top:1px solid var(--edge); padding-top:12px; margin-top:15px }
  .noTemplates button { font-size:var(--small) }
  .cardTools button:hover,.timing:hover { color:var(--accent) }
  @media(max-width:1110px) { .templateGrid { grid-template-columns:repeat(4,minmax(0,1fr)) } }
  @media(max-width:890px) { .templateGrid { grid-template-columns:repeat(3,minmax(0,1fr)) } }
  @media(max-width:680px) {
    section { margin-top:20px }
    .templateGrid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px }
    .bar { gap:6px; flex-wrap:wrap }
    h2 { gap:6px; font-size:1.03rem }
    article.panel { padding:7px 12px 0 }
    .cardTools button { min-width:31px }
    .timing { gap:4px }
    .action { gap:5px; font-size:var(--caption) }
    h3,.window strong { font-size:1rem }
  }
  @media(max-width:400px) {
    .cardTools button { min-width:29px }
    .timing .scheduleLabel { display:none }
    .description,.cardTop small { font-size:var(--caption) }
  }
  @media(max-width:359px) {
    .templateGrid { grid-template-columns:minmax(0,1fr) }
    .cardTools button { min-width:36px }
  }
</style>
