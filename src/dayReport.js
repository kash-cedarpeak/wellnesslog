import { dateKey, shift } from "./data.js";
import { recoveryLabel } from "./recovery.js";
import { sleepDay } from "./oura.js";
import { sleepDuration } from "./sleep.js";
import { category, labels } from "./categories.js";
import { entryTitle } from "./regimen.js";

const minute = 60_000;
const hour = 60 * minute;
const midnight = (day) => new Date(day + "T00:00:00").getTime();
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
export const clock = (ms) => new Date(ms).toTimeString().slice(0, 5);

// The API stores heart rate by UTC day. Scores, steps and sleep use Oura's
// assigned date. Include both without downloading the entire history.
export function reportRange(day) {
  const first = utcDay(midnight(day));
  const last = utcDay(midnight(shift(day, 1)) - 1);
  return { from: first < day ? first : day, to: last > day ? last : day };
}

const mean = (samples) =>
  samples.length ? Math.round(samples.reduce((sum, s) => sum + s.bpm, 0) / samples.length) : null;

function logged(body, day) {
  const { kind, type, time, minutes } = body;
  const name =
    kind === "Recovery"
      ? recoveryLabel(body)
      : type === "Journal"
        ? "Journal"
        : entryTitle(body) || type || kind;
  const start = time ? Date.parse(day + "T" + time) : NaN;
  // A non-existent wall time at a DST transition must not silently move.
  const timed = Number.isFinite(start) && clock(start) === time;
  const duration = !["Journal", "Supplement", "Sleep"].includes(type) && minutes > 0 ? minutes : null;
  const end = timed && duration ? start + duration * minute : null;
  return {
    name,
    kind: kind || type,
    start: timed ? start : null,
    end,
    duration,
    source: "WellnessLog",
  };
}

function ringEvent(collection, { labels = {}, values = {} }) {
  const session = collection === "session";
  const code = session ? labels.type : labels.activity;
  const name = (code || collection).replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase());
  const start = Date.parse(labels.start_datetime);
  const end = Date.parse(labels.end_datetime);
  const timed = Number.isFinite(start) && end > start;
  return {
    name,
    source: "Oura",
    start: timed ? start : null,
    end: timed ? end : null,
    duration: timed ? Math.round((end - start) / minute) : null,
    calories: values.calories,
    distance: values.distance,
  };
}

// Annotate one clearly overlapping activity. Never alter journal entries or
// add detected workouts to completion counts, steps or calorie totals.
function matches(entry, event) {
  if (!entry.end || !event.end || entry.source !== "WellnessLog") return false;
  const kinds = { Strength: "strength training", "Stretch Session": "stretching" };
  const kind = entry.kind?.toLowerCase();
  const name = event.name.toLowerCase();
  if (name !== kind && name !== kinds[entry.kind]) return false;
  const overlap = Math.min(entry.end, event.end) - Math.max(entry.start, event.start);
  return overlap >= 0.5 * Math.max(entry.end - entry.start, event.end - event.start);
}

export function reportFor(day, entries, finished, link) {
  const start = midnight(day),
    end = midnight(shift(day, 1));
  const linked = !!((link?.connected || link?.retained) && !link.erasing);
  const metrics = linked ? (link.metrics ?? []) : [];
  const samples = [];
  const daily = {};
  const detected = [];
  let tags = 0;
  for (const group of metrics) {
    const route = group.collection;
    for (const row of group.samples) {
      if (route === "heartrate") {
        const at = Date.parse(row.labels?.timestamp),
          bpm = row.values?.bpm;
        if (at >= start && at < end && Number.isFinite(bpm) && bpm > 0) samples.push({ at, bpm, source: row.labels?.source });
      } else if (group.day === day) {
        if (route === "workout" || route === "session") detected.push(ringEvent(route, row));
        else if (route === "tag" || route === "enhanced_tag") tags++;
        else daily[route] = row.values ?? {};
      }
    }
  }
  const sleep = linked && link.days?.find((n) => n.day === day);
  const done = entries.filter(finished);
  const manual = done.filter((r) => r.body.type === "Sleep").map((r) => r.body);
  const activities = done.filter((r) => r.body.type !== "Sleep").map((r) => logged(r.body, day));
  const events = [...activities];
  const matchesByEntry = new Map();
  for (const event of detected) {
    const candidates = activities.filter((entry) => matches(entry, event));
    if (candidates.length !== 1) {
      events.push(event);
      continue;
    }
    const entry = candidates[0];
    if (!matchesByEntry.has(entry)) matchesByEntry.set(entry, []);
    matchesByEntry.get(entry).push(event);
  }
  for (const [entry, matches] of matchesByEntry) {
    if (matches.length === 1) {
      const [event] = matches;
      Object.assign(entry, {
        source: "WellnessLog + Oura",
        calories: event.calories,
        distance: event.distance,
      });
    } else {
      events.push(...matches);
    }
  }
  events.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
  for (const event of events) {
    if (!event.end) continue;
    const readings = samples.filter((s) => s.at >= event.start && s.at < event.end);
    event.avg = mean(readings);
    event.count = readings.length;
  }
  // Elapsed hours, including both occurrences of a repeated local hour.
  const hours = [];
  for (let at = start; at < end; at += hour) {
    const until = Math.min(end, at + hour);
    const readings = samples.filter((s) => s.at >= at && s.at < until);
    hours.push({
      at,
      until,
      avg: mean(readings),
      count: readings.length,
      events: events.filter((e) => e.end > at && e.start < until),
    });
  }
  return {
    day,
    start,
    end,
    linked,
    resting: samples.filter(s => s.source === "rest"),
    hours,
    events,
    manual,
    tags,
    daily,
    night: sleep ? sleepDay(sleep) : null,
    total: entries.length,
    done: done.length,
    planned: entries.filter((r) => !finished(r)).map((r) => logged(r.body, day)),
    steps: daily.daily_activity?.steps,
    readiness: daily.daily_readiness?.score,
    avg: mean(samples),
    count: samples.length,
    synced: linked && link.synced,
    retained: linked && link.retained,
    partial: linked && (!!link.problem || Object.values(link.coverage ?? {}).includes("incomplete")),
  };
}

