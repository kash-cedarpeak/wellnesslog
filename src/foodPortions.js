// US nutrition label measures (21 CFR 101.9(b)(5)(viii)). An explicit
// gram or mL equivalent on the food always takes precedence.
const mass = {g:1, oz:28, kg:1000, mg:0.001};
const volume = {tsp:5, tbsp:15, cup:240, "fl oz":30, mL:1, L:1000};
export const portionUnits = ["serving", ...Object.keys(mass), ...Object.keys(volume)];
const aliases = {
  g:"g", gram:"g", grams:"g", kg:"kg", kilogram:"kg", kilograms:"kg",
  mg:"mg", milligram:"mg", milligrams:"mg", oz:"oz", ounce:"oz", ounces:"oz",
  ml:"mL", milliliter:"mL", milliliters:"mL", millilitre:"mL", millilitres:"mL",
  l:"L", liter:"L", liters:"L", litre:"L", litres:"L",
  floz:"fl oz", fluidounce:"fl oz", fluidounces:"fl oz",
  cup:"cup", cups:"cup", tbsp:"tbsp", tablespoon:"tbsp", tablespoons:"tbsp",
  tsp:"tsp", teaspoon:"tsp", teaspoons:"tsp",
};
const fractions = {"¼":"1/4","½":"1/2","¾":"3/4","⅓":"1/3","⅔":"2/3","⅛":"1/8"};
export function readMeasure(part) {
  const s=part.replace(/[¼½¾⅓⅔⅛]/g,c=>" "+fractions[c]).trim().toLowerCase();
  const m=s.match(/^(?:(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)|(\d*\.?\d+))\s*((?:fl\.?\s*oz|fluid\s+ounces?|[a-z]+)\.?)$/);
  if(!m)return;
  const n=m[4]?Number(m[4]):Number(m[1]||0)+Number(m[2])/Number(m[3]);
  const key=m[5].replace(/[.\s]/g,"");
  if(!Object.hasOwn(aliases,key) || !Number.isFinite(n) || n<=0 || n>1e6)return;
  return {n,unit:aliases[key]};
}

// Parse the serving itself and explicit equivalents, never a weight buried
// in a product name or an arbitrary number from a package description.
export function servingBasis(text="") {
  const measures = [text.split("(")[0], ...Array.from(text.matchAll(/\(([^()]*)\)/g),m=>m[1])];
  const basis={};
  for(const part of measures) {
    const parsed=readMeasure(part);
    if(!parsed)continue;
    const {unit,n}=parsed;
    basis[unit]=n;
    if(mass[unit])basis.g ??= n*mass[unit];
    if(volume[unit])basis.mL ??= n*volume[unit];
  }
  return basis;
}

export function validMeasure(m) {
  return !!m && typeof m==="object" && !Array.isArray(m) &&
    Object.keys(m).every(k=>k==="unit" || k==="gramsPerTsp") && portionUnits.includes(m.unit) &&
    (!("gramsPerTsp" in m) || (Number.isFinite(m.gramsPerTsp) && m.gramsPerTsp>0 && m.gramsPerTsp<=1e6));
}

// Check individual amounts against an explicit label weight. Allow for
// rounding and never infer a weight from a volume or sum overlapping macros.
export function exceedsWeight(nutrients, grams) {
  return grams>0 && ["fat","protein","carbs","fiber"].some(key=>nutrients[key]>grams+0.5);
}

export function fromHundred(nutrients, size) {
  return Object.fromEntries(Object.entries(nutrients).filter(([,value])=>value!=null).map(([key,value])=>
    [key, +(value*size/100).toPrecision(12)]));
}

// One denominator for the preview, stored serving count, and subsequent edits.
export function unitsPerServing(basis,unit,gramsPerTsp) {
  if(unit==="serving")return 1;
  if(!portionUnits.includes(unit))return;
  if(basis[unit])return basis[unit];
  if(mass[unit]){
    const grams=basis.g ?? (gramsPerTsp>0 && basis.mL*gramsPerTsp/5);
    if(grams>0)return grams/mass[unit];
  }else{
    const ml=basis.mL ?? (gramsPerTsp>0 && basis.g*5/gramsPerTsp);
    if(ml>0)return ml/volume[unit];
  }
}

// A USDA serving may be selected by weight while another portion of the
// very same food gives the weight of a cup, tablespoon or teaspoon.
function catalogGramsPerTsp(food) {
  for(const [label,grams] of food?.portions??[]) {
    const {mL}=servingBasis(label);
    if(mL && grams>0)return grams*5/mL;
  }
}

export function foodMeasure(food) {
  const basis=servingBasis(food?.portion);
  const {unit="serving",gramsPerTsp=catalogGramsPerTsp(food)}=food?.measure??{};
  const per=unitsPerServing(basis,unit,gramsPerTsp);
  return {unit:per?unit:"serving", gramsPerTsp, amount:+((food?.servings??1)*(per||1)).toPrecision(12)};
}

export function portionText(food) {
  const {unit,amount}=foodMeasure(food);
  const value=amount.toLocaleString("en-US",{maximumFractionDigits:4});
  if(unit==="serving")return amount===1 ? food.portion : value+" × "+food.portion;
  return value+" "+unit;
}
