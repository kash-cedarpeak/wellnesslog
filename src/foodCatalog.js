import { foods } from "./foodData.js";

// One reference serving. Keep restaurant estimates distinct from actual menu data.
export const migas = {
  name: "Migas", portion: "1 cup", origin: "Recipe estimate",
  url: "https://www.eatright.org/recipes/breakfast/easy-migas-recipe",
  nutrients: { calories:262, protein:14, carbs:17, fat:15, fiber:2, potassium:253, phosphorus:248 },
};
export const featured = [migas, ...foods];
export const portionLabel = food => food.grams && food.portion !== food.grams+" g"
  ? food.portion+" ("+food.grams+" g)" : food.portion;
export const sameFood = (a,b) => !!a && !!b && (a.barcode || b.barcode
  ? a.barcode===b.barcode : a.name===b.name && a.portion===b.portion);
const normalize = s=>s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/[^a-z0-9]+/g," ").trim();

let catalog;
export async function loadSurvey() {
  if (catalog) return catalog;
  const {keys,rows}=JSON.parse((await import("./surveyFoods.json?raw")).default);
  catalog=rows.map(([fdcId,name,sizes,amounts])=>{
    const portions=sizes.filter(([desc])=>!/^quantity not specified/i.test(desc));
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
  const q=normalize(query);
  const words=q.split(" ").filter(Boolean);
  const matches=[];
  // Keep the nutrient suggestions curated. A query searches the entire survey.
  const pool=q?[...saved.map(f=>({...f,saved:true})),...featured,...survey]:featured;
  for (const food of pool) {
    const name=food.search??normalize(food.name);
    if (q && !words.every(w=>name.includes(w))) continue;
    if (key && !(food.per100??food.nutrients)[key]) continue;
    const score=food.saved?-1:name===q?0:name.startsWith(q)?1:name.includes(q)?2:3;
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
