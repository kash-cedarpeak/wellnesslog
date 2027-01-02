# What you can do with WellnessLog

WellnessLog brings exercise, classes, supplement checklists, meditation and short journal entries into one personal record. A class can be a single line. A lift can include every set. The person keeping the log decides where detail is useful.

## Start with Home

Choose a date in the week strip. Use **+** on an activity card to add an entry or start from a template. Open the nine-dot menu to manage templates, browse the libraries or export data. The gear opens preferences.

Home starts with Sleep and Supplements, then Strength, Cardio, Mobility, Recovery, Journal and Meditation.

Choose **+** on Strength or Cardio and turn on **Rest day** for the selected date. Empty cards stay unscheduled until you choose rest. You can rest from either category or both. Use the same switch to undo your choice. Adding a workout clears rest for that category only. Move or remove an existing session before marking its category as resting. The separate **Mark rest day** button still applies to the whole day. Rest markers are included in exports and do not count toward activity goals.

| Card | What to record |
| --- | --- |
| Strength | Exercises, completed sets, weight, reps and form notes |
| Supplements | A one-time list or a recurring schedule with up to five daily windows |
| Cardio | Tennis, walks, runs, cycling and stair climbing |
| Mobility | Pilates, Yoga, Stretch, Tai Chi and Step Mobility. Choose Home or Class for Yoga. Tai Chi and Step Mobility are home only. |
| Recovery | Normatec Legs, Normatec Hips, Venom Back, Cervical Neck Stretch, Sauna, Steam Room and Thai Massage |
| Meditation | Start from the Home + button, choose a method and record duration and a short reflection |
| Sleep | Hours slept and how the sleep felt, recorded on the date you woke up |
| Journal | Multiple timestamped entries with autosave and a choice of Thoughts, Gratitude or Quote |

Choose **Mobility → +** and pick **Step Mobility** for a 10-minute session. Use the bottom step and a handrail for step-ups. Reach with your free arm only after both feet are steady, and do lateral steps on level ground.

In **Plan Mobility**, choose an activity and use **Start from a template** to pick a saved routine for that activity. **No template** lets you build your own. A Pilates class can use your saved Pilates templates. Yoga, Stretch, Tai Chi and Step Mobility also offer 10-minute templates, each with five editable timed exercises. Changing location keeps your exercises.

**Yoga** offers Standing, On your back and Hands and knees. **Stretch** offers Chair and standing, Legs and hips and Back and shoulders. **Tai Chi** offers Foundations and **Step Mobility** offers Stair routine, both at home. See Notes for setup and open an exercise demo for cues. Only try floor routines if you can get down and back up safely.

Strength, Cardio, Mobility and Recovery activities can have a local start time. Leave it blank for an unscheduled time. Templates, repeats and copies preserve it.

Choose **Recovery → +** on Home. Pick an activity and set its minutes. Use **Add another activity** to plan several at once. With a start time, each activity begins when the previous one ends. A start after midnight goes on the next date. Each activity has its own completion, duration and notes.

[View the Recovery picker](docs/media/recovery-picker.png) · [See a three-activity plan](docs/media/recovery-plan.png)

Recovery templates can include several activities. Scheduling one creates individual entries. Earlier records appear under Recovery on past days, in Log and in Progress. A previously grouped session stays together and counts once on its original date, including when edited. No data migration is required.

Choose **Sleep → +** on the day you woke up. Enter hours slept, such as 7.5 for 7h 30m. Pick at least one description. For example, choose **Deep** for depth and **Interrupted** if you remember waking during the night. Select an answer again to clear it. Open a saved entry to edit or delete it. Sleep entries appear in Log and JSON backups. They stay out of workout minutes, training goals, templates and Copy Day.

[View the sleep log](docs/media/sleep-log.png)

