import "./dialog.js";
import {afterEach, expect, test, vi} from "vitest";
import {cleanup, render, screen, fireEvent, waitFor} from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Nutrition from "../../src/Nutrition.svelte";
import {canScanMeals, request} from "../../src/api.js";
import {loadSurvey, migas} from "../../src/foodCatalog.js";
import {identify, choose, serving, totals} from "../../src/plate.js";
import {portionChange, fitted, fromParts, ingredient, currentParts} from "../../src/mealRefine.js";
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
async function show(enabled=true) {
  canScanMeals.mockReturnValue(enabled);
  const user=userEvent.setup();
  const write=vi.fn(async()=>1);
  const foodJournal={read:async()=>[],supplements:async()=>[],write};
  const saveProfileField=vi.fn();
  render(Nutrition,{today:"2026-05-04",profile:{},entries:[],foodJournal,saveProfileField,library:vi.fn(),healthPage:vi.fn()});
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

test("saved servings never infer grams, and replacements reset incompatible portions",async()=>{
  const catalog=await loadSurvey();
  const row=identify(guesses[2],catalog,[{name:"Nihari",portion:"1 bowl",nutrients:{calories:300,protein:20}}]);
  expect(serving(row,1,"Dinner",true)).toBeNull();
  row.amount=2;
  const entry=serving(row,0.25,"Dinner",true);
  expect(entry).toMatchObject({planned:true,meal:"Dinner",servings:0.5,portion:"1 bowl",origin:"Photo estimate · My Foods"});
  expect(totals([entry])).toEqual({calories:150,protein:10});
  choose(row,migas);
  expect(row.amount).toBeNull();
  expect(serving(row,1,"Lunch",false)).toBeNull();
  expect(identify({name:"Migas",grams:330,cups:null},catalog,[]).amount).toBeNull();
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
