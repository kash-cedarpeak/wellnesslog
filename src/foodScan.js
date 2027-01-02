import { exceedsWeight, fromHundred, servingBasis } from "./foodPortions.js";
// Read only amounts on the nutrition panel. Never infer amounts from %DV.
const fields=[
  ["protein",/\bprotein/i,"g"],["fat",/\btotal\s*fat/i,"g"],["carbs",/\btotal\s*carb(?:ohydrates?|s)?/i,"g"],
  ["fiber",/\b(?:dietary\s*)?fiber/i,"g"],["calcium",/\bcalcium/i,"mg"],["iron",/\biron/i,"mg"],
  ["potassium",/\bpotassium/i,"mg"],["magnesium",/\bmagnesium/i,"mg"],["zinc",/\bzinc/i,"mg"],
  ["vitaminD",/\bvitamin\s*d3?/i,"mcg"],["vitaminC",/\bvitamin\s*c/i,"mg"],
  ["vitaminB12",/\bvitamin\s*b12/i,"mcg"],["vitaminB6",/\bvitamin\s*b6/i,"mg"],
  ["phosphorus",/\bphosphorus/i,"mg"],["selenium",/\bselenium/i,"mcg"],
  ["folate",/\bfolate/i,"mcg"],["vitaminK",/\bvitamin\s*k/i,"mcg"],
  ["vitaminA",/\bvitamin\s*a/i,"mcg"],["vitaminE",/\bvitamin\s*e/i,"mg"],["thiamin",/\bthiamin[e]?/i,"mg"],
  ["riboflavin",/\briboflavin/i,"mg"],["iodine",/\biodine/i,"mcg"],
  ["manganese",/\bmanganese/i,"mg"],["chromium",/\bchromium/i,"mcg"],
  ["biotin",/\bbiotin/i,"mcg"],["copper",/\bcopper/i,"mg"],
  ["choline",/\bcholine/i,"mg"],["niacin",/\bniacin/i,"mg"],
  ["pantothenic",/\bpantothenic acid/i,"mg"],["molybdenum",/\bmolybdenum/i,"mcg"],
];
const scale={g:1,mg:1000,mcg:1000000};
const limit=s=>Array.from(s.trim()).slice(0,120).join("");
export function readPanel(raw) {
  const text=raw.replace(/[µμ]g/gi,"mcg").replace(/(\d),(?=\d{3}(?!\d))/g,"$1");
  const portion=limit(text.match(/\bserving\s*size[ :\t]*([^\n]*)/i)?.[1]??"");
  const nutrients={};
  const calories=text.match(/\bcalories\s*:?\s*(\d{1,4})(?![\d.%])/i);
  if (calories) nutrients.calories=+calories[1];
  for (const [key,pattern,target] of fields) {
    const amount=text.match(new RegExp(pattern.source+"[ :\\t]*(\\d*\\.?\\d+)\\s*(mcg|mg|g)\\b","i"));
    if (!amount) continue;
    const n=+amount[1]*scale[target]/scale[amount[2].toLowerCase()];
    if (n<=1000000) nutrients[key]=+n.toFixed(4);
  }
  // A single per-100 column may be printed alongside a smaller serving.
  // Leave multi-column panels for review rather than guessing a column.
  const per100=text.match(/\bper\s*100\s*(g|ml)\b/i);
  if(per100 && !/\bper\s+(serving|portion)\b/i.test(text)){
    const unit=per100[1].toLowerCase()==="g"?"g":"mL";
    const size=servingBasis(portion)[unit];
    if(size)return {portion,nutrients:fromHundred(nutrients,size)};
    return {portion:"100 "+unit,nutrients};
  }
  return {portion,nutrients};
}

