// Only keep a source supplied by the user. Ignore page-provided URLs, share
// tokens, tracking parameters and section fragments on automatic imports.
export function recipeLink(raw, imported=false) {
  if(typeof raw!=="string" || !/^https:\/\//i.test(raw.trim()) || /[\\\u0000-\u001f]/.test(raw))return "";
  try {
    const u=new URL(raw.trim());
    const host=u.hostname;
    if(u.protocol!=="https:" || u.username || u.password || u.port || !host.includes(".") ||
      host.length>253 || /\.(?:local|localhost|\d+)$/.test(host) ||
      host.split(".").some(s=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)))return "";
    u.hash="";
    if(imported){
      for(const key of [...u.searchParams.keys()]){
        if(!/^(p|id|recipe_id)$/.test(key)||!u.searchParams.getAll(key).every(v=>/^\d+$/.test(v)))u.searchParams.delete(key);
      }
    }
    return u.href.length<=2048 && !/%(?![0-9a-f]{2})/i.test(u.href)?u.href:"";
  }catch{return ""}
}

const clean=(v,max)=>typeof v==="string" && !!v && v===v.trim() && !v.includes("\0") && [...v].length<=max;
export function validRecipeDetails(r){
  if("sourceUrl" in r && (!r.sourceUrl || recipeLink(r.sourceUrl)!==r.sourceUrl))return false;
  if("notes" in r && !clean(r.notes,1500))return false;
  if(!("steps" in r))return true;
  const a=r.steps;
  return Array.isArray(a) && a.length>0 && a.length<=60 && a.every(s=>clean(s,2000)) &&
    a.reduce((sum,s)=>sum+[...s].length,0)<=12000;
}

// Never insert remote markup into the document. Accept plain strings and
// structured Recipe/HowTo sections in the order provided.
export function cookingSteps(instructions){
  const steps=[];
  let invalid=false;
  function visit(v,depth){
    if(depth>12 || steps.length>60){invalid=true;return}
    if(Array.isArray(v)){for(const part of v)visit(part,depth+1);return}
    if(v && typeof v==="object"){
      const first=steps.length;
      visit(v.itemListElement??v.text,depth+1);
      const title=typeof v.name==="string"?v.name.trim():"";
      if(v.itemListElement && first<steps.length && clean(title,160))steps[first]=title+" — "+steps[first];
      return;
    }
    if(typeof v!=="string")return;
    const text=v.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"")
      .replace(/<br\s*\/?>|<\/(?:li|p)>/gi,"\n").replace(/<[^<>]{1,500}>/g,"")
      .replace(/&(?:amp|nbsp|quot|apos|#39|#039);/gi,m=>({"&amp;":"&","&nbsp;":" ","&quot;":'"'}[m.toLowerCase()]??"'"));
    for(const line of text.split(/\r?\n/)){
      const step=line.trim().replace(/\s+/g," ");
      if(step)steps.push(step);
    }
  }
  visit(instructions,0);
  return !invalid && validRecipeDetails({steps})?steps:[];
}
