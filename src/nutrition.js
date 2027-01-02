import { validMeasure } from "./foodPortions.js";
import { libraryEntry } from "./guide.js";
import { validRecipeDetails } from "./recipeDetails.js";

// Selected FDA Daily Values for adults and children 4+. Each food is an independent example.
export const dailyValues = "https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels";
const fruitSource = "https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/raw-fruits-poster-text-version-accessible-version";
export const nutrients = [
  ["protein", "Protein", "g", 50, "6 oz Greek yogurt", 18, "https://extension.okstate.edu/fact-sheets/family-caregiving-tips-cooking-for-your-loved-one"],
  ["carbs", "Carbs", "g", 275, "1 medium banana", 30, fruitSource],
  ["fat", "Fat", "g", 78, "30 g avocado", 4.5, fruitSource],
  ["calories", "Energy", "kcal", null, "1 medium banana", 110, fruitSource],
  ["calcium", "Calcium", "mg", 1300, "1 cup nonfat milk", 299, "Calcium"],
  ["magnesium", "Magnesium", "mg", 420, "1 oz roasted pumpkin seeds", 156, "Magnesium"],
  ["zinc", "Zinc", "mg", 11, "1 oz roasted pumpkin seeds", 2.2, "Zinc"],
  ["vitaminD", "Vitamin D", "mcg", 20, "1 cup fortified 2% milk", 2.9, "VitaminD"],
  ["vitaminC", "Vitamin C", "mg", 90, "1 medium orange", 70, "VitaminC"],
  ["vitaminB12", "Vitamin B12", "mcg", 2.4, "6 oz plain fat-free yogurt", 1, "VitaminB12"],
  ["iron", "Iron", "mg", 18, "1 oz oil-roasted cashews", 2, "Iron"],
  ["fiber", "Fiber", "g", 28, "1 medium Asian pear", 6.5, "https://www.dietaryguidelines.gov/sites/default/files/2024-08/Food-Sources-Fiber-Standard-508C.pdf"],
  ["potassium", "Potassium", "mg", 4700, "1 medium banana", 422, "Potassium"],
  ["vitaminA", "Vitamin A", "mcg RAE", 900, "½ cup raw carrots", 459, "VitaminA"],
  ["vitaminE", "Vitamin E", "mg", 15, "1 oz dry-roasted almonds", 6.8, "VitaminE"],
  ["vitaminK", "Vitamin K", "mcg", 120, "1 cup raw spinach", 145, "VitaminK"],
  ["thiamin", "Thiamin (B1)", "mg", 1.2, "1 oz toasted sunflower seeds", 0.1, "Thiamin"],
  ["riboflavin", "Riboflavin (B2)", "mg", 1.3, "1 oz dry-roasted almonds", 0.3, "Riboflavin"],
  ["niacin", "Niacin (B3)", "mg NE", 16, "1 oz dry-roasted peanuts", 4.2, "Niacin"],
  ["pantothenic", "Pantothenic acid (B5)", "mg", 5, "1 hard-boiled egg", 0.7, "PantothenicAcid"],
  ["vitaminB6", "Vitamin B6", "mg", 1.7, "1 medium banana", 0.4, "VitaminB6"],
  ["biotin", "Biotin (B7)", "mcg", 30, "1 whole cooked egg", 10, "Biotin"],
  ["folate", "Folate (B9)", "mcg DFE", 400, "1 cup raw spinach", 58, "Folate"],
  ["selenium", "Selenium", "mcg", 55, "1 hard-boiled egg", 15, "Selenium"],
  ["copper", "Copper", "mg", 0.9, "1 oz dry-roasted cashews", 0.629, "Copper"],
  ["phosphorus", "Phosphorus", "mg", 1250, "6 oz plain low-fat yogurt", 245, "Phosphorus"],
  ["iodine", "Iodine", "mcg", 150, "¾ cup plain nonfat Greek yogurt", 87, "Iodine"],
  ["manganese", "Manganese", "mg", 2.3, "1 oz dry-roasted pecans", 1.1, "Manganese"],
  ["chromium", "Chromium", "mcg", 35, "1 apple with peel", 1.4, "Chromium"],
  ["molybdenum", "Molybdenum", "mcg", 45, "1 cup 2% milk", 22, "Molybdenum"],
  ["choline", "Choline", "mg", 550, "1 hard-boiled egg", 147, "Choline"],
].map(([key, name, unit, dv, food, portion, source]) => ({
  key, name, unit, dv, food, portion,
  source: source.startsWith("https:") ? source : `https://ods.od.nih.gov/factsheets/${source}-HealthProfessional/`,
}));

