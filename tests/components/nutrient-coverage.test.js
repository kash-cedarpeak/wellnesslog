import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, fireEvent, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Coverage from "../../src/NutrientCoverage.svelte";
import SupplementLabels from "../../src/SupplementLabels.svelte";
import { supplementPlan } from "../../src/guide.js";

afterEach(cleanup);
const button = name => screen.getByRole("button",{name});
const open = async names => {
  const persist = vi.fn();
  const foodJournal={read:async()=>[],supplements:async date=>[{version:1,body:{
    type:"Supplement",date,title:"Lunch",items:names.map(name=>({name,amount:"",done:true}))
  }}]};
  const view = render(Coverage,{entries:supplementPlan(),persist,today:"2026-05-04",close:vi.fn(),foodJournal});
  await screen.findByText("Daily intake");
  return {persist, health:()=>view.rerender({health:{birthYear:"1986",sex:"Female",activityLevel:"Low active",heightCm:"167.64",weightKg:"68.038855"}}), user:userEvent.setup(), update:()=>view.rerender({value:persist.mock.lastCall[0]})};
};

test("lunch outside the library plan prompts for a label, counts one scoop and follows the date", async () => {
  const user=userEvent.setup(), persist=vi.fn(), today="2026-05-04";
  const daily = {version:1,body:{type:"Supplement",date:today,title:"Lunch",
    items:[{name:"Whey protein",amount:"1 scope",done:true}]}};
  const supplements=vi.fn(async day=>day===today?[daily]:[]);
  const view=render(Coverage,{entries:supplementPlan(),today,persist,close:vi.fn(),
    foodJournal:{read:async()=>[],supplements}});
  await user.click(await screen.findByRole("button",{name:/Whey protein.*Lunch.*Add label/}));
  await user.click(button(/Isopure/));
  expect(screen.getByLabelText(/How many scoops/).value).toBe("1");
  expect(button("Save label").disabled).toBe(true);
  await user.type(screen.getByLabelText("Serving size"),"1");
  await user.type(screen.getByLabelText("Protein (g)"),"25");
  await user.click(button("Save label"));
  await view.rerender({value:persist.mock.lastCall[0]});
  expect(button(/^Protein .*50%/).textContent).toContain("Supplements 25 g");
  await fireEvent.change(screen.getByLabelText("Food date"),{target:{value:"2026-05-03"}});
  expect(await screen.findByRole("button",{name:/^Protein .*No data/})).toBeTruthy();
  expect(supplements.mock.calls).toEqual([[today],["2026-05-03"]]);
  expect(persist).toHaveBeenCalledTimes(1);
});

test("a checked blank dose uses its saved daily amount and restores the original preset unit",async()=>{
  const user=userEvent.setup(), today="2026-05-04", name="Calcium magnesium zinc", persist=vi.fn();
  const label={name,product:"Nature’s Bounty · Calcium Magnesium Zinc with D3",units:3,daily:1,nutrients:{calcium:1000}};
  const dose={name,amount:"",done:true};
  const supplements=async()=>[{version:1,body:{date:today,type:"Supplement",title:"Lunch",items:[dose]}}];
  render(Coverage,{today,entries:supplementPlan(),value:{labels:[label]},persist,close:vi.fn(),
    foodJournal:{read:async()=>[],supplements}});
  await screen.findByText("Daily intake");
  expect(button(/^Calcium .*333.33/)).toBeTruthy();
  expect(screen.queryByText(/Check daily amounts/)).toBeNull();
  await user.click(screen.getByText(/Counted supplement labels/));
  await user.click(button("Calcium magnesium zinc"));
  expect(screen.getByText("Per serving · 3 caplets")).toBeTruthy();
  expect(screen.getByLabelText(/How many caplets/).value).toBe("1");
  expect(persist).not.toHaveBeenCalled();
  expect(dose.amount).toBe("");
});

test("an empty day points to food and the daily schedule", async () => {
  await open([]);
  expect(screen.getByText(/Log food or check off a supplement/)).toBeTruthy();
  expect(screen.queryByText("0%")).toBeNull();
});

