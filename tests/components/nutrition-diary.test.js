import "./dialog.js";
import {afterEach, expect, test, vi} from "vitest";
import {cleanup, render, screen, fireEvent, waitFor, within} from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Nutrition from "../../src/Nutrition.svelte";
import {loadSurvey, searchFoods, withPortion} from "../../src/foodCatalog.js";
import {validFoodLog} from "../../src/nutrition.js";

afterEach(()=>{cleanup();vi.unstubAllGlobals()});
const btn=name=>screen.getByRole("button",{name});
const today="2026-05-04";
async function open(profile={}){
  const rows={};
  const saveProfileField=vi.fn();
  const foodJournal={
    read:async(from,to)=>Object.values(rows).filter(r=>r.id>=from&&r.id<=to),
    supplements:async()=>[],
    write:vi.fn(async(body,version)=>{
      if(!validFoodLog(body))throw Error("Invalid entry");
      rows[body.id]={id:body.id,body,version:version+1};
      return version+1;
    })
  };
  const view=render(Nutrition,{today,profile,entries:[],foodJournal,saveProfileField,library:vi.fn(),labelsPage:vi.fn()});
  await screen.findByRole("button",{name:"Add to Lunch"});
  return {view,rows,saveProfileField,write:foodJournal.write,user:userEvent.setup()};
}

test("survey dishes convert portion weights and expose a 100 g option",async()=>{
  const survey=await loadSurvey();
  expect(survey.length).toBeGreaterThan(5400);
  const [{food}]=searchFoods("chicken biryani",survey);
  expect(withPortion(food).nutrients.calories).toBeCloseTo(203.84);
  const byWeight=withPortion(food,food.portions.length-1);
  expect(byWeight.grams).toBe(100);
  expect(byWeight.nutrients).toEqual(food.per100);
});

test("planned food only contributes to eaten totals when checked, bookmarks do not duplicate entries",async()=>{
  const {user,rows,write,saveProfileField,view}=await open();
  await user.click(btn("Add to Lunch"));
  await user.click(btn(/^Migas/));
  expect(write).not.toHaveBeenCalled();
  await user.click(btn("Planned"));
  await user.click(btn("Plan food"));
  const entry=rows[today].body.items[0];
  expect(entry).toMatchObject({meal:"Lunch",origin:"Recipe estimate",planned:true});
  const protein=()=>screen.getByText("Protein").parentElement.textContent;
  expect(protein()).toContain("Protein 0 / 50 g");
  await user.click(screen.getByRole("checkbox",{name:"Migas eaten"}));
  await waitFor(()=>expect(protein()).toContain("Protein 14 / 50 g"));
  await user.click(btn("Save Migas to My Foods"));
  const [key,savedFoods]=saveProfileField.mock.lastCall;
  expect(key).toBe("savedFoods");
  expect(savedFoods[0].planned).toBeUndefined();
  await view.rerender({profile:{savedFoods}});
  await user.click(btn("My Foods"));
  await user.click(btn("Add Migas"));
  await fireEvent.input(screen.getByLabelText("Date"),{target:{value:"2026-05-05"}});
  await user.click(btn("Plan food"));
  expect(rows["2026-05-05"].body.items).toEqual([entry]);
  expect(rows[today].body.items).toHaveLength(1);
  expect(screen.queryByRole("checkbox",{name:"Migas eaten"})).toBeNull();
});

test("barcode lookup requires confirmation, then allows corrections and saving without logging",async()=>{
  const {user,saveProfileField,write}=await open();
  const code="012345678905";
  const fetch=vi.fn(async()=>({ok:true,json:async()=>({product:{
    product_name:"Test shake",code,serving_size:"1 bottle",nutriments:{proteins_serving:24}
  }})}));
  vi.stubGlobal("fetch",fetch);
  await user.click(btn("Add food"));
  await user.click(btn("Scan barcode"));
  await user.type(screen.getByLabelText("Barcode number"),code);
  expect(fetch).not.toHaveBeenCalled();
  await user.click(btn("Look up barcode"));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.lastCall[1]).toMatchObject({credentials:"omit",referrerPolicy:"no-referrer"});
  await user.click(await screen.findByRole("button",{name:"Edit label"}));
  const protein=screen.getByLabelText("Protein (g)");
  expect(protein.value).toBe("24");
  await fireEvent.input(protein,{target:{value:"25"}});
  await user.click(btn("Save to My Foods"));
  expect(saveProfileField.mock.lastCall[1][0]).toMatchObject({barcode:code,nutrients:{protein:25}});
  expect(write).not.toHaveBeenCalled();
});

