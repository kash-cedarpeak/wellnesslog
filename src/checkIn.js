export const prompts = {
  morning: {
    question: "How rested do you feel?",
    options: ["Exhausted", "Okay", "Rested", "Energized"],
  },
  evening: {
    question: "How did today feel?",
    options: ["Relaxed", "Good", "Demanding", "Stressful"],
  },
  context: {
    question: "What contributed? (optional)",
    options: ["Work", "Personal", "Physical", "Travel", "Other"],
  },
};

export const weeklyGoals = ["Strength", "Cardio", "Mobility"];
export function validGoals(goals) {
  return (
    goals &&
    typeof goals === "object" &&
    !Array.isArray(goals) &&
    Object.entries(goals).every(([name, n]) =>
      name === "sleepHours"
        ? Number.isInteger(n * 4) && typeof n === "number" && n >= 1 && n <= 24
        : weeklyGoals.includes(name) &&
          Number.isInteger(n) &&
          n >= 1 &&
          n <= 28,
    )
  );
}

export function validCheckIn(b) {
  return (
    b &&
    typeof b.date === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(b.date) &&
    new Date(b.date + "T00:00Z").toJSON()?.slice(0, 10) === b.date &&
    b.date === b.id &&
    !!(b.morning || b.evening) &&
    (b.context === undefined || b.evening === "Stressful") &&
    Object.keys(b).every(
      (k) => ["date", "id"].includes(k) || prompts[k]?.options?.includes(b[k]),
    )
  );
}

export function answer(day, row, slot, value) {
  const body = { id: day, date: day, ...row?.body };
  if (value) body[slot] = value;
  else delete body[slot];
  if (body.evening !== "Stressful") delete body.context;
  const key = { id: day, kind: "checkin", version: row?.version ?? 0 };
  if (!body.morning && !body.evening) return { ...key, delete: true };
  if (body.date !== day || !validCheckIn(body))
    throw Error("Check your selection.");
  return { ...key, body };
}
