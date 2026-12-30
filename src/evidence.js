// This is a reading guide to the references in guide.js, not a clinical
// grade or an estimate of how well a particular product works.
export const evidenceTypes = {
  specific: "Specific population or formulation",
  mixed: "Mixed findings",
  limited: "Limited human evidence",
  indirect: "Indirect evidence",
  unclear: "Benefit not established",
  verify: "Verify product identity",
};

// Only use an in-app observation when the cited outcome has a plausible
// counterpart. Four weeks is a review cadence, not a time to benefit.
const signals = {
  rest: {
    measure: "Morning restedness and sleep duration",
    context: "Sleep schedule, training load and travel",
    guidance:
      "Compare how rested you felt on waking with your recorded sleep. Sleep duration alone cannot measure insomnia.",
  },
  travel: {
    measure: "Morning restedness after travel",
    context: "Time zones, light exposure and bedtime",
    guidance:
      "Compare similar trips. Ordinary nights are a poor comparison for jet lag.",
  },
  knees: {
    measure: "Self-reported knee comfort during comparable sessions",
    context: "Exercise, load, range of motion and recovery time",
    guidance:
      "If useful, note comfort in your journal after the same movement. More reps alone cannot show pain relief.",
  },
  daytime: {
    measure: "Morning restedness after short nights",
    context: "Sleep opportunity, caffeine and training load",
    guidance:
      "Use your morning check-in for context. It does not test attention or performance.",
  },
};

// Keys are the canonical library identities, never a fuzzy product match.
// Topic is what the cited studies examined, including negative results.
const research = new Map(
  [
    ["Garlic extract", "Blood pressure", "specific"],
    ["Ginger root", "Nausea during pregnancy", "specific"],
    ["Turmeric curcumin C3", "Knee pain and stiffness", "limited", "knees"],
    [
      "Glucosamine sulphate 2KCl",
      "Knee symptoms across formulations",
      "mixed",
      "knees",
    ],
    ["N-acetyl-L-cysteine (NAC)", "Respiratory flare-ups", "mixed"],
    [
      "Berberine & cinnamon",
      "Blood glucose with individual ingredients",
      "indirect",
    ],
    ["Vitamin B complex", "Cognitive function", "specific"],
    ["Cocoa flavanols", "Blood pressure", "specific"],
    ["L-tyrosine", "Attention under acute stress", "specific"],
    ["Lysine", "Nutrition in food fortification studies", "indirect"],
    ["Bitter melon", "Blood glucose", "mixed"],
    ["Broccoli sprout extract", "Exposure biomarkers", "indirect"],
    ["Niagen", "NAD+ and insulin sensitivity", "indirect"],
    ["TMG", "Homocysteine", "specific"],
    ["AKG", "Lifespan in worm studies", "indirect"],
    ["CA-AKG", "Aging in animal studies", "indirect"],
    ["Resveratrol", "Insulin sensitivity", "mixed"],
    ["Vitamin D-3", "Bone health and fractures", "specific"],
    [
      "Vitamin K1/K2 (MK4, MK7)",
      "Vitamin K status and calcification",
      "specific",
    ],
    ["Vitamin E", "Long-term disease prevention", "unclear"],
    ["EPA", "Cardiovascular events with prescription EPA", "specific"],
    ["CoQ10 ubiquinol", "Statin-related muscle pain", "unclear"],
    [
      "Calcium magnesium zinc",
      "Bone density with calcium-containing regimens",
      "indirect",
    ],
    ["Taurine", "Blood pressure", "limited"],
    ["Vitamin C", "Collagen markers and cold duration", "specific"],
    ["Lycopene", "Blood pressure with tomato products", "mixed"],
    ["Astaxanthin", "Skin moisture and elasticity", "limited"],
    ["Melatonin", "Jet lag after travel", "specific", "travel"],
    ["Glycine", "Daytime fatigue after restricted sleep", "limited", "daytime"],
    [
      "Magnesium glycinate",
      "Self-reported sleep difficulty",
      "limited",
      "rest",
    ],
    ["Niacin", "Cardiovascular outcomes", "specific"],
    ["Nattokinase", "Arterial changes and blood pressure", "limited"],
    ["Hyaluronic acid", "Skin hydration", "limited"],
    ["Apigenin", "Absorption from food", "indirect"],
    ["Repamycin", "Product identity and study formulation", "verify"],
    ["SIRT6", "Laboratory and animal studies", "verify"],
    [
      "Quercetin with bromelain",
      "Individual ingredients and discomfort",
      "indirect",
    ],
    ["Fisetin", "Cellular markers and aging", "indirect"],
    ["Spermidine", "Memory performance", "mixed"],
    ["Pterostilbene", "Muscle recovery with a combination product", "unclear"],
    ["Glutathione", "Glutathione levels", "mixed"],
    [
      "Lucetin + Zeaxanthin",
      "Eye outcomes in specific study populations",
      "specific",
    ],
    ["Ergothionine (EGT)", "Blood levels and cognition", "indirect"],
    ["PQQ (pyrroloquinoline quinone)", "Memory and attention", "limited"],
    ["Whey protein", "Added protein during resistance training", "specific"],
    ["Creatine monohydrate", "Strength gains with resistance training", "specific"],
  ].map(([name, outcome, evidence, signal]) => [
    name,
    {
      outcome,
      evidence,
      signal: signal ?? null,
      reviewDays: signal && signal !== "travel" ? 28 : null,
      ...signals[signal],
    },
  ]),
);

export function studyGuide(name) {
  return research.get(name);
}
