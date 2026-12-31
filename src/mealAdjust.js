import {serving} from "./plate.js";
import {currentParts, fitted, fromParts, ingredient, weight} from "./mealRefine.js";
import {matchFood, normalizeFood} from "./mealMatches.js";

const round=n=>Math.round(n*100)/100;
const core=["calories","protein","carbs","fat","fiber"];
const fats=new Set([2710180,2710186,2710168,2710154,2710155]);
const oilRate=4.7/375; // One teaspoon of vegetable oil per 375 g, an editable scenario.
export const oilStyles=["Light","Regular","Rich"];
const atFull=row=>row&&serving(row,1,"Lunch",false);
const values=row=>atFull(row)?.nutrients;
const label=s=>normalizeFood(s).replace(/^(?:cooked|grilled|steamed) /,"");
const family=s=>/\bchicken\b/.test(s)?"chicken":/\brice\b/.test(s)?"rice":s;

function intent(text){
  const change=normalizeFood(text.replace(/[.!]$/,"")).replace(/\b(?:a little|slightly|somewhat|a bit|please)\b/g,"").trim().replace(/ +/g," ");
  const m=/^(more|less|fewer) (.+?) (?:and |but )?(more|less|fewer) (.+)$/.exec(change);
  if(!m||(m[1]==="more")===(m[3]==="more"))return;
  return m[1]==="more"?[m[2],m[4]]:[m[4],m[2]];
}

// Only infer a swap when both foods are identifiable in this dish. A partial
// phrase or unknown preparation stays available for explicit text review.
export function swapFor(row,text,catalog){
  if(!weight(row)||!row.food||row.food.ai||row.editing)return;
  const dish=normalizeFood(row.food.name);
  const parts=currentParts(row);
  let pair=intent(text);
  // For a single relative cue in chicken biryani, surface the complementary
  // exchange explicitly in preview. Do not assume a pairing in other dishes.
  if(!pair&&row.food.fdcId===2706538){
    const single=/^(more|less) (rice|chicken)$/.exec(normalizeFood(text.replace(/[.!]$/,"")));
    if(single)pair=(single[1]==="more")===(single[2]==="rice")?["rice","chicken"]:["chicken","rice"];
  }
  if(!pair)return;
  const resolve=name=>{
    const key=label(name);
    if(parts.length){
      const hits=parts.filter(p=>[label(p.name),label(p.food.name),family(label(p.food.name))].includes(key));
      return hits.length===1?hits[0]:null;
    }
    const biryani=/\bbiryani\b/.test(dish);
    if(!dish.split(" ").includes(key)&&!(biryani&&key==="rice"))return;
    const food=matchFood(key==="chicken"?"chicken breast":key,catalog);
    if(food)return {name,food};
  };
  const plus=resolve(pair[0]),minus=resolve(pair[1]);
  if(!plus||!minus||plus.food===minus.food||plus.food.fdcId===minus.food.fdcId)return;
  const max=Math.floor(Math.min(weight(row)*.2,minus.grams??Infinity));
  if(max<1)return;
  return {plus,minus,max,grams:Math.min(max,Math.max(1,Math.round(weight(row)*.05)))};
}

function rebuild(row,parts){
  const next=fromParts(row,parts,"ingredients");
  if(!next)return null;
  return {...next,measure:row.measure,adjustment:row.adjustment};
}

// Replace only a small mass within the existing dish. Keep absent micronutrients
// unknown, and refuse a change that consumes more energy or macros than available.
function offset(row,plus,minus,grams){
  const base=values(row);
  if(!base)return null;
  const nutrients={};
  for(const k of new Set([...Object.keys(base),...core])){
    const n=(base[k]??0)+grams*((plus[k]??0)-(minus[k]??0))/100;
    if(n<-.0001&&core.includes(k))return null;
    if(n>0)nutrients[k]=n;
  }
  if(!nutrients.calories)return null;
  const food={...row.food,adjusted:true};
  if(food.per100||food.grams){
    food.per100=Object.fromEntries(Object.entries(nutrients).map(([k,n])=>[k,n*100/row.amount]));
  }else{
    food.nutrients=Object.fromEntries(Object.entries(nutrients).map(([k,n])=>[k,n/row.amount]));
  }
  return {...row,food};
}
export function swapFood(row,swap,grams){
  if(!swap||!(grams>0&&grams<=swap.max))return null;
  const {plus,minus}=swap;
  let next;
  if(row.parts){
    const parts=currentParts(row).map(p=>({...p,grams:round(p.grams+
      (p.food.fdcId===plus.food.fdcId?grams:p.food.fdcId===minus.food.fdcId?-grams:0))}));
    next=rebuild(row,parts.filter(p=>p.grams>0));
  }else{
    next=offset(row,plus.food.per100,minus.food.per100,grams);
  }
  if(!next)return null;
  return {...next,adjustment:{plus:plus.name,minus:minus.name,ratio:grams/row.amount}};
}

export function basePreparation(row){
  const {preparation,...rest}=row;
  return preparation?{...preparation.base,amount:row.amount,measure:row.measure}:rest;
}

