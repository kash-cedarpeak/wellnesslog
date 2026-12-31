# Checking Meal Photo estimates

From the repository root with Node 24, run `node scripts/benchmark-meal-photo.mjs`. This is an offline replay. It reads no accounts, does not send images and requires no API key.

The 20 examples in `tests/fixtures/meal-photo.json` are simulated responses for the same menu. Each case runs first with just its name and portion, then with the available equivalent, ingredients or fallback macros. Checks compare selected food IDs or complete ingredient sets. For ambiguous dishes the expected result is a choice, with a suitable entry in the first three suggestions. A fallback case tests the review path, not whether the model guessed the correct calories. The component suite also runs these checks.

## Independent evaluation

Keep new evaluation dishes separate from the cases used to design matching rules. Include mixed dishes, regional names, alternative preparations, package labels, hidden fats, dietary variants, partial portions and unfamiliar names. Before evaluating, record acceptable IDs, cases requiring clarification and a weighed reference from the recipe or label. For camera evaluation, track incorrect recognition and empty scans separately. Measure actual portions and macro totals independently of the model and catalog predictions.

Use `node scripts/benchmark-meal-photo.mjs /path/to/local-results.json` with a private JSON array of individual scan results, one per dish. Do not commit real photos, personal notes or account exports. The report prints dish names. Each object can contain the following fields.

- `name`, `grams`, `cups`, `uncertain`, `equivalent`, `preparation`, `ingredients` and `per100` as returned by the scanner. Use the full edible portion, before applying a share.
- `expected` as an array of USDA IDs for a single match or all ingredients. Use `"ai"`, `"portion"`, or `"missing"` for cases intentionally exercising those paths. Alternatively use `choices` with acceptable IDs for cases requiring a selection.
- `reference` with independently measured `grams`, `calories`, `protein`, `carbs` and `fat` for the full portion. Omit unavailable fields.

## Reading the results

- Compare **withEstimate** to **byName**. **ai** is a subset needing explicit review. **review** needs a choice or amount. **missing** has neither a match nor suggestions.
- **wrongAuto / autoScored** counts incorrect automatic catalog or ingredient matches among scored automatic selections. **top3 / choicesScored** measures retrieval on cases that should ask for a choice.
- **medianAbsolutePercentError** reports each nutrient separately for available, positive references. **fixedWeightCalories** substitutes the reference weight for the predicted weight on gram-based entries. Compare it with ordinary calorie error on the same cases to distinguish portion mistakes from food selection mistakes. A missing median means there is no independent measurement.
- The runner exits unsuccessfully on an unexpected match or missing expected action. Track missing results alongside error rates to avoid overstating performance by excluding hard dishes.

The design goals are 95% coverage, fewer than 5% wrong automatic selections and less than 20% median absolute calorie error on representative independently measured meals. Replay tests alone cannot establish those rates.
