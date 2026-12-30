# Optional meal photos

**Nutrition → Add food → Meal Photo** estimates what is on a plate. You can add a detail the camera might miss, such as “chicken biryani with raita.” Picking a picture prepares a local preview. Only **Send to OpenAI** sends it for analysis.

## Review before logging

Check the matches and serving sizes. Change a match to a library item or saved food, add missing ingredients, or remove a suggestion. A dish without a usable match or portion blocks saving. For example, if you have a saved recipe for nihari, select it and enter how many servings were on the plate. Oil, sauces and hidden ingredients are especially easy to miss.

Choose the fraction of the plate you ate. It scales every item, so adjust individual amounts when you ate different portions of each dish. The app calculates nutrients from the selected records. Missing nutrients stay unknown. Photo estimates are approximate. Choose **Log meal** or **Plan meal** to save the reviewed entries in one diary update. Cancelling leaves the diary unchanged.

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
