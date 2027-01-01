// Reference blocks are optional. Opening a guide never creates a log entry.
// Minutes include time to change sides, reset and rest between repetitions.
export const homeGuides = {
  "Step Mobility": {
    title: "Step Mobility",
    setup: "Use the bottom stair with a sturdy rail and enough overhead clearance. Keep one hand on the rail. If you feel unsteady, skip the reach and stay on level ground.",
    link: "https://www.nhs.uk/live-well/exercise/balance-exercises/",
    reference: "NHS step-up and sideways walking examples",
    moves: [
      ["March and heel taps", 2, "Begin on level ground beside the stairs. March easily, then alternate tapping each heel a short distance forward. Keep your steps quiet."],
      ["Supported step-up", 2, "Face the stairs and hold the rail. Put one whole foot on the bottom stair and bring the other up beside it. Step down one foot at a time. Alternate the leading foot.", "Stairs with rail"],
      ["Step-up with overhead reach", 2, "Hold the rail and step up onto the bottom stair. Once both feet are planted and you feel steady, reach the free arm overhead only as far as comfortable. Lower it before stepping down. Alternate the leading leg.", "Stairs with rail"],
      ["Lateral steps beside the stairs", 3, "Stand on clear, level flooring away from the stair edge. Step sideways, bring the trailing foot in without crossing and repeat. Change direction every few steps. Keep a support within reach."],
      ["Easy walking cooldown", 1, "Walk on level ground at a comfortable pace. Gradually shorten your steps and let your arms relax."],
    ],
  },
  "Tai Chi": {
    title: "Tai Chi",
    setup: "Try these introductory movements at home on a clear, level surface. Keep your knees soft, your stance comfortable and your breathing easy. Use support when needed.",
    link: "https://www.nccih.nih.gov/health/tai-chi-what-you-need-to-know",
    reference: "NCCIH introduction to Tai Chi",
    moves: [
      ["Opening posture", 2, "Stand with feet comfortably apart. Slowly float both arms forward to a comfortable height. Let them settle as you soften your knees. Repeat without holding your breath."],
      ["Side-to-side weight shift", 2, "Keep both feet grounded. Slowly move your weight toward one leg, return through the middle and shift to the other side. Keep each knee pointing toward its toes."],
      ["Cloud hands", 3, "As you shift sideways, gently turn your torso and guide one hand across at chest level while the other passes below. Exchange hand positions as you shift back. Keep the turn small and avoid twisting your knees."],
      ["Forward weight transfer", 2, "Take a short staggered stance. Shift gently onto the front foot, then back. Keep both soles on the floor and your torso tall. Return to center before switching the front foot."],
      ["Closing posture", 1, "Stand evenly on both feet. Bring your hands toward the center, then lower them slowly. Let the shoulders soften and take a few easy breaths."],
    ],
  },
  Yoga: {
    title: "Home Yoga",
    label: "Standing",
    setup: "Use a non-slip surface. Move with easy breaths and use a stable chair or wall if needed. Keep the stance short and the bend comfortable.",
    link: "https://dahlc.mayoclinic.org/2015/09/15/10-common-yoga-poses/",
    reference: "Mayo Clinic guide to common poses",
    moves: [
      ["Mountain with arm sweep", 2, "Stand tall with weight even across both feet. Inhale as you raise your arms comfortably. Lower them on the exhale without arching your lower back."],
      ["Chair pose", 2, "Bend your knees slightly and send your hips back as if sitting down. Keep heels grounded and knees tracking over toes. Stand up slowly. Pause between repetitions."],
      ["Warrior II", 2, "Step into a comfortable wide stance. Turn one foot out, bend that knee gently in line with the toes and reach both arms out to the sides. Straighten, reset and switch sides."],
      ["Reverse warrior", 2, "From a short Warrior II stance, rest the back hand lightly on the rear thigh. Lift the front arm and lengthen the side of your torso. Return upright before changing sides."],
      ["Standing side reach", 2, "Return to a tall stance. Lift one arm and reach gently across the top of your head, keeping both feet heavy. Come back upright and alternate sides."],
    ],
  },
  "Stretch Session": {
    title: "Home Stretch",
    label: "Chair and standing",
    setup: "Warm up first. Move to a mild pull, breathe normally and release slowly. Alternate sides in short holds with pauses. Avoid bouncing or pushing into pain.",
    link: "https://www.nhs.uk/live-well/exercise/flexibility-exercises/",
    reference: "NHS flexibility exercises",
    moves: [
      ["Standing chest opening", 2, "Stand tall and open your arms slightly out to the sides. Gently draw your shoulder blades together without lifting your ribs. Ease off and repeat."],
      ["Seated upper-body turn", 2, "Sit tall on a sturdy chair, feet flat, arms across your chest. Turn your upper body gently to one side without moving your hips. Pause, return and switch sides.", "Chair"],
      ["Wall calf stretch", 2, "Face a wall with your hands on it. Step one foot back, point both feet forward and keep the back heel down. Bend the front knee a little, then release and switch legs.", "Wall"],
      ["Seated hamstring stretch", 2, "Sit toward the front of a stable chair. Extend one leg with the heel down and knee soft. Tip forward slightly from the hips with a long spine. Sit upright before switching sides.", "Chair"],
      ["Seated ankle stretch", 2, "Sit tall and lift one foot just clear of the floor. Point the toes gently away, then draw them toward you. Lower the foot and repeat on the other side.", "Chair"],
    ],
  },
};