test("save a dish without logging, then find and log the right restaurant",async()=>{
  const {user,view,saveProfileField,write,rows}=await open();
  let savedFoods=[];
  for (const restaurant of ["East Cafe","West Cafe"]) {
    await user.click(btn("Add food"));
    const picker=within(screen.getByRole("dialog",{name:"Add food"}));
    await user.click(picker.getByRole("button",{name:/^Migas/}));
    await user.type(screen.getByLabelText("Restaurant (optional)"),restaurant);
    await user.click(btn("Save to My Foods"));
    savedFoods=saveProfileField.mock.lastCall[1];
    await view.rerender({profile:{savedFoods}});
  }
  expect(savedFoods).toHaveLength(2);
  expect(write).not.toHaveBeenCalled();
  const search=screen.getByRole("searchbox",{name:"Search by food or restaurant"});
  await user.type(search,"café EAST mig");
  expect(btn("Add Migas · East Cafe")).toBeTruthy();
  expect(screen.queryByRole("button",{name:"Add Migas · West Cafe"})).toBeNull();
  await user.type(search," zzz");
  expect(screen.getByText("No saved foods match your search.")).toBeTruthy();
  await user.click(btn("Clear search"));
  expect(btn("Add Migas · West Cafe")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(btn("Food diary"));
  await user.click(btn("Add to Lunch"));
  await user.click(within(screen.getByRole("dialog",{name:"Add food"})).getByRole("button",{name:"My Foods"}));
  await user.type(screen.getByLabelText("Find a food"),"West Cafe");
  expect(screen.queryByRole("button",{name:/^Migas · East Cafe/})).toBeNull();
  await user.click(btn("Results"));
  await user.click(btn(/^Migas · West Cafe/));
  expect(screen.getByLabelText("Restaurant (optional)").value).toBe("West Cafe");
  await user.click(btn("Log food"));
  expect(rows[today].body.items[0]).toMatchObject({name:"Migas",meal:"Lunch",
    restaurant:"West Cafe",servings:1,nutrients:{calories:262}});
  expect(btn("Remove Migas · West Cafe from My Foods")).toBeTruthy();
});

test("ingredient review and serving changes create a reusable recipe with independent diary snapshots",async()=>{
  const {user,view,rows,saveProfileField,write}=await open();
  await user.click(btn("My Recipes"));
  await user.click(btn("New recipe"));
  await user.type(screen.getByLabelText("Recipe name"),"Weekend brunch");
  await fireEvent.input(screen.getByLabelText("Servings made"),{target:{value:"2"}});
  await user.click(btn("Import list"));
  await user.type(screen.getByLabelText("Ingredient list"),"3 cups Migas");
  await user.click(btn("Review ingredients"));
  expect(btn("Save draft").disabled).toBe(false);
  await user.click(btn(/^3 cups Migas/));
  await user.click(btn(/^Migas/));
  await user.click(btn("Use ingredient"));
  expect(screen.getByText("393 kcal per serving")).toBeTruthy();
  await user.click(btn("Save recipe"));
  const [key,recipes]=saveProfileField.mock.lastCall;
  expect(key).toBe("recipes");
  expect(recipes[0]).toMatchObject({name:"Weekend brunch",makes:2,items:[{portion:"1 cup",servings:3}]});
  expect(write).not.toHaveBeenCalled();
  await view.rerender({profile:{recipes}});
  await user.click(btn("Add Weekend brunch"));
  await user.click(btn("Log food"));
  expect(rows[today].body.items[0]).toMatchObject({name:"Weekend brunch",servings:1,nutrients:{calories:393,protein:21}});
  await user.click(btn("My Recipes"));
  await user.click(btn("Edit Weekend brunch"));
  await fireEvent.input(screen.getByLabelText("Migas servings"),{target:{value:"2"}});
  await user.click(btn("Save recipe"));
  expect(saveProfileField.mock.lastCall[1][0].items[0].servings).toBe(2);
  expect(recipes[0].items[0].servings).toBe(3);
  expect(rows[today].body.items[0].nutrients.calories).toBe(393);
});

test("Nutrition owns macro setup and measurement edits, preserving saved health data",async()=>{
  const {user,view,saveProfileField}=await open();
  expect(screen.queryByRole("region",{name:"Macro plan"})).toBeNull();
  await user.click(btn("Previous day"));
  await user.click(btn("Macro Plan"));
  expect(btn("Macro Plan").getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByLabelText("Diary date")).toBeNull();
  expect(screen.queryByRole("button",{name:"Add food"})).toBeNull();
  expect(screen.queryByText("Daily nutrition")).toBeNull();
  expect(btn("Nutrient coverage")).toBeTruthy();
  await user.click(btn("Food diary"));
  expect(screen.getByLabelText("Diary date").value).toBe("2026-05-03");
  await user.click(btn("Macro Plan"));
  await user.click(btn("Set up macro plan"));
  await user.type(screen.getByLabelText("Height (ft)"),"5");
  await user.type(screen.getByLabelText("Inches"),"6");
  await user.type(screen.getByLabelText("Weight (lb)"),"150");
  await user.click(btn("Metric"));
  expect(screen.getByLabelText("Height (cm)").value).toBe("167.64");
  await user.type(screen.getByLabelText("Year of birth"),"1986");
  await user.selectOptions(screen.getByLabelText("Sex for estimate"),"Female");
  await user.selectOptions(screen.getByLabelText("Usual activity"),"Low active");
  expect(screen.getByText("111 g")).toBeTruthy();
  await user.click(btn("Save measurements"));
  expect(saveProfileField.mock.lastCall[1].weightKg).toBe("68.038855");
  expect(saveProfileField.mock.lastCall[0]).toBe("health");
  const health={...saveProfileField.mock.lastCall[1],goals:"Keep this note"};
  await view.rerender({profile:{health}});
  expect(screen.getAllByText(/111 g/).length).toBeGreaterThan(0);
  await user.click(btn("Edit measurements"));
  const weight=screen.getByLabelText("Weight (lb)");
  await user.clear(weight);
  await user.type(weight,"160");
  await user.click(btn("Save measurements"));
  expect(saveProfileField.mock.lastCall[1]).toEqual({...health,weightKg:"72.574779"});
  expect(health.weightKg).toBe("68.038855");
});

test("a recipe URL is retained only on save and never logs food automatically",async()=>{
  const {user,saveProfileField,write}=await open();
  const url="https://recipes.example/migas";
  const fetch=vi.fn(async()=>new Response(JSON.stringify({"@type":"Recipe",name:"Brunch",recipeYield:"2 servings",recipeIngredient:["3 cups Migas"]})));
  vi.stubGlobal("fetch",fetch);
  await user.click(btn("My Recipes"));
  await user.click(btn("New recipe"));
  await user.click(btn("Import from URL"));
  await user.type(screen.getByLabelText("Recipe URL"),url);
  await user.click(btn("Import recipe"));
  expect(fetch.mock.calls[0][0]).toEqual("/api/nutrition/recipe");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({url});
  expect(screen.getByLabelText("Recipe name").value).toBe("Brunch");
  expect(screen.getByLabelText("Servings made").value).toBe("2");
  expect(btn("Save draft").disabled).toBe(false);
  expect(saveProfileField).not.toHaveBeenCalled();
  await user.click(btn(/^3 cups Migas/));
  await user.click(btn(/^Migas/));
  await user.click(btn("Use ingredient"));
  await user.click(btn("Save recipe"));
  expect(saveProfileField.mock.lastCall[1][0].items[0].servings).toBe(3);
  expect(saveProfileField.mock.lastCall[1][0].sourceUrl).toBe(url);
  expect(write).not.toHaveBeenCalled();
});

test("existing recipes can import only steps, personalize and reopen without affecting nutrition or the diary",async()=>{
  const recipe={name:"My soup",makes:5,items:[],review:[{line:"1 cup peas"}],perServing:{calories:385}};
  const {user,saveProfileField,view,write,rows}=await open({recipes:[recipe]});
  const url="https://food.example/soup";
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({"@type":"Recipe",name:"Different",recipeYield:"12",
    recipeIngredient:["1 pound beef"],recipeInstructions:["Prep","Simmer."]}))));
  await user.click(btn("My Recipes"));
  await user.click(btn(/^My soup/));
  expect(screen.getByText("1 cup peas")).toBeTruthy();
  await user.click(btn("Cooking steps"));
  expect(screen.getByText(/No source link was saved/)).toBeTruthy();
  await user.type(screen.getByLabelText("Source link"),url);
  await user.click(btn("Import steps"));
  await screen.findByDisplayValue("Simmer.");
  await user.type(screen.getByLabelText("My notes"),"Less salt");
  await user.click(btn("+ Add step"));
  await user.type(screen.getByLabelText("Step 3"),"Toast spices.");
  await user.click(btn("Move step 3 up"));
  await user.click(btn("Remove step 1"));
  await user.type(screen.getByLabelText("Step 2")," Serve.");
  expect(saveProfileField).not.toHaveBeenCalled();
  await user.click(btn("Save recipe"));
  const recipes=saveProfileField.mock.lastCall[1];
  expect(recipes).toEqual([{...recipe,sourceUrl:url,steps:["Toast spices.","Simmer. Serve."],notes:"Less salt"}]);
  expect(recipe).not.toHaveProperty("steps");
  await view.rerender({profile:{recipes}});
  await user.click(btn(/^My soup/));
  expect(screen.getByRole("link",{name:/Original recipe/}).getAttribute("href")).toBe(url);
  expect(screen.getByText("Less salt")).toBeTruthy();
  expect(screen.getByText("Simmer. Serve.")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(btn("Log serving"));
  expect(screen.queryByLabelText(/Restaurant/)).toBeNull();
  expect(screen.queryByText("1 serving per serving")).toBeNull();
  await user.click(btn("Edit nutrient amounts"));
  expect(screen.queryByLabelText(/Restaurant/)).toBeNull();
  await user.click(btn("Log food"));
  const entry=rows[today].body.items[0];
  expect(entry.nutrients).toEqual(recipe.perServing);
  for(const key of ["restaurant","sourceUrl","notes","steps"])expect(entry).not.toHaveProperty(key);
});