export function canPrepare(row){
  if(!row?.food||row.food.ai||row.editing||!atFull(row))return false;
  return !!(row.parts||row.preparation||/\b(biryani|nihari|migas|rice|pasta|stew|sauce|soups?|curry|omelet|eggs?|taco|burrito|burger|sandwich|fried|stir fry|cooked|roasted|stewed|grilled|baked|sauteed|braised|pizza|noodles|pilaf|chicken|beef|pork|shrimp)\b/i.test(row.food.name));
}
export function preparation(row,style,catalog){
  if(!row||!values(row))return null;
  if((row.preparation?.style??"Regular")===style)return row;
  const base=basePreparation(row);
  if(style==="Regular")return base;
  const oil=ingredient({name:"vegetable oil",grams:0},catalog);
  if(!oil.food)return null;
  const lighter=style==="Light";
  const step=round(weight(base)?weight(base)*oilRate:base.amount*4.7);
  let delta=step, next;
  if(base.parts){
    const parts=currentParts(base);
    const oils=parts.filter(p=>fats.has(p.food.fdcId));
    const rest=parts.filter(p=>!fats.has(p.food.fdcId));
    if(!rest.length)return null;
    const prev=round(oils.reduce((s,p)=>s+p.grams,0));
    delta=lighter?-Math.min(prev,step):step;
    const total=round(prev+delta);
    if(!delta||total>=base.amount||(!prev&&parts.length>=10))return null;
    next=rebuild(base,[...fitted(rest,base.amount-total),...(total?fitted(oils.length?oils:[{...oil,grams:total}],total):[])]);
  }else{
    // The database already includes preparation. Apply the difference from
    // Regular exactly once, even after selecting the same preset repeatedly.
    if(lighter)delta=-Math.min(step,Math.floor((values(base).fat??0)*100)/100);
    if(!delta)return null;
    next=offset(base,oil.food.per100,{},delta);
  }
  if(!next)return null;
  return {...next,preparation:{base,style,deltaPerUnit:delta/base.amount}};
}

export function reviewFlags(row,changed,text){
  const before=values(row), after=values(changed);
  const flags=[];
  if(!before||!after)return flags;
  const factor=weight(row)&&weight(changed)?weight(changed)/weight(row):1;
  const note=(key,label,sign,reason)=>{
    if(before[key]==null||after[key]==null)return;
    const delta=after[key]-before[key]*factor;
    if(sign*delta<-.1)flags.push(label+(delta>0?" increased":" decreased")+" despite “"+reason+"” at the same portion.");
  };
  for(const [,term,food] of text.toLowerCase().matchAll(/\b(more|less|fewer|extra|reduce|increase)\s+(?:(?:white|brown|cooked|added|grilled|cooking) )?(chicken|beef|meat|protein|rice|carbs|oil|fat|ghee|butter)\b/g)){
    const sign=["extra","more","increase"].includes(term)?1:-1;
    const [key,title]=/rice|carbs/.test(food)?["carbs","Carbs"]:/oil|fat|ghee|butter/.test(food)?["fat","Fat"]:["protein","Protein"];
    note(key,title,sign,term+" "+food);
    if(row.parts&&changed.parts){
      const sum=r=>currentParts(r).reduce((s,p)=>s+(normalizeFood(p.food.name).split(" ").includes(food)?p.grams:0),0);
      if(sum(row)>0&&sign*(sum(changed)-sum(row)*factor)<=0)flags.push("Check the requested change to "+food+" weight.");
    }
  }
  const energy=before.calories*factor;
  if(energy>0&&Math.abs(after.calories-energy)>Math.max(40,energy*.25))
    flags.push("Calories changed by "+Math.round(Math.abs(after.calories/energy-1)*100)+"% at equal weight. Check portions and matches.");
  if((after.fat??0)>(before.fat??0)*factor*1.5+2)
    flags.push("Fat rose sharply. Check cooking fat and sauce matches.");
  if(changed.parts){
    for(const [,pct,food] of text.toLowerCase().matchAll(/(\d+(?:\.\d+)?)\s*%\s+(?:cooked |skinless )*(chicken|beef|shrimp)\b/g)){
      const grams=currentParts(changed).filter(p=>p.food.name.toLowerCase().includes(food)).reduce((s,p)=>s+p.grams,0);
      if(Math.abs(grams-changed.amount*Number(pct)/100)>1)flags.push("Check "+food+" weight against the requested "+pct+"%.");
    }
  }
  return [...new Set(flags)];
}

// Sensitivity scenarios, not model confidence or dietary recommendations.
// Unknown totals stay missing. User-entered weights have no portion spread.
export function uncertainty(rows,share,catalog){
  const low={},high={};
  let photo=false,cups=false,oil=false;
  for(const row of rows){
    if(!atFull(row))return null;
    const spread=row.measure==="cups" ? .10 : row.measure==="fixed" || row.measure==="recipe" ? 0 : .20;
    photo||=spread===.20;
    cups||=spread===.10;
    const cases=[row];
    if(canPrepare(row)){
      for(const style of ["Light","Rich"]){
        const alt=preparation(row,style,catalog);
        if(alt&&alt!==row)cases.push(alt);
      }
    }
    oil||=cases.length>1;
    const all=cases.map(values).filter(Boolean);
    for(const key of core){
      const numbers=all.map(v=>v[key]??0);
      if(!numbers.some(Boolean))continue;
      low[key]=(low[key]||0)+Math.min(...numbers)*share*(1-spread);
      high[key]=(high[key]||0)+Math.max(...numbers)*share*(1+spread);
    }
  }
  return {low,high,photo,cups,oil};
}
