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

export const homeOnly = kind => kind === "Tai Chi" || kind === "Step Mobility";
export const homeGuideFor = activity =>
  (homeOnly(activity.kind) || activity.option === "Home") && Object.hasOwn(homeGuides, activity.kind)
    ? homeGuides[activity.kind] : null;

export const guideMinutes = guide => guide.moves.reduce((total, [, minutes]) => total + minutes, 0);

export const homeMobilityExercises = Object.entries(homeGuides).flatMap(([kind, guide]) =>
  guide.moves.map(([name, minutes, cue, equipment = "Bodyweight"]) => ({
    name, minutes, cue, equipment, group: guide.title, home: true, homeKind: kind,
    mode: "min", keywords: "Home Mobility " + guide.title,
  })),
);
