// These are self-reported impressions. A person can sleep deeply and still wake up.
export const sleepGroups = [
  { name: "Quality", choices: ["Restful", "Average", "Restless"] },
  { name: "Depth", choices: ["Light", "Moderate", "Deep"] },
  { name: "Continuity", choices: ["Uninterrupted", "Interrupted"] },
];

export function validSleep(body) {
  if (
    (body.source !== undefined && body.source !== "manual") ||
    !Number.isInteger(body.minutes) ||
    body.minutes < 1 ||
    body.minutes > 1440 ||
    body.status !== "done" ||
    !Array.isArray(body.states) ||
    !body.states.length ||
    body.states.length > sleepGroups.length
  )
    return false;
  const groups = body.states.map((state) =>
    sleepGroups.findIndex((group) => group.choices.includes(state)),
  );
  return !groups.includes(-1) && new Set(groups).size === groups.length;
}

export function sleepDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && hours + "h", rest && rest + "m"].filter(Boolean).join(" ");
}
