// Whole phrases only. A preparation or allergen qualifier can change the food.
// Present the actual USDA match and keep ambiguous blends available for review.
const synonyms = [
  [2708408,"rice","white rice","cooked rice","cooked white rice","basmati rice","cooked basmati rice","steamed white rice"],
  [2708414,"brown rice","cooked brown rice"],
  [2708404,"white rice cooked with oil","cooked white rice with oil"],
  [2709001,"white rice with peas and oil","cooked white rice with peas and oil","seasoned white rice with peas and oil"],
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
export function matchFood(query,catalog){
  const key=normalizeFood(query);
  if(!key)return;
  const id=lookup.get(key);
  return id ? catalog.find(f=>f.fdcId===id) : catalog.find(f=>f.name.toLowerCase()===query.trim().toLowerCase());
}
// A generic curry sauce has an unknown recipe. Offer it as a choice only.
export const sauceSuggestion=query=>/^(?:biryani )?curry sauce with tomato and yogh?urt$/.test(normalizeFood(query));
