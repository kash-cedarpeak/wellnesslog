import {servingBasis,unitsPerServing} from "./foodPortions.js";
import {matchFood,baseSuggestion,alternateName,pizzaReferences} from "./mealMatches.js";
import {foodTitle} from "./nutrition.js";
import {searchFoods} from "./foodCatalog.js";
import {surface} from "./imageReader.js";

function normalized(s) {
  return s.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"")
    .replace(/['’]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
function words(s) {
  return normalized(s).split(" ").filter(w => w && w !== "with").sort().join(" ");
}
export const recipeServing = food => food?.origin==="My Recipes" && food.portion==="1 serving" && !food.restaurant;
// Search all three sources before limiting what the picker renders. An
// exact food can otherwise disappear behind many partial matches.
function matches(query,catalog,saved){
  const phrase=normalized(query).replace(/^(?:a|an) /,"");
  const key=words(phrase);
  if(!key)return {hits:[]};
  const alternate=alternateName(phrase);
  const hits=searchFoods(phrase,catalog,undefined,saved).map(r=>r.food);
  const alias=matchFood(query,catalog);
  if(alias && !hits.includes(alias))hits.push(alias);
  // A plural can miss a saved singular even when the survey has results.
  if(alternate){
    for(const food of saved??[]){
      if(normalized(food.name)===alternate && !hits.some(f=>f.saved && f.name===food.name &&
        f.restaurant===food.restaurant && f.portion===food.portion))hits.push({...food,saved:true});
    }
  }
  const exact=[],personal=[],other=[];
  for(const food of hits){
    if(words(foodTitle(food))===key)exact.push(food);
    else if(food.saved && (words(food.name)===key || normalized(food.name)===alternate))personal.push(food);
    else other.push(food);
  }
  const direct=exact.filter(f=>f.saved);
  // An explicitly named restaurant wins. For several different saved
  // versions, ask which one, or use an exact unbranded catalog entry.
  let match=direct.length===1?direct[0]:undefined;
  if(!direct.length){
    if(personal.length===1)match=personal[0];
    match??=exact[0];
    if(!personal.length)match??=alias;
  }
  if(hits.length===1 && hits[0].saved && phrase.length>=3 &&
    !/^(?:easy|homemade|instant|pot|recipe|dish|bowl|cooked|plate)$/.test(phrase) &&
    (" "+normalized(hits[0].name)+" ").includes(" "+phrase+" ")){
    match=hits[0];
  }
  const references=pizzaReferences(phrase,catalog);
  if(!match && references.length && !references[0].reviewOnly && !hits.some(food=>food.saved))match=references[0];
  if(!hits.length && !references.length){
    const base=baseSuggestion(phrase,catalog);
    if(base)other.push({...base,reviewOnly:true});
  }
  const ranked=[...exact,...personal,...references,...other.filter(f=>!references.some(r=>r.fdcId===f.fdcId))];
  return {match,hits:match?[match,...ranked.filter(f=>f!==match)]:ranked};
}
export function options(query, catalog, saved) {
  return matches(query,catalog,saved).hits.slice(0,16);
}
export function identify(guess, catalog, saved) {
  const {match:food}=matches(guess.name,catalog,saved);
  const row = {guess,food:null,amount:null,query:guess.name,editing:true};
  if (food && !food.reviewOnly) choose(row,food,true);
  return row;
}
export function cupGrams(food) {
  return food?.portions?.find(([label])=>/^1 cup(?:, cooked)?$/i.test(label))?.[1];
}
export function choose(row,food,matched=false) {
  delete row.parts;
  delete row.preparation;
  delete row.adjustment;
  delete row.measure;
  row.editing = false;
  row.food = food;
  row.query = food.name;
  // A recipe already defines nutrition per serving. Preview one editable
  // serving, without treating the photo's grams or cups as a conversion.
  if(recipeServing(food)){
    row.amount=1;
    row.measure="recipe";
    return;
  }
  // My Foods records nutrition per labeled serving. Only convert grams
  // when the label explicitly gives its weight.
  if(food.saved){
    const basis=servingBasis(food.portion);
    const grams=unitsPerServing(basis,"g",food.measure?.gramsPerTsp);
    const cups=unitsPerServing(basis,"cup",food.measure?.gramsPerTsp);
    if(Number(grams)>0 && row.guess.grams && matched){
      row.amount=round(row.guess.grams/Number(grams));
      row.measure="grams";
    }else if(cups && row.guess.cups && matched){
      row.amount=round(row.guess.cups/cups);
      row.measure="cups";
    }else{
      row.amount=1;
      row.measure="saved";
    }
    return;
  }
  const cup = cupGrams(food);
  const compatible=matched || words(row.guess.name)===words(food.name);
  row.amount = unit(food)==="g" ? (row.guess.grams ??
    (cup && row.guess.cups && compatible ? round(cup*row.guess.cups) : null)) :
    unit(food)==="cups" && compatible ? row.guess.cups : null;
  if(!row.guess.grams && row.amount && row.guess.cups)row.measure="cups";
  if(!row.amount && matched && !food.per100 && !food.grams){
    row.amount=1;
    row.measure="listed";
  }
}
export const unit = food => food.per100 || food.grams ? "g" : food.portion==="1 cup" ? "cups" : "servings";
export const source = food => food.ai ? "AI estimate" : food.adjusted ? "Adjusted estimate" : food.origin==="Ingredient estimate" ? food.origin : food.origin==="My Recipes" ? food.origin : food.saved ? "My Foods" : food.fdcId ? "USDA "+food.fdcId : "Recipe estimate";
const round = value=>Math.round(value*10000)/10000;
// Portion options describe the whole plate. Apply the user's share only
// when computing the plate total, as with a hand-entered gram weight.
export function portionOptions(food){
  if(!food || recipeServing(food) || food.adjusted || food.origin==="Ingredient estimate")return [];
  if(!food.per100){
    return [{label:food.portion,amount:food.grams||1,calories:food.nutrients.calories}];
  }
  const sizes=(food.portions??[]).filter(([label,g])=>g>0 && g<=5000 &&
    !/^(?:100 g$|quantity not specified)|\b(?:linear|surface|cubic|square) inch/i.test(label));
  if(!sizes.length)sizes.push(["100 g",100]);
  return sizes.map(([label,amount])=>({label,amount,calories:food.per100.calories*amount/100}));
}
export function serving({food,amount,editing},share,meal,planned) {
  if (!food || editing || !Number.isFinite(amount) || amount<=0 || !(share>0 && share<=1)) return null;
  const weight = unit(food)==="g";
  if (amount > (weight?5000:100)) return null;
  const used = round(amount*share);
  if (!used) return null;
  const scale = weight ? used/(food.per100 ? 100 : food.grams) : 1;
  const nutrients = {};
  for (const [key,n] of Object.entries(food.per100??food.nutrients)) {
    const value = round(n*scale);
    if (value>0) nutrients[key] = value;
  }
  if (!Object.keys(nutrients).length) return null;
  return {
    name:Array.from(food.dish||food.name).slice(0,120).join("").trimEnd(), meal,
    portion:weight?used+" g":food.portion, servings:weight?1:used,
    ...(food.restaurant?{restaurant:food.restaurant}:{}),
    nutrients, origin:("Photo estimate · "+source(food)+(food.basis?" · "+food.basis:"")).slice(0,120).trimEnd(), ...(planned?{planned:true}:{}),
  };
}
export function totals(items) {
  const values = {};
  for (const item of items) {
    if (!item) continue;
    for (const [key,n] of Object.entries(item.nutrients))
      values[key] = (values[key]??0)+item.servings*n;
  }
  return values;
}

export async function previewMeal(file) {
  if (file.size > 20*1024*1024 || !/^image\/(png|webp|jpe?g|heic|heif)$/i.test(file.type)) throw Error("Unsupported image");
  const bitmap = await createImageBitmap(file);
  try {
    const {width,height}=bitmap;
    const {canvas,context}=surface(width,height,Math.min(1,1024/Math.max(width,height)));
    if (Math.min(canvas.width,canvas.height)<32) throw Error("Too small");
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",0.86);
  } finally {
    bitmap.close();
  }
}