export function eventTime(event, day) {
  if (event.start == null) return "No start time";
  const time = (t) => (dateKey(new Date(t)) === day ? "" : dateKey(new Date(t)) + " ") + clock(t);
  return time(event.start) + (event.end ? "–" + time(event.end) : "");
}

// Compose from the selected day only. Keep the baseline and habits query
// behind View report. Never surface journal text, custom titles or products.
const joinNames = new Intl.ListFormat("en", { type: "conjunction" });
export function reportBrief(report, entries, finished, checkIn, today) {
  const lines = [];
  const ring = !report.partial && report.night;
  const minutes = ring
    ? Math.round(ring.v.total_sleep_duration / 60)
    : report.manual.reduce((sum, b) => sum + b.minutes, 0);
  if (minutes > 0) {
    const naps = ring?.naps ? (ring.naps === 1 ? " including a nap" : " including naps") : "";
    lines.push((ring ? "Oura recorded " : "You logged ") + sleepDuration(minutes) + " of sleep" + naps + ".");
  }
  if (checkIn?.morning || checkIn?.evening) {
    const feelings = [
      checkIn.morning && "felt " + checkIn.morning.toLowerCase() + " on waking",
      checkIn.evening && "described the day as " + checkIn.evening.toLowerCase(),
    ].filter(Boolean);
    lines.push("You " + feelings.join(" and ") + ".");
  }
  const groups = new Map();
  for (const row of entries) {
    if (row.body.type === "Sleep" || row.body.skipped) continue;
    const name = labels[category(row.body)];
    const group = groups.get(name) || { done: 0, total: 0, minutes: 0 };
    group.total++;
    if (finished(row)) group.done++;
    else if (row.kind === "activity" && Number.isFinite(row.body.minutes) && row.body.minutes > 0)
      group.minutes += row.body.minutes;
    groups.set(name, group);
  }
  const names = { Strength: "strength training", Journal: "journaling", Supplements: "supplement tracking" };
  const complete = [], pending = [];
  for (const [name, group] of groups) {
    const label = names[name] || name.toLowerCase();
    if (group.done === group.total) complete.push(label);
    else pending.push({ label, minutes: group.minutes });
  }
  if (complete.length) {
    const what = complete.length > 3 ? complete.length + " parts of your plan" : joinNames.format(complete);
    lines.push("You finished " + what + ".");
  }
  const movement = pending.filter(item => item.minutes > 0);
  if (movement.length) {
    const focus = movement.slice(0, 2).map(item => sleepDuration(item.minutes) + " of " + item.label);
    lines.push((report.day === today ? "Your remaining plan includes " : "You left open ") + joinNames.format(focus) + ".");
  } else if (pending.length) {
    const subjects = joinNames.format(pending.map(item => item.label));
    const verb = report.day === today
      ? (pending.length === 1 ? " is" : " are") + " still on your plan."
      : (pending.length === 1 ? " was" : " were") + " left open.";
    lines.push(subjects[0].toUpperCase() + subjects.slice(1) + verb);
  } else if (complete.length) {
    lines.push("Everything on your plan is complete.");
  }
  return lines.join(" ");
}