const floorRoutines = {
  Yoga: [
    {
      label: "On your back",
      keywords: "floor mat lying down supine",
      setup: "Stay on your back for all five poses. Have pillows nearby for support. Breathe easily and rest between poses with knees bent and feet down.",
      link: "https://www.hopkinsmedicine.org/health/wellness-and-prevention/yoga-for-sleep",
      reference: "Johns Hopkins guide to lying butterfly and rest poses",
      moves: [
        ["Reclining butterfly", 2, "Lie on your back with knees bent. Bring the soles of your feet together and let your knees open. Support each thigh with a pillow if needed. Bring the knees back together slowly."],
        ["Bridge pose", 2, "Lie on your back, knees bent and feet hip-width apart. Press through both feet to lift your hips a little. Keep your head still and weight off your neck. Lower slowly and pause before repeating."],
        ["Happy baby", 2, "On your back, bring your knees toward your ribs, a little wider than your torso. Support the backs of your thighs. Keep your head and tailbone down and let your feet float up without pulling."],
        ["Reclining twist", 2, "Lie on your back with arms out and knees bent. Let your knees ease to one side while both shoulders rest on the mat. Use a pillow under the knees if helpful. Return to center and switch."],
        ["Resting pose (Savasana)", 2, "Lie on your back with arms relaxed, palms up. Let your legs lengthen or place a pillow under your knees. Breathe naturally. To finish, roll to your side and pause before sitting up."],
      ],
    },
    {
      label: "Hands and knees",
      keywords: "floor mat tabletop kneeling",
      setup: "Use a non-slip mat and pad your knees if needed. Start each movement on all fours. If weight on your wrists or knees is uncomfortable, try On your back.",
      link: "https://health.clevelandclinic.org/cat-cow-stretch",
      reference: "Cleveland Clinic guide to cat–cow",
      moves: [
        ["Tabletop rock-back", 2, "Start on hands and knees with wrists under shoulders and knees under hips. Keep your back long. Slowly shift your hips toward your heels, then glide forward to the starting position."],
        ["Cat–cow", 2, "On all fours, inhale and gently tip your tailbone up as your chest opens. Exhale and round your back. Let your head follow the movement without dropping it sharply."],
        ["Thread the needle", 2, "From all fours, slide one arm palm-up beneath the other. Turn your chest gently and keep weight off your head. Press into the supporting hand to return. Switch sides."],
        ["Extended puppy pose", 2, "On hands and knees, walk both hands forward a little, keeping hips above knees. Ease your chest toward the mat without forcing your shoulders down. Walk your hands back and rest."],
        ["Child’s pose", 2, "From all fours, widen your knees comfortably and ease your hips toward your heels. Rest your forehead on a cushion and relax your arms forward. Use your hands to come up slowly."],
      ],
    },
  ],
  "Stretch Session": [
    {
      label: "Legs and hips",
      keywords: "floor mat lying down supine prone",
      setup: "Warm up first and keep a towel handy. Start on your back and finish face down. Aim for a light stretch for 15–20 seconds at a time. Release and switch sides without bouncing.",
      link: "https://www.cuh.nhs.uk/patient-information/stretches-for-the-hip/",
      reference: "Cambridge University Hospitals hip stretches",
      moves: [
        ["Single knee hug", 2, "Lie on your back with one leg long. Hold behind the other thigh and ease that knee toward your chest until you feel a gentle pull at the back of the hip. Lower and switch legs."],
        ["Lying hamstring stretch", 2, "Lie on your back with knees bent. Lift one thigh and hold behind it with both hands. Slowly straighten that knee until the back of the thigh stretches. Soften the knee and change legs."],
        ["Towel calf stretch", 2, "On your back, loop a towel around the ball of one foot. Extend the leg comfortably and gently draw the toes toward your shin with the towel. Relax and switch feet.", "Towel"],
        ["Figure-four stretch", 2, "Lie on your back with knees bent. Rest one ankle on the opposite thigh above the knee. Hold behind the supporting thigh and draw it closer. Keep the crossed knee free of pressure. Switch sides."],
        ["Face-down quad stretch", 2, "Lie face down, forehead on one forearm. Bend one knee and, if in reach, hold that ankle with the same-side hand. Ease the heel toward your seat while keeping hips down. Release and switch."],
      ],
    },
    {
      label: "Back and shoulders",
      keywords: "floor mat lying down supine side-lying",
      setup: "Warm up first. Start on your back with knees bent and feet flat. Work in a comfortable range, pausing for a few breaths at a time. Roll onto your side for the last movement.",
      link: "https://www.mayoclinic.org/healthy-lifestyle/adult-health/in-depth/back-pain/art-20546859",
      reference: "Mayo Clinic guide to back exercises",
      moves: [
        ["Gentle pelvic tilts", 2, "Lie on your back with knees bent and feet down. As you breathe out, gently tip your pelvis to narrow the space under your lower back. Breathe in and let the natural curve return."],
        ["Double knee-to-chest stretch", 2, "Lying on your back, lift one knee at a time toward your chest. Hold behind both thighs and let your lower back relax for a few breaths. Lower one foot at a time and pause."],
        ["Lying overhead reach", 2, "Lie on your back, knees bent. Reach both hands toward the ceiling, then slowly take them overhead. Stop before your ribs lift or shoulders pinch. Return slowly and repeat."],
        ["Elbows-wide chest stretch", 2, "Lie on your back and rest your head in your hands. Let both elbows drift apart until you feel a mild stretch across your chest. Avoid pressing down or pulling your head forward. Release slowly."],
        ["Side-lying open book", 2, "Lie on your side with a pillow under your head, knees bent and arms together in front. Open the top arm toward the other side as your chest turns. Keep your knees together. Close slowly and switch sides."],
      ],
    },
  ],
};

