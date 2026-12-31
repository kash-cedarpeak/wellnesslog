# Optional meal photos

**Nutrition → Add food → Meal Photo** estimates what is on a plate. You can add a detail the camera might miss, such as “chicken biryani with raita.” Picking a picture prepares a local preview. Only **Send to OpenAI** sends it for analysis.

## Reading an estimate

One photo request can return a recognized name, generic equivalent, preparation, portion, likely ingredients and rough energy and macros per 100 g. A longer response can cost more. The initial request includes only the image and optional description. Personal matches are resolved on your device.

- **Saved nutrition** uses your selected recipe or food. The portion still needs review.
- **Estimated nutrition** uses a catalog entry, a similar food or a breakdown of ingredients. For a mixed dish, check the estimated ingredient weights under **Review the plate** and adjust them in **Refine estimate**. The app counts the dish once. It never totals an incomplete list of ingredients as the entire dish.
- **AI estimate** appears when the app cannot establish a usable match or complete ingredient breakdown. Review the weight and macros and check the confirmation before logging. Unavailable nutrients are unknown.

These labels describe the evidence behind the numbers. **Check estimate** also flags uncertainty about the identification or portion. If neither a usable estimate nor a portion is available, choose a food or enter the weight yourself.

**Remember this match** immediately saves the recognized name and a reference to the selected food in your profile, independently of logging. It stores no image, description or portion estimate. The next scan of that name uses the current food data and a new portion. Uncheck it or open **Remembered matches** on the photo picker and choose **Forget**. You can keep up to 100 matches. Missing or ambiguous references fall back to ordinary matching. For a custom blend, save a recipe first and match it by name.

[Run the offline benchmark](meal-photo-benchmark.md) to check matching and evaluate new results against independent references.

## Review before logging

Check the matches and serving sizes. Change a match to a library item or saved food, add missing ingredients, or remove a suggestion. A dish without a usable match or portion blocks saving. Oil, sauces and hidden ingredients are especially easy to miss.

Meal Photo checks My Recipes, My Foods and the full USDA catalog on your device before limiting the suggestions. A single exact personal match takes priority. For unclear matches, check the food name, source and portion before logging. When the scan includes grams, check the weight shown. Cups can only be converted when the matched food has a cup weight. If the amount is missing, choose a labeled portion or enter a weight. For naan, the listed piece is a quarter of a 10-inch bread. A whole 10-inch naan is a separate option. A per-100-gram reference does not count toward the meal until you select a portion. If the app offers a base food for a variation such as garlic naan, check it and add any extras separately.

For Margherita pizza, Meal Photo can estimate nutrition from USDA cheese pizza. Check the reference under the match and use **Change** to choose another crust. If a weight is missing, select the slices or whole pizza on the plate before choosing your share. For other unlisted variations, the app can offer a simpler food such as pancakes for blueberry pancakes. Select a base only if it fits and account for any extras.

If a saved food or recipe is the only result, a shorter dish name can match a whole phrase in its title. For example, “haleem” can match “Easy Pakistani Haleem Recipe (Instant Pot)”. When several titles could fit, choose one to see its nutrition. A selected recipe starts at **one serving** for the full plate. Check the recipe name and edit **Servings** if needed. This is a starting portion, not a weight measured from the photo. Recipes without a known serving weight cannot be converted from grams or cups. My Foods starts at one editable saved portion unless the scan and label share a known measure, such as grams or cups. A half plate scales the chosen amount once.

Choose the fraction of the plate you ate. It scales every item, so adjust individual amounts when you ate different portions of each dish. The app calculates nutrients from the selected records. Missing nutrients stay unknown. Photo estimates are approximate. Choose **Log meal** or **Plan meal** to save the reviewed entries in one diary update. Cancelling leaves the diary unchanged.

## Refine estimate

Select the dish and describe the change. For example, “approximately two cups” scales a food using its own cup weight. Grams, ounces, listed servings and plate fractions such as “I ate half” are handled on the device. An unqualified portion describes the full serving. “I ate two cups” specifies the amount consumed at the current plate share. Use a listed measure when a cup weight is unavailable.

