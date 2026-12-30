import { foods } from "./foodData.js";

// Reference servings for generic recipe estimates.
export const migas = {
  name: "Migas", portion: "1 cup", origin: "Recipe estimate",
  url: "https://www.eatright.org/recipes/breakfast/easy-migas-recipe",
  nutrients: { calories:262, protein:14, carbs:17, fat:15, fiber:2, potassium:253, phosphorus:248 },
};
export const nihari = {
  name:"Beef nihari", portion:"¼ recipe", origin:"Recipe estimate",
  url:"https://www.teaforturmeric.com/easy-instant-pot-nihari-pakistani-beef-stew/",
  notes:"One quarter of this beef stew recipe. Log bread or rice separately.",
  nutrients:{calories:437,protein:28,carbs:19,fat:28,fiber:3,potassium:542,vitaminC:19,calcium:68,iron:4},
};
export const featured = [migas, nihari, ...foods];
export const portionLabel = food => food.grams && food.portion !== food.grams+" g"
  ? food.portion+" ("+food.grams+" g)" : food.portion;
export const sameFood = (a,b) => !!a && !!b &&
  (a.restaurant??"").trim().toLowerCase()===(b.restaurant??"").trim().toLowerCase() &&
  (a.barcode || b.barcode
  ? a.barcode===b.barcode : a.name===b.name && a.portion===b.portion);
const normalize = s=>s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/['’]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();

const searchable = food=>food.search??normalize(food.restaurant ? food.name+" "+food.restaurant : food.name);
const hasWords = (text,words)=>words.every(word=>text.includes(word));
export function filterSavedFoods(saved, query) {
  const words=normalize(query).split(" ").filter(Boolean);
  return words.length ? saved.filter(food=>hasWords(searchable(food),words)) : saved;
}

let catalog;
export async function loadSurvey() {
  if (catalog) return catalog;
  const {keys,rows}=JSON.parse((await import("./surveyFoods.json?raw")).default);
  catalog=rows.map(([fdcId,name,sizes,amounts])=>{
    const portions=sizes.filter(([desc])=>!/^quantity not specified/i.test(desc));
    const regular=portions.findIndex(([desc])=>desc==="1 medium fast food order");
    if(regular>0)portions.unshift(...portions.splice(regular,1));
    portions.push(["100 g",100]);
    return {fdcId,name,portions,search:normalize(name),per100:Object.fromEntries(
      keys.flatMap((k,i)=>amounts[i]>0?[[k,amounts[i]]]:[]))};
  });
  return catalog;
}
export function withPortion(food,index=0) {
  if (!food.portions) return food;
  const [portion,grams]=food.portions[index];
  const nutrients={};
  for (const [key,n] of Object.entries(food.per100)) {
    const value=Math.round(n*grams*100)/10000;
    if (value>0) nutrients[key]=value;
  }
  return {...food,portion,grams,nutrients};
}

export function searchFoods(query, survey=[], key, saved=[]) {
  const q=normalize(query).replace(/\bfastfood\b/g,"fast food");
  const fastFood=/^(?:(?:ham|cheese)?burger|(?:french )?fries|chicken nuggets?)$/.test(q);
  const words=q.split(" ").filter(Boolean);
  const matches=[];
  // Keep the nutrient suggestions curated. A query searches the entire survey.
  const pool=q?[...saved.map(f=>({...f,saved:true})),...featured,...survey]:featured;
  for (const food of pool) {
    const name=searchable(food);
    if (q && !hasWords(name,words)) continue;
    if (key && !(food.per100??food.nutrients)[key]) continue;
    // Surface common USDA fast food portions before unrelated substring matches.
    const preferred=fastFood && (name==="potato french fries fast food" ||
      name==="chicken nuggets from fast food" ||
      name===(q==="cheeseburger"?"cheeseburger":"hamburger")+" from fast food 1 medium patty");
    const score=food.saved?-2:preferred?-1:name===q?0:name.startsWith(q)?1:name.includes(q)?2:3;
    matches.push({food,score});
  }
  if (q) matches.sort((a,b)=>a.score-b.score||a.food.name.length-b.food.name.length);
  if (key && !q) matches.sort((a,b)=>b.food.nutrients[key]-a.food.nutrients[key]);
  return matches;
}

// A food explicit in the diary should only be an extra serving of a shake if confirmed.
export function overlap(name, active=[]) {
  const title=normalize(name);
  if (!title) return;
  return active.find(label=>{
    const product=normalize(label.product||"");
    return title===normalize(label.name) || (product && title===product) ||
      (label.name==="Whey protein" && /\b(whey|isopure)\b/.test(title));
  });
}
