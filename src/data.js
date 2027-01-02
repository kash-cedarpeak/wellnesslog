import {validPhotoMatches} from "./photoPreferences.js"
import { validHealth } from "./health.js"
import { validFoodLog, validNutrition, validSavedFoods, validRecipes } from "./nutrition.js"
import { intakeHistory } from "./regimen.js";
import { homeMobilityExercises, mobilityDrills, guideMinutes, homeGuides, homeRoutines } from "./homeMobility.js"
import {validPlan as validSchedule, recoverySummary} from "./recovery.js"
import { category, labels, restCategories, clearWorkoutRest, toggleCategoryRest } from "./categories.js"
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
export const dateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export const parseDate = (k) => new Date(k + "T12:00:00");
export function shift(key, n) {
  const d = parseDate(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export const weekStart = (k) => shift(k, -(parseDate(k).getDay() + 6) % 7);
export const dates = (k) =>
  Array.from({ length: 7 }, (_, i) => shift(weekStart(k), i));
export const fmt = (k, opts = { month: "short", day: "numeric" }) =>
  parseDate(k).toLocaleDateString("en-US", opts);
export function span(k) {
  const [a, , , , , , b] = dates(k);
  return (
    fmt(a) +
    (a.slice(0, 4) !== b.slice(0, 4) ? ", " + a.slice(0, 4) : "") +
    " – " +
    (a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(-2)) : fmt(b)) +
    ", " +
    b.slice(0, 4)
  );
}
export const classes = { "Stretch Zone": 30, Pilates: 50, Yoga: 60, "Tai Chi": 30, "Step Mobility": guideMinutes(homeGuides["Step Mobility"]) };
export const categories = [
  "Strength",
  "Tennis",
  "Cardio",
  "Mobility",
  "Warm-up",
  "Recovery",
  ...Object.keys(classes),"Stretch Session","Walking","Running","Cycling","Stair Climber",
  "Other",
];
const homeMoves = [
  [
    "Dumbbell Squeeze Press (Crush Press)",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Press the two dumbbells together over your chest with palms facing in. Maintain gentle inward pressure as you press up and lower to the floor. Use weights that sit securely together.",
  ],
  [
    "Single-Arm Dumbbell Floor Press",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Plant both feet and rest your free hand on the floor. Press one dumbbell above your chest without rolling your torso. Lower until the upper arm touches down. Repeat on the other side.",
  ],
  [
    "Alternating Dumbbell Floor Press",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Start with both weights above your chest. Lower one arm until the upper arm touches the floor, press back up, then switch sides. Keep the other wrist stacked above the shoulder.",
  ],
  [
    "Neutral-Grip Dumbbell Floor Press",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Keep palms facing each other and elbows close to your sides. Press straight up and lower until your upper arms gently touch the floor.",
  ],
  [
    "Reverse-Grip Dumbbell Floor Press",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Start light. Turn your palms toward your head only as far as comfortable. Keep wrists straight and elbows tucked. Switch to a neutral grip if your wrists feel strained.",
  ],
  [
    "Glute Bridge Dumbbell Press",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Plant your feet and lift your hips into a steady bridge. Press both weights above your chest without arching your lower back. Lower your hips before setting the weights down.",
  ],
  [
    "Single-Arm Dumbbell Floor Fly",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Use a light weight. Keep a soft bend at the elbow as you open your arm out to the side. Stop at the floor or sooner and reverse the arc without twisting. Repeat on the other side.",
  ],
  [
    "Dumbbell Floor Pullover",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Hold one dumbbell securely with both hands above your chest. Keep your ribs down and elbows slightly bent. Lower toward the floor behind your head only through a comfortable range, then return.",
  ],
  [
    "Standing Low-to-High Dumbbell Fly",
    "Chest",
    "Dumbbell",
    null,
    "reps",
    "Use light weights with palms up. Sweep up and inward to chest height with a slight elbow bend. Lower slowly without swinging. This variation also relies heavily on the front shoulders.",
  ],

  [
    "Clubbell Bent-Over Row",
    "Back",
    "Adjustable Clubbell",
    null,
    "reps",
    "Hold the club horizontally in both hands. Hinge at your hips and pull toward your lower ribs without twisting. Reverse the heavy end between sets.",
  ],
  [
    "Clubbell Single-Arm Row",
    "Back",
    "Adjustable Clubbell",
    null,
    "reps",
    "Brace your free hand on your thigh and keep your back neutral. Draw the working elbow toward your hip, lower slowly and switch sides.",
  ],
  [
    "Clubbell High Pull",
    "Back",
    "Adjustable Clubbell",
    null,
    "reps",
    "Use a light club with both hands. Keep the load close and lead with your elbows. Stop below shoulder height and avoid any pinching.",
  ],
  [
    "Clubbell Reverse Fly",
    "Back",
    "Adjustable Clubbell",
    null,
    "reps",
    "Rear view. Hinge forward, brace and lift one arm out to the side with a soft elbow. Use a very light load and grip near the weighted end. Switch sides.",
  ],
  [
    "Clubbell Romanian Deadlift",
    "Legs",
    "Adjustable Clubbell",
    null,
    "reps",
    "Keep the club close in both hands. Push your hips back with soft knees and a neutral spine. Stop when you feel a hamstring stretch and stand tall.",
  ],
  [
    "Clubbell Two-Hand Floor Press",
    "Chest",
    "Adjustable Clubbell",
    null,
    "reps",
    "Lie on your back with knees bent. Grip the club horizontally with both hands, balancing the load over your chest. Press straight up and lower until the upper arms touch the floor. Swap the heavy end between sets.",
  ],
  [
    "Clubbell Bridge Floor Press",
    "Chest",
    "Adjustable Clubbell",
    null,
    "reps",
    "Hold a steady glute bridge with both feet planted. Keep the club level in both hands over the chest. Press up without arching the lower back. Lower your hips before changing grips.",
  ],

  [
    "Clubbell Inside Circle",
    "Shoulders",
    "Adjustable Clubbell",
    null,
    "reps",
    "Begin with the club upright. Guide the tip inward toward the midline, down and around. Switch hands and mirror the path.",
  ],
  [
    "Clubbell Outside Circle",
    "Shoulders",
    "Adjustable Clubbell",
    null,
    "reps",
    "Start upright and guide the tip away from the midline. Keep the circle small and smooth. Repeat with the other hand.",
  ],
  [
    "Clubbell Shield Cast",
    "Shoulders",
    "Adjustable Clubbell",
    null,
    "reps",
    "Advanced. From an upright guard, guide the club across and behind the shoulders, then return to guard. Practice the path unloaded first.",
  ],
  [
    "Clubbell Gamma Cast",
    "Shoulders",
    "Adjustable Clubbell",
    null,
    "reps",
    "Advanced. Use both hands and keep your ribs down. Guide the club around the back of your shoulders and return to the center. Practice both directions.",
  ],
  [
    "Clubbell Front Swing",
    "Legs",
    "Adjustable Clubbell",
    null,
    "reps",
    "Hinge at the hips with soft knees. Drive through the hips to swing the club forward. Hinge again as it returns.",
  ],
  [
    "Clubbell Mill",
    "Shoulders",
    "Adjustable Clubbell",
    null,
    "reps",
    "Advanced. Connect a controlled front circle to a shield cast. Learn each part separately before linking them.",
  ],
  [
    "Clubbell Pullover",
    "Shoulders",
    "Adjustable Clubbell",
    null,
    "reps",
    "Use both hands. Keep your ribs down as you guide the club behind your shoulders and back up. Stay within a comfortable range.",
  ],
  [
    "Clubbell Offset Squat",
    "Legs",
    "Adjustable Clubbell",
    null,
    "reps",
    "Keep the club upright beside one shoulder. Squat without leaning toward the weight. Alternate sides between sets.",
  ],
  [
    "Clubbell Flag Press",
    "Chest",
    "Adjustable Clubbell",
    null,
    "reps",
    "Keep the club vertical and press it forward from your chest. Keep your trunk still and shorten the reach if needed. Switch hands.",
  ],
  [
    "Clubbell Wrist Pronation and Supination",
    "Arms",
    "Adjustable Clubbell",
    null,
    "reps",
    "With your elbow tucked and bent, slowly rotate your forearm in each direction. Start unloaded or grip close to the weighted end. Keep your wrist straight.",
  ],
  ["Dumbbell Floor Fly", "Chest", "Dumbbell"],
  ["Dumbbell Renegade Row", "Back", "Dumbbell"],
  ["Standing Arnold Press", "Shoulders", "Dumbbell"],
  ["Zottman Curl", "Arms", "Dumbbell"],
  ["Dumbbell Triceps Kickback", "Arms", "Dumbbell"],
  ["Dumbbell Sumo Squat", "Legs", "Dumbbell"],
  ["Dumbbell Lateral Lunge", "Legs", "Dumbbell"],
  ["Dumbbell Glute Bridge", "Legs", "Dumbbell"],
  ["Dumbbell Thruster", "Legs", "Dumbbell"],
  ["Dumbbell Side Bend", "Core", "Dumbbell"],
  ["Half-Kneeling Dumbbell Chop", "Core", "Dumbbell"],
  ["Single-Arm Triceps Extension", "Arms", "Dumbbell"],
  ["Kettlebell Swing", "Legs", "Kettlebell"],
  ["Kettlebell Goblet Squat", "Legs", "Kettlebell"],
  ["Kettlebell Deadlift", "Legs", "Kettlebell"],
  ["Single-Arm Kettlebell Floor Press", "Chest", "Kettlebell"],
  ["Single-Arm Kettlebell Row", "Back", "Kettlebell"],
  ["Kettlebell Goblet Curl", "Arms", "Kettlebell"],
  ["Kettlebell Russian Twist", "Core", "Kettlebell"],
  ["Kettlebell Wood Chop", "Core", "Kettlebell"],
  ["Kettlebell Lateral Lunge", "Legs", "Kettlebell"],
  ["Kettlebell Glute Bridge", "Legs", "Kettlebell"],
  ["Kettlebell Good Morning", "Legs", "Kettlebell"],
  ["Kettlebell Front Raise", "Shoulders", "Kettlebell"],
];
const homeNames = new Set([
  ...homeMoves.map(([name]) => name),
  ...[
    "Biceps Curl",
    "Lateral Raise",
    "Hammer Curl",
    "Triceps Extension",
    "Goblet Squat",
    "Walking Lunge",
    "Calf Raise",
    "Dumbbell Floor Press",
    "Front Raise",
    "Dumbbell Shrug",
    "Upright Row",
    "Reverse Lunge",
    "Rear Delt Fly",
    "Dumbbell Bent-Over Row",
    "Dumbbell Romanian Deadlift",
    "Standing Dumbbell Press",
  ],
]);
export const bodyGroups = [
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Legs",
  "Core",
];
// The catalog has one primary lane. Only user choices add extra lanes.
export function exerciseGroups(e, db) {
  const extra = Object.hasOwn(db.groupOverrides ?? {}, e.name)
    ? db.groupOverrides[e.name]
    : (e.extraGroups ?? []);
  return [
    e.group,
    ...bodyGroups.filter((g) => g !== e.group && extra.includes(g)),
  ];
}
export const catalog = [
  ["Barbell Bench Press", "Chest", "Barbell", 0],
  ["Dumbbell Row", "Back", "Dumbbell", 1],
  ["Shoulder Press", "Shoulders", "Dumbbell", 2],
  ["Lat Pulldown", "Back", "Cable", 3],
  ["Triceps Pushdown", "Arms", "Cable", 4],
  ["Biceps Curl", "Arms", "Dumbbell", 5],
  ["Back Squat", "Legs", "Barbell", 6],
  ["Romanian Deadlift", "Legs", "Barbell", 7],
  ["Plank", "Core", "Bodyweight", 8, "sec"],
  ["Push-Up", "Chest", "Bodyweight"],
  ["Incline Dumbbell Press", "Chest", "Dumbbell"],
  ["Chest Fly", "Chest", "Cable"],
  ["Pull-Up", "Back", "Bodyweight"],
  ["Seated Cable Row", "Back", "Cable"],
  ["Lateral Raise", "Shoulders", "Dumbbell"],
  ["Face Pull", "Shoulders", "Cable"],
  ["Hammer Curl", "Arms", "Dumbbell"],
  ["Triceps Extension", "Arms", "Dumbbell"],
  ["Goblet Squat", "Legs", "Dumbbell"],
  ["Leg Press", "Legs", "Machine"],
  ["Walking Lunge", "Legs", "Dumbbell"],
  ["Leg Curl", "Legs", "Machine"],
  ["Calf Raise", "Legs", "Dumbbell"],
  ["Glute Bridge", "Legs", "Bodyweight"],
  ["Deadlift", "Legs", "Barbell"],
  ["Dead Bug", "Core", "Bodyweight"],
  ["Side Plank", "Core", "Bodyweight", null, "sec"],
  ["Bird Dog", "Core", "Bodyweight"],
  ["Warm-up Rally", "Tennis", "Racket", null, "min"],
  ["Groundstrokes", "Tennis", "Racket", null, "min"],
  ["Serve Practice", "Tennis", "Racket", null, "min"],
  ["Match Play", "Tennis", "Racket", null, "min"],
  ["Singles", "Tennis", "Racket", null, "min"],
  ["Doubles", "Tennis", "Racket", null, "min"],
  ["Footwork Drills", "Tennis", "Racket", null, "min"],
  ["Running", "Cardio", "None", null, "min"],
  ["Cycling", "Cardio", "Bike", null, "min"],
  ["Walking", "Cardio", "None", null, "min"],
  ["Rowing", "Cardio", "Machine", null, "min"],
  ["Elliptical", "Cardio", "Machine", null, "min"],
  ["Hip Mobility", "Warm-up", "Bodyweight", null, "min"],
  ["Shoulder Mobility", "Warm-up", "Bodyweight", null, "min"],
  ["Stretching", "Warm-up", "Bodyweight", null, "min"],
  ["Dumbbell Bench Press", "Chest", "Dumbbell", null, "reps"],
  ["Dumbbell Floor Press", "Chest", "Dumbbell", null, "reps"],
  ["Barbell Floor Press", "Chest", "Barbell", null, "reps"],
  ["Diamond Push-Up", "Chest", "Bodyweight", null, "reps"],
  ["Chin-Up", "Back", "Bodyweight", null, "reps"],
  ["Bent-Over Barbell Row", "Back", "Barbell", null, "reps"],
  ["Dumbbell Pullover", "Back", "Dumbbell", null, "reps"],
  ["Chest-Supported Row", "Back", "Machine", null, "reps"],
  ["Front Raise", "Shoulders", "Dumbbell", null, "reps"],
  ["Dumbbell Shrug", "Shoulders", "Dumbbell", null, "reps"],
  ["Upright Row", "Back", "Dumbbell", null, "reps"],
  ["Concentration Curl", "Arms", "Dumbbell", null, "reps"],
  ["Incline Curl", "Arms", "Dumbbell", null, "reps"],
  ["Skull Crusher", "Arms", "Dumbbell", null, "reps"],
  ["Cable Triceps Kickback", "Arms", "Cable", null, "reps"],
  ["Bulgarian Split Squat", "Legs", "Dumbbell", null, "reps"],
  ["Barbell Hip Thrust", "Legs", "Barbell", null, "reps"],
  ["Leg Extension", "Legs", "Machine", null, "reps"],
  ["Reverse Lunge", "Legs", "Dumbbell", null, "reps"],
  ["Bicycle Crunch", "Core", "Bodyweight", null, "reps"],
  ["Reverse Crunch", "Core", "Bodyweight", null, "reps"],
  ["Lying Leg Raise", "Core", "Bodyweight", null, "reps"],
  ["Mountain Climber", "Core", "Bodyweight", null, "reps"],
  ["Burpees", "Core", "Bodyweight", null, "min"],
  ["Air Bike", "Cardio", "Air bike", null, "min"],
  ["Quick Feet", "Cardio", "Bodyweight", null, "min"],
  ["Thoracic Rotation", "Warm-up", "Bodyweight", null, "sec"],
  ["Pigeon Pose", "Warm-up", "Bodyweight", null, "sec"],
  ["Seated Glute Stretch", "Warm-up", "Bodyweight", null, "sec"],
  ["Volley Practice", "Tennis", "Racket", null, "min"],
  ["Overhead Practice", "Tennis", "Racket", null, "min"],
  ["Topspin Practice", "Tennis", "Racket", null, "min"],
  ["Inchworm", "Warm-up", "Bodyweight", null, "sec"],
  ["Jumping Jacks", "Warm-up", "Bodyweight", null, "sec"],
  ["Lateral Lunge", "Legs", "Bodyweight", null, "sec"],
  ["Reverse Lunge with Twist", "Legs", "Bodyweight", null, "sec"],
  ["Runner’s Lunge", "Legs", "Bodyweight", null, "sec"],
  ["Quick Lateral Steps", "Warm-up", "Bodyweight", null, "sec"],
  ["Arm Circles", "Warm-up", "Bodyweight", null, "sec"],
  ["Foam Roll · Quads", "Mobility", "Foam roller", null, "min"],
  ["Foam Roll · Lats", "Mobility", "Foam roller", null, "min"],
  ["Thoracic Extensions", "Mobility", "Foam roller", null, "min"],
  ["Foam Roller Angels", "Mobility", "Foam roller", null, "min"],
  ["Rear Delt Fly", "Shoulders", "Dumbbell"],
  ["World’s Greatest Stretch", "Warm-up", "Bodyweight", null, "sec"],
  ["Normatec Legs", "Recovery", "Leg compression boots", null, "min"],
  ["Normatec Hips", "Recovery", "Hip attachment", null, "min"],
  ["Venom Back", "Recovery", "Heat and vibration wrap", null, "min", "Log the time you used the back wrap. Add your heat and vibration settings in Notes."],
  ["Sauna", "Recovery", "Sauna", null, "min", "Record your time in the sauna. Log separate rounds as individual activities."],
  ["Steam Room", "Recovery", "Steam room", null, "min", "Record the minutes spent in the steam room, excluding breaks."],
  ["Thai Massage", "Recovery", "None", null, "min", "Record the duration of your massage. Use Notes for areas of focus."],
  [
    "Posture Pump® 1400-D",
    "Recovery",
    "Dual Disc Hydrator® · Cervical neck stretcher",
    null,
    "min",
  ],
  ["Dumbbell Bent-Over Row", "Back", "Dumbbell"],
  ["Dumbbell Romanian Deadlift", "Legs", "Dumbbell"],
  ["Standing Dumbbell Press", "Shoulders", "Dumbbell"],
  ...homeMoves,
].map(([name, group, equipment, pic, mode = "reps", cue]) => ({
  cue,
  home: homeNames.has(name),
  name,
  group,
  equipment,
  pic,
  mode,
})).concat(mobilityDrills, homeMobilityExercises);
export function makeEx(name, sets, qty, mode) {
  const item = catalog.find((x) => x.name === name);
  const m = mode || item?.mode || "reps";
  return {
    name,
    mode: m,
    sets: Array.from({ length: sets || (m === "min" ? 1 : 3) }, () => ({
      qty: qty || (m === "min" ? item?.minutes ?? 15 : m === "sec" ? 30 : 10),
      weight: "",
      done: false,
    })),
  };
}
const makeTemplate = (title, kind, minutes, items) => ({
  id: uid(),
  title,
  kind,
  minutes,
  notes: "",
  exercises: items.map(([i, s, r]) => makeEx(catalog[i].name, s, r)),
});
export function markSet(t, done) {
  const { repDone, ...rest } = t;
  return { ...rest, done };
}
export const repChecked = (t, i) => t.done || !!t.repDone?.includes(i);
// Built-in choices are copied into a new draft, never added to a user's library.
export const mobilityTemplates = Object.fromEntries(
  Object.entries(homeRoutines).map(([kind, routines]) => [
    kind,
    routines.map((routine, i) => ({
      id: "mobility-" + kind + "-" + i,
      body: {
        kind,
        title: (kind === "Stretch Session" ? "Stretch" : kind) + " · " + routine.label,
        minutes: guideMinutes(routine),
        exercises: routine.moves.map(([name, minutes]) => makeEx(name, 1, minutes, "min")),
        notes: routine.setup,
      },
    })),
  ]),
);

export const repWeight = (t, i) => t.loads?.[i] ?? t.weight;
export function toggleRep(t, i) {
  const hits = new Set(
    t.done ? Array.from({ length: t.qty }, (_, k) => k) : t.repDone,
  );
  if (hits.has(i)) hits.delete(i);
  else hits.add(i);
  return hits.size === t.qty || !hits.size
    ? markSet(t, hits.size === t.qty)
    : { ...t, done: false, repDone: [...hits] };
}
export function resizeSet(t, qty) {
  const loads = t.loads
    ? Object.fromEntries(Object.entries(t.loads).filter(([i]) => i < qty))
    : undefined;
  const repDone = t.repDone?.filter((i) => i < qty);
  const next = { ...t, qty, loads, repDone };
  return repDone?.length && repDone.length === qty ? markSet(next, true) : next;
}
export function clean(item) {
  return {
    id: uid(),
    option:item.option||"",
    ...(item.time ? {time:item.time} : {}),
    ...(item.recovery ? {recovery:structuredClone(item.recovery)} : {}),
    title: item.title,
    kind: item.kind,
    minutes: item.minutes,
    notes: item.notes || "",
    exercises: item.exercises.map((e) => ({
      ...e,
      note: "",
      sets: e.sets.map((s) => markSet(s, false)),
    })),
  };
}
export const scheduled = (t, date) => ({
  ...clean(t),
  date,
  status: "planned",
});
export function withHomeTemplates(db) {
  if (db.homeTemplatesAdded) return db;
  const existing = new Set(
    db.templates.map((t) => t.title.trim().toLowerCase()),
  );
  const home = (title, minutes, moves, notes) =>
    clean({
      title,
      kind: "Strength",
      minutes,
      notes,
      exercises: moves.map(([name, qty]) => makeEx(name, 3, qty)),
    });
  const additions = [
    home(
      "Upper Body - Home",
      35,
      [
        ["Dumbbell Floor Press", 10],
        ["Dumbbell Bent-Over Row", 10],
        ["Standing Dumbbell Press", 8],
        ["Lateral Raise", 12],
        ["Hammer Curl", 10],
        ["Triceps Extension", 10],
      ],
      "Dumbbells only. Perform the floor press lying on your back and the remaining exercises standing.",
    ),
    home(
      "Lower Body - Home",
      30,
      [
        ["Goblet Squat", 10],
        ["Dumbbell Romanian Deadlift", 10],
        ["Reverse Lunge", 8],
        ["Calf Raise", 15],
      ],
      "Dumbbells only. Do 8 reverse lunges per leg and calf raises on flat ground.",
    ),
    ...[
      ["Stretch Session", "Stretch Zone"],
      ["Pilates Class", "Pilates"],
      ["Yoga Session", "Yoga"],
    ].map(([title, kind]) =>
      clean({ title, kind, minutes: classes[kind], exercises: [] }),
    ),
  ];
  return {
    ...db,
    homeTemplatesAdded: true,
    templates: [
      ...db.templates,
      ...additions.filter((t) => !existing.has(t.title.toLowerCase())),
    ],
  };
}
export function starter(today) {
  const templates = [
    makeTemplate("Upper Body", "Strength", 45, [
      [0, 4, 8],
      [1, 3, 10],
      [2, 3, 10],
      [3, 3, 12],
      [4, 3, 12],
    ]),
    makeTemplate("Tennis", "Tennis", 60, [
      [28, 1, 10],
      [29, 1, 20],
      [30, 1, 10],
      [31, 1, 20],
    ]),
    makeTemplate("Lower Body", "Strength", 45, [
      [6, 4, 8],
      [7, 3, 10],
      [20, 3, 10],
      [21, 3, 12],
      [22, 3, 12],
    ]),
    makeTemplate("Full Body", "Strength", 50, [
      [6, 3, 8],
      [0, 3, 8],
      [1, 3, 10],
      [2, 3, 10],
      [8, 3, 45],
    ]),
    makeTemplate("Easy Run", "Cardio", 30, [[35, 1, 30]]),
    makeTemplate("Mobility", "Mobility", 20, [
      [40, 1, 5],
      [41, 1, 5],
      [42, 1, 10],
    ]),
  ];
  const sessions = [],
    rest = [];
  const pattern = [0, 1, -1, 2, 1, 3, -1];
  dates(today).forEach((d, i) => {
    const k = pattern[(i - dates(today).indexOf(today) + 7) % 7];
    if (k === -1) rest.push(d);
    else sessions.push(scheduled(templates[k], d));
  });
  return withHomeTemplates({
    schema: 1,
    name: "Athlete",
    goal: 5,
    unit: "lb",
    templates,
    sessions,
    rest,
    custom: [],
  });
}
function completePast(session, today, enabled = true) {
  if (!enabled || session.status !== "planned" || session.date >= today)
    return session;
  return completeSession(session);
}
export function completeSession(session) {
  return {
    ...session,
    status: "done",
    exercises: session.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((t) => markSet(t, true)),
    })),
  };
}
export function addSession(
  db,
  session,
  repeat = 0,
  today = dateKey(),
  autoComplete = true,
) {
  const previous = db.sessions.find((s) => s.id === session.id);
  const instances = [
    previous?.date === session.date
      ? session
      : completePast(session, today, autoComplete),
  ];
  for (let i = 1; i <= repeat; i++)
    instances.push(
      completePast(
        scheduled(session, shift(session.date, i * 7)),
        today,
        autoComplete,
      ),
    );
  return {
    ...clearWorkoutRest(db, instances),
    sessions: [...db.sessions.filter((s) => s.id !== session.id), ...instances],
  };
}
export function copyWeek(db, key, today = dateKey()) {
  let out = { ...db, rest: [...db.rest], sessions: [...db.sessions] },
    count = 0;
  for (const from of dates(key)) {
    const to = shift(from, 7);
    if (db.rest.includes(to) || db.sessions.some((s) => s.date === to))
      continue;
    const rows = db.sessions.filter((s) => s.date === from);
    if (db.rest.includes(from)) {
      out.rest.push(to);
      count++;
    }
    for (const name of restCategories) {
      const days = db.restByCategory?.[name];
      if (days?.includes(from) && !days.includes(to)) {
        out = toggleCategoryRest(out, name, to);
        count++;
      }
    }
    if (rows.length) {
      const copies = rows.map((s) => completePast(scheduled(s, to), today));
      out = clearWorkoutRest(out, copies);
      out.sessions.push(...copies);
      count++;
    }
  }
  return [out, count];
}
export const completed = (s) => s.status === "done";
export const checked = (s) =>
  s.exercises.reduce((a, e) => a + e.sets.filter((t) => t.done).length, 0);