The original photo total remains available for comparison. For a recognized exchange like “more rice and less chicken” in chicken biryani, **Preview change** starts with a small swap (about 5% of the portion). Adjust the slider before applying. For a reviewed recipe this moves weight between existing ingredients. For a whole dish it applies the difference between reference foods to the current estimate. The actual quantity of chicken in the photo is unknown.

**Cooking fat** starts with the existing estimate as Regular. Light and Rich shift it by up to a teaspoon of cooking fat per 375 g or per listed serving. Choosing a different level always starts from Regular. Review individual weights to account for oil already in a sauce. Check the warnings before applying a large change or a result that conflicts with your request.

**Estimated range** shows what changes when photo portions vary by 20%, cup estimates vary by 10%, or cooking fat varies between Light and Rich. Weighed portions keep a fixed weight. These are illustrative scenarios. The recipe can differ enough to put the actual values outside the displayed range. Only the selected estimate counts toward the diary.

For a full breakdown, choose **Suggest ingredients**. The app matches common synonyms to food records, shows the database name for review and leaves ambiguous ingredients for you to select. **Send text to OpenAI** shares only that dish name, portion, its existing ingredient names and amounts, and the correction. Leave private details out of the text. The photo stays on the device during corrections. You can also enter ingredients manually. OpenAI can suggest ingredient weights, ask for clarification, replace a food or propose a side. Review each database match, including cooking fats and preparation methods. The app uses its food library to calculate nutrients. Missing values and visual estimates remain uncertain.

An ingredient breakdown replaces the selected dish. Its starting amounts scale to the known weight of that dish. Editing weights changes the total unless you choose to scale them back. Compare your share, select **Use estimate**, then review the plate before logging. **Undo refinement** restores the previous plate, including its share. A saved full-plate recipe contains the individual ingredients. The diary counts the adjusted dish once.

Each successful scan with food allows three optional text requests for 30 minutes, including retries. Each request can incur provider charges. These use a separate allowance from the 10 daily photos. A random review identifier, account key, expiry and remaining count live only in the serving process. Restarting the process ends open reviews. Multi-instance installations need session affinity for follow-ups. Manual editing and on-device portion corrections remain available.

## Enable on your server

The operator supplies and pays for an OpenAI API key. All authorized users of that installation share its API billing. No key is required for other features, including daily summaries, food search, manual logging and on-device package scans.

1. Limit sign-in to permitted participants using the [allowlist](self-hosting.md#private-sign-in). Check existing sessions before enabling a paid feature.
2. Create a dedicated API project with access to [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini). Review the [provider's data controls](https://developers.openai.com/api/docs/guides/your-data/), leave training data sharing disabled and set provider usage alerts and rate limits.
3. Set `WELLNESSLOG_MEAL_API_KEY` only in the Go service's protected environment. The standard installation reads `/etc/wellnesslog/app.env`. Keep the key out of source code, browser builds, logs and support messages.
4. Restart the service and refresh the app. To disable scanning, remove the variable and restart. An invalid key will show the button but fail during analysis.

Each account can submit up to 10 meal photos per UTC day across devices and servers sharing the database. The allowance resets at midnight UTC. Once the app validates a photo and reserves an analysis attempt, it counts even if the provider fails or the user cancels. Choosing a file, invalid images, local label scans, barcode lookups and busy-server rejections do not use the allowance. Each server allows four concurrent requests. These controls do not cap installation-wide costs.

Run the normal database migration before enabling this version. The meal_scan_usage table stores one opaque account identifier, UTC date and count per scanning account. The scanner declines requests if the database cannot confirm an allowance. Each submission makes one request with a 30-second timeout and no automatic retries.

## Privacy

The browser resizes the image to at most 1024 pixels on its longest edge. The server re-encodes the JPEG to discard metadata and sends it with the optional food description. Keep faces and identifying information out of both. Account details, health history and diary entries are excluded. The server requests `store: false`. Provider safety logs can retain content for up to 30 days by default, with exceptions under the provider's policies. Cancelling cannot recall a submitted request.

WellnessLog keeps no copy of the image, description or raw response. Keep request bodies out of proxy and tracing logs. Review applicable privacy obligations before using the service in an institutional program.
