import { sleepDuration } from "./sleep.js";

export const readable = (r) => r?.status === "ok" || r?.status === "empty";
export const duration = (seconds) =>
  seconds == null ? "—" : sleepDuration(Math.round(seconds / 60)) || "0m";

// Use Oura's day label directly. Converting midnight UTC to local time can
// move the same sleep period onto a different card.
export function ouraSummary(report) {
  const results = report.checks.flatMap((c) => c.results ?? []);
  const sleep = results.find((r) => r.route === "sleep");
  const scores = results.find((r) => r.route === "daily_sleep");
  const longest = new Map();
  if (sleep?.status === "ok") {
    for (const { day, values } of sleep.days ?? []) {
      const seconds = values?.total_sleep_duration;
      if (day < report.start || day > report.end || !Number.isFinite(seconds)) continue;
      if (seconds > (longest.get(day)?.total_sleep_duration ?? 0)) longest.set(day, values);
    }
  }
  const nights = [...longest].sort(([a], [b]) => b.localeCompare(a)).map(([day, v]) => ({
    day, v, score: scores?.status === "ok" ? scores.days?.find((d) => d.day === day)?.values?.score : undefined,
  }));
  return {
    report, nights,
    connected: results.some(readable),
    sleepReadable: readable(sleep),
    passed: report.checks.filter((c) => c.results?.length && c.results.every(readable)).length,
  };
}