test("review published facts, save a long recipe and log exactly one serving",async()=>{
  const {user,saveProfileField,write,view,rows}=await open();
  const lines=["1/4 cup chana dal",...Array.from({length:37},(_,i)=>"Ingredient "+(i+2))];
  const data={"@type":"Recipe",name:"Haleem",recipeYield:"5",recipeIngredient:lines,recipeInstructions:["Soak.","Cook."],
    nutrition:{servingSize:"1 serving",calories:"385 kcal",proteinContent:"25 g",carbohydrateContent:"29 g",fatContent:"19 g",fiberContent:"8 g"}};
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify(data))));
  await user.click(btn("My Recipes"));
  await user.click(btn("New recipe"));
  await user.click(btn("Import from URL"));
  await user.type(screen.getByLabelText("Recipe URL"),"https://example.org/recipe");
  await user.click(btn("Import recipe"));
  expect(screen.getByText("385 kcal per serving")).toBeTruthy();
  expect(screen.getByLabelText("Servings made").disabled).toBe(true);
  expect(saveProfileField).not.toHaveBeenCalled();
  await user.click(btn("Calculate from ingredients instead"));
  expect(screen.getByText("0 of 38 ingredients matched")).toBeTruthy();
  await user.click(btn("Use recipe nutrition"));
  await user.click(btn("Save recipe"));
  const recipes=saveProfileField.mock.lastCall[1];
  expect(recipes[0].review.map(r=>r.line)).toEqual(lines);
  expect(recipes[0].makes).toBe(5);
  expect(recipes[0].steps).toEqual(["Soak.","Cook."]);
  expect(recipes[0].sourceUrl).toBe("https://example.org/recipe");
  expect(write).not.toHaveBeenCalled();
  await view.rerender({profile:{recipes}});
  await user.click(btn("Edit Haleem"));
  expect(screen.getByText("Ingredient 38")).toBeTruthy();
  await user.click(btn("Cancel"));
  await user.click(btn("Add Haleem"));
  expect(screen.queryByLabelText(/Restaurant/)).toBeNull();
  await user.click(btn("Log food"));
  expect(rows[today].body.items[0].nutrients).toEqual({calories:385,protein:25,carbs:29,fat:19,fiber:8});
});

