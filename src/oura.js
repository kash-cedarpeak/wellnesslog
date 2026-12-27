import { sleepDuration } from "./sleep.js";

export const readable = (r) => r?.status === "ok" || r?.status === "empty";
export const duration = (seconds) =>
  seconds == null ? "—" : sleepDuration(Math.round(seconds / 60)) || "0m";

// Add seconds before rounding. Oura assigns the day, including for late naps.
export function sleepDay({ day, periods, score }) {
  const rows = periods.filter((p) =>
    ["sleep", "late_nap", "long_sleep"].includes(p.period) &&
    Number.isFinite(p.values?.total_sleep_duration) && p.values.total_sleep_duration > 0,
  );
  if (!rows.length) return null;
  const v = {};
  for (const key of ["total_sleep_duration", "light_sleep_duration", "deep_sleep_duration", "rem_sleep_duration", "awake_time"]) {
    if (rows.every((p) => Number.isFinite(p.values[key]))) {
      v[key] = rows.reduce((total, p) => total + p.values[key], 0);
    }
  }
  if (rows.length === 1) v.efficiency = rows[0].values.efficiency;
  const naps = rows.filter((p) => p.period !== "long_sleep").length;
  return { day, periods: rows, score, naps, v };
}

export function ouraSummary(report) {
  const results = report.checks.flatMap((c) => c.results ?? []);
  const sleep = results.find((r) => r.route === "sleep");
  const scores = results.find((r) => r.route === "daily_sleep");
  const days = new Map();
  if (sleep?.status === "ok") {
    for (const row of sleep.days ?? []) {
      if (row.day < report.start || row.day > report.end) continue;
      if (!days.has(row.day)) days.set(row.day, []);
      days.get(row.day).push(row);
    }
  }
  const nights = [...days].sort(([a], [b]) => b.localeCompare(a)).map(([day, periods]) =>
    sleepDay({
      day, periods,
      score: scores?.status === "ok" ? scores.days?.find((d) => d.day === day)?.values?.score : undefined,
    }),
  ).filter(Boolean);
  return {
    report, nights,
    connected: results.some(readable),
    sleepReadable: readable(sleep),
    passed: report.checks.filter((c) => c.results?.length && c.results.every(readable)).length,
  };
}

// A return can finish a durable link or a one-time access test. Only the
// latter has a report to open. Never start another OAuth flow on return.
export async function finishOura(request, cancelled, reload) {
  if (cancelled) return { message: "Oura authorization was cancelled or expired." };
  try {
    const result = await request("oura/preview", {});
    if (result.linked || result.problem === "linked") {
      await reload();
      return { linked: true };
    }
    if (result.problem) {
      return { message: ({
        permission: "Allow Daily access in Oura to connect and sync sleep.",
        expired: "The Oura connection request expired. Try again.",
        erasing: "Deletion is still in progress. Check Oura Integration.",
        storage: "Could not save the Oura connection. Please try again.",
      })[result.problem] || "Oura could not confirm the connection. Please try again." };
    }
    return { view: ouraSummary(result) };
  } catch {
    return { message: "Could not confirm Oura access. Check Oura Integration before trying again." };
  }
}

export async function beginOura(request, flush, sync) {
  try {
    if (!(await flush())) return "Save your pending edits before connecting.";
    const { url, problem } = await request(sync ? "oura/connect" : "oura/start", {});
    if (problem === "busy") return "Sync is busy. Try again shortly.";
    if (!url?.startsWith("https://developer.ouraring.com/authorize?")) throw Error();
    location.assign(url);
    return "";
  } catch {
    return "Could not start Oura authorization. Reload and try again.";
  }
}


export const ouraScopes = {
  daily: "Daily", heartrate: "Heart rate", workout: "Workouts", tag: "Tags",
  session: "Sessions", spo2: "Blood oxygen", stress: "Stress", heart_health: "Heart health",
};
