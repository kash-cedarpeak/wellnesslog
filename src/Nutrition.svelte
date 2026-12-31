<script>
  import { onMount } from "svelte";
  import { shift, fmt } from "./data.js";
  import { foodTitle, mealNames, validFoodLog, validSavedFoods, validRecipes, coverage, dailyDoses } from "./nutrition.js";
  import MacroPlan from "./MacroPlan.svelte";
  import RecipeEditor from "./RecipeEditor.svelte";
  import RecipeDetails from "./RecipeDetails.svelte";
  import {asServing, isDraft, reusable} from "./recipes.js";
  import {filterSavedFoods,sameFood} from "./foodCatalog.js";
  import Search from "@lucide/svelte/icons/search";
  import { macroPlan } from "./macros.js";
  import FoodEntry from "./FoodEntry.svelte";
  import NutrientCoverage from "./NutrientCoverage.svelte";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Plus from "@lucide/svelte/icons/plus";
  import Check from "@lucide/svelte/icons/check";
  import Bookmark from "@lucide/svelte/icons/bookmark";
  import Chart from "@lucide/svelte/icons/chart-no-axes-combined";
  import Sunrise from "@lucide/svelte/icons/sunrise";
  import Sun from "@lucide/svelte/icons/sun";
  import Sunset from "@lucide/svelte/icons/sunset";
  import Apple from "@lucide/svelte/icons/apple";
  import Calendar from "@lucide/svelte/icons/calendar-days";

  let {profile,entries,today,foodJournal,saveProfileField,library,labelsPage}=$props();
  let date=$state(""), reading=$state(true),busy=$state(false),error=$state(""),readError=$state("");
  let row=$state.raw(), doses=$state.raw(new Map()), yesterday=$state.raw([]);
  let draft=$state.raw(), showCoverage=$state(false), planned=$state(true), tab=$state("diary");
  let editor=$state(null), viewing=$state(null), methodDraft=$state(null);
  const recipes=$derived(profile.recipes??[]);
  const dishes=$derived(recipes.map(recipe=>({recipe,food:asServing(recipe),items:recipe.review??recipe.items})));
  const catalog=$derived(reusable(profile));
  const saved=$derived(profile.savedFoods??[]);
  let foodQuery=$state("");
  const savedResults=$derived(filterSavedFoods(saved,foodQuery));
  const foods=$derived(row?.body.items??[]);
  const goals=$derived(macroPlan(profile.health,today));
  const full=$derived(coverage(doses,profile.nutrition,goals??{},foods));
  const eaten=$derived(coverage(doses,profile.nutrition,goals??{},foods,true));
  const chart=$derived(planned?full:eaten);
  const mealIcons=[Sunrise,Sun,Sunset,Apple];
  const metrics=[["calories","Energy","kcal","var(--accent)"],["protein","Protein","g","#63c9be"],["carbs","Carbs","g","var(--purple)"],["fat","Fat","g","var(--orange)"]];
  const totals=$derived(metrics.map(([key,name,unit,color])=>({
    name,unit,color,total:chart.rows.find(r=>r.key===key).total,target:goals?.[key]
  })));
  const groups=$derived.by(()=>{
    const meals=mealNames.map((meal,i)=>({meal,Icon:mealIcons[i],items:[]}));
    const other={meal:"Other",Icon:Apple,items:[]};
    foods.forEach((item,index)=>{
      const group=meals[mealNames.indexOf(item.meal)]??other;
      group.items.push({item,index});
    });
    return other.items.length ? [...meals,other] : meals;
  });
  const amount=n=>n.toLocaleString("en-US",{maximumFractionDigits:1});
  const locked=$derived(busy||reading);
  const heading=$derived(date===today?"Today":date===shift(today,1)?"Tomorrow":date===shift(today,-1)?"Yesterday":fmt(date,{weekday:"long"}));
  const present=item=>saved.findIndex(f=>sameFood(f,item));
  const portion=item=>item.servings===1 ? item.portion : amount(item.servings)+" × "+item.portion;
  onMount(()=>{load(today)});
  async function read(day){
    const previous=shift(day,-1);
    const [logs,windows]=await Promise.all([foodJournal.read(previous,day),foodJournal.supplements(day)]);
    return {row:logs.find(r=>r.id===day), prior:logs.find(r=>r.id===previous)?.body.items??[], doses:dailyDoses(windows,day)};
  }
  function apply(day,snapshot){
    date=day;row=snapshot.row;doses=snapshot.doses;yesterday=snapshot.prior;
    if(day>today)planned=true;
  }
  async function load(day){
    if(!day||day<"1000-01-02"||day>"9999-12-31"||busy)return;
    error="";readError="";reading=true;date=day;
    try{apply(day,await read(day))}
    catch(e){readError=e.message||"Couldn’t load the food diary."}
    finally{reading=false}
  }
  function open(options={}){
    error="";draft=options;
  }
  async function write(item,day=date,index=draft?.index){
    if(locked||readError)return;
    busy=true;error="";
    try{
      const current=day===date?{row,prior:yesterday,doses}:await read(day);
      const items=[...(current.row?.body.items??[])];
      if(index!=null){
        if(item)items[index]=item;
        else items.splice(index,1);
      }else items.push(...(Array.isArray(item) ? item : [item]));
      const body={id:day,date:day,items};
      if(!validFoodLog(body))throw Error("Check the amounts and names. A day holds up to 100 foods.");
      const version=await foodJournal.write(body,current.row?.version??0);
      apply(day,{...current,row:{body,version}});
      draft=undefined;tab="diary";
      if(Array.isArray(item) ? item.some(f=>f.planned) : item?.planned) planned=true;
    }catch(e){error=e.message||"Couldn’t save. Please retry."}
    finally{busy=false}
  }
  async function bookmark(item,onlySave=false){
    if(locked)return;
    const list=[...saved];
    const i=present(item);
    const copy={...item};
    delete copy.planned;
    if(i<0)list.unshift(copy);
    else if(onlySave)list[i]=copy;
    else list.splice(i,1);
    if(!validSavedFoods(list)){error="Check the serving and amounts. My Foods holds up to 100 items.";return}
    busy=true;error="";
    try{
      await saveProfileField("savedFoods",list.length?list:null);
      if(onlySave){draft=undefined;foodQuery="";tab="foods"}
    }catch(e){error=e.message||"Couldn’t update My Foods."}
    finally{busy=false}
  }
  async function saveRecipe(recipe,index=null) {
    if(locked)return false;
    const list=[...recipes];
    if(index===null)list.unshift(recipe);
    else if(recipe)list[index]=recipe;
    else list.splice(index,1);
    if(!validRecipes(list)|| (recipe && !isDraft(recipe) && !asServing(recipe))){
      error="Check the amounts. My Recipes holds up to 50 recipes and 300 ingredients in total.";
      return false;
    }
    if(recipe && list.some((r,i)=>i!==(index??0) && r.name.toLowerCase()===recipe.name.toLowerCase())){
      error="You already have a recipe with this name. Choose a different name.";
      return false;
    }
    busy=true;error="";
    try{
      await saveProfileField("recipes",list.length?list:null);
      editor=null;methodDraft=null;
      return true;
    }catch(e){error=e.message||"Couldn’t save this recipe.";return false}
    finally{busy=false}
  }