test("draft preserves order and partial matches until the last ingredient is reviewed",async()=>{
  const {user,saveProfileField,write,view}=await open();
  await user.click(btn("My Recipes"));
  await user.click(btn("New recipe"));
  await user.type(screen.getByLabelText("Recipe name"),"Breakfast");
  await user.click(btn("Import list"));
  await user.type(screen.getByLabelText("Ingredient list"),"1 cup Migas{Enter}2 cups Migas");
  await user.click(btn("Review ingredients"));
  await user.click(btn("Match next ingredient"));
  await user.click(btn(/^Migas/));
  await user.click(btn("Use ingredient"));
  await user.click(btn("Save draft"));
  const recipes=saveProfileField.mock.lastCall[1];
  expect(recipes[0]).toMatchObject({items:[],review:[{servings:1},{line:"2 cups Migas"}]});
  await view.rerender({profile:{recipes}});
  expect(screen.queryByRole("button",{name:"Add Breakfast"})).toBeNull();
  await user.click(btn("Continue Breakfast"));
  expect(screen.getByText("1 of 2 ingredients matched")).toBeTruthy();
  await user.click(btn("Match next ingredient"));
  await user.click(btn(/^Migas/));
  await user.click(btn("Use ingredient"));
  await user.click(btn("Save recipe"));
  const [recipe]=saveProfileField.mock.lastCall[1];
  expect(recipe.items.map(item=>item.servings)).toEqual([1,2]);
  expect(recipe.review).toBeUndefined();
  expect(write).not.toHaveBeenCalled();
});

