import {beforeAll, expect, test} from "vitest";
import {loadSurvey} from "../../src/foodCatalog.js";
import {identify, serving, choose} from "../../src/plate.js";
import {ingredient, fromParts, currentParts, partOptions} from "../../src/mealRefine.js";
import {preparation, swapFor, swapFood, reviewFlags, uncertainty} from "../../src/mealAdjust.js";
import {validFoodLog} from "../../src/nutrition.js";

let catalog;
beforeAll(async()=>{catalog=await loadSurvey()});
const dish=()=>identify({name:"Chicken biryani",grams:375,cups:null,uncertain:true},catalog,[]);
const nutrients=row=>serving(row,1,"Lunch",false).nutrients;
const part=(name,grams)=>ingredient({name,grams},catalog);
const recipe=()=>fromParts(dish(),[part("white rice",290),part("chicken breast",75),part("ghee",10)],"ingredients");

test("a relative swap adjusts the current estimate and keeps the original and weight intact",()=>{
  const row=dish(), request="More rice and less chicken";
  const change=swapFor(row,request,catalog);
  const next=swapFood(row,change,20);
  expect(nutrients(row).calories).toBe(390);
  expect(nutrients(next).calories).toBeCloseTo(380.6);
  expect(nutrients(next).protein).toBeCloseTo(21.42,1);
  expect(nutrients(next).carbs).toBeGreaterThan(nutrients(row).carbs);
  expect(next.amount).toBe(375);
  expect(reviewFlags(row,next,request)).toEqual([]);
  expect(swapFood(row,change,500)).toBeNull();
  expect(swapFor(row,"less chicken",catalog).plus.name).toBe("rice");
  expect(swapFor(row,"more chicken",catalog).minus.name).toBe("rice");
  expect(swapFor(row,"more shrimp and less beef",catalog)).toBeUndefined();
  expect(swapFor(row,"more rice, less chicken and add yogurt",catalog)).toBeUndefined();
  const half=serving(next,.5,"Lunch",true);
  expect(half.nutrients.calories).toBeCloseTo(190.3);
  expect(validFoodLog({date:"2026-12-30",id:"2026-12-30",items:[half]})).toBe(true);
  expect(half).not.toHaveProperty("adjustment");
});

test("swaps on an existing breakdown move only the selected grams",()=>{
  const row=recipe();
  const change=swapFor(row,"less chicken, more rice",catalog);
  const edited=swapFood(row,change,25);
  expect(currentParts(edited).map(p=>p.grams)).toEqual([315,50,10]);
  expect(currentParts(row).map(p=>p.grams)).toEqual([290,75,10]);
  const reversed=swapFood(edited,swapFor(edited,"less rice and more chicken",catalog),25);
  expect(nutrients(reversed)).toEqual(nutrients(row));
});

test("the failed 375 g refinement is flagged, including changes masked by a smaller serving",()=>{
  const row=dish();
  const model=fromParts(row,[part("white rice",243.24),part("chicken breast",91.22),part("onion",25.34),
    part("tomato",10.13),part("ghee",5.07)],"ingredients");
  expect(nutrients(model).calories).toBeCloseTo(530.4,0);
  const flags=reviewFlags(row,model,"more rice and less chicken");
  expect(flags.join(" ")).toMatch(/Protein increased.*less chicken/);
  expect(flags.join(" ")).toMatch(/36%/);
  expect(reviewFlags(row,{...model,amount:150},"less chicken").join(" ")).toMatch(/Protein increased/);
  expect(reviewFlags(row,model,"12% cooked chicken").join(" ")).toMatch(/12%/);
  const sauce=fromParts(row,[part("white rice with peas and oil",206.25),part("curry sauce",123.75),part("cooked skinless chicken",45)],"ingredients");
  expect(reviewFlags(row,sauce,"12% cooked chicken")).toEqual(["Fat rose sharply. Check cooking fat and sauce matches."]);
});

test("synonyms map common ingredients without silently assigning an ambiguous sauce or spice",()=>{
  for(const [word,id] of Object.entries({"cilantro garnish":2709782,"onion":2709795,"Diced tomatoes":2709719,
    "plain yoghurt":2705417,"green peas":2709960,"cooked chicken thigh":2706032,"cooked white rice with peas and oil":2709001})){
    expect(part(word,10).food.fdcId).toBe(id);
    expect(partOptions(word,catalog)[0].fdcId).toBe(id);
  }
  const query="biryani curry sauce with tomato and yogurt";
  expect(partOptions(query,catalog)[0].fdcId).toBe(2710178);
  for(const word of [query,"spices","spicy fried chicken breast","sweetened plain yogurt","onion dip with cheese"]){
    expect(part(word,10).editing).toBe(true);
  }
  expect(identify({name:"cilantro garnish",grams:2},catalog,[]).food.fdcId).toBe(2709782);
});

test("preparation levels do not stack or double count a listed oil",()=>{
  for(const row of [dish(),recipe()]){
    const regular=nutrients(row), rich=preparation(row,"Rich",catalog);
    const light=preparation(rich,"Light",catalog);
    expect(rich.amount).toBe(375);
    expect(nutrients(rich).fat).toBeGreaterThan(regular.fat);
    expect(nutrients(light).fat).toBeLessThan(regular.fat);
    expect(nutrients(preparation(rich,"Rich",catalog))).toEqual(nutrients(rich));
    expect(nutrients(preparation(light,"Regular",catalog))).toEqual(regular);
    if(row.parts){
      expect(currentParts(rich).find(p=>p.name==="ghee").grams).toBe(14.7);
      expect(currentParts(light).find(p=>p.name==="ghee").grams).toBe(5.3);
      expect(currentParts(rich).length).toBe(3);
    }
  }
  const adjusted=preparation(dish(),"Rich",catalog);
  choose(adjusted,catalog.find(f=>f.fdcId===2709719));
  expect(adjusted.preparation).toBeUndefined();
});

test("scenario ranges account for portion confidence and scale once with plate share",()=>{
  const row=dish();
  const band=(measure,share=1)=>uncertainty([{...row,measure}],share,catalog);
  const photo=band(), cup=band("cups"), weighed=band("fixed");
  expect(photo.photo).toBe(true);
  expect(weighed.photo).toBe(false);
  expect(weighed.high.calories).toBeLessThan(cup.high.calories);
  expect(cup.high.calories).toBeLessThan(photo.high.calories);
  expect(weighed.low.calories).toBeLessThan(390);
  expect(weighed.high.calories).toBeGreaterThan(390);
  expect(band("fixed",.5).high.calories).toBeCloseTo(weighed.high.calories/2);
  expect(uncertainty([{...row,editing:true}],1,catalog)).toBeNull();
  const raw=identify({name:"tomato",grams:90},catalog,[]);
  expect(uncertainty([raw],1,catalog).oil).toBe(false);
});