// Keep FDA label references separate from a user's calculated macro targets.
// Energy has a Macro Plan goal only. Keep it with the macros when reported.
const dvGroups = [
  ["Macros & fiber", ["calories", "protein", "carbs", "fat", "fiber"]],
  ["Vitamins & choline", ["vitaminA", "thiamin", "riboflavin", "niacin", "pantothenic", "vitaminB6",
    "biotin", "folate", "vitaminB12", "vitaminC", "vitaminD", "vitaminE", "vitaminK", "choline"]],
  ["Minerals", ["calcium", "chromium", "copper", "iodine", "iron", "magnesium", "manganese",
    "molybdenum", "phosphorus", "potassium", "selenium", "zinc"]],
];

export function coverageGroups(rows) {
  const byKey = new Map(rows.map(n => [n.key, n]));
  return dvGroups.map(([title, keys]) => ({title, items: keys.map(key => byKey.get(key)).filter(Boolean)}));
}

export const primary = {
  "Whey protein": "protein", "Calcium magnesium zinc": "calcium", "Vitamin B complex": "vitaminB6",
  "Magnesium glycinate": "magnesium", "Vitamin D-3": "vitaminD", "Vitamin C": "vitaminC",
  "Vitamin E": "vitaminE", "Vitamin K1/K2 (MK4, MK7)": "vitaminK", Niacin: "niacin",
};

const keys = new Set(nutrients.map(n => n.key));
const record = v => !!v && typeof v === "object" && !Array.isArray(v);
const quantity = v => Number.isFinite(v) && v >= 0.0001 && v <= 1000000;
const amounts = v => record(v) && Object.entries(v).every(([key, n]) => keys.has(key) && quantity(n));
const text = v => typeof v === "string" && v.trim() === v && !v.includes("\0") && [...v].length <= 120;
export const ingredientUnits = ["g", "mg", "mcg", "IU", "FU"];

function validDetails(label) {
  const count = Object.keys(label.nutrients).length;
  if (Object.keys(label).length === 5) return count > 0;
  return Object.keys(label).length === 7 && text(label.unit) && !!label.unit && [...label.unit].length <= 32 &&
    Array.isArray(label.ingredients) && label.ingredients.length <= 20 && count + label.ingredients.length > 0 &&
    label.ingredients.every(i=>record(i) && Object.keys(i).length === 3 &&
      text(i.name) && !!i.name && quantity(i.amount) && ingredientUnits.includes(i.unit));
}

export function dailyIngredients(label) {
  return (label.ingredients ?? []).map(i=>({...i, amount:i.amount * label.daily / label.units}));
}

export function validNutrition(value) {
  // Older drafts may carry manual targets. Never use them in the chart.
  if (!record(value) || Object.keys(value).some(k => !["targets", "labels"].includes(k)) ||
      ("targets" in value && !amounts(value.targets)) ||
      !Array.isArray(value.labels) || value.labels.length > 500) return false;
  const seen = new Set();
  for (const label of value.labels) {
    if (!record(label) || !text(label.name) || !label.name ||
        seen.has(label.name) || !text(label.product) || !quantity(label.units) || !quantity(label.daily) ||
        !amounts(label.nutrients) || !validDetails(label)) return false;
    seen.add(label.name);
  }
  return true;
}

export function updateLabel(labels, name, data) {
  const next=labels.slice();
  const index=next.findIndex(label=>label.name===name);
  if(index<0 && data)next.push(data);
  else if(index>=0 && data)next[index]=data;
  else if(index>=0)next.splice(index,1);
  if(!validNutrition({labels:next}))throw Error("Check the quantities and product name.");
  return next.length?{labels:next}:null;
}

export const foodTitle = ({name,restaurant}) => restaurant ? name+" · "+restaurant : name;
export const mealNames = ["Breakfast", "Lunch", "Dinner", "Snacks"];
// Published label amounts per serving that have no bar in Nutrient Coverage.
export const menuFacts = [
  ["sodium","Sodium","mg"], ["cholesterol","Cholesterol","mg"],
  ["saturatedFat","Saturated fat","g"], ["transFat","Trans fat","g"], ["sugar","Total sugars","g"],
];
const validMenuFacts = facts => record(facts) && Object.keys(facts).length>0 &&
  Object.entries(facts).every(([key,n])=>menuFacts.some(([k])=>k===key) && (n===0 || quantity(n)));
