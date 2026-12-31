// Whole phrases only. A preparation or allergen qualifier can change the food.
// Present the actual USDA match and keep ambiguous blends available for review.
const synonyms = [
  [2707613,"naan","naans","naan bread","plain naan","plain naan bread","naan flatbread","tandoori naan"],
  [2707616,"pita","pita bread","pitta","pitta bread","plain pita"],
  [2707713,"roti","rotis","roti bread","chapati","chapatis","chapatti","chappati","chappatti","chapati bread"],
  [2707715,"paratha","parathas","plain paratha","paratha bread"],
  [2707154,"boiled egg","boiled eggs","hard boiled egg","hard boiled eggs","poached egg","poached eggs"],
  [2708408,"rice","white rice","cooked rice","cooked white rice","basmati rice","cooked basmati rice","steamed white rice"],
  [2708414,"brown rice","cooked brown rice"],
  [2708404,"white rice cooked with oil","cooked white rice with oil"],
  [2709001,"white rice with peas and oil","cooked white rice with peas and oil","seasoned white rice with peas and oil"],
  [2708999,"rice with peas","cooked rice with peas","cooked seasoned rice with peas","white rice with peas"],
  [2705929,"cooked chicken"],
  [2705968,"chicken breast","grilled chicken breast","cooked chicken breast","skinless chicken breast","grilled skinless chicken breast"],
  [2705966,"cooked skinless chicken","stewed chicken breast","skinless stewed chicken breast"],
  [2706032,"cooked chicken thigh","cooked skinless chicken thigh"],
  [2705849,"stew beef","beef stew meat"],
  [2710180,"vegetable oil","oil","cooking oil"],
  [2710186,"olive oil","extra virgin olive oil"],
  [2710168,"ghee","clarified butter"],
  [2710154,"butter"],
  [2707823,"corn tortilla","corn tortillas"],
  [2708202,"tortilla chips","plain tortilla chips"],
  [2707198,"scrambled egg","scrambled eggs"],
  [2709795,"onion","onions","raw onion","raw onions"],
  [2709719,"tomato","tomatoes","raw tomato","raw tomatoes","diced tomato","diced tomatoes"],
  [2709960,"green peas","peas","cooked green peas","cooked peas","frozen green peas"],
  [2705417,"plain yogurt","plain yoghurt","yogurt plain","yoghurt plain"],
  [2709782,"cilantro","cilantro garnish","fresh cilantro","coriander leaves","fresh coriander leaves"],
  [2709786,"garlic","fresh garlic","raw garlic"],
  [2709643,"raw broccoli"],
  [2710707,"tap water","water"],
];
export const normalizeFood = s=>s.toLowerCase().replace(/[-,()]+/g," ").trim().replace(/\s+/g," ");
const lookup=new Map(synonyms.flatMap(([id,...names])=>names.map(name=>[name,id])));
// Survey names often encode a generic match as "Milk, NFS" (not further
// specified). For raw foods require a named whole-item portion, e.g. one
// banana. Do not reduce a qualified preparation to an arbitrary search hit.
const indexes=new WeakMap();
function foodIndex(catalog){
  if(indexes.has(catalog))return indexes.get(catalog);
  const byName=new Map(),byId=new Map(),generic=new Map(),byWords=new Map();
  for(const food of catalog){
    if(food.fdcId)byId.set(food.fdcId,food);
    const key=normalizeFood(food.name);
    if(!byName.has(key))byName.set(key,food);
    const words=key.split(" ").sort().join(" ");
    byWords.set(words,byWords.has(words)?null:food);
    // USDA sometimes puts a category before the actual food name.
    const title=food.name.replace(/^(?:Fish|Fruit|Vegetable|Meat), /i,"");
    if(title!==food.name){
      const short=normalizeFood(title).split(" ").sort().join(" ");
      generic.set(short,generic.has(short)?null:food);
    }
    const m=/^([^,]+), (NFS|raw|NS as to (?:fat|type))$/i.exec(title);
    if(!m)continue;
    const base=normalizeFood(m[1]);
    if(m[2].toLowerCase()==="raw" && !food.portions?.some(([label])=>{
      const size=normalizeFood(label);
      return size==="1 "+base || size==="1 "+base.replace(/s$/,"") || size==="1 fruit" ||
        /^1 (?:small|medium|large)$/.test(size);
    }))continue;
    generic.set(base,generic.has(base)?null:food);
  }
  const index={byName,byId,generic,byWords};
  indexes.set(catalog,index);
  return index;
}
// Try regular singular/plural forms only as a fallback to literal names.
export function alternateName(name){
  if(!/[a-z]{3}$/i.test(name))return "";
  if(/ies$/.test(name))return name.slice(0,-3)+"y";
  if(/(?:ches|shes|xes|oes|sses)$/.test(name))return name.slice(0,-2);
  if(/s$/.test(name) && !/(ss|us|is)$/.test(name))return name.slice(0,-1);
  if(/[^aeiou]y$/.test(name))return name.slice(0,-1)+"ies";
  return name+(/(?:ch|sh|x|ss|ato)$/.test(name)?"es":"s");
}
export function matchFood(query,catalog){
  const key=normalizeFood(query).replace(/^(?:a|an) /,"");
  if(!key)return;
  const {byName,byId,generic}=foodIndex(catalog);
  const find=k=>byName.get(k)??byId.get(lookup.get(k))??generic.get(k)??generic.get(k.split(" ").sort().join(" "));
  return find(key)??find(alternateName(key))??undefined;
}