test("confirm label, generate macros from health profile and explore food amounts, keeping creatine separate", async () => {
  const {persist,user,update,health}=await open(["Whey protein","Creatine monohydrate"]);
  await user.click(button(/Whey protein/));
  await user.click(button(/Optimum Nutrition/));
  await user.type(screen.getByLabelText(/How many scoops/),"1");
  await user.click(button("Save label"));
  await update();
  expect(button(/^Protein .*48%/)).toBeTruthy();
  expect(button(/No tracked amounts.*Creatine monohydrate/)).toBeTruthy();
  expect(screen.queryByRole("button",{name:"Targets"})).toBeNull();
  await health();
  await user.click(button(/^Protein .*22%/));
  const sources = within(screen.getByRole("dialog",{name:"Protein sources"}));
  expect(sources.getByRole("button",{name:/^Plain nonfat Greek yogurt.*17.32 g.*16% of goal/})).toBeTruthy();
  expect(sources.getByText(/Breakdown/).closest("details").open).toBe(true);
  expect(sources.getByText("69 g left with this serving")).toBeTruthy();
  await user.click(sources.getByRole("button",{name:"Back to coverage"}));
  await user.click(screen.getByText(/Counted supplement labels/));
  expect(persist.mock.lastCall[0].labels).toHaveLength(1);
  await user.click(button(/Whey protein/));
  await user.click(button("Remove label"));
  expect(persist.mock.lastCall[0]).toBeNull();
});

test("manual nutrient quantities survive a failed save without applying a preset", async () => {
  const {user,persist,update}=await open(["Vitamin C"]);
  persist.mockRejectedValueOnce(Error("Save failed"));
  await user.click(button(/Vitamin C.*Add label/));
  await user.click(button(/custom label/));
  await user.type(screen.getByLabelText(/How many units/),"0.5");
  await user.type(screen.getByLabelText("Vitamin C (mg)"),"150");
  await user.click(button("Save label"));
  expect(screen.getByRole("alert").textContent).toBe("Save failed");
  await user.click(button("Save label"));
  await update();
  expect(button(/^Vitamin C .*83%/)).toBeTruthy();
});

test("one bar per nutrient before setup and only one target when a macro plan is set",async()=>{
  const view=render(Coverage,{entries:[],today:"2026-04-01",persist:vi.fn(),close:vi.fn()});
  const bars=()=>view.container.querySelectorAll("[data-nutrient]");
  expect(bars()).toHaveLength(30);
  expect(screen.queryByRole("table")).toBeNull();
  expect(button(/^Protein /).textContent).toContain("— / 50 g");
  expect(screen.queryByText("Energy")).toBeNull();
  const name="Whey protein";
  const value={labels:[{name,units:1,daily:1,product:"Example",nutrients:{protein:25,calories:110}}]};
  const health={birthYear:"1986",sex:"Female",activityLevel:"Low active",heightCm:"167.64",weightKg:"68.038855",
    macroSettings:{protein:25,carbs:50,fat:25,reduction:250}};
  await view.rerender({entries:supplementPlan(undefined,[name]),value,health});
  expect(button(/^Protein /).textContent).toContain("— / 124 g");
  expect(screen.queryByText("25 g")).toBeNull();
  expect(bars()).toHaveLength(31);
  expect(screen.getAllByText("Protein")).toHaveLength(1);
  expect(button(/^Energy /)).toBeTruthy();
});

