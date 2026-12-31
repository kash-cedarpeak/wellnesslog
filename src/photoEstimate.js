import {featured} from "./foodCatalog.js";
import {choose,identify,options} from "./plate.js";
import {ingredient,fitted,fromParts} from "./mealRefine.js";
import {photoKey,pointsTo,preference} from "./photoPreferences.js";

// References are scoped to the current user's library. Never reuse a scan's
// previous quantity or silently choose between two possible saved targets.
export function rememberedFood(ref,catalog,saved){
  if(!ref)return;
  if(ref.type==="usda")return catalog.find(f=>f.fdcId===ref.id)??featured.find(f=>f.fdcId===ref.id);
  if(ref.type==="featured")return featured.find(f=>!f.fdcId&&f.name===ref.name);
  const results=saved.map(f=>({...f,saved:true})).filter(food=>
    pointsTo(ref,preference({food,guess:{name:ref.query}})));
  if(results.length===1)return results[0];
}

// A model-suggested substitute is never an exact personal match. Keep
// preparation and dietary qualifiers visible and require review on conflicts.
function compatible(guess,food){
  const description=photoKey(guess.name+" "+(guess.preparation||"")).replaceAll("-"," ");
  const reference=photoKey(food.name).replaceAll("-"," ");
  const qualifiers=/\b(?:vegan|vegetarian|plant based|gluten free|nut free|dairy free|lactose free|sugar free|unsweetened|without|no|raw|fried|breaded|grilled|roasted|skinless|stuffed)\b/g;
  const required=description.match(qualifiers)??[];
  const meats=/\b(?:beef|pork|ham|chicken|lamb|turkey|bacon|pepperoni|shrimp|salmon)\b/g;
  if((reference.match(meats)??[]).some(m=>!description.includes(m)))return false;
  return required.every(q=>q!=="without" && q!=="no" && reference.includes(q)) &&
    !/\b(?:with|topped with)\b/.test(description);
}

function reconstructed(row,catalog){
  const {ingredients,grams}=row.guess;
  if(!grams || !ingredients || ingredients.length<2 || ingredients.length>6)return;
  const parts=ingredients.map(p=>ingredient(p,catalog));
  const sum=parts.reduce((n,p)=>n+p.grams,0);
  // Never discard unmatched ingredients or scale a partial breakdown up to
  // the full dish. A small difference is normal for rounded weights.
  if(Math.abs(sum-grams)>grams*.15 || parts.some(p=>!p.food || p.grams<.1 ||
    photoKey(p.name)===photoKey(row.guess.name)))return;
  const result=fromParts(row,fitted(parts,grams),"ingredients");
  if(result)return {...result,guess:row.guess,measure:"grams"};
}

export function resolvePhoto(guess,catalog,saved=[],preferences=[]){
  const row=identify(guess,catalog,saved);
  const ref=preferences.find(p=>p.query===photoKey(guess.name));
  const remembered=rememberedFood(ref,catalog,saved);
  if(remembered){
    choose(row,remembered,true);
    return row;
  }
  // A visible cooking style can resolve a more specific database entry.
  if(row.food?.saved)return row;
  if(guess.preparation){
    const specific=identify({name:guess.preparation+" "+guess.name},catalog,[]).food;
    if(specific && compatible(guess,specific))choose(row,specific,true);
  }
  if(row.food)return row;
  // Preserve personal ambiguities for explicit selection.
  if(options(guess.name,catalog,saved).some(f=>f.saved))return row;
  const equivalent=guess.equivalent?.trim();
  const candidate=equivalent && identify({name:equivalent},catalog,[]).food;
  // A generic reference such as "pancakes" omits the blueberries in a
  // named variation. Prefer a complete breakdown over a stripped base.
  const usable=candidate && compatible(guess,candidate);
  const broad=usable && (equivalent.trim().split(/\s+/).length===1 || /\bNFS\b/.test(candidate.name));
  if(!usable||broad){
    const mixed=reconstructed(row,catalog);
    if(mixed)return mixed;
  }
  if(usable){
    choose(row,{...candidate,basis:candidate.basis||candidate.name,dish:guess.name},true);
    return row;
  }
  if(guess.per100){
    // The server validates macronutrient mass and energy. No implicit 100 g
    // serving and no micronutrients invented for this estimate.
    choose(row,{name:guess.name,per100:guess.per100,ai:true},true);
  }
  return row;
}

export function photoOptions(row,catalog,saved){
  const hits=options(row.query,catalog,saved);
  const equivalent=row.guess.equivalent;
  if(!equivalent||photoKey(row.query)!==photoKey(row.guess.name))return hits;
  const related=options(equivalent,catalog,[]).filter(f=>!hits.some(h=>h===f || f.fdcId && h.fdcId===f.fdcId))
    .map(f=>({...f,reviewOnly:true}));
  return [...hits.filter(f=>f.saved),...related.slice(0,3),...hits.filter(f=>!f.saved)].slice(0,16);
}

export function evidence(row){
  if(!row.food||row.editing)return {level:"pending",title:"Choose a match"};
  if(row.food.ai)return {level:"ai",title:"AI estimate"};
  if(row.food.saved&&!row.food.adjusted)return {level:"saved",title:"Saved nutrition"};
  return {level:"estimated",title:"Estimated nutrition"};
}
