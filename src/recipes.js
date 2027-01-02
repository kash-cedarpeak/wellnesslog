import {readMeasure,servingBasis,unitsPerServing} from "./foodPortions.js";
import {portionLabel,withPortion} from "./foodCatalog.js";
import {validSavedFoods} from "./nutrition.js";
import {cookingSteps} from "./recipeDetails.js";

export const isDraft = recipe => !!recipe.review && !recipe.perServing;

// Store snapshots, never links to other recipes or diary days. Editing a
// recipe therefore cannot change previously logged nutrient totals.
export function asServing(recipe) {
  if(isDraft(recipe))return null;
  const {name,makes,items,perServing}=recipe;
  if(perServing){
    const food={name,portion:"1 serving",servings:1,origin:"My Recipes",nutrients:{...perServing}};
    return validSavedFoods([food])?food:null;
  }
  const sums=new Map();
  for (const item of items) {
    for (const [key,n] of Object.entries(item.nutrients)) {
      sums.set(key,(sums.get(key)??0)+n*item.servings);
    }
  }
  const nutrients={};
  for (const [key,sum] of sums) {
    const value=Math.round(sum/makes*10000)/10000;
    if(value>0)nutrients[key]=value;
  }
  const food={name,portion:"1 serving",servings:1,origin:"My Recipes",nutrients};
  return validSavedFoods([food])?food:null;
}
export function reusable(profile) {
  return [...(profile.recipes??[]).map(asServing).filter(Boolean),...(profile.savedFoods??[])];
}
export function ingredient(food,index=0,servings=1) {
  const f=withPortion(food,index);
  const origin=f.origin || (f.fdcId?"USDA "+f.fdcId:"");
  return {name:[...f.name].slice(0,120).join("").trim(),portion:portionLabel(f),
    nutrients:{...f.nutrients},servings,...(f.restaurant?{restaurant:f.restaurant}:{}),...(origin?{origin}:{}),...(f.barcode?{barcode:f.barcode}:{})};
}

// A copied list is untrusted text. Preserve the original line for review.
// Use quantities with matching units or an explicit serving conversion.
export function parseLine(line) {
  const s=line.replace(/^[-*•]\s*/,"").replace(/½/g," 1/2").replace(/¼/g," 1/4").replace(/¾/g," 3/4").trim();
  const tokens=s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)(?=\s)|^(\d+(?:\.\d+)?)(?=\s|g\b|kg\b)/i);
  if(!tokens)return {line,query:s};
  const amount=tokens[4]?Number(tokens[4]):Number(tokens[1]||0)+Number(tokens[2])/Number(tokens[3]);
  const rest=s.slice(tokens[0].length).trim();
  const measure=rest.match(/^(kg|kilograms?|g|grams?|cups?|tbsp|tsp|tablespoons?|teaspoons?|fl\.?\s*oz|fluid ounces?|oz|ounces?|lb|pounds?|ml|servings?)\b\.?\s*/i);
  return {line,query:rest.slice(measure?.[0].length??0)||rest||s,amount,unit:measure?.[1].toLowerCase()};
}
export function suggest(food,row) {
  const {unit,amount}=row;
  const portions=food.portions?.map(([desc])=>desc)??[food.portion];
  if(unit && /^(g|grams?|kg|kilograms?)$/.test(unit)){
    const index=food.portions?food.portions.findIndex(([desc,g])=>desc==="100 g" && g===100):0;
    const grams=food.portions?food.portions[index]?.[1]:food.grams;
    if(grams)return {index,servings:amount*(unit.startsWith("k")?1000:1)/grams};
  }
  if(unit){
    const index=portions.findIndex(p=>p.toLowerCase()==="1 "+unit.replace(/s$/,""));
    if(index>=0)return {index,servings:amount};
    const measure=readMeasure("1 "+unit);
    if(measure && amount>0){
      for(const [i,portion] of portions.entries()){
        const basis=servingBasis(portion);
        basis.g ??= food.portions?.[i][1]??food.grams;
        const per=unitsPerServing(basis,measure.unit,food.measure?.gramsPerTsp);
        if(per)return {index:i,servings:+(amount/per).toPrecision(12)};
      }
    }
  }
  return {index:0,servings:row.line?undefined:1};
}

// Accept only explicit single-serving facts. A weight, an unspecified portion
// or a whole-batch number cannot safely be divided by recipeYield.
function servingFacts(label) {
  if(typeof label?.servingSize!=="string" || !/^1(?:\.0+)?\s+serving$/i.test(label.servingSize.trim()))return;
  const facts={};
  for(const [field,key] of Object.entries({calories:"calories",proteinContent:"protein",carbohydrateContent:"carbs",fatContent:"fat",fiberContent:"fiber"})){
    const raw=label[field];
    if(typeof raw!=="string")continue;
    const match=raw.trim().match(/^(\d+(?:\.\d+)?)\s*(kcal|g)$/i);
    if(!match || match[2].toLowerCase()!==(key==="calories"?"kcal":"g"))continue;
    const n=Number(match[1]);
    if(n>=0.0001 && n<=1000000)facts[key]=n;
  }
  return facts.calories?facts:undefined;
}

export function parseImport(raw) {
  if(raw.length>64000)throw Error("Choose a smaller list (up to 64 KB).");
  const s=raw.trim();
  let name="",makes,lines,perServing,steps=[];
  if(s.startsWith("{")||s.startsWith("[")){
    let data;
    try{data=JSON.parse(s)}catch{throw Error("Check the JSON format or paste one ingredient per line.")}
    const nodes=[data].flat().flatMap(n=>[n,...(Array.isArray(n?.["@graph"])?n["@graph"]:[])]);
    const recipe=nodes.find(n=>[n?.["@type"]].flat().includes("Recipe"));
    if(!Array.isArray(recipe?.recipeIngredient))throw Error("Choose a Recipe JSON file with a recipeIngredient list.");
    lines=recipe.recipeIngredient;
    steps=cookingSteps(recipe.recipeInstructions);
    if(typeof recipe.name==="string" && recipe.name.length<=120)name=recipe.name.trim();
    const yieldText=String([recipe.recipeYield].flat()[0]??"");
    const match=yieldText.match(/^(\d+(?:\.\d+)?)(?:\s+servings?)?$/i);
    if(match && +match[1]>=1 && +match[1]<=1000)makes=+match[1];
    if(makes)perServing=servingFacts(recipe.nutrition);
  }else lines=s.split(/\r?\n/);
  if(lines.some(v=>typeof v!=="string"||[...v].length>500||v.includes("\0")))throw Error("Use plain ingredient lines up to 500 characters.");
  lines=lines.map(v=>v.trim()).filter(Boolean);
  if(!lines.length||lines.length>50)throw Error("Include 1 to 50 ingredients.");
  return {name,makes,rows:lines.map(parseLine),perServing,steps};
}