const foodKeys = new Set(["measure","menuFacts","name","portion","servings","nutrients","meal","planned","origin","barcode","restaurant"]);
export function validSavedFoods(items) {
  return Array.isArray(items) && items.length <= 100 && items.every(item =>
    record(item) && Object.keys(item).every(k=>foodKeys.has(k)) &&
    (!("meal" in item) || mealNames.includes(item.meal)) &&
    (!("planned" in item) || typeof item.planned === "boolean") &&
    (!("measure" in item) || validMeasure(item.measure)) &&
    (!("menuFacts" in item) || validMenuFacts(item.menuFacts)) &&
    (!("restaurant" in item) || (text(item.restaurant) && !!item.restaurant)) &&
    (!("origin" in item) || text(item.origin)) &&
    (!("barcode" in item) || (typeof item.barcode === "string" && /^(?:\d{8}|\d{12,14})$/.test(item.barcode))) &&
    text(item.name) && item.name && text(item.portion) && item.portion &&
    quantity(item.servings) && item.servings <= 1000 &&
    amounts(item.nutrients) && Object.keys(item.nutrients).length > 0);
}

export function validRecipes(list) {
  let count=0;
  return Array.isArray(list) && list.length<=50 && list.every(recipe=>{
    if(!record(recipe) || !text(recipe.name) || !recipe.name || !quantity(recipe.makes) ||
        recipe.makes<1 || recipe.makes>1000 || !Array.isArray(recipe.items))return false;
    const imported="review" in recipe, published="perServing" in recipe;
    const extra=["sourceUrl","steps","notes"].filter(k=>k in recipe).length;
    if(Object.keys(recipe).length!==3+Number(imported)+Number(published)+extra || !validRecipeDetails(recipe))return false;
    if(published && (!imported || !amounts(recipe.perServing) || !recipe.perServing.calories))return false;
    if(imported && recipe.items.length)return false;
    const rows=imported?recipe.review:recipe.items;
    if(!Array.isArray(rows) || !rows.length || rows.length>50 || (count+=rows.length)>300)return false;
    let pending=0;
    for(const row of rows){
      if(imported && record(row) && "line" in row){
        if(Object.keys(row).length!==1 || !row.line || typeof row.line!=="string" ||
          row.line.trim()!==row.line || row.line.includes("\0") || [...row.line].length>500)return false;
        pending++;
      }else if(published || !validSavedFoods([row]) || "meal" in row || "planned" in row)return false;
    }
    return !imported || pending>0;
  });
}

export function validFoodLog(log) {
  if (!record(log) || Object.keys(log).length !== 3 || log.id !== log.date ||
      typeof log.date !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(log.date) ||
      !Number.isFinite(Date.parse(log.date)) || new Date(log.date).toISOString().slice(0, 10) !== log.date ||
      !Array.isArray(log.items) || log.items.length > 100) return false;
  return validSavedFoods(log.items);
}

// Use the same dated windows as Home, after saved windows have replaced templates.
// Keep skipped items in the map so a saved daily default cannot bring them back.
export function dailyDoses(rows, date) {
  const result = new Map();
  for (const {body, version} of rows) {
    if (body.type !== "Supplement" || body.date !== date || body.skipped) continue;
    const items = body.items?.length ? body.items :
      [{name: body.text, amount: body.dose, done: body.status === "done"}];
    for (const item of items) {
      const name = libraryEntry(item.name)?.name;
      if (!name) continue;
      if (!result.has(name)) result.set(name, []);
      result.get(name).push({
        amount: item.amount || "", window: body.title,
        taken: version > 0 && item.done === true, skipped: !!item.skipped,
      });
    }
  }
  return result;
}

// The first seven presets saved the serving count but omitted the unit.
// Restore only that metadata from the original preset, never today's formula.
const legacyUnits = new Map([
  ["Isopure Zero Carb · Simply Vanilla", "scoop"],
  ["Nature’s Bounty · Calcium Magnesium Zinc with D3", "caplet"],
  ["Nature Made · Super B Complex", "tablet"],
  ["Nature Made · D3 2,000 IU", "softgel"],
  ["Nature Made · Extra Strength C", "tablet"],
  ["Nature Made · Vitamin E 400 IU", "softgel"],
  ["Nature Made · Magnesium glycinate", "capsule"],
]);

export function labelUnit(label) {
  if (label?.unit && label.unit !== "unit") return label.unit;
  return legacyUnits.get(label?.product) ?? "unit";
}

export function savedLabel(nutrition, name) {
  const canonical = libraryEntry(name)?.name;
  return nutrition?.labels?.find(label => label.name === canonical);
}

export function unitText(unit, count) {
  return count === 1 ? unit : unit === "gummy" ? "gummies" : unit + "s";
}

export function labelAmount(label, count = label.daily) {
  return count + " " + unitText(labelUnit(label), count);
}

function bareCount(amount) {
  const text = String(amount).trim();
  return /^\d*\.?\d+$/.test(text) && quantity(+text) ? +text : undefined;
}

export function withLabelUnit(amount, label) {
  const count = bareCount(amount);
  return label && count ? labelAmount(label, count) : amount;
}