test("only eaten food and checked doses split a single bar, and Back keeps the date, dialog, filter and row",async()=>{
  const user=userEvent.setup(),today="2026-05-04", day="2026-05-02", name="Whey protein";
  const label={name,product:"Isolate",unit:"scoop",daily:1,units:1,nutrients:{protein:25,calcium:300}};
  const food={name:"Toast",meal:"Lunch",portion:"slice",servings:2,nutrients:{protein:5,calcium:50}};
  const read=async()=>[{id:day,body:{items:[food,{...food,planned:true}]}}];
  const supplements=async()=>[{version:1,body:{type:"Supplement",date:day,title:"Lunch",items:[
    {name,amount:"1 scoop",done:true},{name,amount:"2 scoops"},{name,amount:"1 scoop",skipped:true}
  ]}}];
  render(Coverage,{today,initialDate:day,foodJournal:{read,supplements},entries:supplementPlan(),value:{labels:[label]},persist:vi.fn(),close:vi.fn()});
  const dialog=screen.getByRole("dialog");
  await user.click(await screen.findByRole("button",{name:"Below target"}));
  const protein=button(/^Protein /);
  expect(protein.textContent).toContain("35 / 50 g");
  expect(protein.textContent).toContain("70%");
  expect(protein.textContent).toContain("Food 10 g");
  expect(protein.textContent).toContain("Supplements 25 g");
  expect([...protein.querySelectorAll(".track span")].map(s=>s.style.width)).toEqual(["20%","50%"]);
  dialog.scrollTop=145;
  await user.click(protein);
  expect(screen.getByRole("dialog")).toBe(dialog);
  const breakdown=screen.getByText(/Breakdown/).closest("details");
  expect(breakdown.open).toBe(true);
  expect(within(breakdown).getByText("Isolate · Supplement").parentElement.textContent).toContain("25 g");
  expect(within(breakdown).getByText("Toast · Food").parentElement.textContent).toContain("10 g");
  const suggestions=screen.getByRole("heading",{name:"Suggested foods"});
  expect(breakdown.nextElementSibling.contains(suggestions)).toBe(true);
  await user.click(screen.getByText(/Breakdown/));
  expect(breakdown.open).toBe(false);
  expect(button(/Plain nonfat Greek yogurt/)).toBeTruthy();
  await user.click(button("Back to coverage"));
  expect(screen.getByRole("dialog")).toBe(dialog);
  expect(dialog.scrollTop).toBe(145);
  expect(screen.getByLabelText("Food date").value).toBe(day);
  expect(button("Below target").getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(button(/^Protein /));
});

test("over-target bars keep the source ratio and unplanned energy has no invented goal",async()=>{
  const today="2026-05-04", name="Whey protein";
  const label={name,unit:"scoop",daily:1,units:1,nutrients:{protein:30,calories:120}};
  const food={name:"Lunch",meal:"Lunch",portion:"bowl",servings:1,nutrients:{protein:70,calories:680}};
  const read=async()=>[{id:today,body:{items:[food]}}];
  const supplements=async()=>[{version:1,body:{type:"Supplement",date:today,title:"Lunch",items:[{name,amount:"1 scoop",done:true}]}}];
  render(Coverage,{today,foodJournal:{read,supplements},entries:supplementPlan(),value:{labels:[label]},persist:vi.fn(),close:vi.fn()});
  const row=await screen.findByRole("button",{name:/^Protein .*200%/});
  expect(row.textContent).toContain("50 g above");
  expect([...row.querySelectorAll(".track span")].map(s=>s.style.width)).toEqual(["70%","30%"]);
  expect(button(/^Energy /).textContent).toContain("800 kcal");
  expect(button(/^Energy /).textContent).not.toContain("%");
  await fireEvent.click(button("Below target"));
  expect(screen.queryByText("Protein")).toBeNull();
});

test("food sources open without a plan, portions can be edited, repeated, or removed and writes recover", async()=>{
  const user=userEvent.setup();
  const rows={};
  const read=vi.fn(async(from,to)=>Object.values(rows).filter(r=>r.id>=from && r.id<=to));
  const write=vi.fn(async(body,version)=>{
    rows[body.id]={id:body.id,body,version:version+1};
    return version+1;
  });
  render(Coverage,{entries:[],today:"2026-05-04",foodJournal:{read,write},persist:vi.fn(),close:vi.fn()});
  await user.click(await screen.findByRole("button",{name:/^Choline /}));
  await user.click(button(/Hard-boiled egg/));
  write.mockRejectedValueOnce(Error("Save failed"));
  await user.click(button("Log food"));
  expect(screen.getByRole("alert").textContent).toBe("Save failed");
  await user.click(button("Log food"));
  expect(screen.getByText("146.9 mg")).toBeTruthy();
  await user.click(button("Coverage by Food"));
  await user.click(button(/Hard-boiled egg/));
  await user.clear(screen.getByLabelText("Servings"));
  await user.type(screen.getByLabelText("Servings"),"2");
  await user.click(button("Save food"));
  expect(rows["2026-05-04"].body.items[0].servings).toBe(2);
  await user.click(button(/Hard-boiled egg/));
  await user.click(button("Remove"));
  expect(rows["2026-05-04"].body.items).toHaveLength(0);
  await fireEvent.change(screen.getByLabelText("Food date"),{target:{value:"2026-05-03"}});
  await user.click(button("+ Add food"));
  await user.click(button("Enter manually"));
  await user.type(screen.getByLabelText("Food name"),"Snack");
  await user.type(screen.getByLabelText("One serving"),"1 pack");
  await user.type(screen.getByLabelText("Protein (g)"),"12");
  await user.click(button("Log food"));
  await user.click(button("Today"));
  await user.click(button(/Snack.*Repeat/));
  await user.click(button("Log food"));
  expect(rows["2026-05-04"].body.items).toEqual(rows["2026-05-03"].body.items);
  expect(write.mock.lastCall[1]).toBe(3);
});

test.each([
  ["Niacin", /Carlson/, 1, "tablet", {niacin:50}, []],
  ["Vitamin K1/K2 (MK4, MK7)", /Bronson/, 1, "capsule", {vitaminK:550}, []],
  ["AKG", /Nutricost/, 2, "capsule", {}, [{name:"AKG",amount:1000,unit:"mg"}]],
  ["Lysine", /Superior Labs/, 1, "capsule", {}, [{name:"L-lysine",amount:500,unit:"mg"}]],
  ["Cocoa flavanols", /CocoaVia.*powder/, 1, "scoop", {calories:15,carbs:5,fiber:3},
    [{name:"Cocoa flavanols",amount:500,unit:"mg"},{name:"Caffeine",amount:30,unit:"mg"}]],
  ["EPA", /Viva Naturals/, 2, "softgel", {calories:25,fat:2.5,protein:1},
    [{name:"EPA",amount:1500,unit:"mg"},{name:"DHA",amount:570,unit:"mg"},{name:"DPA",amount:50,unit:"mg"}],
    "Omega 3 Fish Oil with EPA and DHA"],
  ["CoQ10 ubiquinol", /Healthy Origins/, 1, "softgel", {calories:9,fat:1}, [{name:"Ubiquinol",amount:300,unit:"mg"}], "CoQ10"],
  ["CoQ10 ubiquinol", /Doctor’s Best/, 1, "softgel", {},
    [{name:"Ubiquinone",amount:100,unit:"mg"},{name:"BioPerine (black pepper extract)",amount:5,unit:"mg"}], "CoQ10"],
  ["Creatine monohydrate", /Orgain/, 1, "scoop", {}, [{name:"Creatine monohydrate",amount:5,unit:"g"}]],
  ["Lycopene", /NusaPure/, 1, "capsule", {},
    [{name:"Lycopene & lutein complex",amount:60,unit:"mg"},{name:"BioPerine (black pepper extract)",amount:2.5,unit:"mg"}]],
  ["Melatonin", /NOW Foods/, 1, "capsule", {}, [{name:"Melatonin",amount:5,unit:"mg"}]],
])("%s saves the selected brand's serving and nutrient amount",async(name,brand,units,unit,nutrients,ingredients,title=name)=>{
  const {user,persist}=await open([name]);
  await user.click(button(text=>text.startsWith(title)&&text.endsWith("Add label")));
  expect(screen.getByRole("heading",{name:title})).toBeTruthy();
  await user.click(button(brand));
  expect(screen.getByText(`Per serving · ${units} ${unit}${units===1 ? "" : "s"}`)).toBeTruthy();
  expect(button("Save label").disabled).toBe(true);
  await user.click(button("Increase daily amount"));
  await user.click(button("Save label"));
  expect(persist.mock.lastCall[0].labels).toMatchObject([
    {name,product:expect.stringMatching(brand),units,unit,daily:1,nutrients,ingredients},
  ]);
});

test("choose a product first, scale by capsules and preserve active-only labels",async()=>{
  const {user,persist,update}=await open(["Cocoa flavanols"]);
  await user.click(button(/Cocoa flavanols/));
  expect(screen.queryByLabelText("Protein (g)")).toBeNull();
  await user.click(button(/CocoaVia.*capsules/));
  expect(screen.getByText(/Per serving · 2 capsules/)).toBeTruthy();
  expect(button("Save label").disabled).toBe(true);
  await user.click(button("Increase daily amount"));
  expect(screen.getByText("250 mg")).toBeTruthy();
  await user.click(button("Change"));
  await user.click(button(/Black Forest/));
  expect(screen.getByLabelText(/How many scoops/).value).toBe("");
  await user.click(button("Change"));
  await user.click(button(/CocoaVia.*capsules/));
  await user.click(button("Increase daily amount"));
  await user.click(button("Save label"));
  await update();
  const section=screen.getByRole("region",{name:"Other bioactive compounds"});
  expect(within(section).getByText("250 mg")).toBeTruthy();
  expect(within(section).queryByText(/CocoaVia/)).toBeNull();
  expect(screen.queryByText(/Counted supplement labels/)).toBeNull();
  await user.click(within(section).getByRole("button"));
  expect(screen.getByLabelText(/How many capsules/).value).toBe("1");
  await user.click(button("Increase daily amount"));
  await user.click(button("Save label"));
  expect(persist.mock.lastCall[0].labels[0].daily).toBe(2);
});

test("a saved cocoa powder label reports its minerals separately from the flavanol amount",async()=>{
  const {user,update}=await open(["Cocoa flavanols"]);
  await user.click(button(/Cocoa flavanols/));
  await user.click(button(/Black Forest/));
  await user.type(screen.getByLabelText(/How many scoops/),"0.5");
  await user.click(button("Save label"));
  await update();
  expect(button(/^Iron /).textContent).toContain("Supplements 1.5 mg");
  expect(button(/^Potassium /).textContent).toContain("Supplements 55 mg");
  expect(button(/Flavanol & flavonoid complex.*600 mg/)).toBeTruthy();
});

test("checked botanical doses show amounts and only reported minerals contribute to nutrient bars",async()=>{
  const user=userEvent.setup(), today="2026-05-04";
  const labels=[
    {name:"Bitter melon",product:"Example extract",ingredients:[{name:"Bitter melon extract",amount:500,unit:"mg"}],nutrients:{}},
    {name:"Cocoa flavanols",product:"Example cocoa",ingredients:[{name:"Cocoa flavanols",amount:500,unit:"mg"}],nutrients:{iron:3,potassium:110}},
  ].map(label=>({...label,units:2,daily:2,unit:"capsule"}));
  const supplements=async()=>[{version:1,body:{type:"Supplement",date:today,title:"Lunch",
    items:labels.map(({name})=>({name,amount:"1 capsule",done:true}))}}];
  render(Coverage,{today,entries:supplementPlan(),foodJournal:{read:async()=>[],supplements},
    value:{labels},persist:vi.fn(),close:vi.fn()});
  await screen.findByText("Daily intake");
  const plants=screen.getByRole("region",{name:"Botanicals & herbal extracts"});
  expect(within(plants).getByRole("button",{name:/Bitter melon extract.*250 mg/})).toBeTruthy();
  expect(plants.textContent).not.toContain("%");
  expect(screen.queryByText("Amino acids & derivatives")).toBeNull();
  expect(screen.getByText("Counted supplement labels · 1")).toBeTruthy();
  expect(button(/^Iron /).textContent).toContain("Supplements 1.5 mg");
  expect(button(/^Potassium /).textContent).toContain("Supplements 55 mg");
  expect(button(/^Vitamin C /).textContent).toContain("No data");
  await user.click(button(/^Iron /));
  expect(screen.getByText("Example cocoa · Supplement").parentElement.textContent).toContain("1.5 mg");
  expect(screen.queryByText(/Example extract/)).toBeNull();
});

test("amounts-only rows group sources and follow the coverage filter",async()=>{
  const user=userEvent.setup(),today="2026-05-04";
  const labels=[
    {name:"Berberine & cinnamon",product:"First blend",ingredients:[
      {name:"Ceylon cinnamon",amount:100,unit:"mg"},{name:"Berberine HCl",amount:1200,unit:"mg"},
    ]},
    {name:"Glycine",product:"Sample glycine",ingredients:[{name:"Glycine",amount:1,unit:"g"}]},
    {name:"Ginger root",product:"Second blend",ingredients:[
      {name:"Ginger root",amount:500,unit:"mg"},{name:"Ceylon cinnamon",amount:50,unit:"mg"},
    ]},
  ].map(label=>({...label,units:1,daily:1,unit:"capsule",nutrients:{}}));
  const supplements=async()=>[{version:1,body:{type:"Supplement",date:today,title:"Lunch",
    items:labels.map(({name})=>({name,amount:"1 capsule",done:true}))}}];
  render(Coverage,{today,entries:supplementPlan(),foodJournal:{read:async()=>[],supplements},
    value:{labels},persist:vi.fn(),close:vi.fn()});
  const plants=await screen.findByRole("region",{name:"Botanicals & herbal extracts"});
  const sources=within(plants).getByText("Ceylon cinnamon").closest("details");
  expect(sources.open).toBe(false);
  expect(sources.querySelector("summary").textContent).toContain("150 mg");
  expect(sources.querySelector("summary").textContent).not.toContain("First blend");
  expect(within(screen.getByRole("region",{name:"Amino acids & derivatives"})).getByText("1 g")).toBeTruthy();
  expect(within(screen.getByRole("region",{name:"Other bioactive compounds"})).getByText("Berberine HCl")).toBeTruthy();
  await user.click(within(plants).getByText("Ceylon cinnamon"));
  expect(sources.open).toBe(true);
  expect(button(/First blend.*100 mg/)).toBeTruthy();
  expect(button(/Second blend.*50 mg/)).toBeTruthy();
  await user.click(button("Below target"));
  expect(screen.queryByText("Supplement ingredients")).toBeNull();
});

test("manual and edited label details are kept separate from manufacturer data",async()=>{
  const {user,persist}=await open(["Magnesium glycinate"]);
  await user.click(button(/Magnesium glycinate/));
  await user.click(button(/Nature Made/));
  await user.click(button("Increase daily amount"));
  expect(screen.getByText(/24% DV/)).toBeTruthy();
  await user.click(screen.getByText("Edit label details"));
  const magnesium=screen.getByLabelText("Magnesium (mg)");
  await user.clear(magnesium);
  await user.type(magnesium,"180");
  await user.selectOptions(screen.getByLabelText("Add nutrient"),"calcium");
  await user.type(screen.getByLabelText("Calcium (mg)"),"400");
  await user.click(button("Save label"));
  expect(persist.mock.lastCall[0].labels[0].nutrients).toEqual({magnesium:180,calcium:400});
});

test("manual-only products cannot silently supply amounts",async()=>{
  const {user,persist}=await open(["Whey protein"]);
  await user.click(button(/Whey protein/));
  await user.click(button(/Isopure/));
  expect(button("Save label").disabled).toBe(true);
  expect(screen.getByLabelText("Serving size").value).toBe("");
  await user.selectOptions(screen.getByLabelText("Unit"),"scoop");
  await user.type(screen.getByLabelText("Serving size"),"2");
  await user.type(screen.getByLabelText(/How many scoops/),"1");
  await user.click(button("+ Add active ingredient"));
  await user.type(screen.getByLabelText("Active ingredient"),"Example");
  await user.type(screen.getByLabelText("Amount"),"5");
  await user.click(button("Save label"));
  expect(persist.mock.lastCall[0].labels[0].ingredients[0].amount).toBe(5);
});

test("gummy labels include macros alongside active ingredients",async()=>{
  const {user,persist}=await open(["Melatonin"]);
  await user.click(button(/Melatonin/));
  await user.click(button(/Amazon Basics/));
  expect(screen.getByText("Per serving · 2 gummies")).toBeTruthy();
  await user.click(button("Increase daily amount"));
  expect(screen.getByText("2.5 mg")).toBeTruthy();
  await user.click(button("Save label"));
  expect(persist.mock.lastCall[0].labels[0].nutrients).toEqual({calories:15,carbs:4});
});

test("each food scales to its own serving, filters plans and edits the original row",async()=>{
  const user=userEvent.setup(), today="2026-05-04";
  const planned={name:"Soup",meal:"Lunch",portion:"1 cup",servings:1,planned:true,nutrients:{protein:5}};
  const eaten={name:"Toast",meal:"Breakfast",portion:"1 slice",servings:2,nutrients:{protein:4,fiber:2}};
  const write=vi.fn(async()=>2);
  const read=async()=>[{id:today,body:{id:today,items:[planned,eaten]},version:1}];
  render(Coverage,{today,entries:[],foodJournal:{read,write,supplements:async()=>[]},persist:vi.fn(),close:vi.fn()});
  await user.click(button("Coverage by Food"));
  const toast=within(await screen.findByRole("region",{name:"Toast"}));
  expect(toast.getByText("8 g")).toBeTruthy();
  expect(toast.getByText("16% DV")).toBeTruthy();
  expect(toast.getByText("14% DV")).toBeTruthy();
  expect(screen.queryByRole("button",{name:"Eaten only"})).toBeNull();
  expect(screen.queryByRole("region",{name:"Soup"})).toBeNull();
  await user.click(button(/Toast.*Edit/));
  await user.click(button("Remove"));
  expect(write.mock.lastCall[0].items).toEqual([planned]);
});

test("the Labels tab can find an out-of-plan saved product and edit it independently",async()=>{
  const user=userEvent.setup(),persist=vi.fn(),entries=supplementPlan();
  const label={name:"Whey protein",product:"Breakfast brand",units:1,daily:1,unit:"scoop",nutrients:{protein:25}};
  render(SupplementLabels,{entries,today:"2026-05-04",value:{labels:[label]},persist,showList:vi.fn()});
  await user.type(screen.getByLabelText("Search supplement labels"),"Breakfast brand");
  expect(screen.queryByText("Creatine monohydrate")).toBeNull();
  await user.click(button(/Whey protein.*Edit/));
  await user.click(button("Remove label"));
  expect(persist).toHaveBeenCalledWith(null);
  expect(entries.find(s=>s.name==="Whey protein").inPlan).toBe(false);
  expect(label.daily).toBe(1);
});

test("library-only whey counts once as a meal, or zero when omitted, with no label prompt or overlap",async()=>{
  const today="2026-05-04", name="Whey protein";
  const label={name,product:"Whey isolate",unit:"scoop",daily:1,units:1,nutrients:{protein:25,calories:110},ingredients:[]};
  const shake={name,portion:"1 scoop",meal:"Lunch",servings:1,nutrients:{protein:25,calories:110}};
  const foodJournal={read:async()=>[{id:today,body:{items:[shake]}}],supplements:async()=>[]};
  const entries=supplementPlan(undefined,[name,"Vitamin C"]);
  render(Coverage,{today,foodJournal,entries,value:{labels:[label]},persist:vi.fn(),close:vi.fn()});
  await screen.findByText("Daily intake");
  expect(button(/^Protein /).textContent).toContain("25 / 50 g");
  expect(button(/^Protein /).textContent).toContain("Food 25 g");
  expect(button(/^Protein /).textContent).toContain("Supplements —");
  expect(screen.queryByText(/needs a label|products need labels|Vitamin C.*Add label/)).toBeNull();
  await fireEvent.change(screen.getByLabelText("Food date"),{target:{value:"2026-05-03"}});
  await screen.findByText(/Nothing recorded yet/);
  expect(button(/^Protein /).textContent).toContain("No data");
  expect(screen.queryByText("25 g")).toBeNull();
});
