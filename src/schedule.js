import { shift } from "./data.js";
import { windowLabel } from "./regimen.js";

// Amounts are free text. Show a pill total only for explicit counts throughout
// the list. A strength, a serving or an empty field never implies one pill.
export function supplementQuantity(items) {
  if (!items?.length) return "";
  const fallback = items.length === 1 ? "1 item" : items.length + " items";
  let total = 0;
  for (const item of items) {
    const match = /^([1-9]\d*)\s+(?:pills?|capsules?|tablets?|softgels?)(?:\s+·\s+[\d,.]+\s*(?:mg|g|mcg|µg|IU|FU))?$/i.exec(String(item.amount ?? "").trim());
    if (!match) return fallback;
    total += Number(match[1]);
    if (!Number.isSafeInteger(total)) return fallback;
  }
  return total === 1 ? "1 pill" : total + " pills";
}

export function defaultSchedule(start) {
  const windows = ["Upon Waking", "Breakfast", "Lunch", "Dinner", "Evening"];
  return {
    start, end: "", repeat: "Paused",
    groups: windows.map((title, i) => ({
      type: "Supplement", status: "planned", title,
      time: ["07:00","09:00","12:00","18:00","21:00"][i],
      items: [], notes: "", text: "",
    })),
  };
}

// Expand only the requested dates. Saved versions (including skips) win.
export function withSchedule(rows, plan, from, to) {
  const visible = rows.filter(r => !r.body.skipped);
  if (!from || !to || !["Daily", "Once"].includes(plan?.repeat)) return visible;
  const ids = new Set(rows.map(r => r.id));
  const slots = new Set(rows.filter(r => r.body.type === "Supplement")
    .map(r => r.body.date + "/" + windowLabel(r.body.title)));
  for (let date = from; date <= to; date = shift(date, 1)) {
    if (date < plan.start || (plan.repeat === "Once" ? date !== plan.start : plan.end && date > plan.end)) continue;
    plan.groups.forEach((group, i) => {
      const id = "daily-" + date + "-" + i;
      if (!group.items.length || ids.has(id) || slots.has(date + "/" + windowLabel(group.title))) return;
      const body = {...structuredClone(group), id, date, status:"planned"};
      // Recurring windows describe the plan, never a previous day's choice.
      for (const item of body.items) {
        if (item.done) item.done = false;
        delete item.skipped;
      }
      visible.push({id, kind:"wellness", version:0, body});
    });
  }
  return visible;
}

// Slot positions are part of saved daily entry IDs. Keep existing groups in
// place when opening older profiles that only have some of the five windows.
export function scheduleWithWindows(plan, day) {
  const defaults = defaultSchedule(day);
  if (!Array.isArray(plan?.groups)) return defaults;
  const groups = plan.groups.slice();
  for (let i = 0; i < Math.max(groups.length, defaults.groups.length); i++) {
    const g = groups[i];
    if (!g || !Array.isArray(g.items) || !g.items.every(item => typeof item?.name === "string")) {
      if (!defaults.groups[i]) return defaults;
      groups[i] = defaults.groups[i];
    }
  }
  return {...defaults, ...plan, groups};
}
