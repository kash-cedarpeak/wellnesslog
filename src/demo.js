import {starter,uid,scheduled,dateKey,shift,completeSession} from './data'
import {groups} from './supp'
import {freshRecovery} from './six'
import {demoPlans} from './regimen.js'
const today=dateKey()
const {sessions,templates,...person}=starter(today)
const store=new Map(),changes=[]

function seed(kind,body){
 const id=kind==='profile'?'me':body.id||uid()
 store.set(kind+id,{kind,id,body:kind==='profile'?body:{...body,id},version:1})
}
seed('profile',{...person,name:'Alex',rest:[],theme:'dark',routines:[],daily:{groups,start:today,end:"",repeat:"Daily"}})
let plans=demoPlans([],store.get('profileme').body.daily,null)
templates.forEach(t=>{
 if(t.kind==='Stretch Zone'){t.kind='Stretch Session';t.option='Stretch Zone'}
 if(t.kind==='Pilates')t.option='LifeTime'
 if(t.kind==='Cardio')t.kind='Running'
 if(t.kind==='Mobility'){t.kind='Stretch Session';t.title='Home stretch';t.option='Home'}
 seed('template',t)
})
for(let n=-42;n<=7;n++){
 const date=shift(today,n)
 if(n===0||n===1||n===3||n===5||n<0&&[0,2,4,6].includes(-n%7)||n===-1){
 let b=scheduled(templates[n===0?0:n===-1?1:Math.abs(n)%templates.length],date)
 if(n<0){b=completeSession(b);b.notes=n===-1?'Felt good. Kept a steady pace.':'';for(let e of b.exercises)if(e.mode==='reps')e.sets.forEach(t=>t.weight=25)}
 seed('activity',b)}

 if([0,-1,-3,2].includes(n))for(const [type,title,time,text] of [['Meditation','Evening reset','19:30','Breath awareness'],['Journal','Daily reflection','21:00',n<0?'A quiet walk after dinner helped me unwind.':'What went well today?']])if(type!=='Journal'||n!==0)seed('wellness',{type,title,time,date,text,option:type==='Meditation'?'Self Guided':'',minutes:10,notes:text,status:n<0?'done':'planned'})
}
export async function request(path,post){
 const [action,s]=path.split('?'),p=Object.fromEntries(new URLSearchParams(s)),rows=[...store.values()]
 if(action==='me')return 'preview'
 if(action==='list'){
 if(p.kind==='export'||p.kind==='supplements'){
   const data=p.kind==='export'?rows:rows.filter(r=>r.kind==='wellness'&&r.body.type==='Supplement')
   if(plans.length)data.push({kind:'regimen',id:'daily',body:{plans}})
   return structuredClone(data)
 }
 if(p.kind==='week'||p.kind==='habits')return structuredClone(rows.filter(r=>(r.kind==='activity'||r.kind==='wellness'||p.kind==='week'&&r.kind==='checkin')&&r.body.date>=p.from&&r.body.date<=p.to))
 if(p.kind==='changes')return changes.slice(0,30).map(({old,...r})=>r)
 let a=rows.filter(r=>p.kind==='export'||(p.kind==='base'?['template','profile'].includes(r.kind):p.kind===r.kind)).filter(({body:b})=>!p.from||b.date>=p.from&&b.date<=p.to).filter(r=>!p.q||JSON.stringify(r.body).toLowerCase().includes(p.q.toLowerCase())).sort((x,y)=>((y.body.date||'')+(y.body.time||'')).localeCompare((x.body.date||'')+(x.body.time||'')))
 return structuredClone(a.slice(+p.offset||0,p.offset?(+p.offset+25):undefined))
 }
 if(action==='usage')return {current:JSON.stringify(rows).length,history:JSON.stringify(changes).length}
 if(action==='stats'){
 const asOf=p.today||today
 let days={},lifts={},total=0,streak=0
 for(let {body:b,kind} of rows)if(kind==='activity'&&b.status==='done'&&b.date<=asOf){
 const d=days[b.date]??={day:b.date,count:0,minutes:0,byKind:Object.create(null)}
 const part=d.byKind[b.kind]??={count:0,minutes:0}
 for(const item of [d,part]){item.count++;item.minutes+=Number(b.minutes)}
 total++
 for(let e of b.exercises)for(let t of e.sets)if(t.done&&t.weight)lifts[e.name]=Math.max(lifts[e.name]||0,t.weight)
 }
 for(let d=days[asOf]?asOf:asOf===today?shift(asOf,-1):asOf;days[d];d=shift(d,-1))streak++
 return {total,streak,days:Object.values(days),lifts}
 }
 if(action==='save')return post.map(m=>{
 let {kind,id}=m,k=kind+id,old=store.get(k),body=structuredClone(m.body||old?.body),version=(old?.version||0)+1,updated=new Date().toISOString()
 if(m.undo){let prev=changes.find(c=>c.id===id&&c.kind===kind&&c.version===m.version);if(!prev||old&&old.version!==m.version)throw Error('This version has changed.');body=prev.old}
 for(let {p,v} of m.patch||[]){let parent=p.slice(0,-1).reduce((x,y)=>x[y],body);if(v==null)delete parent[p.at(-1)];else parent[p.at(-1)]=v}
 if(kind==='profile') {
   plans=demoPlans(body.regimenHistory||plans,body.daily,updated)
   delete body.regimenHistory
 }
 if(m.delete||!body)store.delete(k);else store.set(k,{kind,id,version,body,updated})
 if(kind!=='profile'){changes.unshift({kind,id,version,saved:updated,title:body?.title||old?.body.title||kind,deleted:!store.has(k),old:old?.body});changes.length=Math.min(changes.length,30)}
 return {version,updated}
 })
}
for(const title of ['Yoga Session','Pilates Class','Stretch Session']){
 const t=templates.find(x=>x.title===title);if(t)seed('activity',scheduled(t,title==='Yoga Session'?today:shift(today,1)))
}
seed('activity',scheduled({...templates[2],title:'Lower body'},today))
seed('activity',scheduled(templates[1],today))
seed('activity',completeSession(scheduled({title:'Recovery',kind:'Recovery',option:'Normatec Legs',time:'18:00',minutes:70,exercises:[],
 recovery:[{option:'Normatec Legs',minutes:20},{option:'Normatec Hips',minutes:20},{option:'Venom Back',minutes:20},{option:'Cervical Neck Stretcher',minutes:10}]},shift(today,-1))))

seed("wellness", {type:"Sleep",title:"Sleep",date:today,status:"done",minutes:450,
  states:["Restful","Deep"],text:"Restful · Deep"})
for (const [option, time] of [["Normatec Legs","18:00"],["Sauna","18:20"],["Steam Room","18:35"]]) {
  seed("activity", scheduled({...freshRecovery(option), time}, today))
}
