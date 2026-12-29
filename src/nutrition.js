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
// Energy has a plan goal only and therefore stays out of the Daily Values table.
const dvGroups = [
  ["Macros & fiber", ["protein", "carbs", "fat", "fiber"]],
  ["Vitamins & choline", ["vitaminA", "thiamin", "riboflavin", "niacin", "pantothenic", "vitaminB6",
    "biotin", "folate", "vitaminB12", "vitaminC", "vitaminD", "vitaminE", "vitaminK", "choline"]],
  ["Minerals", ["calcium", "chromium", "copper", "iodine", "iron", "magnesium", "manganese",
    "molybdenum", "phosphorus", "potassium", "selenium", "zinc"]],
];

export function dailyValueGroups(rows) {
  const byKey = new Map(rows.filter(n => n.dv != null).map(n => [n.key, n]));
  return dvGroups.map(([title, keys]) => ({title, items: keys.map(key => byKey.get(key))}));
}

// Optional label templates. Only a user's saved quantities contribute to coverage.
export const presets = {
  "Whey protein": {
    product: "Isopure Zero Carb · Simply Vanilla", units: 1, unit: "scoop (30.5 g)",
    source: "https://www.directionsforme.org/product/463618",
    nutrients: {
      protein: 25, fat: 0.5, calories: 110, calcium: 370, magnesium: 115, zinc: 4, potassium: 100,
      vitaminA: 370, vitaminC: 15, vitaminE: 5, vitaminK: 20, thiamin: 0.37,
      riboflavin: 0.43, niacin: 5, vitaminB6: 0.5, folate: 165, vitaminB12: 2.43,
      biotin: 75, pantothenic: 2.5, phosphorus: 280, iodine: 37, selenium: 17,
      copper: 0.54, manganese: 0.5, chromium: 30, molybdenum: 18,
    },
  },
  "Calcium magnesium zinc": {
    product: "Nature’s Bounty · Calcium Magnesium Zinc with D3", units: 3, unit: "caplets",
    source: "https://naturesbounty.com/products/calcium-magnesium-zinc-100-coated-tablets/1000",
    nutrients: { calcium: 1000, magnesium: 400, zinc: 25, vitaminD: 15 },
  },
  "Vitamin B complex": {
    product: "Nature Made · Super B Complex", units: 1, unit: "tablet",
    source: "https://www.naturemade.com/products/super-b-complex-tablets",
    nutrients: { vitaminC: 150, thiamin: 100, riboflavin: 20, niacin: 25, vitaminB6: 2, folate: 665,
      vitaminB12: 15, biotin: 30, pantothenic: 5.5, calcium: 35 },
  },
  "Vitamin D-3": {
    product: "Nature Made · D3 2,000 IU", units: 1, unit: "softgel",
    source: "https://www.naturemade.com/products/vitamin-d3-50-mcg-2000-iu-softgels",
    nutrients: { vitaminD: 50 },
  },
  "Vitamin C": {
    product: "Nature Made · Extra Strength C", units: 1, unit: "tablet",
    source: "https://www.naturemade.com/products/vitamin-c-1000-mg-tablets",
    nutrients: { vitaminC: 1000 },
  },
  "Vitamin E": {
    product: "Nature Made · Vitamin E 400 IU", units: 1, unit: "softgel",
    source: "https://www.naturemade.com/products/nature-made-vitamin-e-180-mg-400-iu-dl-alpha-softgels",
    nutrients: { vitaminE: 180 },
  },
  "Magnesium glycinate": {
    product: "Nature Made · Magnesium glycinate", units: 2, unit: "capsules",
    source: "https://www.naturemade.com/blogs/knowledge-hub/the-serving-size-for-the-magnesium-glycinate-200-mg-capsules-says-two-capsules-how-much-magnesium-is-in-each-capsule",
    nutrients: { magnesium: 200 },
  },
};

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

export function validNutrition(value) {
  // Older drafts may carry manual targets. Never use them in the chart.
  if (!record(value) || Object.keys(value).some(k => !["targets", "labels"].includes(k)) ||
      ("targets" in value && !amounts(value.targets)) ||
      !Array.isArray(value.labels) || value.labels.length > 500) return false;
  const seen = new Set();
  for (const label of value.labels) {
    if (!record(label) || Object.keys(label).length !== 5 || !text(label.name) || !label.name ||
        seen.has(label.name) || !text(label.product) || !quantity(label.units) || !quantity(label.daily) ||
        !amounts(label.nutrients) || !Object.keys(label.nutrients).length) return false;
    seen.add(label.name);
  }
  return true;
}

export function validFoodLog(log) {
  if (!record(log) || Object.keys(log).length !== 3 || log.id !== log.date ||
      typeof log.date !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(log.date) ||
      !Number.isFinite(Date.parse(log.date)) || new Date(log.date).toISOString().slice(0, 10) !== log.date ||
      !Array.isArray(log.items) || log.items.length > 100) return false;
  return log.items.every(item => record(item) && Object.keys(item).length === 4 &&
    text(item.name) && item.name && text(item.portion) && item.portion &&
    quantity(item.servings) && item.servings <= 1000 &&
    amounts(item.nutrients) && Object.keys(item.nutrients).length > 0);
}

export function coverage(entries, { labels = [] } = {}, macros = null, foods = []) {
  const plan = new Set(entries.filter(s => s.inPlan).map(s => s.name));
  const active = labels.filter(label => plan.has(label.name));
  const rows = nutrients.filter(n => n.dv || macros).map(n => {
    const target = macros?.[n.key] ?? n.dv;
    const parts = active.flatMap(({name, product, daily, units, nutrients}, index) =>
      nutrients[n.key] ? [{name, product, index, amount: nutrients[n.key] * daily / units}] : []);
    const supplementTotal = parts.reduce((sum, p) => sum + p.amount, 0);
    const meals = foods.flatMap(({name,servings,nutrients}) => nutrients[n.key]
      ? [{name, amount:servings * nutrients[n.key]}] : []);
    const foodTotal = meals.reduce((sum, p) => sum + p.amount, 0);
    const total = supplementTotal + foodTotal;
    const delta = Math.abs(target - total) < target * 1e-10 ? 0 : target - total;
    return { ...n, target, parts, meals, supplementTotal, foodTotal, total, left: Math.max(0, delta), over: Math.max(0, -delta) };
  });
  return { active, rows };
}
