import { dateKey, starter, validDb } from "./data.js";
import { validSleep } from "./sleep.js";
import { validCheckIn, validGoals } from "./checkIn.js";
let account = "";
let mealScan = false;
export const canScanMeals = () => mealScan;
let oura = false;
export const canPreviewOura = () => oura;
let syncSleep = false;
export const canSyncOura = () => syncSleep;
let googleName = "";
export function displayName(profile, name = googleName) {
  const saved = profile?.name?.trim();
  return (!saved || (saved === "Athlete" && !profile.customName))
    ? name || saved || "Account"
    : saved;
}
export async function request(path, post, signal) {
  if (import.meta.env?.MODE === "demo") return (await import("./demo.js")).request(path, post);
  const r = await fetch("/api/" + (path === "me" ? "me?profile=1" : path), {
    cache: "no-store",
    ...(signal ? { signal } : {}),
    headers: { "Content-Type": "application/json", "X-Account": account },
    ...(post !== undefined
      ? { method: "POST", body: JSON.stringify(post) }
      : {}),
  });
  if (path === "me" && r.status === 401) return false;
  if (path === "nutrition/refine" && !r.ok) {
    throw Error({
      400: "Check the amount and shorten the correction.",
      401: "Sign in again to refine this estimate.",
      403: "Account changed. Reload this page.",
      410: "Text review has expired or used all three requests. You can still edit ingredients manually.",
      429: "Meal Photo is busy. Try again in a moment."
    }[r.status] || "Couldn’t suggest ingredients. Adjust the amounts or choose ingredients manually.");
  }
  if (path === "nutrition/scan" && !r.ok) {
    throw Error({
      400: "Try a different image or a shorter description.",
      401: "Sign in again to scan a meal.",
      403: "Account changed. Reload this page.",
      404: "Photo scanning is off. Use food search instead.",
      413: "Try a smaller image.",
      429: r.headers?.get("X-Meal-Scans-Remaining")==="0"
        ? "Daily limit of 10 meal photos reached. It resets at midnight UTC. You can still search or enter food manually."
        : "The meal scanner is busy. Try again in a moment.",
      503: "Meal scanning is temporarily unavailable. Use food search or enter food manually.",
    }[r.status] || "Couldn’t analyze the photo. Try again or enter the meal manually.");
  }
  if (!r.ok) {
    const error = Error(
      {
        413: "Journal quota reached. Export your data and contact the site owner.",
        409: "Changed in another tab. Download pending edits before reloading.",
        401: "Session expired. Sign in again.",
        403: "Account changed. Reload this tab.",
        400: "Check the values you entered.",
        429: "Too many requests. Wait a moment and retry.",
      }[r.status] || "Could not reach your journal. Please retry.",
    );
    error.status = r.status;
    throw error;
  }
  return r.json();
}
export const list = (kind, params = {}) =>
  request("list?" + new URLSearchParams({ kind, ...params }));
export const save = (rows) => request("save", rows);
export async function open() {
  const session = await request("me");
  account = session?.account ?? session;
  mealScan = session?.mealScan === true;
  oura = session?.oura === true;
  syncSleep = oura && session?.ouraSync === true;
  googleName = session?.name || "";
  if (!account) return null;
  let rows = await list("base");
  if (!rows.length) {
    const { sessions, templates, ...profile } = starter(dateKey());
    profile.rest = [];
    try {
      await save([
        { kind: "profile", id: "me", body: profile },
        ...templates.map((body) => ({ kind: "template", id: body.id, body })),
      ]);
    } catch (e) {
      if (!e.message.startsWith("Changed")) throw e;
    }
    rows = await list("base");
  }
  return rows;
}
export function download(name, data) {
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/octet-stream" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "WellnessLog-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function unpack(rows) {
  const body = (kind) => rows.filter((r) => r.kind === kind).map((r) => r.body);
  const checkIns = body("checkin");
  const foodLogs = body("food").filter(log => log.items.length);
  const history = body("regimen")[0]?.plans;
  return {
    ...body("profile")[0],
    ...(history?.length ? {regimenHistory:history} : {}),
    ...(foodLogs.length ? {foodLogs} : {}),
    ...(checkIns.length ? { checkIns } : {}),
    templates: body("template"),
    sessions: body("activity"),
    wellness: body("wellness"),
  };
}
export function planImport(db, old) {
  if (
    !validDb(db) ||
    (db.habitGoals !== undefined && !validGoals(db.habitGoals)) ||
    (db.checkIns !== undefined && (!Array.isArray(db.checkIns) ||
      !db.checkIns.every(validCheckIn) ||
      new Set(db.checkIns.map(b => b.id)).size !== db.checkIns.length)) ||
    !Array.isArray(db.wellness ?? []) ||
    db.wellness?.some(b => b?.type === "Sleep" && !validSleep(b)) ||
    new Set(db.templates.map((t) => t.id)).size !== db.templates.length
  )
    throw Error("Choose a WellnessLog JSON backup.");
  if (old.some((r) => r.kind === "profile" && r.body.health))
    throw Error("Export and clear your health profile before replacing this journal.");
  if (old.some((r) => r.kind === "profile" && r.body.plannedSupplements?.length))
    throw Error("Export your journal and clear your supplement selections before replacing this journal.");
  if (old.some((r) => r.kind === "profile" && r.body.photoMatches?.length))
    throw Error("Export your journal and clear remembered Meal Photo matches before replacing this journal.");
  if (old.some((r) => r.kind === "profile" && r.body.recipes?.length))
    throw Error("Export your journal and clear My Recipes before replacing this journal.");
  if (old.some((r) => r.kind === "profile" && r.body.nutrition))
    throw Error("Export your journal and clear your nutrient labels before replacing this journal.");
  if (old.some((r) => ["activity", "wellness", "checkin", "regimen"].includes(r.kind) || (r.kind === "food" && r.body.items.length)))
    throw Error(
      "Import requires an empty journal to protect existing entries.",
    );
  const { templates, sessions, wellness = [], checkIns = [], foodLogs = [], ...profile } = db;
  const items = [
    ["profile", "me", profile],
    ...templates.map((b) => ["template", b.id, b]),
    ...sessions.map((b) => ["activity", b.id, b]),
    ...wellness.map((b) => ["wellness", b.id, b]),
    ...checkIns.map((b) => ["checkin", b.id, b]),
    ...foodLogs.map((b) => ["food", b.id, b]),
  ];
  return [
    ...items.map(([kind, id, body]) => ({
      kind,
      id,
      body,
      version: old.find((r) => r.kind === kind && r.id === id)?.version || 0,
    })),
    ...old
      .filter(
        (r) => r.kind === "template" && !templates.some((t) => t.id === r.id),
      )
      .map((r) => ({ ...key(r), delete: true })),
  ];
}
export const key = ({ id, version, kind }) => ({ id, version, kind });
export function diff(a, b, p = [], result = []) {
  if (a === b) return result;
  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    (!Array.isArray(a) || a.length === b.length)
  ) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      diff(a[k], b[k], [...p, k], result);
  } else result.push({ p, v: b ?? null });
  return result;
}