test("unsupported recipe pages can fall back to pasted ingredients without losing edits",async()=>{
  const {user}=await open();
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(null,{status:422})));
  await user.click(btn("My Recipes"));
  await user.click(btn("New recipe"));
  await user.type(screen.getByLabelText("Recipe name"),"Breakfast");
  await user.click(btn("Import from URL"));
  await user.type(screen.getByLabelText("Recipe URL"),"https://recipe.example/");
  await user.click(btn("Import recipe"));
  expect(screen.getByRole("alert").textContent).toMatch(/ingredient list/);
  await user.click(btn("Import list"));
  await user.type(screen.getByLabelText("Ingredient list"),"2 eggs");
  await user.click(btn("Review ingredients"));
  expect(screen.getByLabelText("Recipe name").value).toBe("Breakfast");
  expect(btn(/^2 eggs/)).toBeTruthy();
});

test("a menu link offers published portions and requires review before logging",async()=>{
  const {user,saveProfileField,write}=await open();
  const small={name:"Soup",restaurant:"Cafe",portion:"1 cup",nutrients:{calories:90},menuFacts:{sodium:180}};
  const large={...small,portion:"1 bowl",nutrients:{calories:150,protein:6},menuFacts:{sodium:320}};
  const fetch=vi.fn(async()=>new Response(JSON.stringify([small,large])));
  vi.stubGlobal("fetch",fetch);
  await user.click(btn("Add to Lunch"));
  await user.click(btn("Enter manually"));
  await user.type(screen.getByLabelText("Restaurant Nutrition Link"),"https://example.org/soup");
  await user.click(btn("Import nutrition"));
  expect(fetch.mock.calls[0][0]).toBe("/api/nutrition/menu");
  await user.click(await screen.findByRole("button",{name:/1 bowl/}));
  expect(screen.getByLabelText("Published serving size").value).toBe("1 bowl");
  await user.click(screen.getByText("All nutrient amounts"));
  expect(screen.getByText("320 mg")).toBeTruthy();
  expect(saveProfileField).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  await user.click(btn("Log food"));
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0].items[0]).toMatchObject({...large,origin:"Restaurant menu",meal:"Lunch"});
});

