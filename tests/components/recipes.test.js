import {test,expect} from "vitest";
import {searchFoods,nihari,loadSurvey,sameFood,withPortion} from "../../src/foodCatalog.js";
import {identify} from "../../src/plate.js";
import {validRecipes,validSavedFoods} from "../../src/nutrition.js";
import {ingredient,parseImport,asServing,suggest,parseLine,reusable} from "../../src/recipes.js";

test("common searches surface generic USDA fast food portions",async()=>{
  const survey=await loadSurvey();
  for(const query of ["burger","cheeseburger","fries","chicken nuggets","fastfood burger"]){
    const first=withPortion(searchFoods(query,survey)[0].food);
    expect(first.name).toContain("fast food");
    expect(first.nutrients.calories).toBeGreaterThan(0);
    if(query==="fries")expect(first.portion).toBe("1 medium fast food order");
  }
  expect(searchFoods("nihari")[0].food).toBe(nihari);
});

test("personal restaurant meals stay distinct and photos need an explicit match",()=>{
  const first={...ingredient(nihari),restaurant:"Market Cafe"};
  const second={...first,restaurant:"Main Street"};
  expect(validSavedFoods([first,second])).toBe(true);
  expect(validSavedFoods([{...first,restaurant:42}])).toBe(false);
  expect(sameFood(first,second)).toBe(false);
  expect(sameFood(first,{...first,restaurant:"market cafe"})).toBe(true);
  expect(searchFoods("street nihari",[],null,[first,second])[0].food.restaurant).toBe("Main Street");
  expect(identify({name:"Beef nihari",grams:250},[],[first,second]).food).toBe(nihari);
  expect(ingredient(first).restaurant).toBe(first.restaurant);
});

test("file import reads only ingredient lines from Recipe JSON-LD, never paths or directions",()=>{
  const data=parseImport(JSON.stringify({"@graph":[{"@type":"Recipe",name:"Bowl",recipeYield:"4 servings",
    recipeIngredient:["1 1/2 cups rice","250 g beef"],recipeInstructions:"discard me"}]}));
  expect(data).toMatchObject({name:"Bowl",makes:4,rows:[{query:"rice",amount:1.5},{query:"beef",amount:250}]});
  expect(JSON.stringify(data)).not.toContain("discard me");
  expect(suggest({portions:[["1 cup",183],["100 g",100]]},data.rows[1])).toEqual({index:1,servings:2.5});
  expect(suggest({portion:"1 cup"},parseLine("½ cup milk")).servings).toBe(0.5);
  expect(suggest({portion:"1 bowl"},parseLine("250 g soup")).servings).toBeUndefined();
  for(const s of ["{}", "[]", "a".repeat(501),"rice\n".repeat(51)]) expect(()=>parseImport(s)).toThrow();
});

test("personal recipes scale once and cannot persist raw photos or dates",()=>{
  const recipe={name:"Lunch",makes:2,items:[ingredient(nihari,0,1.5)]};
  expect(validRecipes([recipe])).toBe(true);
  expect(asServing(recipe).nutrients.protein).toBe(21);
  expect(validRecipes([{...recipe,photo:"jpeg"}])).toBe(false);
  expect(validRecipes([{...recipe,makes:0}])).toBe(false);
  expect(validRecipes([{...recipe,items:[{...recipe.items[0],meal:"Lunch"}]}])).toBe(false);
  const match=identify({name:"Lunch",grams:120},[],reusable({recipes:[recipe]}));
  expect(match.food.origin).toBe("My Recipes");
  expect(match.amount).toBeNull();
});