export const homeOnly = kind => kind === "Tai Chi" || kind === "Step Mobility";
export const homeGuideFor = activity =>
  (homeOnly(activity.kind) || activity.option === "Home") && Object.hasOwn(homeGuides, activity.kind)
    ? homeGuides[activity.kind] : null;

export const guideMinutes = guide => guide.moves.reduce((total, [, minutes]) => total + minutes, 0);

export const homeRoutines = Object.fromEntries(Object.entries(homeGuides).map(([kind, guide]) =>
  [kind, [guide, ...(floorRoutines[kind] ?? [])]],
));

// Infer the closest reference from saved movements, including edited checklists.
// Prefer the first matching routine on ties and the original for empty plans.
export function routineFor(activity) {
  const guide = homeGuideFor(activity);
  if (!guide || homeRoutines[activity.kind].length === 1) return guide;
  const names = new Set(activity.exercises?.map(e => e.name));
  let best = guide, count = 0;
  for (const routine of homeRoutines[activity.kind]) {
    const matches = routine.moves.filter(([name]) => names.has(name)).length;
    if (matches > count) {
      best = routine;
      count = matches;
    }
  }
  return best;
}

export const homeMobilityExercises = Object.entries(homeRoutines).flatMap(([kind, choices]) =>
  choices.flatMap(routine => {
    const group = homeGuides[kind].title;
    const keywords = ["Home Mobility", group, routine.keywords, routine.label].filter(Boolean).join(" ");
    return routine.moves.map(([name, minutes, cue, equipment = "Bodyweight"]) => ({
      name, minutes, cue, equipment, group, home: true, homeKind: kind, mode: "min", keywords,
    }));
  }),
);

