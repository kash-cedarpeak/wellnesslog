import { libraryEntry } from "./guide.js";

// Old schedules and dated checkoffs keep their original titles in storage.
export const windowLabel = (title) => title === "Morning" ? "Upon Waking" : title;
export const entryTitle = (body) =>
  body.type === "Supplement" ? windowLabel(body.title) : body.title;

export function intakeState(item) {
  return item.done === true
    ? "Taken"
    : item.skipped === true
      ? "Skipped"
      : "Unlogged";
}

export function markIntake(item, state) {
  const next = { ...item, done: state === "Taken" };
  if (state === "Skipped") next.skipped = true;
  else delete next.skipped;
  return next;
}

export function changeIntake(body, index, state) {
  const items = body.items.map((item, i) =>
    i === index ? markIntake(item, state) : item,
  );
  return {
    ...body,
    items,
    status: items.every((i) => i.done) ? "done" : "planned",
  };
}

// Only dated, saved entries are evidence of intake. A window tombstone
// hides a deleted occurrence and does not identify what was in it.
export function intakeHistory(rows, through) {
  const result = [];
  for (const { kind, body: b, version } of rows) {
    if (
      kind !== "wellness" ||
      version === 0 ||
      b?.type !== "Supplement" ||
      b.skipped ||
      !b.date ||
      (through && b.date > through)
    )
      continue;
    const items =
      Array.isArray(b.items) && b.items.length
        ? b.items
        : [{ name: b.text, amount: b.dose, done: b.status === "done" }];
    for (const item of items) {
      if (typeof item?.name !== "string" || !item.name.trim()) continue;
      result.push({
        date: b.date,
        time: b.time || "",
        window: windowLabel(b.title) || "",
        name: item.name,
        amount: item.amount || "",
        state: intakeState(item),
      });
    }
  }
  return result.sort(
    (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time),
  );
}

export function displayItem(item) {
  return [item.name, item.amount].filter(Boolean).join(" · ");
}
function identity(name) {
  return (
    libraryEntry(name)?.name || name.trim().toLowerCase().replace(/\s+/g, " ")
  );
}
function details(plan) {
  return (plan.groups || []).flatMap((g) =>
    g.items.map((i) => ({
      name: i.name,
      amount: i.amount,
      window: windowLabel(g.title),
      time: g.time,
    })),
  );
}
const windowOf = (i) => [i.window, i.time].filter(Boolean).join(" ");
const describe = (i) =>
  [displayItem(i), windowOf(i)].filter(Boolean).join(" · ");
function period(p) {
  return (
    [p.repeat, p.start, p.end && "through " + p.end]
      .filter(Boolean)
      .join(" ") || "Empty schedule"
  );
}

// Match occurrences as a multiset. Remove exact matches before pairing
// edited items so a repeat at a different time cannot consume an unchanged one.
function changes(before, after) {
  let old = details(before);
  const pending = details(after);
  const result = [];
  if (period(before) !== period(after)) {
    result.push({
      text: period(before) + " → " + period(after),
      schedule: true,
    });
  }
  for (const pass of ["exact", "window", "product"]) {
    old = old.filter((a) => {
      const j = pending.findIndex(
        (b) =>
          identity(a.name) === identity(b.name) &&
          (pass === "product" || a.window === b.window) &&
          (pass !== "exact" ||
            (a.name === b.name && a.time === b.time && a.amount === b.amount)),
      );
      if (j === -1) return true;
      const [b] = pending.splice(j, 1);
      if (pass !== "exact")
        result.push({
          name: b.name,
          previous: a.name,
          text: describe(a) + " → " + describe(b),
        });
      return false;
    });
  }
  for (const a of old)
    result.push({ name: a.name, text: "Removed · " + describe(a) });
  for (const b of pending)
    result.push({ name: b.name, text: "Added · " + describe(b) });
  return result;
}

export function regimenChanges(history) {
  return history
    .map(({ saved, plan }, i) => {
      const prior = history[i - 1]?.plan;
      const members = [...details(plan), ...(prior ? details(prior) : [])].map(
        (item) => item.name,
      );
      const lines = prior
        ? changes(prior, plan)
        : [
            { text: period(plan), schedule: true },
            ...details(plan).map((item) => ({
              name: item.name,
              text: describe(item),
            })),
          ];
      return { saved, baseline: !prior, lines, members };
    })
    .filter((x) => x.lines.length)
    .reverse();
}

export function matchesHistory(name, query) {
  const entry = libraryEntry(name);
  return [name, entry?.name, entry?.displayName]
    .filter(Boolean)
    .some((s) => s.toLowerCase().includes(query.trim().toLowerCase()));
}

// The demo has no journal server. Mirror its compact snapshot format so
// changes, pause and restore can also be previewed on an invented profile.
export function demoPlans(history, daily, saved) {
  const groups = (daily?.groups || [])
    .filter((g) => g.items?.length)
    .map((g) => ({
      title: g.title,
      time: g.time,
      items: g.items.map((i) => ({ name: i.name, amount: i.amount || "" })),
    }));
  const plan = groups.length
    ? {
        start: daily.start,
        end: daily.repeat === "Daily" ? daily.end || "" : "",
        repeat: daily.repeat,
        groups,
      }
    : { start: "", end: "", repeat: "", groups: [] };
  if (
    !history.length
      ? !groups.length
      : !changes(history.at(-1).plan, plan).length
  )
    return history;
  return [...history, { saved, plan }];
}
