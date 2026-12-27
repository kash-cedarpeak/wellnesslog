import {uid,scheduled,shift} from './data.js'
import {recoveryOptions, recoveryMinutes, recoveryName, startAt} from './recovery.js'
export const cardio=['Tennis','Walking','Running','Cycling','Stair Climber']
export const mobility=['Pilates','Yoga','Stretch Session']
export const journalOptions = ["Thoughts", "Gratitude", "Quote"]
export function journalOption(entry) {
  return journalOptions.includes(entry?.option) ? entry.option : journalOptions[0]
}
// Completed journals normally use the generic title "Journal". Preserve
// named templates and older entries without showing the same label twice.
export function journalLog(entry) {
  const option = journalOption(entry)
  const title = typeof entry.title === "string" ? entry.title.trim() : ""
  const named = title && title !== "Journal" && title !== option
  return {
    title: named ? title : option,
    label: named ? "Journal · " + option : "Journal",
    text: entry.text || entry.notes || "",
  }
}
export const labels=['Strength','Mobility','Journal','Supplements','Cardio','Meditation','Recovery','Sleep']
export const variants={'Stretch Session':['Stretch Zone','Home'],Pilates:['LifeTime'],Meditation:['Self Guided','Meditation App'],Recovery:recoveryOptions}
export const recoveryCategory = labels.indexOf('Recovery')
export const sleepCategory = labels.indexOf('Sleep')
export const category=b=>b.type==='Sleep'?sleepCategory:b.kind==='Recovery'?recoveryCategory:b.type==='Journal'?2:b.type==='Supplement'?3:b.type==='Meditation'?5:cardio.includes(b.kind)||b.kind==='Cardio'?4:mobility.includes(b.kind)||['Mobility','Warm-up','Stretch Zone'].includes(b.kind)?1:0
export const kindOf=e=>e.group==='Cardio'?(cardio.includes(e.name)?e.name:'Cardio'):e.group==='Tennis'?'Tennis':e.group==='Recovery'?'Recovery':['Warm-up','Mobility'].includes(e.group)?'Stretch Session':'Strength'
// An exercise's standalone activity does not limit which sessions can include it.
const stretchLunges = new Set(["Lateral Lunge", "Reverse Lunge with Twist", "Runner’s Lunge"])
export function fitsSession(exercise, kind) {
  if (!kind || kindOf(exercise) === kind) return true
  const preparation = exercise.group === "Warm-up" || exercise.group === "Mobility"
  if (kind === "Strength" || kind === "Yoga") return preparation
  return kind === "Stretch Session" && stretchLunges.has(exercise.name)
}

export function fresh(kind){
 return {id:uid(),kind,title:kind,option:variants[kind]?.[0]||'',minutes:({Recovery:20,Pilates:50,Yoga:60,Tennis:60,'Stretch Session':30,Strength:45})[kind]||30,notes:'',exercises:[]}
}
export function freshRecovery(option) {
  return {...fresh("Recovery"), option, title: recoveryName(option), minutes: recoveryMinutes[option]}
}

// Expand only when scheduling. Stored activities (including grouped history)
// retain their original identity, exercises, minutes and completion status.
export function scheduleActivities(plan) {
  if (plan.kind !== "Recovery" || !plan.recovery) return [plan]
  const {recovery, ...first} = plan
  let offset = 0
  return recovery.map(({option, minutes}, index) => {
    const {time, tomorrow} = startAt(plan.time, offset)
    offset += minutes
    const date = tomorrow ? shift(plan.date, 1) : plan.date
    const body = index ? scheduled(freshRecovery(option), date) : first
    return {...body, option, minutes, ...(time ? {time} : {})}
  })
}

export function duplicate(b,date){
 if(!b.type)return {...scheduled(b,date),notes:''}
 const next={...structuredClone(b),id:uid(),date,status:'planned',notes:''}
 if(next.items)next.items.forEach(i=>i.done=false)
 else next.text=b.type==='Journal'?'':b.title
 return next
}

// Daily lists reference the profile's existing slots, never a second routine.
export function templateLanes(templates, routines, groups) {
  const lanes = labels.map(() => [])
  groups.forEach((body, slot) => lanes[3].push({body, slot}))
  for (const row of templates) lanes[category(row.body)].push({body:row.body, row})
  for (const body of routines) lanes[category(body)].push({body})
  return lanes
}