</script>

{#snippet coverageButton()}
  <button class="green" disabled={locked} onclick={()=>showCoverage=true}><Chart size={17}/>Nutrient coverage <ChevronRight size={16}/></button>
{/snippet}

<div class="diary">
  <div class="seg nutritionViews" role="group" aria-label="Nutrition views">
    <button aria-pressed={tab==="diary"} onclick={()=>tab="diary"}>Food diary</button>
    <button aria-pressed={tab==="foods"} onclick={()=>tab="foods"}>My Foods</button>
    <button aria-pressed={tab==="recipes"} onclick={()=>tab="recipes"}>My Recipes</button>
    <button aria-pressed={tab==="plan"} onclick={()=>tab="plan"}>Macro Plan</button>
  </div>
  {#if tab!=="plan"}
    <div class="bar">
      {#if tab==="diary"}
        <div class="dates">
          <button aria-label="Previous day" disabled={locked||date<="1000-01-02"} onclick={()=>load(shift(date,-1))}><ChevronLeft size={19}/></button>
          <label><Calendar size={17}/><b>{heading}</b>{#if date}<span>{fmt(date,{month:"short",day:"numeric",year:"numeric"})}</span>{/if}
            <input type="date" aria-label="Diary date" min="1000-01-02" max="9999-12-31" value={date} disabled={locked} onclick={e=>e.currentTarget.showPicker?.()} onchange={e=>{if(e.currentTarget.validity.valid && e.currentTarget.value)load(e.currentTarget.value);else e.currentTarget.value=date}}/>
          </label>
          <button aria-label="Next day" disabled={locked||date>="9999-12-31"} onclick={()=>load(shift(date,1))}><ChevronRight size={19}/></button>
          {#if date!==today}<button class="return" disabled={locked} onclick={()=>load(today)}>Today</button>{/if}
        </div>
      {/if}
      {#if tab==="recipes"}
        <button class="bright" disabled={locked||!!readError} onclick={()=>{error="";editor=recipes.length}}><Plus size={18}/>New recipe</button>
      {:else}
        <button class="bright" disabled={locked||!!readError} onclick={()=>open()}><Plus size={18}/>Add food</button>
      {/if}
    </div>
    {#if error && !draft && editor===null}<p role="alert">{error}</p>{/if}
  {/if}
  {#if tab==="plan"}
    <div class="planView">
      <MacroPlan health={profile.health} {today} unit={profile.unit} persist={v=>saveProfileField("health",v)}/>
      {@render coverageButton()}
    </div>
  {:else if readError}<p role="alert">{readError} <button onclick={()=>load(date)}>Retry</button></p>
  {:else if reading}<small role="status">Loading diary…</small>
  {:else if tab==="recipes"}
    <section class="box">
      <h2>My Recipes</h2>
      <small>Open a recipe to cook or edit it. Use + to log a serving for {heading.toLowerCase()}, {fmt(date)}.</small>
      {#each dishes as {recipe,food,items},i}
        <div class="food">
          {#if isDraft(recipe)}
            <button class="body" disabled={busy} onclick={()=>{error="";editor=i}}>
              <b>{recipe.name}</b><small>Draft · {items.filter(item=>item.line).length} to match</small>
            </button>
            <button class="green" disabled={busy} aria-label={"Continue "+recipe.name} onclick={()=>{error="";editor=i}}>Continue</button>
          {:else}
            <button class="body" disabled={busy} onclick={()=>viewing=i}>
              <b>{recipe.name}</b><small>{items.length} {items.length===1?"ingredient":"ingredients"} · {food?.nutrients.calories?amount(food.nutrients.calories)+" kcal per serving":food?"1 serving":"Review amounts"}{recipe.perServing?" · Recipe nutrition":""}</small>
            </button>
            <button disabled={busy} aria-label={"Edit "+recipe.name} onclick={()=>{error="";editor=i}}>Edit</button>
            <button disabled={!food||busy} aria-label={"Add "+recipe.name} onclick={()=>open({existing:food})}><Plus size={18}/></button>
          {/if}
        </div>
      {:else}<p class="empty">Add ingredients or import a recipe. Save it once and log any portion.</p>{/each}
    </section>
  {:else if tab==="foods"}
    <section class="box">
      <h2>My Foods</h2>
      <small>Use a saved food for {heading.toLowerCase()}, {fmt(date)}. Removing it here keeps past entries.</small>
      <div class="foodSearch">
        <Search size={18} aria-hidden="true"/>
        <input type="search" aria-label="Search by food or restaurant" placeholder="Search by food or restaurant" bind:value={foodQuery}/>
      </div>
      {#each savedResults as item}
        <div class="food">
          <button class="body" onclick={()=>open({existing:item})}><b>{foodTitle(item)}</b><small>{portion(item)}{item.origin?" · "+item.origin:""}</small></button>
          <button class="saved" disabled={busy} aria-label={"Remove "+foodTitle(item)+" from My Foods"} onclick={()=>bookmark(item)}><Bookmark fill="currentColor" size={18}/></button>
          <button aria-label={"Add "+foodTitle(item)} onclick={()=>open({existing:item})}><Plus size={18}/></button>
        </div>
      {:else}
        {#if saved.length}
          <p class="empty" role="status">No saved foods match your search.</p>
          <button class="green" onclick={()=>foodQuery=""}>Clear search</button>
        {:else}
          <p class="empty">Choose Add food to save a dish or label here, or bookmark a diary entry.</p>
        {/if}
      {/each}
    </section>
  {:else}
    <div class="columns">
      <section class="box summary">
        <div class="summaryHeader">
        <h2>Daily nutrition</h2>
        <div class="switches" role="group" aria-label="Daily totals">
          <button aria-pressed={!planned} onclick={()=>planned=false}>Eaten</button>
          <button aria-pressed={planned} onclick={()=>planned=true}>Full plan</button>
        </div>
        </div>
        <div class="macroGrid" aria-live="polite">
          {#each totals as {name,unit,color,total,target}}
            <div>
              <div class="macroRow">
                <span><i style:background={color}></i>{name}</span>
                <b>{amount(total)}<small>{target?" / "+target:""} {unit}</small></b>
              </div>
              {#if target}
                <div class="macroTrack"><i style:background={color} style:width={Math.min(100,total/target*100)+"%"}></i></div>
              {/if}
            </div>
          {/each}
        </div>
        <small>{planned?"Eaten and planned food plus supplements scheduled for this date.":"Eaten food and checked supplements."}</small>
        {@render coverageButton()}
      </section>
      <div class="meals">
        {#each groups as {meal,Icon,items},i}
          <section class="box meal" aria-label={meal}>
            <div class="title"><Icon size={19}/><h2>{meal}</h2>
              {#if i<4}<button aria-label={"Add to "+meal} disabled={busy} onclick={()=>open({meal})}><Plus size={18}/></button>{/if}
            </div>
            {#each items as {item,index}}
              <div class="food">
                {#if date<=today}
                  <button class="check" role="checkbox" aria-checked={!item.planned} aria-label={foodTitle(item)+" eaten"} disabled={busy}
                    onclick={()=>write({...item,planned:!item.planned},date,index)}>{#if !item.planned}<Check size={16}/>{/if}</button>
                {/if}
                <button class="body" onclick={()=>open({existing:item,index})}><b>{foodTitle(item)}</b>
                  <small>{item.planned?"Planned · ":""}{portion(item)}{item.origin?.startsWith("Photo estimate")?" · Photo estimate":item.origin==="Recipe estimate"?" · Estimate":""}</small>
                </button>
                {#if item.nutrients.calories}<span class="kcal">{amount(item.nutrients.calories*item.servings)} kcal</span>{/if}
                <button class={{saved:present(item)>=0}} disabled={busy} aria-label={present(item)>=0?"Remove "+foodTitle(item)+" from My Foods":"Save "+foodTitle(item)+" to My Foods"} aria-pressed={present(item)>=0} onclick={()=>bookmark(item)}><Bookmark size={18} fill={present(item)>=0?"currentColor":"none"}/></button>
              </div>
            {:else}<small class="unfilled">No food added</small>{/each}
          </section>
        {/each}
        {#if yesterday.length}
          <details class="box"><summary>Repeat from yesterday</summary>
            {#each yesterday as item}
              <button class="repeat" onclick={()=>open({existing:item})}>{foodTitle(item)} · {portion(item)} <Plus size={16}/></button>
            {/each}
          </details>
        {/if}
      </div>
    </div>
  {/if}
</div>
{#if viewing!==null && dishes[viewing]}
  <RecipeDetails {...dishes[viewing]} close={()=>viewing=null}
    edit={(changes={})=>{error="";methodDraft=changes;editor=viewing;viewing=null}}
    log={()=>{open({existing:dishes[viewing].food});viewing=null}}/>
{:else if editor!==null}
  <RecipeEditor existing={methodDraft?{...recipes[editor],...methodDraft}:recipes[editor]} {saved} {busy} {error} editMethod={!!methodDraft}
    save={recipe=>saveRecipe(recipe,editor)} close={()=>{editor=null;methodDraft=null;error=""}}/>
{:else if draft}
  <FoodEntry {date} {today} saved={catalog} {saveRecipe} photoMatches={profile.photoMatches??[]}
    saveMatches={list=>saveProfileField("photoMatches",list.length?list:null)} existing={draft.existing} editing={draft.index!=null} meal={draft.meal}
    active={full.active} changeDate error={error} writable={!locked&&!readError} {busy} save={write}
    saveOnly={item=>bookmark(item,true)} close={()=>{if(!busy){draft=undefined;error=""}}}/>
{/if}
{#if showCoverage}
  <NutrientCoverage {foodJournal} {entries} value={profile.nutrition} {today} initialDate={date} initialTaken={!planned} saved={catalog}
    health={profile.health} {library} {labelsPage}
    persist={v=>saveProfileField("nutrition",v)} close={()=>{showCoverage=false;load(date)}}/>
{/if}
<style>
  .diary,.meals,.summary{display:grid;gap:14px;min-width:0}
  .diary{padding-bottom:36px;font-variant-numeric:tabular-nums}
  .bar,.dates,.dates label,.title,.food,.macroRow,.macroRow span,.switches{display:flex;align-items:center}
  .diary .nutritionViews{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));width:min(100%,560px);justify-self:center}
  .nutritionViews button{min-width:0;min-height:36px;padding-inline:3px;line-height:1.2;white-space:normal;text-wrap:balance}
  .planView{display:grid;gap:14px;min-width:0;width:min(100%,820px);justify-self:center}
  .macroRow{justify-content:space-between}
  .bar{flex-wrap:wrap;gap:8px;justify-content:flex-end}
  .dates{gap:5px;flex-wrap:wrap;justify-content:center;margin-right:auto}
  @media(max-width:540px){
    .nutritionViews button{font-size:clamp(.78rem,3.5vw,.88rem);min-height:44px}
    .dates{width:100%}
    .bar>button{width:100%}
  }
  .switches{gap:3px;padding:4px;border-radius:14px;background:var(--bg);border:1px solid var(--edge)}
  .switches button{flex:1;border-radius:10px;font-size:.92rem;white-space:nowrap;color:var(--sub);padding:9px 15px}
  .switches button[aria-pressed=true]{background:var(--hover);color:var(--accent)}
  .dates button,.food button:not(.body),.title button{min-width:39px;min-height:40px;padding:7px}
  .dates label{flex-direction:row;position:relative;gap:8px;font-size:.96rem;color:inherit;margin:0;min-height:40px;cursor:pointer}
  .dates label:focus-within {outline:2px solid var(--accent)}
  .dates input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
  .dates input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;cursor:pointer}
  .dates span,.food button,.dates button{color:var(--sub)}
  .dates .return,.title button,.food .saved{color:var(--accent)}
  .columns{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(320px,1fr);gap:20px;align-items:start}
  .box{background:var(--panel);border:1px solid var(--edge);border-radius:19px;padding:19px 22px;min-width:0}
  .box h2{font-size:1.17rem;margin:0;font-weight:650;letter-spacing:-.02em}
  .foodSearch{position:relative;display:flex;align-items:center;margin:14px 0;color:var(--sub)}
  .foodSearch :global(svg){position:absolute;left:12px;pointer-events:none}
  .foodSearch input{width:100%;min-width:0;padding-left:38px;font-size:1rem}
  .summary{grid-column:2;grid-row:1;padding:22px}
  .meals{grid-column:1;grid-row:1;gap:12px}
  .meal{padding-block:12px}
  .title{gap:10px}
  .title h2{flex:1}
  .title :global(svg){flex:none;color:var(--accent)}
  .unfilled{margin:3px 0 6px}
  .food{border-top:1px solid var(--edge);margin:6px -7px 0;gap:4px;padding-top:6px}
  .food .body{padding:6px;align-items:flex-start;flex:1;flex-direction:column;text-align:left;min-width:0;overflow-wrap:anywhere;gap:3px;color:inherit}
  .food b{font-weight:550;font-size:.97rem}
  .food .check{position:relative;color:var(--accent)}
  .check::before{content:"";border:1.5px solid var(--sub);border-radius:7px;width:21px;height:21px;position:absolute}
  .check[aria-checked=true]::before{background:var(--accent);border-color:var(--accent)}
  .check :global(svg){position:relative;stroke-width:3;color:#192710}
  .kcal{font-size:.88rem;white-space:nowrap}
  .macroGrid{display:grid;gap:16px}
  .macroRow{gap:8px}
  .macroRow b{font-weight:600}
  .macroRow b small{display:inline}
  .macroRow span{gap:8px}
  .macroRow i{width:8px;height:8px;border-radius:50%}
  .macroTrack{height:7px;background:var(--edge);border-radius:8px;overflow:hidden;margin-top:8px}
  .macroTrack i{display:block;height:100%;border-radius:inherit}
  .summary button{width:100%}
  .diary small,.empty{color:var(--sub);line-height:1.45;font-size:.85rem;font-weight:400;display:block}
  .empty{margin:20px 0 0}
  .repeat{display:flex;justify-content:space-between;width:100%;gap:12px;text-align:left}
  summary{cursor:pointer;color:var(--accent)}
  [role=alert]{color:var(--orange)}
  .summaryHeader{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
  .summaryHeader .switches button{width:auto;padding:7px 10px;font-size:.84rem}
  .summaryHeader .switches{flex:1;max-width:200px}
  @media(max-width:780px){
    .columns{display:flex;flex-direction:column;gap:14px}
    .summary,.meals{width:100%}
    .summary{gap:12px;padding:15px}
    .diary{gap:9px}
    .summaryHeader{gap:6px}
    .summaryHeader .switches button{padding-inline:7px;font-size:.82rem}
    .summaryHeader h2{font-size:1.02rem}
    .macroGrid{grid-template-columns:1fr 1fr;gap:11px 20px}
    .macroRow{margin:0;flex-direction:column;align-items:start;gap:2px}
    .macroRow span{font-size:.83rem}
    .macroRow b{font-size:1.02rem}
    .macroRow b small{font-size:.8rem}
    .macroTrack{height:5px;margin:7px 0 0}
    .summary>small{font-size:.77rem}
    .summary>.green{min-height:35px;padding:4px}
    .box{padding-inline:15px}
    .bar>button{padding-inline:10px;font-size:.86rem}
    .food{gap:0}
    .food .body{padding-inline:4px}
    .food .check,.food button:not(.body),.title button{min-width:36px;height:44px}
    .food b{font-size:.91rem}
    .kcal{font-size:.8rem}
    .dates{gap:1px}
    .dates label{gap:5px;font-size:.89rem}
    .dates .return{font-size:.81rem}
  }
</style>
