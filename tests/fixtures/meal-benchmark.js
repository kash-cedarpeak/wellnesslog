// Reference nutrition is optional and must be independently measured or
// calculated. Do not count a catalog lookup as a measured test meal.
function median(values){
  if(!values.length)return null;
  const sorted=values.toSorted((a,b)=>a-b),mid=Math.floor(values.length/2);
  return Math.round(100*(sorted[mid]+sorted[Math.floor((values.length-1)/2)])/2)/100;
}
export function benchmark(fixtures,catalog,{identify,serving,resolvePhoto,photoOptions}){
  if(!Array.isArray(fixtures)||!fixtures.length)throw Error("Supply an array of scan results.");
  let byName=0,review=0,ai=0,missing=0,verified=0,failures=0,wrongAuto=0,autoScored=0,top3=0,choicesScored=0;
  const errors={calories:[],protein:[],carbs:[],fat:[],fixedWeightCalories:[]};
  const cases=fixtures.map(({expected,choices,parts,reference,...guess})=>{
    if(!guess.name)throw Error("Every case needs a recognized name.");
    if(parts)guess.ingredients=parts.map(([name,grams])=>({name,grams}));
    const bare=identify({name:guess.name,grams:guess.grams,cups:guess.cups},catalog,[]);
    if(serving(bare,1,"Lunch",false))byName++;
    const row=resolvePhoto(guess,catalog);
    const item=serving(row,1,"Lunch",false);
    const ids=row.parts?.map(p=>p.food.fdcId)??(row.food?.fdcId?[row.food.fdcId]:[]);
    const suggestions=photoOptions(row,catalog,[]).slice(0,3);
    const status=!row.food?suggestions.length?"choose":"missing":!item?"portion":row.food.ai?"ai":row.parts?"ingredients":"catalog";
    if(!item){if(status==="missing")missing++;else review++}
    if(status==="ai")ai++;
    let pass;
    if(choices){
      choicesScored++;
      const found=suggestions.some(f=>choices.includes(f.fdcId));
      if(found)top3++;
      pass=!item&&found;
    }else if(expected){
      pass=Array.isArray(expected)?!!item && ids.length===expected.length&&ids.every(id=>expected.includes(id)):status===expected;
    }
    if(pass!==undefined){
      verified++;
      if(!pass)failures++;
      if(item&&!row.food.ai){autoScored++;if(!pass)wrongAuto++}
    }
    if(reference&&item){
      for(const key of ["calories","protein","carbs","fat"]){
        if(!(reference[key]>0)||item.nutrients[key]==null)continue;
        const pct=Math.abs(item.servings*item.nutrients[key]-reference[key])/reference[key]*100;
        errors[key].push(pct);
        if(key==="calories"&&reference.grams>0&&row.amount>0&&item.portion.endsWith(" g")){
          const fixed=item.nutrients.calories*reference.grams/row.amount;
          errors.fixedWeightCalories.push(Math.abs(fixed-reference.calories)/reference.calories*100);
        }
      }
    }
    return {dish:guess.name,status,result:ids.join(",")||suggestions[0]?.name||"—",pass};
  });
  const medianAbsolutePercentError=Object.fromEntries(Object.entries(errors).map(([key,values])=>[key,{n:values.length,median:median(values)}]));
  return {cases,summary:{total:cases.length,byName,withEstimate:cases.length-review-missing,ai,review,missing,
    verified,failures,autoScored,wrongAuto,choicesScored,top3,medianAbsolutePercentError}};
}
