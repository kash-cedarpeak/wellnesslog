import {cupGrams, serving, totals, unit} from "./plate.js";
import {searchFoods} from "./foodCatalog.js";

const round=n=>Math.round(n*100)/100;
const aliases={
  rice:2708408, "white rice":2708408, "cooked rice":2708408, "cooked white rice":2708408,
  "brown rice":2708414, "basmati rice":2708408, "chicken breast":2705968,
  "grilled chicken breast":2705968, "cooked chicken breast":2705968,
  "vegetable oil":2710180, oil:2710180, ghee:2710168, "olive oil":2710186,
  butter:2710154, "corn tortilla":2707823, "tortilla chips":2708202, "scrambled eggs":2707198,
  "stew beef":2705849, "beef stew meat":2705849,
};
// Always expose the full source name for an approximate ingredient match.
// A search result that merely contains the words is never auto-selected.
export function partOptions(query,catalog){
  const key=query.trim().toLowerCase();
  if(!key)return [];
  const first=catalog.find(f=>f.fdcId===aliases[key]);
  const hits=searchFoods(query,catalog).filter(r=>r.food.per100&&r.food!==first).slice(0,8).map(r=>r.food);
  return first?[first,...hits]:hits;
}
export function ingredient({name,grams},catalog){
  const key=name.trim().toLowerCase();
  const food=catalog.find(f=>f.fdcId===aliases[key]||f.name.toLowerCase()===key);
  return {name,grams,food,query:name,editing:!food};
}
export const emptyPart=()=>({name:"",grams:null,food:null,query:"",editing:true});
export function weight(row){
  if(!row?.food)return row?.guess?.grams??null;
  return !row.editing && unit(row.food)==="g" ? row.amount : null;
}
export function fitted(parts,grams){
  const sum=parts.reduce((s,p)=>s+p.grams,0);
  if(!grams||!sum)return parts.map(p=>({...p}));
  const result=parts.map(p=>({...p,grams:round(p.grams*grams/sum)}));
  const largest=result.reduce((a,b)=>a.grams>b.grams?a:b);
  largest.grams=round(largest.grams+grams-result.reduce((s,p)=>s+p.grams,0));
  return result;
}
export function currentParts(row){
  return row.parts?fitted(row.parts,weight(row)):[];
}

export function scaledEntries(parts,share,meal,planned){
  return parts.map(({food,grams,editing})=>serving({food,amount:grams,editing},share,meal,planned));
}

// Keep an ingredient estimate as one dish in the diary. A full-plate recipe can
// still expose its individual ingredients. Never add the composite a second time.
export function fromParts(row,parts,mode){
  if(!parts.length||parts.some(p=>p.editing||!p.food?.per100||!(p.grams>=0.1)))return null;
  const grams=round(parts.reduce((s,p)=>s+p.grams,0));
  if(grams>5000||new Set(parts.map(p=>p.food.fdcId)).size!==parts.length)return null;
  const items=scaledEntries(parts,1,"Lunch",false);
  if(items.some(i=>!i))return null;
  if(mode==="add"||mode==="replace"){
    const food=parts[0].food;
    return {guess:{name:food.name,grams,uncertain:true},amount:grams,food,query:food.name,editing:false};
  }
  const name=(row.food?.name||row.guess.name||"Mixed dish");
  const food={name,grams,portion:grams+" g",nutrients:totals(items),origin:"Ingredient estimate",
    ...(cupGrams(row.food)?{portions:row.food.portions}:{}),...(row.food?.restaurant?{restaurant:row.food.restaurant}:{})};
  return {guess:{name,grams,uncertain:true},food,parts:parts.map(p=>({...p})),query:name,amount:grams,editing:false};
}

const numberWords=["zero","one","two","three","four","five","six","seven","eight","nine","ten"];
export function portionChange(raw,row){
  const text=raw.trim().toLowerCase().replace(/[.!]$/,"").replace(/^(?:i (?:had|ate)|it was|make (?:that|it))\s+/,"")
    .replace(/^(?:about|approximately|around|roughly|approx\.?|~)\s*/,"").replace(/\s+/g," ");
  const shares={"half":.5,"a half":.5,"1/2":.5,"½":.5,"one quarter":.25,"a quarter":.25,"1/4":.25,"¼":.25,"three quarters":.75,"3/4":.75,"¾":.75,"all":1};
  const share=shares[text.replace(/^only /,"").replace(/ (of )?(the plate|the meal|it|the food)$/,"")];
  if(typeof share==="number")return {share};
  const normalized=text.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g,n=>String(numberWords.indexOf(n)))
    .replace(/(\d+) and a half /,"$1.5 ").replace(/^(?:half a|half|1\/2|½) /,"0.5 ").replace(/^a /,"1 ");
  const m=/^(\d+(?:\.\d+)?|\.\d+)\s*(cups?|grams?|g|oz|ounces?|servings?)(?:\s*[,;]\s*| and |$)(.*)$/.exec(normalized);
  if(!m)return null;
  if(!row.food||row.editing)return {error:"Choose a food match before changing its portion."};
  const n=Number(m[1]), kind=unit(row.food), cup=cupGrams(row.food);
  let amount;
  if(m[2].startsWith("cup")){
    if(!cup&&kind!=="cups")return {error:"This match has no cup conversion. Use its listed unit or choose another food."};
    amount=n*(cup||1);
  }else if(m[2].startsWith("serving")){
    if(kind==="g")return {error:"Specify grams or a listed cup size for this food."};
    amount=n;
  }else{
    if(kind!=="g")return {error:"This match has no gram weight. Use its listed serving instead."};
    amount=n*(m[2].startsWith("o")?28.349523125:1);
  }
  amount=round(amount);
  if(!serving({...row,amount},1,"Lunch",false))return {error:"Check the portion size."};
  return {amount,rest:m[3],cups:m[2].startsWith("cup")?n:null,
    consumed:/^i (ate|had)\b/i.test(raw.trim())};
}

export function correctionFor(row,change){
  const food=row.food;
  const portion=food&&row.amount>0 ? row.amount+" "+(unit(food)==="servings"?food.portion:unit(food)):
    row.guess.grams?row.guess.grams+" g":row.guess.cups?row.guess.cups+" cups":"unknown";
  return {dish:food?.name||row.guess.name,portion,change,
    parts:currentParts(row).map(p=>({name:p.food.name,grams:p.grams}))};
}