The descriptions draw on the [Consensus Sleep Diary](https://pmc.ncbi.nlm.nih.gov/articles/PMC3250369/) and a [morning survey of sleep depth and quality](https://pmc.ncbi.nlm.nih.gov/articles/PMC8636379/). They describe your experience. A manual entry cannot measure [clinical sleep stages](https://www.nhlbi.nih.gov/health/sleep/stages-of-sleep).

Home shows the daily plan. Log shows a dated feed with category filters. Progress compares completed training across 1, 4, 8 or 12 weeks. Choose a completed day on Home and open its daily log to review the details.

## Keep your records

The [self-hosted installation](docs/self-hosting.md) saves entries to PostgreSQL. For a temporary walkthrough, [run the demo](README.md#try-the-demo). It uses the same screens and resets its data on reload.

Open **Health Profile** next to **Home** in the header. **My Health** holds optional information about your goals, medications, allergies, conditions, family history and prior exams. Lab results can be recorded independently.

In **Lab history**, choose **View as table** to compare tests across dates, newest first. Each test and unit has its own row. A dash means no result was recorded. Choose a test name for its chart or a value to edit the reading.

Choose **Add lab results** at the bottom, then choose **Enter manually** or **Upload a report**.

**Enter manually** opens a form for a single collection date. Enter a year, month or full date (YYYY, YYYY-MM or YYYY-MM-DD). Use **Add another test on this date** to save a whole panel together. Leave an unknown unit blank. You can confirm that unit for the matching series later.

**Upload a report** opens a file picker for English PDFs, including scanned pages, or PNG, JPEG or WebP screenshots. Each batch can contain up to 12 pages, 20 MiB and 500 detected readings. The browser downloads the recognition tools from WellnessLog when needed. Files and page previews stay on your device.

The **Report summary** lists detected readings. Choose **View original** to compare them with the report. Text recognition can miss rows, misread decimal points or confuse results with reference ranges. Check dates carefully, especially numeric dates interpreted in US month/day/year order. Choose **Edit** beside a reading to correct it, or uncheck it to skip it. Existing results are protected from replacement. Confirm each page with selected readings, then choose **Save**. Use **Enter manually** for any readings the scan missed. **Cancel** discards the draft.

Select a test and unit to review its history or edit a reading. Dots show measured results, spaced by collection date. Partial dates use the start of the month or year for positioning. Dashed curves span gaps longer than one year. The curves are visual guides and do not add readings. Results with limits such as `<5` appear as text. WellnessLog does not infer clinical significance or convert between lab units.

**Export profile** saves only these details and results. **Import profile** previews the combined records, skips exact duplicates and stops on conflicting values. A full JSON journal backup also includes the profile. Clearing a profile leaves activities, settings, other entries and previous backups intact. Keep both kinds of download private.

**Apps → Exercise library** contains strength exercises, warm-ups, foam rolling and mobility routines. Log Cardio and Recovery through their Home cards.

**Apps → Tennis Drills** groups tennis videos by warm-up, strokes and match play. Choose a thumbnail to play the video or **+** to plan a tennis session. Use **Add drill** inside a tennis session or template to pick more drills. Tennis sessions still appear under Cardio.

Each built-in exercise has one default library group. Users can add other groups without duplicating history. Strength workouts and templates can include Warm-up and Mobility exercises anywhere in the sequence, with their original time or repetition units. Foam roller exercises belong to Mobility. Device sessions remain in Recovery.

Group exercises by the main movement. Rows belong to Back, push-ups and chest presses and flies to Chest, squats, lunges and thrusters to Legs, and planks and burpees to Core. Shoulder presses, rear-delt work and the leg press keep their specific groups. Rowing as a cardio activity stays in Cardio.

Templates are grouped by activity. Each section shows up to five cards per row and wraps to fit smaller screens. The Supplements row starts with Upon Waking, Breakfast, Lunch, Dinner and Evening, followed by any separate lists. Open a window to edit its time and items. **Use once** opens a dated copy without changing the routine.

The daily supplement schedule starts paused. Open **Templates → Supplements → Schedule**, choose a start date and add items only to the windows you use. Each window shows the pill total when every amount includes an explicit count such as `2 capsules`. Otherwise it shows the number of items. Saving or pausing the schedule changes unedited occurrences. A checkoff saves a dated copy. Editing the schedule later leaves that copy intact.

### Supplement history and research

Open a card in **Apps → Supplement library** and use the **In plan** switch to move it between **In Plan** and **Out of Plan**. All switches start off. The list is independent of scheduled times and recorded intake. Changing one leaves the others intact.

Open **Nutrient coverage** from the Supplement library, the **+** on the Supplements card, the Supplements filter in Log, or the Macro plan card in Health Profile. Home and Log open the selected date through today. Other views start with today. **Daily Values** lists all 30 tracked FDA references alongside the amounts from confirmed labels. The list is available before you add any products. A dash means no amount is reported by that source. Select any part of a nutrient row in Daily Values or a bar in Coverage to open foods ranked by amount per serving. Each option shows its contribution to the active goal. Expand **Breakdown** for individual supplement and food amounts. Macro goals appear separately from the FDA references.

Open **Nutrition → Add food** or use the **+** beside Breakfast, Lunch, Dinner or Snacks. Search foods and dishes, select a serving size and enter a quantity, including fractional servings. Choose **Eaten** or **Planned**. Future dates always start as planned. Check the meal item when eaten. Tap the food to edit or remove it, bookmark it in **My Foods**, or repeat a serving from yesterday. Saving a label to My Foods by itself leaves the diary unchanged. Full backups include both lists. Older entries without a meal appear under Other and count as eaten.

In **Enter manually**, paste a public menu item URL into **Restaurant Nutrition Link** below the restaurant name. Choose **Import** to fill in the published nutrition. The link is optional and is only used to look up the food. Select a serving when the page supplies several, then review the name, restaurant, portion and amounts. Add-ons and custom orders may differ. Save to **My Foods** or log a portion. Sodium, cholesterol, sugars and types of fat stay with the food under **All nutrient amounts**. They do not create new Daily Value bars. If the site has no readable label, fill in the amounts directly or go back to **Scan label**.

**Portions** keep the original nutrition per serving. Change **Amount** or **Unit** to update **Your portion** and **All nutrient amounts** immediately. Use **Edit label** to correct the source values. If an individual nutrient weighs more than the serving, check the package before saving. Choose **Use these values per 100 g** only if the label confirms that basis. Use **fl oz** for volume and **oz (weight)** for mass. US label measures use 5 mL per teaspoon, 15 mL per tablespoon, 240 mL per cup, 30 mL per fluid ounce and 28 g per weight ounce. The weight printed on a specific food takes priority. For a conversion between volume and mass, use the food’s own measured equivalent or enter it when prompted. A label such as **1 tsp (5 g)** supplies both. My Foods remembers the unit and conversion. For published menu sizes, pick the exact size before entering the fraction consumed. Separate recipes for different sizes can have different proportions.

**Scan label** reads an English Nutrition Facts photo or screenshot on your device. Use one panel with one column of per-serving amounts. **Scan barcode** reads UPC-A or EAN from a photo or accepts typed digits. A saved match works locally. Choosing **Look up barcode** requests the barcode from [Open Food Facts](https://world.openfoodfacts.org/) ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)). The lookup shares no photo or diary information. Confirm the food, serving basis, units and amounts before saving. Missing amounts are unknown. Correct any mistakes or choose **Enter manually**. Skip any shake already counted as a supplement unless this is an extra serving.

**Daily nutrition** and **Nutrient coverage** count food marked eaten and supplements checked off for the selected date. A label applies even when its library switch is off. Unchecked and skipped doses are excluded. **+ Add food** edits the same diary. Changing a label can change estimates for previous dates without editing intake history.

**Supplement ingredients** shows amounts from checked doses in three groups below the nutrient bars. Botanicals & herbal extracts, Amino acids & derivatives and Other bioactive compounds have no percentage targets in this view. A two-capsule serving contributes half its stated amounts when one capsule is checked. Select an ingredient to see its label or its contributions from multiple products. Powders, extracts and blends remain separate. Unrecognized custom ingredient names appear under Other bioactive compounds.

Micronutrients count when the label supplies amounts. A botanical extract’s weight does not establish its vitamin or mineral content. For whole foods, search the diary for raw garlic, ginger root, ground cinnamon or bitter melon (karela) and enter the portion eaten.

Confirm a product under **Labels** once. Adding it to a schedule or daily list fills in the saved daily quantity and unit. For example, if a serving is 3 caplets and you take 1 per day, the list starts at **1 caplet**. Edit the amount to override it. A number by itself uses the label unit. You can also enter **0.5 servings**.

Blank quantities share the saved daily amount once across the day. If you plan 2 capsules daily and already listed 1 at breakfast, the next window suggests 1 capsule. For split doses, enter each window’s quantity so **Taken only** can count partial days. **Check daily amounts** flags ambiguous splits and mismatched units. A strength such as 500 mg alone cannot tell the app how many capsules you took.

Search includes 5,429 foods with tracked amounts from [USDA FNDDS 2021–2023](https://fdc.nal.usda.gov/download-datasets/). Rebuild the search data with `python3 scripts/build-survey-foods.py FoodData_Central_survey_food_csv_2024-10-31.zip > src/surveyFoods.json`. The Migas entry is a [recipe estimate](https://www.eatright.org/recipes/breakfast/easy-migas-recipe). Restaurant portions and ingredients vary.

Curated food portions use [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets/) values per 100 g scaled to edible weights. Selected portions use NIH tables for [biotin](https://ods.od.nih.gov/factsheets/Biotin-HealthProfessional/), [iodine](https://ods.od.nih.gov/factsheets/Iodine-HealthProfessional/), [chromium](https://ods.od.nih.gov/factsheets/Chromium-HealthProfessional/) and [molybdenum](https://ods.od.nih.gov/factsheets/Molybdenum-HealthProfessional/). [Niacin equivalents](https://ods.od.nih.gov/factsheets/Niacin-HealthProfessional/) include reported tryptophan. Known amounts vary by product and preparation. Rebuild the catalog with `python3 scripts/build-foods.py /path/to/unpacked/sr-legacy-csv > src/foodData.js` using the April 2018 SR Legacy release.

In **Labels**, choose your product from the library or select **Other / custom label**. Check the serving and ingredients against your package. Enter the number of capsules, scoops or other units you plan to take per day. For example, one capsule from a two-capsule serving counts half of each listed amount. The preview shows your daily contribution. Use **Edit label details** for another formulation or a custom product. Entries marked **Enter from your bottle** require manual amounts.

The [product catalog](docs/supplement-strengths.md) records manufacturer sources. Coverage shows nutrients with Daily Values separately from other active ingredients such as creatine or cocoa flavanols. Label snapshots keep the serving and amounts you saved even if the catalog changes. Switching a product out of plan removes its default amount and preserves the label for scheduled or checked doses. Saving a label leaves your supplement schedule and intake history unchanged.

Open **Health Profile → Macro plan** to enter height, weight, birth year, sex for the estimate and usual activity in US or metric units. You can also set up the plan from Nutrient coverage. Save partial measurements at any time. Once complete, the app uses [adult maintenance energy equations](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) with age approximated from the current year. The balanced example allocates 20% of energy to protein, 50% to carbohydrates and 30% to fat within the [adult reference ranges](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html). Grams are rounded after dividing calories by 4, 4 and 9 respectively. It is designed for adults 19 and older maintaining weight. Pregnancy, breastfeeding and medical diets need separate guidance.

Choose **Edit plan** to change the protein, carb and fat percentages. A slider keeps the last adjusted percentage steady where possible and balances the other shares within the adult ranges. The total stays at 100%. Calorie reduction starts at zero. Drag the slider in 25 kcal increments or type a whole number in **Daily target**. You can reduce the plan from estimated maintenance down to the [NIDDK Body Weight Planner minimum](https://www.niddk.nih.gov/bwp) of 1,000 kcal/day, including a smaller final step. If maintenance is already at or below that floor, reductions are disabled. A large reduction or low target triggers a reminder to review the plan. Individual energy needs can be higher than this software limit. The saved setting is the reduction, so the target follows changes in estimated maintenance. **Reset** previews maintenance and the original split. **Save plan** applies the changes. **Cancel** discards the preview.

Nutrient coverage automatically recalculates from saved measurements and plan adjustments. Changes in estimated maintenance carry forward your chosen reduction up to the slider limit. Until the plan is available, protein, carbohydrates and fat use general [FDA Daily Values](https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels), and the energy bar stays hidden. Micronutrients keep their label references. Calories come from reported amounts on labels and logged foods. Missing amounts can understate intake. The comparison cannot establish a deficiency or a safe upper limit. Health profile exports include measurements and macro settings. Use the full journal JSON backup for labels and food logs.

To choose a time, open **Templates → Supplements**, select a window such as **Upon Waking**, then select **Add supplement**. Focus the empty item field to see your planned supplements, or type to search the full library or enter a custom name. Set the time and save. You can schedule the same supplement in more than one window.

Open **Supplements → + → Supplement history** or use **Apps → Supplement library**. Choose a product to see its own history, or search the full history for a custom item. **Intake** lists dated entries through today. Check an item to record it as taken, or choose **Skip** to record an explicit skip. Select **Skipped** again to undo it. Unchecked entries without an explicit skip stay unlogged. A scheduled time is not a verified time of ingestion. Each repeated intake keeps its own status.

**Regimen changes** compares saved daily schedules, including additions, removals, recorded amounts, timing, date ranges, pauses and resumptions. The earliest available plan is a baseline. Older changes may be unavailable. Past checkoffs keep the names and amounts recorded that day. Changing the schedule cannot establish past intake.

The library summarizes the research question and limitations beside each entry’s references. When a journal entry, sleep record or check-in offers relevant context, the guide suggests what to observe and other factors to consider. Four weeks is a suggested time to review records, not a minimum duration or proof a supplement worked. No model or external service receives this history.

## A week in practice

**Sunday · Plan ahead.** Schedule Upper Body at home, a Pilates class and a recovery session. Create a supplement list with the names and amounts you already use. Reuse the list for the coming week. Each occurrence has its own checkboxes.

**Monday · Record what happened.** Check off a set and record the weight once for that set. Change the planned reps in the editor. Add a note about how the session felt. For a class, record the duration without reconstructing every movement.

**Wednesday · Keep the small details.** Mark the supplements you took, log the duration of a meditation and write a thought. Keep personal reflections out of recurring template text because it will be copied to other dates.

**Sunday · Review.** Compare completed training sessions and active minutes. Look at the heaviest completed sets. Review reflections separately. A journal entry or a checked supplement should never inflate a training total.

## Who can see my data?

- Google handles identity. The server associates records with your account. The current server requires Google sign-in, including on a personal installation.
- The operator controls PostgreSQL and backups and can read stored records. Account separation does not provide end-to-end encryption.
- Exercise details show a written cue or a link to the original publisher. The library and workout views load YouTube thumbnails directly as exercises approach the screen. Tap a thumbnail to play. If the image fails, the Play button still works. YouTube and Vimeo players load only on request.
- The supplement library shows each brand alongside its [label strength](docs/supplement-strengths.md) and the quantity it covers. Only the brand name links to Amazon US. These links have no affiliate tags and load no retailer content in WellnessLog. Ratings and popularity informed the selection. Check the current label before buying. Opening a link leaves your plan and pill counts unchanged. Prescription drugs and unspecified ingredients have no shopping links.
- Keep JSON exports private. Restore to an empty account and compare dates, units, templates, notes and completion before retiring an old installation. CSV is for analysis.

WellnessLog tracks personal choices. A supplement tag identifies a research topic. It does not recommend a product, establish a benefit or select a dose.
