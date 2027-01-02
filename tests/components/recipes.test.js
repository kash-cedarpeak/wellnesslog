import {test,expect} from "vitest";
import {searchFoods,nihari,loadSurvey,sameFood,withPortion} from "../../src/foodCatalog.js";
import {identify} from "../../src/plate.js";
import {validRecipes,validSavedFoods} from "../../src/nutrition.js";
import {ingredient,parseImport,asServing,suggest,parseLine,reusable} from "../../src/recipes.js";
import {recipeLink,cookingSteps} from "../../src/recipeDetails.js";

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

test("file import reads ingredient lines and directions without embedded URLs or metadata",()=>{
  const data=parseImport(JSON.stringify({"@graph":[{"@type":"Recipe",name:"Bowl",recipeYield:"4 servings",
    recipeIngredient:["1 1/2 cups rice","250 g beef"],url:"discard me",recipeInstructions:[{"@type":"HowToSection",
      name:"prep",itemListElement:[{text:"<p>Mix &amp; season.</p>",image:"discard me",url:"discard me"}]},"Simmer."]}]}));
  expect(data).toMatchObject({name:"Bowl",makes:4,rows:[{query:"rice",amount:1.5},{query:"beef",amount:250}]});
  expect(JSON.stringify(data)).not.toContain("discard me");
  expect(data.steps).toEqual(["prep — Mix & season.","Simmer."]);
  expect(suggest({portions:[["1 cup",183],["100 g",100]]},data.rows[1])).toEqual({index:1,servings:2.5});
  expect(suggest({portion:"1 cup"},parseLine("½ cup milk")).servings).toBe(0.5);
  expect(suggest({portion:"100 g",measure:{unit:"tsp",gramsPerTsp:5}},parseLine("1 tsp oil")).servings).toBe(0.05);
  expect(suggest({portion:"1 cup"},parseLine("4 fl oz milk")).servings).toBe(0.5);
  expect(suggest({portion:"100 g"},parseLine("1 tsp oil")).servings).toBeUndefined();
  expect(suggest({portion:"1 bowl"},parseLine("250 g soup")).servings).toBeUndefined();
  for(const s of ["{}", "[]", "a".repeat(501),"rice\n".repeat(51)]) expect(()=>parseImport(s)).toThrow();
});

test("only explicit safe recipe links and bounded plain cooking details belong to a recipe",()=>{
  const recipe={name:"Soup",makes:1,items:[ingredient(nihari)],steps:["Stir","Serve"],notes:"More cumin",sourceUrl:"https://food.example/soup"};
  expect(validRecipes([recipe])).toBe(true);
  expect(asServing(recipe)).not.toHaveProperty("notes");
  expect(recipeLink("https://food.example/soup?p=3&utm_campaign=x&token=hidden#steps",true)).toBe("https://food.example/soup?p=3");
  for(const sourceUrl of ["javascript:alert(1)","http://food.example/","https://user:x@food.example/a","https://host.local/","https://127.0.0.1/","https://food.example:88/","https://host.example/ bad"]){
    expect(validRecipes([{...recipe,sourceUrl}])).toBe(false);
  }
  for(const steps of [[],[{}],[""],["a".repeat(2001)],Array(61).fill("Stir"),Array(7).fill("b".repeat(1800))])
    expect(validRecipes([{...recipe,steps}])).toBe(false);
  expect(cookingSteps("Wash.\nSimmer.")).toEqual(["Wash.","Simmer."]);
  expect(cookingSteps(["ok","x".repeat(2001)])).toEqual([]);
  expect(validRecipes([{...recipe,notes:"x".repeat(1501)}])).toBe(false);
});

test("nutrition needs a known yield, one serving and explicit units",()=>{
  const read=(facts,yieldText=5)=>parseImport(JSON.stringify({"@type":"Recipe",recipeIngredient:["1 cup rice"],
    recipeYield:yieldText,nutrition:{servingSize:"1 serving",calories:"385 kcal",...facts}})).perServing;
  expect(read({proteinContent:"21.5 g",fatContent:"100 mg",fiberContent:"3",image:"unused"})).toEqual({calories:385,protein:21.5});
  for(const servingSize of [undefined,"100 g","1 bowl","2 servings","1 recipe"])expect(read({servingSize})).toBeUndefined();
  for(const calories of ["800 kJ","12",null,"-1 kcal","Infinity kcal"])expect(read({calories})).toBeUndefined();
  expect(read({},"4-6")).toBeUndefined();
});

test("incomplete drafts stay out of food search, photos and totals",()=>{
  const draft={name:"Lunch",makes:5,items:[],review:[ingredient(nihari),{line:"1/4 cup dal"}]};
  expect(validRecipes([draft])).toBe(true);
  expect(asServing(draft)).toBeNull();
  expect(reusable({recipes:[draft]})).toEqual([]);
  for(const changes of [{items:[ingredient(nihari)]},{review:[{line:""}]},{review:[{line:"x".repeat(501)}]},
    {review:[{line:"1 cup rice",url:"private"}]},{review:[ingredient(nihari)]},{perServing:{calories:1}},{review:Array(51).fill({line:"x"})}])
    expect(validRecipes([{...draft,...changes}])).toBe(false);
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
  expect(match.amount).toBe(1);
  expect(match.measure).toBe("recipe");
});