export function validCode(code) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return false;
  return [...code].reverse().reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10===0;
}
function productNutrients(amounts,suffix) {
  const nutrients={};
  // Open Food Facts normalizes minerals and vitamins to grams.
  for (const [field,key,multiplier=1] of [
    ["energy-kcal","calories"],["proteins","protein"],["fat","fat"],["carbohydrates","carbs"],["fiber","fiber"],
    ["calcium","calcium",1000],["magnesium","magnesium",1000],["iron","iron",1000],["potassium","potassium",1000],
    ["zinc","zinc",1000],["vitamin-d","vitaminD",1e6],["vitamin-c","vitaminC",1000],["vitamin-b12","vitaminB12",1e6],
    ["phosphorus","phosphorus",1000],["copper","copper",1000],["selenium","selenium",1e6],
    ["vitamin-e","vitaminE",1000],["vitamin-k","vitaminK",1e6],["vitamin-b1","thiamin",1000],
    ["vitamin-b2","riboflavin",1000],["vitamin-b6","vitaminB6",1000],["biotin","biotin",1e6],
    ["iodine","iodine",1e6],["manganese","manganese",1000],["pantothenic-acid","pantothenic",1000],
  ]) {
    const n=amounts[field+suffix];
    if(Number.isFinite(n) && n>=0 && n*multiplier<=1e6) nutrients[key]=+(n*multiplier).toFixed(4);
  }
  return nutrients;
}
export function productFields(p) {
  const amounts=p.nutriments??{};
  const name=limit([p.brands,p.product_name].filter(Boolean).join(" · "));
  const portion=limit(p.serving_size??"");
  const basis=servingBasis(portion);
  const serving=productNutrients(amounts,"_serving");
  const hasServing=portion && ["calories","protein","carbs","fat"].some(k=>serving[k]!=null);
  if(hasServing && !exceedsWeight(serving,basis.g))return {name,portion,nutrients:serving};
  // Some records copy the per-100 column into the serving column. Only
  // recover from a separately provided, compatible column. Never mix them.
  const liquid=p.nutrition_data_per==="100ml" || (!p.nutrition_data_per && /\d\s*ml\b/i.test(p.quantity??""));
  const hundred=productNutrients(amounts,"_100g");
  const size=liquid?basis.mL:basis.g;
  if(hasServing && (!size || !Object.keys(serving).every(k=>hundred[k]!=null))){
    return {name,portion,nutrients:serving};
  }
  if(size)return {name,portion,nutrients:fromHundred(hundred,size)};
  return {name,portion:liquid?"100 mL":"100 g",nutrients:hundred};
}
export async function lookupProduct(code,signal) {
  if (!validCode(code)) throw Error("Check the barcode digits.");
  const url="https://world.openfoodfacts.org/api/v2/product/"+code+".json?fields=code,product_name,brands,quantity,serving_size,nutrition_data_per,nutriments";
  const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal});
  if(response.status===404) throw Error("Product not found. Scan the nutrition panel or enter it manually.");
  if(!response.ok) throw Error("Lookup unavailable. Try the nutrition panel.");
  const data=await response.json();
  if(!data.product || String(data.product.code??data.code).replace(/^0+/,"")!==code.replace(/^0+/,""))
    throw Error("No matching product. Try the nutrition panel.");
  return productFields(data.product);
}

export async function scanFoodImage(file,barcode,signal) {
  if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)||file.size>20*1024*1024)
    throw Error("Use a photo or screenshot under 20 MB.");
  const {surface,ocrWorker}=await import("./imageReader.js");
  const bitmap=await createImageBitmap(file);
  const {canvas,context}=surface(bitmap.width,bitmap.height,barcode?1:Math.min(2,Math.max(1,760/bitmap.width)));
  try {
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  } finally {bitmap.close()}
  signal.throwIfAborted();
  if (barcode) {
    const {decodeBarcode}=await import("./decodeBarcode.js");
    return decodeBarcode(canvas);
  }
  const worker=await ocrWorker();
  const cancel=()=>worker.terminate();
  signal.addEventListener("abort",cancel,{once:true});
  try {
    signal.throwIfAborted();
    const {data}=await worker.recognize(canvas,{tessedit_pageseg_mode:"6"});
    return readPanel(data.text);
  } finally {
    signal.removeEventListener("abort",cancel);
    await worker.terminate();
  }
}
