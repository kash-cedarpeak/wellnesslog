import { dailyIngredients } from "./nutrition.js";

// A single label can contain ingredients from several groups. Keep the names
// of individual preparations intact, including blends, powders and extracts.
const botanical = "Botanicals & herbal extracts";
const amino = "Amino acids & derivatives";
const other = "Other bioactive compounds";
const normalize = name => name.trim().toLowerCase().replace(/\s+/g, " ").replace(/[‐‑–]/g, "-");
const categories = new Map();
for (const name of [
  "Aged garlic extract", "Garlic concentrate", "Ginger root", "Ginger root blend",
  "Bitter melon extract", "Bitter melon extract complex", "Bitter melon powder",
  "BioPerine (black pepper extract)", "Black pepper extract", "Broccoli sprout extract",
  "Ceylon cinnamon", "Grape seed extract", "Milk thistle extract", "Stinging nettle leaf",
  "Curcumin C3 Complex", "Resveratrol extract",
  // Short forms used on custom labels.
  "Garlic", "Garlic extract", "Aged garlic", "Garlic powder", "Ginger", "Ginger extract",
  "Ginger root extract", "Ginger powder", "Cinnamon", "Cinnamon extract", "Cinnamon bark",
  "Cassia cinnamon", "Bitter melon", "Bitter gourd", "Karela", "Turmeric",
  "Turmeric extract", "Turmeric root", "Milk thistle", "Ginseng", "Ashwagandha",
]) categories.set(normalize(name), botanical);
for (const name of [
  "Glycine", "Glutathione", "L-glutathione", "L-ergothioneine", "L-lysine",
  "L-lysine HCl", "L-proline", "L-tyrosine", "N-acetyl-L-cysteine", "Taurine",
  "Trimethylglycine", "NAC", "N-acetylcysteine", "TMG", "Lysine", "Tyrosine",
  "Proline", "L-theanine", "L-glutamine", "L-arginine", "L-citrulline", "Beta-alanine",
]) categories.set(normalize(name), amino);

const micrograms = new Map([["g", 1e6], ["mg", 1000], ["mcg", 1]]);

// Use the same checked quantities as the nutrient bars. Only amounts from
// the ingredient list belong here. Never infer nutrient content from mass.
export function ingredientGroups(active) {
  const groups = new Map([botanical, amino, other].map(title => [title, new Map()]));
  for (const label of active) {
    for (const item of dailyIngredients(label)) {
      const name = normalize(item.name);
      const rows = groups.get(categories.get(name) ?? other);
      // Keep activity units (IU, FU) separate from each other and from mass.
      const scale = micrograms.get(item.unit);
      const key = name + ":" + (scale ? "mass" : item.unit);
      if (!rows.has(key)) rows.set(key, {key, name:item.name, unit:item.unit, total:0, sources:[]});
      const row = rows.get(key);
      if (scale && scale < micrograms.get(row.unit)) row.unit = item.unit;
      row.total += item.amount * (scale ?? 1);
      row.sources.push({label, amount:item.amount, unit:item.unit});
    }
  }
  const result = [];
  for (const [title, rows] of groups) {
    if (!rows.size) continue;
    const items = [...rows.values()].sort((a,b) => a.name.localeCompare(b.name, "en"));
    for (const row of items) row.total /= micrograms.get(row.unit) ?? 1;
    result.push({title, items});
  }
  return result;
}
