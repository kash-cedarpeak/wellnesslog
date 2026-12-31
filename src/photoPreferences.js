// Only store a confirmed name → catalog pointer. Resolve it against today's
// library on each scan. Never keep photos, model output or a previous portion.
export const photoKey=name=>name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g," ");
export function validPhotoMatches(list){
  const seen=new Set();
  const text=(s,n=120)=>typeof s==="string" && s.trim()===s && !/[\u0000-\u001f\u007f-\u009f]/.test(s) && [...s].length<=n;
  return Array.isArray(list)&&list.length<=100&&list.every(ref=>{
    if(!ref||!text(ref.query,80)||!ref.query||seen.has(ref.query))return false;
    seen.add(ref.query);
    const size=Object.keys(ref).length;
    if(ref.type==="usda")return size===3 && Number.isInteger(ref.id) && ref.id>0 && ref.id<=1e9;
    if(!text(ref.name)||!ref.name)return false;
    if(ref.type==="recipe"||ref.type==="featured")return size===3;
    return ref.type==="food" && size===6 && text(ref.portion) && ref.portion && text(ref.restaurant) &&
      typeof ref.barcode==="string" && /^(?:\d{8}|\d{12,14})?$/.test(ref.barcode);
  });
}
export function preference(row){
  const {food,guess}=row;
  if(!food||row.editing||row.parts||row.adjustment||row.preparation||food.ai||food.adjusted||!guess.name)return;
  const query=photoKey(guess.name), name=food.name;
  if(food.saved){
    if(food.origin==="My Recipes")return {query,type:"recipe",name};
    return {query,type:"food",name,portion:food.portion,restaurant:food.restaurant??"",barcode:food.barcode??""};
  }
  if(food.fdcId)return {query,type:"usda",id:food.fdcId};
  if(food.origin==="Recipe estimate")return {query,type:"featured",name};
}
export function pointsTo(a,b){
  return !!a && !!b && Object.keys(a).every(k=>a[k]===b[k]);
}