// Standalone choices in the Mobility group. Keep the existing guided routines intact.
// Allow two minutes for the three timed squat holds. Other drills use one editable
// minute, including changes of side and pauses.
export const mobilityDrills = [
  [
    "Deep squat hold", "Asian squats resting squat squat stretch hip ankle",
    "Stand with feet about shoulder-width apart and toes turned out slightly. Hold a sturdy rail for balance if needed. Lower slowly with heels down and knees following your toes. Stop at a comfortable depth. Breathe for a few seconds, then stand slowly and rest. Shorten the hold as needed. Stop if you feel pain or lose balance.",
    "Bodyweight", "sec", 2,
  ],
  [
    "90/90 hip switches", "90 90 hip rotations seated windshield wipers",
    "Sit with knees bent and feet wider than your hips. Lean back on your hands. Lower both knees to one side, aiming for a comfortable bend in each leg. Return through center and switch sides. Use a smaller arc if your knees feel strained.",
  ],
  [
    "Knee-to-wall ankle rocks", "knee to wall ankle dorsiflexion calf",
    "Face a wall with one foot a short distance away. Rest your hands on the wall. Guide the front knee toward the wall over the middle toes, keeping the heel down. Rock back slowly. Move closer if the heel lifts. Switch feet.",
    "Wall",
  ],
  [
    "Cossack squat", "lateral squat side squat adductors inner thigh",
    "Stand wide and shift toward one side. Bend that knee in line with your toes, keeping the heel down. Let the other leg lengthen and its toes lift if comfortable. Push back to center and alternate. Start shallow and hold a stable support if needed.",
  ],
  [
    "Supported floor-to-standing transitions", "floor to standing chair transfer get up from floor",
    "Use a sturdy chair braced against a wall. Have someone nearby when learning. Facing the seat, use both hands for support. Lower one knee at a time onto a mat, then sit to one side. To rise, return to kneeling, plant one foot and press through the chair and foot. Take your time. Skip this if kneeling or getting back up feels unsafe.",
    "Chair",
  ],
  [
    "Couch stretch", "sofa hip flexor quads quadriceps",
    "Kneel on padding with your back to a stable couch. Rest one shin against the couch and plant the other foot in front. Gently tuck your pelvis and bring your chest up without arching your back. Keep the rear knee farther from the couch for a milder stretch. Switch sides. Skip if kneeling hurts.",
    "Couch",
  ],
  [
    "Hip controlled articular rotations", "hip CARs standing hip circles",
    "Hold a sturdy support. Lift one bent knee forward, open it to the side and rotate the thigh so the foot sweeps outward. Bring the leg behind you and lower. Reverse the path, then switch sides. Keep your pelvis still and make the circle smaller if you feel pinching.",
  ],
  [
    "Shoulder controlled articular rotations", "shoulder CARs shoulder circles arm circles",
    "Stand tall with your ribs still. Sweep one straight arm forward and up. Rotate the upper arm inward as you circle it back and down. Slowly reverse, then change arms. Stay within a pain-free arc, even if the circle is small.",
  ],
  [
    "Wall angels", "wall slides overhead shoulder upper back",
    "Stand with your back against a wall, feet slightly forward. Bend your elbows into a W. Slide your arms up and back down slowly. Stop before your ribs lift or your shoulders pinch. Let your hands come away from the wall if needed.",
    "Wall",
  ],
  [
    "Bear sit hip rotations", "bear sit seated internal external rotation",
    "Sit with your feet wide, knees bent and hands supporting you from behind. Start with knees open. Rotate one thigh inward and return, then alternate. Let your foot pivot naturally. Keep both sitting bones grounded and avoid pushing on your knees.",
  ],
  [
    "Shin box get-ups", "shinbox get up shin box get up 90/90 kneeling",
    "Sit on a mat with both knees bent to one side, one shin in front and one beside you. Press through your shins to lift your hips toward kneeling. Lower slowly, then change sides. Use your hands for support or stay seated for hip switches. Stop if your knees hurt.",
  ],
  [
    "Squat-to-stand", "squat to stand hamstring hip hinge ankle",
    "Stand with feet comfortably apart. Soften your knees and hinge forward, reaching toward your shins or toes. Lower your hips into a comfortable squat with heels down. Lift your chest, then raise your hips and slowly stand. Keep the movement shallow if needed.",
  ],
].map(([name, keywords, cue, equipment = "Bodyweight", mode = "min", minutes = 1]) => ({
  name, keywords: `Mobility ${keywords}`, cue, equipment, mode, minutes,
  group: "Mobility", home: true, homeKind: "Stretch Session",
}));
