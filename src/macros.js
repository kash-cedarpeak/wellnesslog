// 2023 Dietary Reference Intakes, adult maintenance EER. Coefficients are for
// age in years, height in cm and weight in kg. Keep full precision until display.
const dri = "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/";
export const energySource = dri + "equations-estimate-energy-requirement.html";
export const macroSource = dri + "reference-values-macronutrients.html";
export const levels = ["Inactive", "Low active", "Active", "Very active"];
export const macroFields = [
  ["heightCm", "Height (cm)"], ["weightKg", "Weight (kg)"],
  ["sex", "Sex for energy estimate"], ["activityLevel", "Usual activity"],
];
const coefficients = {
  Male: [
    [753.07, -10.83, 6.50, 14.10], [581.47, -10.83, 8.30, 14.94],
    [1004.82, -10.83, 6.52, 15.91], [-517.88, -10.83, 15.61, 19.11],
  ],
  Female: [
    [584.90, -7.01, 5.72, 11.71], [575.77, -7.01, 6.60, 12.14],
    [710.25, -7.01, 6.54, 12.34], [511.83, -7.01, 9.07, 12.56],
  ],
};

export function validMeasurement(key, value) {
  if (key === "sex") return value === "Male" || value === "Female";
  if (key === "activityLevel") return levels.includes(value);
  if (typeof value !== "string" || !/^[1-9]\d{0,2}(\.\d{1,6})?$/.test(value)) return false;
  if (key === "heightCm") return +value >= 50 && +value <= 300;
  return key === "weightKg" && +value >= 10 && +value <= 800;
}

export const defaultSplit = Object.freeze({ protein: 20, carbs: 50, fat: 30 });
export const macroRanges = [
  { key: "protein", name: "Protein", min: 10, max: 35, color: "var(--accent)" },
  { key: "carbs", name: "Carbs", min: 45, max: 65, color: "var(--purple)" },
  { key: "fat", name: "Fat", min: 20, max: 35, color: "var(--macro-fat, #50cbbb)" },
];
export const reductionStep = 25;
export const minimumPlan = 1000;

export function validMacroSettings(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === 4 &&
    // Allow exact daily targets. This storage bound covers every supported
    // height/weight combination. The actual ceiling depends on maintenance.
    Number.isInteger(value.reduction) && value.reduction >= 0 && value.reduction <= 20000 &&
    macroRanges.every(({key, min, max}) =>
      Number.isInteger(value[key]) && value[key] >= min && value[key] <= max) &&
    value.protein + value.carbs + value.fat === 100;
}

export function sameMacroSettings(a, b) {
  return a.reduction === b.reduction && macroRanges.every(({key}) => a[key] === b[key]);
}

// Keep the last edited share steady when possible. The third share absorbs the
// change first, then the other two move together at their respective bounds.
export function balanceMacros(split, changed, value, previous) {
  const [a, b] = macroRanges.filter(m => m.key !== changed);
  const [held, other] = b.key === previous ? [b, a] : [a, b];
  const left = 100 - value;
  const low = Math.max(held.min, left - other.max);
  const high = Math.min(held.max, left - other.min);
  const keep = Math.min(high, Math.max(low, split[held.key]));
  return { [changed]: value, [held.key]: keep, [other.key]: left - keep };
}

export function planDetails(health, today) {
  if (!health || !/^[1-9]\d{3}$/.test(health.birthYear) ||
      !macroFields.every(([key]) => validMeasurement(key, health[key]))) return null;
  const age = Number(today.slice(0, 4)) - Number(health.birthYear);
  if (!(age >= 19 && age <= 120)) return null;
  const [a,b,c,d] = coefficients[health.sex][levels.indexOf(health.activityLevel)];
  const kcal = a + b * age + c * Number(health.heightCm) + d * Number(health.weightKg);
  if (kcal <= 0) return null;
  const maintenance = Math.round(kcal);
  // The editor never lowers a goal below the NIDDK Body Weight Planner floor.
  const maxReduction = Math.max(0, maintenance - minimumPlan);
  const settings = health.macroSettings;
  const split = settings
    ? { protein: settings.protein, carbs: settings.carbs, fat: settings.fat }
    : defaultSplit;
  const reduction = Math.min(settings?.reduction ?? 0, maxReduction);
  const energy = kcal - reduction;
  return {
    maintenance, maxReduction, reduction, split,
    amounts: {
      calories: maintenance - reduction,
      protein: Math.round(energy * split.protein / 400),
      carbs: Math.round(energy * split.carbs / 400),
      fat: Math.round(energy * split.fat / 900),
    },
  };
}

export function macroPlan(health, today) {
  return planDetails(health, today)?.amounts ?? null;
}

const cmPerInch = 2.54, kgPerLb = 0.45359237;
const round = (x, decimals) => Number(x.toFixed(decimals));

export function measurements(health, metric) {
  const inches = round(Number(health.heightCm) / cmPerInch, 1);
  return {
    cm: health.heightCm ? round(+health.heightCm, 2) : undefined,
    feet: health.heightCm ? Math.floor(inches / 12) : undefined,
    inches: health.heightCm ? round(inches % 12, 1) : undefined,
    weight: health.weightKg ? round(+health.weightKg / (metric ? 1 : kgPerLb), 2) : undefined,
  };
}

// Unchanged inputs keep their stored precision, even after viewing the other unit system.
export function withMeasurements(base, fields, metric) {
  const next = { ...base };
  const before = measurements(base, metric);
  if (metric ? fields.cm !== before.cm : fields.feet !== before.feet || fields.inches !== before.inches) {
    const cm = metric ? fields.cm : fields.feet == null ? null : (fields.feet * 12 + (fields.inches ?? 0)) * cmPerInch;
    if (cm == null) delete next.heightCm;
    else next.heightCm = String(round(cm, 6));
  }
  if (fields.weight !== before.weight) {
    if (fields.weight == null) delete next.weightKg;
    else next.weightKg = String(round(fields.weight * (metric ? 1 : kgPerLb), 6));
  }
  return next;
}
