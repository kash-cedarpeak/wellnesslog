export const devices = ["Normatec Legs", "Normatec Hips", "Venom Back", "Cervical Neck Stretcher"]
export const deviceLabel = name => name === "Cervical Neck Stretcher" ? "Cervical Neck Stretch" : name
export const maxSessions = 24

// Old entries store a single device and duration directly on the activity.
export function sessionsFor(item) {
  return item.recovery ?? [{ option: item.option || devices[0], minutes: item.minutes }]
}

export function nextSession(rows) {
  const option = devices.find(name => !rows.some(r => r.option === name)) || devices[0]
  return { option, minutes: option === "Cervical Neck Stretcher" ? 10 : 20 }
}

export const duration = rows => rows.reduce((sum, r) => sum + (r.minutes || 0), 0)

export function validPlan(item) {
  if (item.time != null && item.time !== "" &&
      (typeof item.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) return false
  const rows = item.recovery
  return rows === undefined || (item.kind === "Recovery" && Array.isArray(rows) &&
    rows.length > 0 && rows.length <= maxSessions &&
    rows.every(r => devices.includes(r?.option) && Number.isInteger(r.minutes) && r.minutes > 0) &&
    duration(rows) === item.minutes && item.minutes <= 1440)
}

// Use the date's local wall clock. Crossing midnight doesn't move the activity to another day.
export function clockAt(start, offset) {
  if (!start) return ""
  const [hour, minute] = start.split(":").map(Number)
  const total = hour * 60 + minute + offset
  const two = n => String(n).padStart(2, "0")
  return two(Math.floor(total / 60) % 24) + ":" + two(total % 60) + (total >= 1440 ? " +1d" : "")
}

export const recoveryLabel = item => item.recovery?.length > 1
  ? item.recovery.length + " sessions" : deviceLabel(item.option)

export function recoverySummary(item) {
  return sessionsFor(item).map(r => deviceLabel(r.option) + " (" + r.minutes + " min)").join(", ")
}
