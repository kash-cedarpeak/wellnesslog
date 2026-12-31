// Replay recognition results offline. No photos, network access or API keys.
// Input is a JSON array of individual scan foods plus optional reference fields.
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {fileURLToPath} from "node:url";
registerHooks({load(url,ctx,next){
  if(!url.endsWith("/surveyFoods.json?raw"))return next(url,ctx);
  return {shortCircuit:true,format:"module",source:"export default "+JSON.stringify(readFileSync(new URL(url),"utf8"))};
}});
const {loadSurvey}=await import("../src/foodCatalog.js");
const {identify,serving}=await import("../src/plate.js");
const {resolvePhoto,photoOptions}=await import("../src/photoEstimate.js");
const {benchmark}=await import("../tests/fixtures/meal-benchmark.js");
const data=process.argv[2]||fileURLToPath(new URL("../tests/fixtures/meal-photo.json",import.meta.url));
const fixtures=JSON.parse(readFileSync(data,"utf8"));
const results=benchmark(fixtures,await loadSurvey(),{identify,serving,resolvePhoto,photoOptions});
console.table(results.cases);
console.log(JSON.stringify(results.summary,null,2));
if(results.summary.failures)process.exitCode=1;
