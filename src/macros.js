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

export function macroPlan(health, today) {
  if (!health || !/^[1-9]\d{3}$/.test(health.birthYear) ||
      !macroFields.every(([key]) => validMeasurement(key, health[key]))) return null;
  const age = Number(today.slice(0, 4)) - Number(health.birthYear);
  if (!(age >= 19 && age <= 120)) return null;
  const [a,b,c,d] = coefficients[health.sex][levels.indexOf(health.activityLevel)];
  const kcal = a + b * age + c * Number(health.heightCm) + d * Number(health.weightKg);
  if (kcal <= 0) return null;
  // One balanced example within adult AMDRs. The DRI does not prescribe a single split.
  return {
    calories: Math.round(kcal),
    protein: Math.round(kcal * 0.20 / 4),
    carbs: Math.round(kcal * 0.50 / 4),
    fat: Math.round(kcal * 0.30 / 9),
  };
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
