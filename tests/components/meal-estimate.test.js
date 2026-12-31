import {test,expect} from "vitest";
import {resolvePhoto,photoOptions,evidence} from "../../src/photoEstimate.js";
import {preference,validPhotoMatches} from "../../src/photoPreferences.js";
import {identify,serving} from "../../src/plate.js";
import {loadSurvey} from "../../src/foodCatalog.js";
import {benchmark} from "../fixtures/meal-benchmark.js";
import fixtures from "../fixtures/meal-photo.json";

const helpers={identify,serving,resolvePhoto,photoOptions};
const per100={calories:148,protein:10,carbs:18,fat:4,fiber:2};
const plate={name:"house special",grams:200,per100,ingredients:[{name:"white rice",grams:150},{name:"grilled chicken breast",grams:50}]};
const food={name:"Harvest bowl",portion:"100 g",servings:1,restaurant:"Green Street",nutrients:{calories:120}};
const saved=[food,{...food,restaurant:"Hill Top",nutrients:{calories:240}}];

test("original dish set checks source selection, complete breakdowns, review and top three results",async()=>{
  const {cases,summary}=benchmark(fixtures,await loadSurvey(),helpers);
  expect(cases.filter(c=>!c.pass)).toEqual([]);
  expect(summary).toMatchObject({total:20,verified:20,wrongAuto:0,missing:0,top3:3});
  expect(summary.medianAbsolutePercentError.calories).toEqual({n:0,median:null});
});

test("independent reference comparisons isolate the portion error",async()=>{
  const fixture={name:"House patty",grams:150,per100,reference:{grams:100,calories:148,protein:10}};
  const {summary}=benchmark([fixture],await loadSurvey(),helpers);
  expect(summary.medianAbsolutePercentError.calories).toEqual({n:1,median:50});
  expect(summary.medianAbsolutePercentError.fixedWeightCalories).toEqual({n:1,median:0});
  expect(summary.medianAbsolutePercentError.protein).toEqual({n:1,median:50});
});

test("source order, changing weights, deletion and user isolation",async()=>{
  const catalog=await loadSurvey();
  const guess={...plate,ingredients:[],equivalent:"oatmeal"};
  expect(resolvePhoto(guess,catalog).food.fdcId).toBe(2708380);
  expect(serving(resolvePhoto(guess,catalog),1,"Lunch",false).name).toBe(guess.name);
  const ref=preference({food:{...food,saved:true},guess});
  expect(validPhotoMatches([ref])).toBe(true);
  expect(validPhotoMatches([ref,ref])).toBe(false);
  expect(validPhotoMatches([{...ref,jpeg:"abc"}])).toBe(false);
  const changed=[{...food,nutrients:{calories:140}},saved[1]];
  const row=resolvePhoto({...guess,grams:300},catalog,changed,[ref]);
  expect(row.amount).toBe(3);
  expect(serving(row,1,"Dinner",false).nutrients.calories).toBe(140);
  expect(evidence(row).level).toBe("saved");
  expect(resolvePhoto(guess,catalog,changed,[]).food.fdcId).toBe(2708380);
  expect(resolvePhoto(guess,catalog,[saved[1]],[ref]).food.fdcId).toBe(2708380);
  expect(resolvePhoto({...guess,name:"another plate"},catalog,saved,[ref]).food.fdcId).toBe(2708380);
  const recipe={name:"Bowl",origin:"My Recipes",portion:"1 serving",nutrients:{calories:300}};
  const savedRecipe=preference({guess,food:{...recipe,saved:true}});
  expect(resolvePhoto(guess,catalog,[recipe],[savedRecipe]).food.name).toBe("Bowl");
  const fdc=preference({guess,food:identify({name:"banana"},catalog,[]).food});
  expect(resolvePhoto(guess,catalog,saved,[fdc]).food.name).toBe("Banana");
});

test("only reconstruct complete, distinct, plausible ingredient weights and count the plate once",async()=>{
  const catalog=await loadSurvey();
  const row=resolvePhoto(plate,catalog);
  expect(evidence(row).level).toBe("estimated");
  expect(row.parts).toHaveLength(2);
  expect(serving(row,.5,"Lunch",false).nutrients.calories).toBe(140.75);
  expect(preference(row)).toBeUndefined();
  for(const ingredient of [{name:"mystery ingredient",grams:50},{name:"rice",grams:50},{name:"chicken breast",grams:250}]){
    const failed=resolvePhoto({...plate,ingredients:[plate.ingredients[0],ingredient]},catalog);
    expect(evidence(failed).level).toBe("ai");
    expect(preference(failed)).toBeUndefined();
    expect(serving(failed,.5,"Lunch",false).nutrients).toEqual(per100);
  }
  const missing=resolvePhoto({...plate,grams:null},catalog);
  expect(serving(missing,1,"Lunch",false)).toBeNull();
  expect(resolvePhoto({...plate,grams:null,per100:null},catalog).food).toBeNull();
});

test("keep preparation, qualifiers and ambiguous personal picks visible",async()=>{
  const catalog=await loadSurvey();
  expect(resolvePhoto({name:"salmon",preparation:"grilled",grams:100},catalog).food.fdcId).toBe(2706287);
  for(const [name,equivalent] of [["vegan delight","cheese pizza"],["spicy noodles","chicken breast"],["gluten-free supper","white bread"]]){
    const row=resolvePhoto({name,equivalent,grams:200},catalog);
    expect(row.food,name).toBeNull();
    expect(photoOptions(row,catalog,[]).some(f=>f.reviewOnly)).toBe(true);
  }
  expect(resolvePhoto({...plate,name:food.name},catalog,saved).food).toBeNull();
});
