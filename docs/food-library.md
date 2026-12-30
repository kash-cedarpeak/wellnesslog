# Food sources and personal recipes

In **Nutrition → Add food**, search for a generic dish such as a burger or fries and choose the portion. Use **Enter manually** if you have the nutrition facts for a specific order. You can also start with a search result and edit its nutrient amounts.

**Restaurant (optional)** identifies where you ordered a dish. Choose **Save to My Foods** to reuse it without logging a meal. You can keep the same dish from different restaurants, search for the restaurant or dish, then select **Log food** for the amount eaten. You can also bookmark a diary entry. In **Nutrition → My Foods**, search by food, restaurant or both, in any order. Clear the search to see the full list. Personal foods stay in your journal.

Search uses [USDA survey foods](https://fdc.nal.usda.gov/download-datasets/). Adding a restaurant name to an estimate keeps the same nutrition values unless you edit them. Add sides and drinks separately.

- [Migas](https://www.eatright.org/recipes/breakfast/easy-migas-recipe) uses a one-cup estimate. [Beef nihari](https://www.teaforturmeric.com/easy-instant-pot-nihari-pakistani-beef-stew/) uses a quarter of the published recipe. A restaurant bowl can differ substantially.

## My Recipes

Choose **Nutrition → My Recipes → New recipe**. Enter the yield and add ingredients for the entire batch. Use **Import from URL** for a public HTTPS page with structured Recipe data. The signed-in app fetches the page on the server, extracts the name, yield and ingredient list, and opens an unsaved draft. The URL and page are not saved. If a site blocks imports or lacks structured ingredients, use **Import list** for a pasted list, a plain text file with one ingredient per line or a Recipe JSON/JSON-LD file with a recipeIngredient array. Pasted lists and files are parsed locally and also work in the offline demo. Select the food and check the unit and amount for each line. A weight is converted only when the selected serving has a known weight. If you make four servings and eat half of one, set the yield to 4 and log 0.5 servings.

Saving a recipe writes its name, yield and reviewed food portions to the profile. A recipe may contain up to 50 ingredients. The profile holds up to 50 recipes and 300 ingredients total. Only reported nutrients are summed, so totals may be incomplete. Logged meals keep their original per-serving values after recipe edits or removal.

When reviewing a meal photo in Nutrition, optionally save the corrected full plate as one recipe serving. Logging a share is a separate action. A saved recipe can be found by name in food search or selected during later reviews. Confirm the number of servings. No image, description or raw import is saved in a recipe.
