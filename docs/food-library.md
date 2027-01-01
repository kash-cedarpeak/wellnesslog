# Food sources and personal recipes

**Daily nutrition** and **Nutrient coverage** count food marked eaten and supplements checked off for the selected day. A planned meal counts once you mark it eaten. Skipped and unchecked doses stay out of the totals. Each bar shows the contribution from food and supplements. The Macro Plan supplies energy and macro targets when available. Other nutrients use FDA Daily Values. A dash indicates an unreported amount. Ingredients without a Daily Value show the amount taken. Select a nutrient to see sources, then use **Back** to return to the same row.

**In plan** organizes the supplement library. It never schedules a supplement. A saved label can fill in a blank quantity on a scheduled dose. For a shake tracked as food, log the shake with the meal and leave it off the supplement schedule.

In **Nutrition → Add food**, search for a generic dish such as a burger or fries and choose the portion. Use **Enter manually** if you have the nutrition facts for a specific order. You can also start with a search result and edit its nutrient amounts.

**Restaurant (optional)** identifies where you ordered a dish. Choose **Save to My Foods** to reuse it without logging a meal. You can keep the same dish from different restaurants, search for the restaurant or dish, then select **Log food** for the amount eaten. You can also bookmark a diary entry. In **Nutrition → My Foods**, search by food, restaurant or both, in any order. Clear the search to see the full list. Personal foods stay in your journal.

Search uses [USDA survey foods](https://fdc.nal.usda.gov/download-datasets/). Adding a restaurant name to an estimate keeps the same nutrition values unless you edit them. Add sides and drinks separately.

- [Migas](https://www.eatright.org/recipes/breakfast/easy-migas-recipe) uses a one-cup estimate. [Beef nihari](https://www.teaforturmeric.com/easy-instant-pot-nihari-pakistani-beef-stew/) uses a quarter of the published recipe. A restaurant bowl can differ substantially.

## My Recipes

Choose **Nutrition → My Recipes → New recipe**. Enter the yield and add ingredients for the entire batch. Use **Import from URL** for a public HTTPS page with structured Recipe data. The signed-in app fetches the page on the server and opens an unsaved preview with the name, yield, ingredients, available nutrition and cooking steps. Saving also keeps the source link shown in the editor. Auto-import removes fragments and query parameters except numeric recipe IDs. Review the link or clear it before saving. The page itself is discarded. If a site blocks imports or lacks structured ingredients, use **Import list** for a pasted list, a plain text file with one ingredient per line or a Recipe JSON/JSON-LD file with a recipeIngredient array. Pasted lists and files are parsed locally and also work in the offline demo.

If the recipe provides calories explicitly for one serving and a clear yield, review the nutrition shown above the ingredients. **Save recipe** keeps the ingredient list and these per-serving values together. One serving uses the displayed values directly. Missing nutrients stay blank.

To change the yield or ingredients, select **Calculate from ingredients instead**. Once you edit the ingredients or yield, the original nutrition no longer applies. If the page has no usable per-serving values, you start in this mode. Use **Save draft** to keep unfinished work in My Recipes. Choose **Continue** to resume matching. Drafts stay out of food search and the diary. Select the food and check the unit and amount for each line. A weight is converted only when the selected serving has a known weight. If you make four servings and eat half of one, set the yield to 4 and log 0.5 servings.

Open a saved recipe to see **Cooking steps**, **Ingredients**, the original page and your notes. Choose **Edit recipe** to change the instructions, add or reorder steps or write **My notes**. Earlier imports did not save the original link or instructions. Open **Cooking steps**, paste the original HTTPS recipe link, choose **Import steps**, review the directions and select **Save recipe**. This leaves your ingredients, yield and nutrition intact. If a page lacks structured directions, add steps manually. You can keep up to 60 steps with 2,000 characters per step and 12,000 total. Personal notes allow 1,500 characters. Only saving updates your copy.

Use **Log serving** or the **+** beside the recipe to log a portion. The food diary keeps a nutrition snapshot without the cooking steps, source link or notes. Edits to instructions alone do not recalculate nutrition.

Your profile stores the recipe name, yield, optional cooking details and either the ingredient portions or the import lines and review progress, including any selected nutrition facts. A recipe may contain up to 50 ingredients. The profile holds up to 50 recipes and 300 ingredients total. Only reported nutrients are summed, so totals may be incomplete. Logged meals keep their original per-serving values after recipe edits or removal.

When reviewing a meal photo in Nutrition, optionally save the corrected full plate as one recipe serving. Logging a share is a separate action. A saved recipe can be found by name in food search or selected during later reviews. Confirm the number of servings. No image, description or raw import is saved in a recipe.
