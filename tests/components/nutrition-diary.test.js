import "./dialog.js";
import {afterEach, expect, test, vi} from "vitest";
import {cleanup, render, screen, fireEvent, waitFor} from "@testing-library/svelte";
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
  const view=render(Nutrition,{today,profile,entries:[],foodJournal,saveProfileField,library:vi.fn(),healthPage:vi.fn()});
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
  await user.click(btn("Eaten"));
  const protein=()=>screen.getByText("Protein").parentElement.textContent;
  expect(protein()).toContain("Protein 0 g");
  await user.click(screen.getByRole("checkbox",{name:"Migas eaten"}));
  await waitFor(()=>expect(protein()).toContain("Protein 14 g"));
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
  const protein=await screen.findByLabelText("Protein (g)");
  expect(protein.value).toBe("24");
  await fireEvent.input(protein,{target:{value:"25"}});
  await user.click(btn("Save to My Foods"));
  expect(saveProfileField.mock.lastCall[1][0]).toMatchObject({barcode:code,nutrients:{protein:25}});
  expect(write).not.toHaveBeenCalled();
});