export const total = (s) => s.exercises.reduce((a, e) => a + e.sets.length, 0);
export const mins = (rows) => rows.reduce((a, x) => a + Number(x.minutes), 0);
export function streak(sessions, today) {
  const days = new Set(sessions.filter(completed).map((s) => s.date));
  let d = days.has(today) ? today : shift(today, -1),
    n = 0;
  while (days.has(d)) {
    n++;
    d = shift(d, -1);
  }
  return n;
}
export function bests(rows) {
  let map = new Map();
  for (const s of rows.filter(completed))
    for (const e of s.exercises)
      for (const set of e.sets) {
        if (e.mode !== "reps" || (!set.done && !set.repDone?.length)) continue;
        let weight = +set.weight,
          qty = set.qty;
        if (set.loads || set.repDone) {
          const logged = Array.from({ length: set.qty }, (_, i) =>
            repChecked(set, i) ? +repWeight(set, i) : 0,
          );
          weight = Math.max(...logged);
          qty = logged.filter((w) => w === weight).length;
        }
        if (weight > 0 && (!map.has(e.name) || map.get(e.name).weight < weight))
          map.set(e.name, { name: e.name, weight, qty, date: s.date });
      }
  return Array.from(map.values()).sort((a, b) => b.weight - a.weight);
}
export function units(db, unit) {
  if (db.unit === unit) return db;
  const scale = unit === "kg" ? 1 / 2.2046226218 : 2.2046226218;
  const convert = (w) => (w === "" ? "" : Math.round(w * scale * 100) / 100);
  const change = (s) => ({
    ...s,
    exercises: s.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((t) => ({
        ...t,
        weight: convert(t.weight),
        ...(t.loads
          ? {
              loads: Object.fromEntries(
                Object.entries(t.loads).map(([i, w]) => [i, convert(w)]),
              ),
            }
          : {}),
      })),
    })),
  });
  return {
    ...db,
    unit,
    sessions: db.sessions.map(change),
    templates: db.templates.map(change),
  };
}
const num = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const str = (s, max = 120) =>
  typeof s === "string" && s.length <= max && s.trim();
