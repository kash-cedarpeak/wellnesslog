import { macroFields, validMeasurement, validMacroSettings, sameMacroSettings } from "./macros.js";

export const profileFields = [
  ["birthYear", "Year of birth"],
  ["goals", "Health goals"],
  ["conditions", "Conditions and medical history"],
  ["medications", "Medications and doses"],
  ["allergies", "Allergies and reactions"],
  ["family", "Family history"],
  ["assessments", "Exams and findings"],
];

export const emptyHealth = () => ({ labs: [] });

export function resultDate(date) {
  if (typeof date !== "string" || !/^[1-9]\d{3}(-\d{2}(-\d{2})?)?$/.test(date))
    return false;
  const full = date + "2000-01-01".slice(date.length);
  const parsed = new Date(full + "T00:00:00Z");
  return !isNaN(parsed) && parsed.toISOString().slice(0, 10) === full;
}

// Unit is a part of the measurement. Never guess conversions or compare across units.
export const seriesKey = (row) =>
  JSON.stringify([row.name.toLowerCase(), row.unit]);
const identity = (row) => JSON.stringify([seriesKey(row), row.date]);
const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clean = (v, max) =>
  typeof v === "string" &&
  !v.includes("\0") &&
  v === v.trim() &&
  [...v].length <= max;

export function checkHealth(data) {
  if (!record(data) || !Array.isArray(data.labs) || data.labs.length > 5000)
    throw Error("Use a health profile with up to 5,000 lab results.");
  for (const [key, value] of Object.entries(data)) {
    if (key === "labs") continue;
    if (key === "macroSettings") {
      if (!validMacroSettings(value)) throw Error("Check the calorie reduction and macro percentages.");
      continue;
    }
    if (macroFields.some(([k]) => k === key)) {
      if (!validMeasurement(key, value)) throw Error("Check the measurements, sex and activity level in your profile.");
      continue;
    }
    if (!profileFields.some(([k]) => k === key) || !clean(value, 4000))
      throw Error("Use up to 4,000 characters per health profile field.");
    if (key === "birthYear" && !/^[1-9]\d{3}$/.test(value))
      throw Error("Enter a four-digit birth year or leave it blank.");
  }
  const seen = new Set();
  for (const row of data.labs) {
    if (
      !record(row) ||
      Object.keys(row).some(
        (k) => !["date", "name", "unit", "value", "note"].includes(k),
      ) ||
      !clean(row.name, 80) ||
      !row.name ||
      !clean(row.unit, 32) ||
      ("note" in row && !clean(row.note, 500))
    )
      throw Error("Check the test name, unit and notes.");
    if (!resultDate(row.date))
      throw Error("Enter a valid date as YYYY, YYYY-MM or YYYY-MM-DD.");
    if (
      typeof row.value !== "string" ||
      row.value.length > 32 ||
      !/^(?:[<>]=?|[≤≥])?-?\d+(?:\.\d+)?$/.test(row.value)
    )
      throw Error("Enter a numeric lab result, for example 6.2 or <5.");
    const id = identity(row);
    if (seen.has(id))
      throw Error(
        "This test and unit already have a result on that date. Edit the existing result.",
      );
    seen.add(id);
  }
  return data;
}

export function validHealth(data) {
  try {
    checkHealth(data);
    return true;
  } catch {
    return false;
  }
}

export function seriesFor(rows) {
  const byTest = new Map();
  for (const row of rows) {
    const key = seriesKey(row);
    if (!byTest.has(key))
      byTest.set(key, { key, name: row.name, unit: row.unit, results: [] });
    byTest.get(key).results.push(row);
  }
  for (const group of byTest.values())
    group.results.sort((a, b) => b.date.localeCompare(a.date));
  return [...byTest.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit),
  );
}

export function mergeHealth(current, file) {
  if (file?.format !== "WellnessLog.health.v1")
    throw Error("Choose a WellnessLog health profile JSON file.");
  const incoming = checkHealth(file.health);
  const next = { ...current, labs: [...current.labs] };
  for (const [key, label] of [...profileFields, ...macroFields]) {
    if (!incoming[key]) continue;
    if (current[key] && current[key] !== incoming[key])
      throw Error(
        label +
          " differs from your saved profile. Resolve the difference before importing.",
      );
    next[key] = incoming[key];
  }
  if (incoming.macroSettings) {
    if (current.macroSettings && !sameMacroSettings(current.macroSettings, incoming.macroSettings))
      throw Error("Macro plan differs from your saved profile. Resolve the difference before importing.");
    next.macroSettings = incoming.macroSettings;
  }
  const seen = new Map(current.labs.map((row) => [identity(row), row]));
  for (const row of incoming.labs) {
    const match = seen.get(identity(row));
    if (!match) next.labs.push(row);
    else if (
      match.value !== row.value ||
      (match.note || "") !== (row.note || "")
    )
      throw Error(
        row.name +
          " on " +
          row.date +
          " conflicts with a saved result. No changes made.",
      );
  }
  return checkHealth(next);
}
