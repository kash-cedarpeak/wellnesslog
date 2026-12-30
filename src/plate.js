import {matchFood} from "./mealMatches.js";
import {foodTitle} from "./nutrition.js";
import {searchFoods} from "./foodCatalog.js";
import {surface} from "./imageReader.js";

// Only normalized whole names qualify for a preselected match. The regular
// food search remains available to resolve other dishes during review.
function words(s) {
  return s.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"")
    .split(/[^a-z0-9]+/).filter(w => w && w !== "with").sort().join(" ");
}
export function options(query, catalog, saved) {
  if (!words(query)) return [];
  return searchFoods(query,catalog,undefined,saved).slice(0,16).map(r=>r.food);
}
export function identify(guess, catalog, saved) {
  const name = words(guess.name);
  const food = options(guess.name,catalog,saved).find(f=>words(foodTitle(f))===name)??matchFood(guess.name,catalog);
  const row = {guess,food:null,amount:null,query:guess.name,editing:true};
  if (food) choose(row,food);
  return row;
}
export function cupGrams(food) {
  return food?.portions?.find(([label])=>/^1 cup(?:, cooked)?$/i.test(label))?.[1];
}
export function choose(row,food) {
  delete row.parts;
  delete row.preparation;
  delete row.adjustment;
  delete row.measure;
  row.editing = false;
  row.food = food;
  row.query = food.name;
  // A saved serving is arbitrary. Never guess the weight of a bottle or scoop.
  const cup = cupGrams(food);
  row.amount = food.saved ? null : unit(food)==="g" ? (row.guess.grams ??
    (cup && row.guess.cups && words(row.guess.name)===words(food.name) ? round(cup*row.guess.cups) : null)) :
    unit(food)==="cups" && words(row.guess.name)===words(food.name) ? row.guess.cups : null;
}
export const unit = food => food.per100 || food.grams ? "g" : food.portion==="1 cup" ? "cups" : "servings";
export const source = food => food.adjusted ? "Adjusted estimate" : food.origin==="Ingredient estimate" ? food.origin : food.origin==="My Recipes" ? food.origin : food.saved ? "My Foods" : food.fdcId ? "USDA "+food.fdcId : "Recipe estimate";
const round = value=>Math.round(value*10000)/10000;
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
    name:Array.from(food.name).slice(0,120).join("").trimEnd(), meal,
    portion:weight?used+" g":food.portion, servings:weight?1:used,
    ...(food.restaurant?{restaurant:food.restaurant}:{}),
    nutrients, origin:"Photo estimate · "+source(food), ...(planned?{planned:true}:{}),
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