const validDate = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  dateKey(parseDate(d)) === d;
const mode = (m) => ["min", "sec", "reps"].includes(m);
export function validPlan(s, loose = false) {
  return !!(
    s &&
    str(s.id) &&
    str(s.title) &&
    categories.includes(s.kind) &&
    num(s.minutes, 1, 1440) &&
    validSchedule(s) &&
    typeof s.notes === "string" &&
    s.notes.length <= 4000 &&
    Array.isArray(s.exercises) &&
    s.exercises.length <= 100 &&
    s.exercises.every(
      (e) =>
        str(e.name) &&
        mode(e.mode) &&
        (e.note == null ||
          (typeof e.note === "string" && e.note.length <= 1000)) &&
        Array.isArray(e.sets) &&
        e.sets.length &&
        e.sets.length <= 60 &&
        e.sets.every(
          (t) =>
            num(t.qty, 1, 9999) &&
            (t.weight === "" || num(t.weight, 0, 250000)) &&
            (t.repDone == null ||
              (Array.isArray(t.repDone) &&
                t.repDone.length <= t.qty &&
                t.repDone.every(
                  (i) => Number.isInteger(i) && i >= 0 && i < t.qty,
                ))) &&
            (t.loads == null ||
              (typeof t.loads === "object" &&
                Object.entries(t.loads).every(
                  ([i, w]) =>
                    /^\d+$/.test(i) &&
                    +i < t.qty &&
                    (w === "" || num(w, 0, 250000)),
                ))) &&
            typeof t.done === "boolean",
        ),
    )
  );
}
export function validDb(db) {
  try {
    return !!(
      db?.schema === 1 &&
      (db.health === undefined || validHealth(db.health)) &&
      (db.nutrition === undefined || validNutrition(db.nutrition)) &&
      (db.photoMatches === undefined || validPhotoMatches(db.photoMatches)) &&
      (db.recipes === undefined || validRecipes(db.recipes)) &&
      (db.savedFoods === undefined || validSavedFoods(db.savedFoods)) &&
      (db.foodLogs === undefined || (Array.isArray(db.foodLogs) && db.foodLogs.every(validFoodLog) &&
        new Set(db.foodLogs.map(log => log.date)).size === db.foodLogs.length)) &&
      (db.plannedSupplements === undefined || (
        Array.isArray(db.plannedSupplements) && db.plannedSupplements.length <= 500 &&
        new Set(db.plannedSupplements).size === db.plannedSupplements.length &&
        db.plannedSupplements.every(name => str(name) && name && name === name.trim() && !name.includes("\0"))
      )) &&
      str(db.name, 50) &&
      Number.isInteger(db.goal) &&
      num(db.goal, 1, 28) &&
      ["lb", "kg"].includes(db.unit) &&
      Array.isArray(db.templates) &&
      db.templates.every((t) => validPlan(t)) &&
      (db.groupOverrides == null ||
        (typeof db.groupOverrides === "object" &&
          !Array.isArray(db.groupOverrides) &&
          Object.values(db.groupOverrides).every(
            (gs) =>
              Array.isArray(gs) && gs.every((g) => bodyGroups.includes(g)),
          ))) &&
      Array.isArray(db.custom) &&
      db.custom.every(
        (e) => str(e.name) && mode(e.mode) && str(e.group) && str(e.equipment),
      ) &&
      Array.isArray(db.sessions) &&
      db.sessions.every(
        (s) =>
          validPlan(s, s.status === "active") &&
          validDate(s.date) &&
          ["planned", "active", "done"].includes(s.status) &&
          (!s.started || num(s.started, 1, 1e14)) &&
          (s.targetSets == null || num(s.targetSets, 0, 6000)) &&
          (s.targetMinutes == null || num(s.targetMinutes, 1, 1440)) &&
          (s.elapsed == null || num(s.elapsed, 0, 1e10)) &&
          (s.durationOverride == null || num(s.durationOverride, 1, 1440)),
      ) &&
      new Set(db.sessions.map((s) => s.id)).size === db.sessions.length &&
      (db.restByCategory === undefined || validCategoryRest(db)) &&
      Array.isArray(db.rest) &&
      db.rest.every(
        (d) => validDate(d) && !db.sessions.some((s) => s.date === d),
      )
    );
  } catch {
    return false;
  }
}
function validCategoryRest({ restByCategory, sessions }) {
  if (!restByCategory || typeof restByCategory !== "object" || Array.isArray(restByCategory)) return false;
  return Object.entries(restByCategory).every(([name, dates]) => {
    if (!restCategories.includes(name) || !Array.isArray(dates)) return false;
    const marked = new Set(dates);
    return marked.size === dates.length && dates.every(validDate) &&
      !sessions.some(s => marked.has(s.date) && labels[category(s)] === name);
  });
}
export const backup = (db) => JSON.stringify(db, null, 2);
export function csv(db) {
  const rows = [
    [
      "Date",
      "Activity",
      "Type",
      "Status",
      "Duration (min)",
      "Exercise",
      "Set",
      "Quantity",
      "Unit",
      "Weight (" + db.unit + ")",
      "Completed",
      "Notes",
      "Exercise notes",
      "Rep",
      "Start time",
      "Recovery sessions",
    ],
  ];
  for (const s of [...db.sessions].sort((a, b) =>
    a.date.localeCompare(b.date),
  )) {
    const first = rows.length;
    const base = [s.date, s.title, s.kind, s.status, s.minutes];
    if (!s.exercises.length)
      rows.push([
        ...base,
        "",
        "",
        "",
        "",
        "",
        completed(s) ? "Yes" : "No",
        s.notes,
      ]);
    for (const e of s.exercises)
      e.sets.forEach((t, i) => {
        if (t.loads || t.repDone) {
          for (let j = 0; j < t.qty; j++)
            rows.push([
              ...base,
              e.name,
              i + 1,
              1,
              e.mode,
              repWeight(t, j),
              repChecked(t, j) ? "Yes" : "No",
              s.notes,
              e.note || "",
              j + 1,
            ]);
        } else
          rows.push([
            ...base,
            e.name,
            i + 1,
            t.qty,
            e.mode,
            t.weight,
            t.done ? "Yes" : "No",
            s.notes,
            e.note || "",
            "",
          ]);
      });
    for (let i = first; i < rows.length; i++) {
      while (rows[i].length < 14) rows[i].push("");
      rows[i].push(s.time || "", s.kind === "Recovery" ? recoverySummary(s) : "");
    }
  }
  for (const i of intakeHistory((db.wellness || []).map(body => ({ body, kind: "wellness" })))) {
    rows.push([i.date, i.window, "Supplement", i.state, "", i.name, "", i.amount, "", "",
      i.state === "Taken" ? "Yes" : i.state === "Skipped" ? "No" : "", "", "", "", i.time, ""]);
  }
  for (const d of db.rest) rows.push([d, "Rest day", "", "rest"]);
  for (const name of restCategories) {
    for (const d of db.restByCategory?.[name] ?? []) rows.push([d, name + " rest day", "", "rest"]);
  }
  return rows
    .map((row) =>
      row
        .map(
          (x) =>
            '"' +
            String(x)
              .replace(/^([\s]*[=+@-])/, "'$1")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
}