// A named Margherita isn't in the survey. Keep the dish name and make the
// reference food visible, including when the user changes the crust.
const pizzaCrusts=["","thin","medium","thick"];
const pizzaIds={cheese:[2708614,2708615,2708616,2708617],pepperoni:[2708638,2708639,2708640,2708641]};
export function pizzaReferences(query,catalog){
  const key=normalizeFood(query);
  if(!key.includes("pizza"))return [];
  if(key==="pizza")return ["cheese","pepperoni"].flatMap(kind=>{
    const [food]=pizzaReferences(kind+" pizza",catalog);
    return food?[{...food,reviewOnly:true}]:[];
  });
  const crust=key.match(/\b(thin|medium|thick) crust\b/)?.[1];
  const dish=key.replace(/\b(thin|medium|thick) crust\b/,"").trim().replace(/ +/g," ")
    .replace(/^pizza (\w+)$/,"$1 pizza");
  const margherita=["margherita pizza","margheritta pizza","margharita pizza","margarita pizza"].includes(dish);
  const kind=margherita || dish==="cheese pizza"?"cheese":dish==="pepperoni pizza"?"pepperoni":null;
  if(!kind)return [];
  const {byId}=foodIndex(catalog);
  const title=margherita?"Margherita pizza":kind==="cheese"?"Cheese pizza":"Pepperoni pizza";
  return pizzaIds[kind].flatMap((id,i)=>{
    const food=byId.get(id);
    const type=pizzaCrusts[i];
    if(!food?.per100 || (crust && type!==crust))return [];
    return [{...food,name:title+(type?", "+type+" crust":""),
      basis:kind+" pizza, "+(type?type+" crust":"crust unspecified"),
      portions:(food.portions??[]).map(([label,g])=>[label.replace(/^1 piece, NFS$/,"1 slice (size unspecified)")
        .replace(/^1 piece, /,"1 slice, "),g])}];
  });
}

// These choices always require a tap. Extra ingredients or preparation
// details in the detected name may be missing from the base food.
export function baseSuggestion(query,catalog){
  const key=normalizeFood(query);
  if(/^(?:biryani sauce|(?:biryani )?curry sauce with tomato and yogh?urt)$/.test(key))
    return foodIndex(catalog).byId.get(2710178);
  const base=key.replace(/^(?:(?:garlic|butter|buttered|cheese|stuffed|toasted|grilled|seasoned|fresh|small|medium|large) )+/,"")
    .replace(/ (?:with|topped with) .+$/,"");
  if(base && base!==key){
    const food=matchFood(base,catalog)??pizzaReferences(base,catalog)[0];
    if(food)return food;
  }
  // A missing flavor or style should not leave the person with a blank
  // picker. Keep the longest known whole phrase, never a substring.
  const terms=key.split(" ");
  const {byWords}=foodIndex(catalog);
  const reordered=s=>byWords.get(s.split(" ").sort().join(" "));
  for(let n=Math.min(4,terms.length-1);n>0;n--){
    const suffix=terms.slice(-n).join(" ");
    if(suffix.length<3)continue;
    const food=matchFood(suffix,catalog)??reordered(suffix)??reordered(alternateName(suffix))??pizzaReferences(suffix,catalog)[0];
    if(food)return food;
  }
}
