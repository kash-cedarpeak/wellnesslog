// Keep stored device names stable for existing entries, templates and backups.
export const recoveryMinutes = {
  "Normatec Legs": 20,
  "Normatec Hips": 20,
  "Venom Back": 20,
  "Cervical Neck Stretcher": 10,
  Sauna: 15,
  "Steam Room": 10,
  "Thai Massage": 60,
}
export const recoveryOptions = Object.keys(recoveryMinutes)
export const recoveryName = name => name === "Cervical Neck Stretcher" ? "Cervical Neck Stretch" : name
export const maxSessions = 24

// Old entries store a single device and duration directly on the activity.
export function sessionsFor(item) {
  return item.recovery ? structuredClone(item.recovery) : [{ option: item.option || recoveryOptions[0], minutes: item.minutes }]
}

export function nextSession(rows) {
  const option = recoveryOptions.find(name => !rows.some(r => r.option === name)) || recoveryOptions[0]
  return { option, minutes: recoveryMinutes[option] }
}

export const duration = rows => rows.reduce((sum, r) => sum + (r.minutes || 0), 0)

export function validPlan(item) {
  if (item.time != null && item.time !== "" &&
      (typeof item.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) return false
  const rows = item.recovery
  return rows === undefined || (item.kind === "Recovery" && Array.isArray(rows) &&
    rows.length > 0 && rows.length <= maxSessions &&
    rows.every(r => recoveryOptions.includes(r?.option) && Number.isInteger(r.minutes) && r.minutes > 0) &&
    duration(rows) === item.minutes && item.minutes <= 1440)
}

// A historical sequence is one activity. Only new plans get separate start dates.
export function startAt(start, offset) {
  if (!start) return {time: "", tomorrow: false}
  const [hour, minute] = start.split(":").map(Number)
  const total = hour * 60 + minute + offset
  const two = n => String(n).padStart(2, "0")
  return {time: two(Math.floor(total / 60) % 24) + ":" + two(total % 60), tomorrow: total >= 1440}
}

export function clockAt(start, offset) {
  const {time, tomorrow} = startAt(start, offset)
  return time + (tomorrow ? " +1d" : "")
}

export const recoveryLabel = item => item.recovery?.length > 1
  ? item.recovery.length + " sessions" : recoveryName(item.recovery?.[0]?.option || item.option || item.title)

export function recoverySummary(item) {
  return sessionsFor(item).map(r => recoveryName(r.option) + " (" + r.minutes + " min)").join(", ")
}
