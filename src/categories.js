export const cardio=['Tennis','Walking','Running','Cycling','Stair Climber']
export const mobility=['Pilates','Yoga','Stretch Session','Tai Chi','Step Mobility']
export const labels=['Strength','Mobility','Journal','Supplements','Cardio','Meditation','Recovery','Sleep']
export const recoveryCategory = labels.indexOf('Recovery')
export const sleepCategory = labels.indexOf('Sleep')
export const category=b=>b.type==='Sleep'?sleepCategory:b.kind==='Recovery'?recoveryCategory:b.type==='Journal'?2:b.type==='Supplement'?3:b.type==='Meditation'?5:cardio.includes(b.kind)||b.kind==='Cardio'?4:mobility.includes(b.kind)||['Mobility','Warm-up','Stretch Zone'].includes(b.kind)?1:0

// Card positions are presentation only. Saved categories retain their IDs.
export const homeOrder = [sleepCategory, 3, 0, 4, 1, recoveryCategory, 2, 5];
export const restCategories = ["Strength", "Cardio"];

export function toggleCategoryRest(profile, name, date) {
  if (!restCategories.includes(name)) return profile;
  const days = profile.restByCategory?.[name] ?? [];
  const next = days.includes(date) ? days.filter(d => d !== date) : [...days, date];
  return { ...profile, restByCategory: { ...profile.restByCategory, [name]: next } };
}

// Keep the existing full-day rule. A workout only supersedes its own
// category's rest marker, including on dates added by a repeat or copy.
export function clearWorkoutRest(profile, activities) {
  let result = profile;
  for (const activity of activities) {
    const { date } = activity;
    if (result.rest.includes(date)) {
      result = { ...result, rest: result.rest.filter(d => d !== date) };
    }
    const name = labels[category(activity)];
    if (result.restByCategory?.[name]?.includes(date)) {
      result = toggleCategoryRest(result, name, date);
    }
  }
  return result;
}
