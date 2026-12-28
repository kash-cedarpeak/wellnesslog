// Pure, descriptive rules. No persistence, inference service or background job.
import { shift, weekStart } from "./data.js";
import { labels, category, homeOrder } from "./categories.js";
import { sleepDuration } from "./sleep.js";
import { withSchedule } from "./schedule.js";
import { weeklyGoals } from "./checkIn.js";

const minimum = 7;
const dayMinutes = 1440;
const median = (values) => {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const positive = (n) => Number.isFinite(n) && n > 0;
const mins = (n) => sleepDuration(Math.round(n)) || "0m";
export const historyStart = (day) => shift(weekStart(day), -77); // 12 Monday-based weeks

// Oura's daily total includes naps. Compare main nights only. Never combine
// sources, count nap-only days as a night, or compare a manual log to Oura.
function nightsByDate(rows, days) {
  const result = new Map();
  for (const { body: b } of rows) {
    if (
      b.type !== "Sleep" ||
      b.status !== "done" ||
      !positive(b.minutes) ||
      b.minutes > dayMinutes
    )
      continue;
    if (!result.has(b.date) || result.get(b.date).minutes < b.minutes)
      result.set(b.date, { source: "Manual", minutes: b.minutes });
  }
  for (const { day, periods } of days) {
    const v = periods
      .filter((p) => p.period === "long_sleep")
      .map((p) => p.values)
      .filter(
        (v) =>
          positive(v?.total_sleep_duration) && v.total_sleep_duration <= 86400,
      )
      .sort((a, b) => b.total_sleep_duration - a.total_sleep_duration)[0];
    if (!v) continue;
    const share = (s) =>
      Number.isFinite(s) && s >= 0 && s <= v.total_sleep_duration
        ? (100 * s) / v.total_sleep_duration
        : null;
    result.set(day, {
      source: "Oura",
      minutes: v.total_sleep_duration / 60,
      deep: share(v.deep_sleep_duration),
      rem: share(v.rem_sleep_duration),
      efficiency:
        positive(v.efficiency) && v.efficiency <= 100 ? v.efficiency : null,
    });
  }
  return result;
}

function prior(map, day) {
  const from = shift(day, -28);
  return [...map].filter(([d]) => d >= from && d < day).map(([, v]) => v);
}

function assessSleep(day, nights) {
  const current = nights.get(day);
  const insufficient = { label: "Insufficient data" };
  if (!current)
    return {
      ...insufficient,
      detail: "No main sleep recorded. Naps are excluded.",
    };
  const history = prior(nights, day).filter((n) => n.source === current.source);
  const base = current.source + " · " + mins(current.minutes);
  if (history.length < minimum)
    return {
      ...insufficient,
      detail: base + " · " + history.length + " of 7 prior nights needed.",
    };
  const typical = median(history.map((n) => n.minutes));
  const delta = current.minutes - typical;
  const factors = [];
  for (const [key, name] of [
    ["deep", "Deep"],
    ["rem", "REM"],
    ["efficiency", "Efficiency"],
  ]) {
    const values = history.map((n) => n[key]).filter(Number.isFinite);
    if (!Number.isFinite(current[key]) || values.length < minimum) continue;
    const usual = median(values);
    factors.push({
      name,
      now: Math.round(current[key]),
      usual: Math.round(usual),
      low: current[key] <= usual - 5,
    });
  }
  // Relative bands, not clinical cutoffs. A lone stage estimate never
  // lowers the band. A longer night alone cannot earn the highest band.
  const low = factors.filter((f) => f.low).length;
  const label =
    delta <= -60 || (delta <= -30 && low >= 2)
      ? "Poor"
      : delta <= -30 || low >= 2
        ? "Fair"
        : delta >= 0 && factors.length === 3 && low === 0
          ? "Excellent"
          : "Good";
  return {
    label,
    detail:
      base +
      " vs " +
      mins(typical) +
      " median · " +
      history.length +
      " prior nights",
    factors,
  };
}

function assessStress(day, today, metrics, link) {
  const missing = {
    label: "Insufficient data",
    detail: "No Oura daytime stress total for this day.",
  };
  if (link?.problem || link?.coverage?.stress === "incomplete")
    return {
      ...missing,
      detail: "Stress sync incomplete. Try again after the next sync.",
    };
  const values = new Map();
  for (const m of metrics) {
    if (m.collection !== "daily_stress") continue;
    const s = m.samples[0]?.values?.stress_high;
    if (Number.isFinite(s) && s >= 0 && s <= 86400) values.set(m.day, s / 60);
  }
  if (!values.has(day)) return missing;
  const history = prior(values, day);
  const now = values.get(day),
    open = day === today;
  const base = mins(now) + (open ? " so far" : "");
  if (history.length < minimum)
    return {
      ...missing,
      detail: base + " · " + history.length + " of 7 prior days needed.",
    };
  const typical = median(history);
  const band = Math.max(
    30,
    1.5 * median(history.map((n) => Math.abs(n - typical))),
  );
  // An unfinished day's smaller total is not evidence of low stress.
  const label =
    now - typical >= band
      ? "Above usual"
      : open
        ? "In progress"
        : typical - now >= band
          ? "Below usual"
          : "Within usual range";
  return {
    label,
    detail:
      base +
      " vs " +
      mins(typical) +
      " median · " +
      history.length +
      " prior days",
  };
}

// A same-day pulse observation never assigns or changes a stress label.
// Require an uninterrupted run of resting samples and timed activity context.
export function restPattern({ resting = [], events = [] }) {
  if (events.some((e) => !e.end && !["Supplement", "Journal"].includes(e.kind)))
    return null;
  const samples = [...new Map(resting.map((s) => [s.at, s])).values()].sort(
    (a, b) => a.at - b.at,
  );
  const history = [];
  let run = [];
  for (const s of samples) {
    if (
      events.some((e) => e.end && s.at >= e.start && s.at < e.end + 60 * 60000)
    ) {
      run = [];
      continue;
    }
    if (history.length >= 8) {
      const usual = median(history);
      const band = Math.max(
        10,
        3 * median(history.map((n) => Math.abs(n - usual))),
      );
      if (s.bpm < usual + band) run = [];
      else {
        if (run.length && s.at - run.at(-1).at > 10 * 60000) run = [];
        run.push(s);
        if (run.length >= 3 && s.at - run[0].at >= 10 * 60000)
          return {
            start: run[0].at,
            end: s.at,
            usual: Math.round(usual),
            bpm: Math.round(median(run.map((x) => x.bpm))),
          };
      }
    }
    history.push(s.bpm);
  }
  return null;
}

// true = goal met, false = missed, null = no opportunity. Keep the open
// day/week pending until it closes. Rest never earns a completion.
function streak(name, unit, checks, pending, note) {
  let count = 0,
    broken = false;
  for (const [index, check] of checks.entries()) {
    if (check === null || (index === 0 && pending && !check)) continue;
    if (!check) {
      broken = true;
      break;
    }
    count++;
  }
  return {
    name,
    count,
    unit,
    note,
    capped: count > 0 && !broken && checks.at(-1) === true,
  };
}

export function insights({ day, today, rows, profile, link, report }) {
  const from = historyStart(day);
  const groups = new Map();
  const visible = withSchedule(rows, profile.daily, from, day);
  for (const { body: b } of visible) {
    if (b.date < from || b.date > day) continue;
    const key = b.date + labels[category(b)];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(b);
  }
  const linked = !!(link?.connected || link?.retained) && !link.erasing;
  const nights = nightsByDate(visible, linked ? link.days || [] : []);
  const goals = profile.habitGoals || {};
  const days = [];
  for (let d = day; d >= from; d = shift(d, -1)) days.push(d);
  const weeks = [];
  for (const d of days) {
    if (!weeks.length || weekStart(d) !== weekStart(weeks.at(-1)[0]))
      weeks.push([]);
    weeks.at(-1).push(d);
  }
  const items = (d, name) => groups.get(d + name) || [];
  const done = (b) => b.status === "done" || (!!b.type && !b.status);
  const streaks = weeklyGoals.map((name) => {
    const goal = goals[name];
    const totals = weeks.map((week) => {
      const entries = week.flatMap((d) => items(d, name));
      const completed = entries.filter(done).length;
      const rest = week.some(
        (d) =>
          profile.rest?.includes(d) ||
          profile.restByCategory?.[name]?.includes(d),
      );
      const met = goal
        ? completed >= goal
        : entries.length > 0 && completed === entries.length;
      const paused = rest && !met && entries.every(done);
      return {
        completed,
        target: goal || entries.length,
        check: paused ? null : met,
      };
    });
    const { completed, target } = totals[0];
    return streak(
      name,
      "week",
      totals.map((t) => t.check),
      day === today || days[0] !== shift(weekStart(day), 6),
      target
        ? completed + " / " + target + (goal ? " goal" : " logged")
        : "No sessions",
    );
  });
  const goal = goals.sleepHours;
  streaks.unshift(
    streak(
      "Sleep",
      "night",
      days.map(
        (d) => nights.has(d) && (!goal || nights.get(d).minutes >= goal * 60),
      ),
      day === today,
      goal ? mins(goal * 60) + " goal" : "Sleep logged",
    ),
  );
  for (const name of ["Supplements", "Recovery", "Journal", "Meditation"]) {
    const journal = name === "Journal";
    const checks = days.map((d) => {
      const entries = items(d, name);
      if (journal) return entries.some(done);
      if (!entries.length) return null;
      return entries.every(
        (b) =>
          done(b) &&
          (name !== "Supplements" ||
            !b.items?.length ||
            b.items.every((i) => i.done === true)),
      );
    });
    streaks.push(
      streak(
        name,
        "day",
        checks,
        day === today,
        journal
          ? "Entry logged"
          : name === "Supplements"
            ? "All doses logged"
            : "Scheduled days",
      ),
    );
  }
  const sleep =
    linked &&
    (link.problem || link.coverage?.daily === "incomplete") &&
    nights.get(day)?.source === "Oura"
      ? {
          label: "Insufficient data",
          detail: "Sleep sync incomplete. Check again after the next sync.",
        }
      : assessSleep(day, nights);
  return {
    sleep,
    stress: assessStress(day, today, linked ? link.metrics || [] : [], link),
    pulse:
      linked && !link.problem && link.coverage?.heartrate !== "incomplete"
        ? restPattern(report)
        : null,
    streaks: homeOrder.map((i) => streaks.find((s) => s.name === labels[i])),
  };
}