// Match counts, never infer capsules from a strength or a scoop from a weight.
export function parseDose(amount) {
  const match = /^(\d*\.?\d+)\s*((?:capsule|tablet|softgel|caplet|scoop|scope|packet|drop|rounded teaspoon|serving|unit)s?|gummy|gummies)(?:\s+·\s+[\d,.]+\s*(?:mg|g|mcg|µg|IU|FU))?$/i.exec(String(amount).trim());
  if (!match || !quantity(+match[1])) return;
  const unit = match[2].toLowerCase().replace("gummies","gummy").replace(/s$/,"").replace("scope","scoop");
  return {unit, count:+match[1]};
}

export function doseUnits(amount, label) {
  const count = bareCount(amount);
  if (count) return count;
  const dose = parseDose(amount);
  if (!dose) return;
  const unit = labelUnit(label);
  if (dose.unit === "serving") return dose.count * label.units;
  if (dose.unit === unit || dose.unit === "unit") return dose.count;
  // A softgel is a capsule and a caplet is a tablet. Keep other forms distinct.
  if ((unit === "softgel" && dose.unit === "capsule") ||
      (unit === "caplet" && dose.unit === "tablet")) return dose.count;
}

// A daily default is shared across windows. Account for explicit quantities
// in *all* windows, including those not checked off yet.
function remainingUnits(label, amounts) {
  let left = label.daily;
  for (const amount of amounts) {
    const count = doseUnits(amount, label);
    if (count == null) return;
    left -= count;
  }
  const rounded = Number(left.toFixed(10));
  if (quantity(rounded)) return rounded;
}

export function suggestedAmount(label, otherItems) {
  if (!label) return "";
  const amounts = otherItems.filter(i => libraryEntry(i.name)?.name === label.name).map(i => i.amount);
  const count = remainingUnits(label, amounts);
  return count ? labelAmount(label, count) : "";
}

export function displayAmount(item, nutrition, items) {
  const label = savedLabel(nutrition, item.name);
  if (item.amount?.trim()) return withLabelUnit(item.amount, label);
  if (!label || item.skipped) return "";
  const fallback = suggestedAmount(label, items.filter(other => other !== item));
  return fallback && fallback + " · Label";
}

// The diary and nutrient bars always show actual intake, including energy
// when a Macro Plan has not been set up.
export function intake(doses, value, macros, foods) {
  return coverage(doses, value, macros ?? {}, foods, true);
}

// Dated doses are the only source of supplement intake. A label can fill
// an empty amount on the schedule but cannot create a dose.
export function coverage(doses = new Map(), { labels = [] } = {}, macros = null, foods = [], takenOnly = false) {
  if (takenOnly) foods = foods.filter(food=>!food.planned);
  const unmatched = new Set();
  const active = labels.flatMap(label => {
    const scheduled = doses.get(label.name);
    if (!scheduled) return [];
    const included = scheduled.filter(d => !d.skipped && (!takenOnly || d.taken));
    const hasAmount = d => !!d.amount?.trim();
    const counts = included.filter(hasAmount).map(d => doseUnits(d.amount, label));
    const blanks = included.filter(d => !hasAmount(d));
    if (blanks.length) {
      // Count one daily remainder, never a full default for each blank.
      // When only part of an unquantified split was taken, its share is unknown.
      const allBlanks = scheduled.filter(d => !hasAmount(d));
      counts.push(blanks.length === allBlanks.length
        ? remainingUnits(label, scheduled.filter(hasAmount).map(d => d.amount))
        : undefined);
    }
    if (counts.includes(undefined)) unmatched.add(label.name);
    const daily = counts.reduce((sum, n) => sum + (n ?? 0), 0);
    return daily ? [{...label, daily}] : [];
  });
  const rows = nutrients.filter(n => n.dv || macros).map(n => {
    const target = macros?.[n.key] ?? n.dv;
    const parts = active.flatMap(({name, product, daily, units, nutrients}, index) =>
      nutrients[n.key] ? [{name, product, index, amount: nutrients[n.key] * daily / units}] : []);
    const supplementTotal = parts.reduce((sum, p) => sum + p.amount, 0);
    const meals = foods.flatMap(item => item.nutrients[n.key]
      ? [{name:foodTitle(item), amount:item.servings * item.nutrients[n.key]}] : []);
    const foodTotal = meals.reduce((sum, p) => sum + p.amount, 0);
    const total = supplementTotal + foodTotal;
    const delta = !target || Math.abs(target - total) < target * 1e-10 ? 0 : target - total;
    return { ...n, target, parts, meals, supplementTotal, foodTotal, total, left: Math.max(0, delta), over: Math.max(0, -delta) };
  });
  return { active, rows, unmatched };
}