test("a menu without structured facts offers manual entry without creating a food",async()=>{
  const {user,saveProfileField,write}=await open();
  vi.stubGlobal("fetch",vi.fn(async()=>new Response("",{status:422})));
  await user.click(btn("Add to Lunch"));
  await user.click(btn("Enter manually"));
  await user.type(screen.getByLabelText("Food name"),"Custom order");
  await user.type(screen.getByLabelText("Restaurant (optional)"),"Local cafe");
  await user.type(screen.getByLabelText("Restaurant Nutrition Link"),"https://example.org/menu");
  await user.click(btn("Import nutrition"));
  expect((await screen.findByRole("alert")).textContent).toContain("No readable nutrition");
  expect(screen.getByLabelText("Food name").value).toBe("Custom order");
  expect(screen.getByLabelText("Restaurant (optional)").value).toBe("Local cafe");
  expect(saveProfileField).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

test("a 100 g label requires a food weight before logging a teaspoon and restores the unit",async()=>{
  const {user,write,rows}=await open();
  await user.click(btn("Add to Lunch"));
  await user.click(btn("Enter manually"));
  const fill=async(label,value)=>fireEvent.input(screen.getByLabelText(label),{target:{value}});
  await fill("Food name","Test oil");
  await fill("Values per","100 g");
  await fill("Fat (g)","100");
  await fill("Energy (kcal)","900");
  await user.selectOptions(screen.getByLabelText("Unit"),"tsp");
  expect(btn("Log food").disabled).toBe(true);
  await fill("Grams per teaspoon","5");
  expect(screen.getByText("Your portion").parentElement.textContent).toContain("45 kcal");
  await user.click(btn("Log food"));
  await waitFor(()=>expect(write).toHaveBeenCalledOnce());
  const item=rows[today].body.items[0];
  expect(item).toMatchObject({portion:"100 g",servings:0.05,nutrients:{calories:900,fat:100},measure:{unit:"tsp",gramsPerTsp:5}});
  expect(validFoodLog(rows[today].body)).toBe(true);
  expect(screen.getByText(/1 tsp/)).toBeTruthy();
});

test("typing a measured amount rescales a single serving and keeps original label amounts",async()=>{
  const {user,write}=await open();
  const shake={name:"Shake",restaurant:"Cafe",portion:"20 fl oz",nutrients:{protein:25,calories:200},menuFacts:{sodium:100}};
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify([shake]))));
  await user.click(btn("Add to Lunch"));
  await user.click(btn("Enter manually"));
  await user.type(screen.getByLabelText("Restaurant Nutrition Link"),"https://example.org/shake");
  await user.click(btn("Import nutrition"));
  expect(await screen.findByText("Menu · per 20 fl oz")).toBeTruthy();
  expect(screen.queryByLabelText("Values per")).toBeNull();
  await user.selectOptions(screen.getByLabelText("Unit"),"fl oz");
  await fireEvent.input(screen.getByLabelText("Amount"),{target:{value:"32"}});
  expect(screen.getByText("Your portion").parentElement.textContent).toContain("320 kcal");
  await user.click(btn("Log food"));
  await waitFor(()=>expect(write).toHaveBeenCalledOnce());
  expect(write.mock.calls[0][0].items[0]).toMatchObject({...shake,servings:1.6,measure:{unit:"fl oz"}});
});

test("reviewing a saved barcode restores its portion, updates all totals and scales only once",async()=>{
  const oil={name:"Oil",barcode:"012345678905",origin:"Open Food Facts",portion:"100 g",servings:0.05,
    measure:{unit:"g",gramsPerTsp:5},meal:"Lunch",nutrients:{fat:100,calories:880,vitaminE:12}};
  const {user,write}=await open({savedFoods:[oil]});
  await user.click(btn("Add food"));
  await user.click(btn("Scan barcode"));
  await user.type(screen.getByLabelText("Barcode number"),oil.barcode);
  await user.click(btn("Use saved food"));
  expect(screen.queryByLabelText("Values per")).toBeNull();
  expect(screen.queryByLabelText("Fat (g)")).toBeNull();
  expect(screen.getByLabelText("Amount").value).toBe("5");
  const totals=screen.getByText("Your portion").closest('[aria-live]');
  expect(totals.textContent).toContain("44 kcal");
  expect(totals.textContent).toContain("Fat5 g");
  await user.click(screen.getByText("All nutrient amounts"));
  expect(screen.getByText("0.6 mg")).toBeTruthy();
  await fireEvent.input(screen.getByLabelText("Amount"),{target:{value:"2"}});
  expect(totals.textContent).toContain("17.6 kcal");
  await user.selectOptions(screen.getByLabelText("Unit"),"tsp");
  expect(totals.textContent).toContain("88 kcal");
  expect(totals.textContent).toContain("Fat10 g");
  expect(screen.getByText("1.2 mg")).toBeTruthy();
  await user.click(btn("Edit label"));
  expect(screen.getByLabelText("Energy (kcal)").value).toBe("880");
  await user.click(btn("Done"));
  await user.click(btn("Log food"));
  expect(write.mock.calls[0][0].items[0]).toMatchObject({...oil,meal:"Breakfast",measure:{unit:"tsp"},servings:0.1});
});

test("an impossible saved serving requires correction before logging",async()=>{
  const oil={name:"Oil",portion:"5 g",meal:"Lunch",servings:1,origin:"Label scan",nutrients:{fat:100,calories:880}};
  const {user,write}=await open({savedFoods:[oil]});
  await user.click(btn("My Foods"));
  await user.click(btn("Add Oil"));
  expect(screen.getByRole("alert").textContent).toMatch(/weighs more/);
  expect(btn("Log food").disabled).toBe(true);
  expect(screen.queryByText("880 kcal")).toBeNull();
  await user.click(btn("Use these values per 100 g"));
  expect(screen.getByText("Your portion").parentElement.textContent).toContain("44 kcal");
  await user.click(btn("Log food"));
  expect(write.mock.calls[0][0].items[0]).toMatchObject({portion:"5 g",servings:1,nutrients:{fat:5,calories:44}});
});
