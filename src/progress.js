import { shift } from "./data.js";
import { category, recoveryCategory } from "./six.js";

// Same categories and colors as the training cards on Home.
export const training = [0, 4, 1, recoveryCategory];

export function chartBuckets(days, week, range, metric, selected = null) {
  const daily = range === 1;
  return Array.from({ length: daily ? 7 : range }, (_, i) => {
    const start = daily ? week[i] : shift(week[0], -7 * (range - i - 1));
    const end = daily ? start : shift(start, 6);
    const totals = new Map();
    for (const day of days) {
      if (day.day < start || day.day > end) continue;
      for (const [kind, stats] of Object.entries(day.byKind)) {
        const id = category({ kind });
        totals.set(id, (totals.get(id) || 0) + stats[metric]);
      }
    }
    const parts = training
      .filter((id) => totals.has(id) && (selected === null || id === selected))
      .map((id) => ({ id, value: totals.get(id) }));
    const value = parts.reduce((sum, part) => sum + part.value, 0);
    return { start, parts, value };
  });
}
