import "./dialog.js";
import {afterEach, expect, test, vi} from "vitest";
import {cleanup, render, screen, fireEvent, waitFor} from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Nutrition from "../../src/Nutrition.svelte";
import {canScanMeals, request} from "../../src/api.js";
import {loadSurvey, migas} from "../../src/foodCatalog.js";
import {identify, choose, serving, totals, options, portionOptions} from "../../src/plate.js";
import {portionChange, fitted, fromParts, ingredient, currentParts, correctionFor} from "../../src/mealRefine.js";
import {reusable} from "../../src/recipes.js";
import {validFoodLog} from "../../src/nutrition.js";

vi.mock("../../src/api.js",async original=>({...await original(),canScanMeals:vi.fn(()=>true),request:vi.fn()}));
vi.mock("../../src/plate.js",async original=>({...await original(),previewMeal:async()=>"data:image/jpeg;base64,YWJj"}));
afterEach(()=>{cleanup();vi.clearAllMocks()});
const button=name=>screen.getByRole("button",{name});
const guesses=[
  {name:"Chicken biryani",grams:200,cups:null,uncertain:false},
  {name:"Migas",grams:100,cups:1,uncertain:false},
  {name:"Nihari",grams:250,cups:null,uncertain:true}
];
async function show(enabled=true,profile={}) {
  canScanMeals.mockReturnValue(enabled);
  const user=userEvent.setup();
  const write=vi.fn(async()=>1);
  const foodJournal={read:async()=>[],supplements:async()=>[],write};
  const saveProfileField=vi.fn();
  render(Nutrition,{today:"2026-05-04",profile,entries:[],foodJournal,saveProfileField,library:vi.fn(),healthPage:vi.fn()});
  await user.click(await screen.findByRole("button",{name:"Add to Lunch"}));
  if (enabled) {
    await user.click(button("Meal Photo"));
    expect(button("Send to OpenAI").disabled).toBe(true);
    const files=[new File(["sample"],"private.jpg",{type:"image/jpeg"})];
    await fireEvent.change(screen.getByLabelText("Meal image"),{target:{files}});
    await waitFor(()=>expect(button("Send to OpenAI").disabled).toBe(false));
    expect(request).not.toHaveBeenCalled();
  }
  return {user,write,saveProfileField};
}

test("manual and package logging remain available with no AI key",async()=>{
  await show(false);
  expect(screen.queryByRole("button",{name:"Meal Photo"})).toBeNull();
  expect(button("Scan label")).toBeTruthy();
  expect(button("Enter manually")).toBeTruthy();
});

test("review resolves unmatched foods, then saves the corrected share in one diary update",async()=>{
  request.mockResolvedValueOnce({foods:guesses});
  const {user,write,saveProfileField}=await show();
  await user.type(screen.getByLabelText("Food description (optional)"),"spicy");
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(request).toHaveBeenCalledWith("nutrition/scan",{consent:true,jpeg:"YWJj",hint:"spicy"},expect.anything());
  expect(log.disabled).toBe(true);
  await user.click(button("Remove Nihari"));
  const weight=screen.getByLabelText("Biryani with chicken in g");
  await user.clear(weight);
  expect(log.disabled).toBe(true);
  await user.type(weight,"200");
  await user.click(button("½"));
  expect(screen.getByText("235 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(screen.getByText("Save the full plate to My Recipes"));
  await user.type(screen.getByLabelText("Recipe name"),"Mixed plate");
  await user.click(button("Save recipe"));
  const [field,recipes]=saveProfileField.mock.lastCall;
  expect(field).toBe("recipes");
  expect(recipes[0]).toMatchObject({name:"Mixed plate",makes:1,items:[
    {portion:"200 g",nutrients:{calories:208}},{name:"Migas",servings:1}
  ]});
  expect(JSON.stringify(recipes)).not.toMatch(/spicy|private.jpg|YWJj|Nihari|"meal"|planned/);
  expect(write).not.toHaveBeenCalled();
  await user.click(log);
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  const [day,version]=write.mock.calls[0];
  expect(validFoodLog(day)).toBe(true);
  expect(version).toBe(0);
  expect(day.items).toMatchObject([
    {meal:"Lunch",portion:"100 g",servings:1,nutrients:{calories:104},origin:expect.stringContaining("USDA")},
    {meal:"Lunch",name:"Migas",portion:"1 cup",servings:0.5,nutrients:{calories:262},origin:"Photo estimate · Recipe estimate"}
  ]);
  expect(JSON.stringify(day)).not.toMatch(/spicy|private.jpg|jpeg|YWJj|Nihari/);
});

test("failure and an empty plate allow retry, cancel leaves the diary alone",async()=>{
  request.mockRejectedValueOnce(Error("No response")).mockResolvedValueOnce({foods:[]}).mockResolvedValueOnce({foods:[guesses[1]]});
  const {user,write}=await show();
  await user.click(button("Send to OpenAI"));
  await screen.findByText("No response");
  await user.click(button("Send to OpenAI"));
  await screen.findByText(/No clear food/);
  await user.click(button("Send to OpenAI"));
  await screen.findByRole("button",{name:"Log meal"});
  await user.click(button("Cancel"));
  expect(write).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(3);
});

const haleem={name:"Easy Pakistani Haleem Recipe (Instant Pot)",makes:5,items:[],review:[{line:"1/4 cup dal"}],
  perServing:{calories:385,protein:25,carbs:29,fat:19,fiber:8},notes:"Private cooking note"};
const recognized={name:"haleem",grams:350,cups:null,uncertain:false};

test("a lone recipe match previews an editable serving and logs the chosen share once",async()=>{
  request.mockResolvedValueOnce({foods:[recognized]});
  const {user,write,saveProfileField}=await show(true,{recipes:[haleem]});
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(screen.getByText("385 kcal")).toBeTruthy();
  for(const value of ["25 g","29 g","19 g","8 g"])expect(screen.getByText(value)).toBeTruthy();
  expect(screen.getByText(/Using 1 recipe serving/)).toBeTruthy();
  expect(screen.queryByText(/Estimated range/)).toBeNull();
  expect(log.disabled).toBe(false);
  const amount=screen.getByLabelText(haleem.name+" in servings");
  expect(amount.value).toBe("1");
  await user.clear(amount);
  expect(log.disabled).toBe(true);
  expect(screen.getByText("Choose a portion")).toBeTruthy();
  await user.type(amount,"1.5");
  await user.click(button("½"));
  expect(screen.getByText("288.8 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(log);
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  const [day]=write.mock.calls[0];
  expect(day.items).toMatchObject([{name:haleem.name,servings:.75,portion:"1 serving",
    origin:"Photo estimate · My Recipes",nutrients:haleem.perServing}]);
  expect(validFoodLog(day)).toBe(true);
  expect(saveProfileField).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(request.mock.calls)).not.toContain(haleem.name);
  expect(JSON.stringify(day)).not.toContain(haleem.notes);
});

test("competing recipe names ask for a match and a tap previews one serving",async()=>{
  request.mockResolvedValueOnce({foods:[recognized]});
  const {user,write}=await show(true,{recipes:[haleem,{...haleem,name:"Beef haleem",perServing:{calories:410}}]});
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(screen.getByText("Choose a match")).toBeTruthy();
  expect(screen.getByText(/410 kcal per serving/)).toBeTruthy();
  expect(log.disabled).toBe(true);
  await user.click(button(/^Easy Pakistani Haleem/));
  expect(screen.getByText("385 kcal")).toBeTruthy();
  expect(log.disabled).toBe(false);
  await user.click(button(/^Easy Pakistani Haleem/));
  await user.click(button(/^Beef haleem/));
  expect(screen.getByText("410 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});

test("recipe suggestions require whole words and never reinterpret grams as servings",async()=>{
  const saved=reusable({recipes:[haleem]});
  const row=identify(recognized,[],saved);
  expect(correctionFor(row,"test").portion).toBe("1 serving");
  expect(portionChange("350 g",row).error).toMatch(/no gram weight/);
  expect(portionChange("2 servings",row).amount).toBe(2);
  for(const name of ["hale","pot","haleem with chicken","pot haleem","recipe",""])
    expect(identify({name},[],saved).food).toBeNull();
  const rice=reusable({recipes:[{...haleem,name:"My rice bowl"}]});
  expect(identify({name:"rice",grams:100},await loadSurvey(),rice).food.fdcId).toBe(2708408);
  expect(identify(recognized,[],reusable({recipes:[{...haleem,perServing:undefined}]})).food).toBeNull();
});

test("common dish names resolve against the real catalog and preserve a supplied weight",async()=>{
  const catalog=await loadSurvey();
  for(const [name,id] of Object.entries({naan:2707613,"Naan bread":2707613,"plain naan":2707613,"a naan bread":2707613,
    roti:2707713,chapati:2707713,paratha:2707715,pita:2707616,"hard-boiled egg":173424,"boiled eggs":2707154,
    banana:173944,"cooked seasoned rice with peas":2708999,"cooked chicken":2705929})){
    const row=identify({name,grams:90,cups:null},catalog,[]);
    expect(row.food?.fdcId,name).toBe(id);
    expect(row.amount).toBe(90);
    expect(serving(row,1,"Lunch",false).nutrients.calories).toBeGreaterThan(0);
  }
  for(const [name,id] of Object.entries({mango:2709242,chickpeas:2707414,grapes:2709237,quinoa:2708399}))
    expect(ingredient({name,grams:100},catalog).food?.fdcId,name).toBe(id);
  const weighed=identify({name:"naan bread",grams:90,cups:null},catalog,[]);
  expect(serving(weighed,1,"Lunch",false).nutrients.calories).toBe(279.9);
  const cups=identify({name:"cooked basmati rice",cups:1.5,grams:null},catalog,[]);
  expect(cups.measure).toBe("cups");
  expect(cups.amount).toBe(237);
  const noCups=identify({name:"naan",cups:1,grams:null},catalog,[]);
  expect(noCups.amount).toBeNull();
  expect(portionOptions(noCups.food).map(s=>s.amount)).toEqual([44,177]);
  expect(portionOptions(identify({name:"roti"},catalog,[]).food).map(s=>s.amount)).toEqual([27,40,52]);
  expect(portionOptions({per100:{calories:123},portions:[["100 g",100]]})).toEqual([{label:"100 g",amount:100,calories:123}]);
});

test("a naan without a weight offers the catalog portions, never silently counts a quarter or a whole",async()=>{
  request.mockResolvedValueOnce({foods:[{name:"naan",grams:null,cups:null,uncertain:true}]});
  const {user,write}=await show();
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(log.disabled).toBe(true);
  expect(screen.getByText(/311 kcal per 100 g/)).toBeTruthy();
  expect(button(/1 piece.*44 g/).textContent).toContain("136.8 kcal");
  await user.click(button(/1 Naan.*177 g/));
  expect(screen.getByText("550.5 kcal")).toBeTruthy();
  expect(screen.getByLabelText("Bread, naan in g").value).toBe("177");
  await user.click(button("½"));
  expect(screen.getByText("275.2 kcal")).toBeTruthy();
  await user.click(button("Choose portion size"));
  await user.click(button(/1 piece.*44 g/));
  expect(screen.getByText("68.4 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(log);
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0].items[0]).toMatchObject({portion:"22 g",nutrients:{calories:68.42}});
  expect(request).toHaveBeenCalledTimes(1);
});

test("flavored bread needs confirmation and keeps its portion when choosing the base food",async()=>{
  const catalog=await loadSurvey();
  for(const name of ["garlic naan","butter naan","naan with garlic","biryani sauce"]){
    expect(identify({name,grams:90},catalog,[]).food,name).toBeNull();
    expect(options(name,catalog,[])[0],name).toMatchObject({reviewOnly:true});
  }
  request.mockResolvedValueOnce({foods:[{name:"garlic naan",grams:90,cups:null}]});
  const {user,write}=await show();
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(log.disabled).toBe(true);
  await user.click(button(/^Bread, naan.*Use as a base/));
  expect(screen.getByText(/Base food only/)).toBeTruthy();
  expect(screen.getByText("279.9 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  expect(log.disabled).toBe(false);
});

test("saved servings never infer grams, and replacements reset incompatible portions",async()=>{
  const catalog=await loadSurvey();
  const row=identify(guesses[2],catalog,[{name:"Nihari",portion:"1 bowl",nutrients:{calories:300,protein:20}}]);
  expect(serving(row,1,"Dinner",true)).toMatchObject({servings:1,portion:"1 bowl",nutrients:{calories:300}});
  row.amount=2;
  const entry=serving(row,0.25,"Dinner",true);
  expect(entry).toMatchObject({planned:true,meal:"Dinner",servings:0.5,portion:"1 bowl",origin:"Photo estimate · My Foods"});
  expect(totals([entry])).toEqual({calories:150,protein:10});
  choose(row,migas);
  expect(row.amount).toBeNull();
  expect(serving(row,1,"Lunch",false)).toBeNull();
  expect(identify({name:"Migas",grams:330,cups:null},catalog,[])).toMatchObject({amount:1,measure:"listed"});
  expect(identify({name:"Beef nihari",grams:250},catalog,[])).toMatchObject({amount:1,measure:"listed"});
});

test("portion benchmark, whole shares and unsupported cup conversions",async()=>{
  const catalog=await loadSurvey();
  const row=identify({...guesses[0],grams:450},catalog,[]);
  const at=n=>serving({...row,amount:n},1,"Lunch",false).nutrients;
  expect(at(row.amount).calories).toBe(468);
  expect(at(375).calories).toBe(390);
  expect(at(375).protein).toBeCloseTo(26.81);
  expect(portionChange("approximately two cups",row).amount).toBe(392);
  expect(portionChange("two cups, more rice and less chicken",row)).toMatchObject({amount:392,rest:"more rice and less chicken"});
  expect(portionChange("I ate only half",row)).toEqual({share:.5});
  expect(portionChange("1.5 oz",row).amount).toBeCloseTo(42.52);
  expect(portionChange("two cups of chicken",row)).toBeNull();
  expect(portionChange("two cups",{food:{portion:"1 bowl"}}).error).toMatch(/no cup/);
  expect(identify({...guesses[0],grams:null,cups:2},catalog,[]).amount).toBe(392);
  const parts=["white rice","chicken breast","ghee"].map((name,i)=>ingredient({name,grams:[250,100,5][i]},catalog));
  const mixed=fromParts(row,fitted(parts,392),"ingredients");
  expect(mixed.amount).toBe(392);
  expect(currentParts({...mixed,amount:196}).reduce((n,p)=>n+p.grams,0)).toBeCloseTo(196);
  expect(fromParts(row,[parts[0],parts[0]],"ingredients")).toBeNull();
  expect(fromParts(row,[ingredient({name:"unknown ingredient",grams:50},catalog)],"ingredients")).toBeNull();
});

test("review a cup correction, undo it, adjust ingredients, then log half once",async()=>{
  request.mockResolvedValueOnce({foods:[{...guesses[0],grams:450}],review:"review-key"});
  const {user,write,saveProfileField}=await show();
  await user.click(button("Send to OpenAI"));
  const refine=async()=>user.click(await screen.findByRole("button",{name:"Refine estimate"}));
  await refine();
  await user.type(screen.getByLabelText("What would you change?"),"approximately two cups");
  await user.click(button("Preview change"));
  expect(screen.getByText(/2 cups ≈ 392 g/)).toBeTruthy();
  await user.click(button("Use estimate"));
  expect(screen.getByLabelText("Biryani with chicken in g").value).toBe("392");
  await user.click(button("Undo refinement"));
  expect(screen.getByLabelText("Biryani with chicken in g").value).toBe("450");
  await refine();
  await user.click(button("About 2 cups"));
  await user.click(button("Use estimate"));
  await refine();
  await user.click(button("More rice, less chicken"));
  await user.click(button("Preview change"));
  expect(screen.getByLabelText("Grams to swap").value).toBe("20");
  expect(request).toHaveBeenCalledTimes(1);
  await user.click(button("Back"));
  await user.click(button("Suggest ingredients"));
  request.mockResolvedValueOnce({mode:"ingredients",note:"Check the assumed cooking oil.",parts:[
    {name:"white rice",grams:300},{name:"chicken breast",grams:82},{name:"ghee",grams:10}
  ]});
  await user.click(button("Send text to OpenAI"));
  expect(request.mock.lastCall[1]).toEqual({consent:true,review:"review-key",correction:{
    dish:"Biryani with chicken",portion:"392 g",change:"Estimate the ingredients, including likely cooking fat",parts:[]
  }});
  expect(await screen.findByText(/Check the assumed cooking oil/)).toBeTruthy();
  await fireEvent.input(screen.getByLabelText("Grams for white rice"),{target:{value:"320"}});
  await fireEvent.input(screen.getByLabelText("Grams for chicken breast"),{target:{value:"62"}});
  expect(button("Use estimate").disabled).toBe(true);
  await user.click(screen.getByLabelText("I reviewed the change"));
  await user.click(button("Use estimate"));
  expect(write).not.toHaveBeenCalled();
  await user.click(button("½"));
  await user.click(screen.getByText("Save the full plate to My Recipes"));
  await user.type(screen.getByLabelText("Recipe name"),"Adjusted biryani");
  await user.click(button("Save recipe"));
  const items=saveProfileField.mock.lastCall[1][0].items;
  expect(items.map(i=>i.portion)).toEqual(["320 g","62 g","10 g"]);
  await user.click(button("Log meal"));
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  const day=write.mock.calls[0][0];
  expect(validFoodLog(day)).toBe(true);
  expect(day.items).toHaveLength(1);
  expect(day.items[0].portion).toBe("196 g");
  expect(day.items[0].nutrients.calories).toBeCloseTo((320*1.29+62*1.76+10*8.76)/2);
  expect(JSON.stringify(day)).not.toMatch(/review-key|More rice|YWJj|private.jpg/);
});

test("clarification and text failures leave the original plate intact",async()=>{
  request.mockResolvedValueOnce({foods:[guesses[0]],review:"key"})
    .mockResolvedValueOnce({mode:"clarify",note:"How big were the pieces?",parts:[]})
    .mockRejectedValueOnce(Error("Review expired"));
  const {user,write}=await show();
  await user.click(button("Send to OpenAI"));
  await user.click(await screen.findByRole("button",{name:"Refine estimate"}));
  await user.type(screen.getByLabelText("What would you change?"),"Only three pieces");
  await user.click(button("Send text to OpenAI"));
  expect(await screen.findByText(/How big were the pieces/)).toBeTruthy();
  await user.type(screen.getByLabelText("What would you change?"),", 25 g each");
  await user.click(button("Send text to OpenAI"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  await user.click(button("Cancel"));
  expect(screen.getByText("208 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
});

test("photo names use the complete personal and USDA catalogs before the suggestion limit",async()=>{
  const catalog=await loadSurvey();
  const saved=Array.from({length:20},(_,i)=>({name:"Apple "+i,portion:"1 piece",nutrients:{calories:31}}));
  const label={name:"Apple",restaurant:"Orchard Cafe",portion:"100 g",nutrients:{calories:54}};
  const guess={name:"Apple",grams:150};
  const row=identify(guess,catalog,[...saved,label]);
  expect(row.food.restaurant).toBe("Orchard Cafe");
  expect(options("Apple",catalog,[...saved,label])[0]).toEqual(row.food);
  expect(totals([serving(row,.5,"Lunch",false)]).calories).toBe(40.5);
  expect(identify(guess,catalog,[label,{...label,restaurant:"West Cafe"}]).food).toBeNull();
  expect(identify(guess,catalog,saved).food.name).toBe("Apple, raw");
  const title="Harvest vegetable stew";
  const soup={name:title,portion:"1 cup",nutrients:{calories:139}};
  expect(identify({name:"a harvest vegetable stew",cups:2},catalog,[soup]).amount).toBe(2);
  expect(identify({name:"Pancakes"},catalog,[{...soup,name:"Pancake"}]).food.saved).toBe(true);
  expect(identify({name:"Pancake"},catalog,[{...soup,name:"Pancakes"}]).food.saved).toBe(true);
  for(const [name,result] of Object.entries({apples:"Apple, raw",oatmeal:"Oatmeal, NFS",pancake:"Pancakes, NFS",
    "grilled salmon":"Fish, salmon, grilled",coffee:"Coffee, NS as to type","chocolate chip cookie":"Cookie, chocolate chip"})){
    const found=identify({name,grams:90},catalog,[]);
    expect(found.food?.name,name).toBe(result);
    expect(serving(found,1,"Dinner",false),name).toBeTruthy();
  }
});

test("a short My Foods match previews its saved serving without inferring a weight",async()=>{
  const item={name:"Sunday orchard crumble",portion:"1 slice",nutrients:{calories:330}};
  request.mockResolvedValueOnce({foods:[{name:"Orchard crumble",grams:211,cups:null}]});
  const {user,write}=await show(true,{savedFoods:[item]});
  await user.click(button("Send to OpenAI"));
  await screen.findByText(/Using 1 saved serving/);
  expect(screen.getByText("330 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(button("Log meal"));
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0].items[0]).toMatchObject({...item,servings:1,origin:"Photo estimate · My Foods"});
});

test("Margherita uses a named reference, preserves weight and defers to personal matches",async()=>{
  const catalog=await loadSurvey();
  for(const name of ["margherita pizza","pizza Margherita","margheritta pizza","margarita pizza"]){
    const row=identify({name,grams:200,cups:null,uncertain:true},catalog,[]);
    expect(row.food).toMatchObject({name:"Margherita pizza",fdcId:2708614});
    expect(serving(row,.5,"Snacks",false)).toMatchObject({name:"Margherita pizza",portion:"100 g",
      nutrients:{calories:266,protein:11.39,carbs:33.33,fat:9.69},origin:expect.stringContaining("cheese pizza")});
  }
  const guess={name:"margherita pizza",grams:200};
  expect(identify(guess,catalog,[{name:"Margherita Pizza",restaurant:"Main Street",portion:"1 slice",
    nutrients:{calories:230}}]).food.restaurant).toBe("Main Street");
  const recipes=reusable({recipes:[{...haleem,name:"Weekend Margherita Pizza"}]});
  expect(identify(guess,catalog,recipes).food.origin).toBe("My Recipes");
  for(const [name,id] of [["cheese pizza",2708614],["thin-crust margherita pizza",2708615],
    ["pizza pepperoni",2708638],["pepperoni pizza thick crust",2708641]]){
    expect(identify({name,grams:100},catalog,[]).food.fdcId).toBe(id);
  }
});

test("missing flavors offer a whole phrase to confirm without logging an arbitrary base",async()=>{
  const catalog=await loadSurvey();
  for(const [name,food] of [["pizza","Cheese pizza"],["mushroom pizza","Cheese pizza"],
    ["gluten-free margherita pizza","Margherita pizza"],["margherita pizza with olives","Margherita pizza"],
    ["blueberry pancakes","Pancakes, NFS"],["strawberry ice cream","Ice cream, NFS"],["crispy fish tacos","Taco, fish"]]){
    expect(identify({name,grams:125},catalog,[]).food,name).toBeNull();
    expect(options(name,catalog,[])[0],name).toMatchObject({name:food,reviewOnly:true});
  }
  expect(options("mystery pizzazz",catalog,[])).toEqual([]);
});

test("an uncertain pizza with no grams shows slice and whole sizes and supports a crust change",async()=>{
  request.mockResolvedValueOnce({foods:[{name:"margherita pizza",grams:null,cups:null,uncertain:true}]});
  const {user,write}=await show();
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(log.disabled).toBe(true);
  expect(screen.getByText(/Estimated from USDA cheese pizza/)).toBeTruthy();
  expect(button(/1 slice, medium pizza.*86 g/)).toBeTruthy();
  expect(button(/1 medium pizza.*691 g/)).toBeTruthy();
  await user.click(button(/Margherita pizza.*Change/));
  await user.click(button(/^Margherita pizza, thin crust/));
  await user.click(button(/1 slice, medium pizza.*63 g/));
  expect(screen.getByText("167.6 kcal")).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
  await user.click(log);
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  const day=write.mock.calls[0][0];
  expect(validFoodLog(day)).toBe(true);
  expect(day.items[0]).toMatchObject({name:"Margherita pizza, thin crust",portion:"63 g",nutrients:{calories:167.58}});
  expect(request).toHaveBeenCalledTimes(1);
});

test("AI fallback requires explicit review and resets on share changes without saving a preference",async()=>{
  const per100={calories:148,protein:10,carbs:18,fat:4,fiber:2};
  request.mockResolvedValueOnce({foods:[{name:"House patty",grams:200,uncertain:true,per100}]});
  const {user,write,saveProfileField}=await show();
  await user.click(button("Send to OpenAI"));
  const log=await screen.findByRole("button",{name:"Log meal"});
  expect(screen.getByText("AI estimate")).toBeTruthy();
  expect(screen.getByText("296 kcal")).toBeTruthy();
  expect(log.disabled).toBe(true);
  const review=screen.getByRole("checkbox",{name:/I reviewed the AI/});
  await user.click(review);
  expect(log.disabled).toBe(false);
  await user.click(button("½"));
  expect(log.disabled).toBe(true);
  await user.click(review);
  await user.click(log);
  await waitFor(()=>expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0].items[0]).toMatchObject({name:"House patty",origin:"Photo estimate · AI estimate",nutrients:per100});
  expect(saveProfileField).not.toHaveBeenCalled();
});

test("remembering a corrected match saves only a reference, independently of logging",async()=>{
  request.mockResolvedValueOnce({foods:[{name:"House patty",grams:125,uncertain:true,equivalent:"cheeseburger"}]});
  const {user,write,saveProfileField}=await show();
  await user.click(button("Send to OpenAI"));
  await screen.findByText("Estimated nutrition");
  await user.click(button(/Cheeseburger.*Change/));
  const input=screen.getByLabelText("Find match for House patty");
  await user.clear(input);
  await user.type(input,"oatmeal");
  await user.click(button(/^Oatmeal, NFS/));
  expect(saveProfileField).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox",{name:/Remember this match/}));
  expect(saveProfileField).toHaveBeenCalledWith("photoMatches",[{query:"house patty",type:"usda",id:2708380}]);
  expect(write).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});
