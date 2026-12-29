import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Coverage from "../../src/NutrientCoverage.svelte";
import { supplementPlan } from "../../src/guide.js";

afterEach(cleanup);
const button = name => screen.getByRole("button",{name});
const open = names => {
  const persist = vi.fn(), saveHealth = vi.fn();
  const view = render(Coverage,{entries:supplementPlan(undefined,names),persist,saveHealth,today:"2026-05-04",close:vi.fn()});
  return {persist, saveHealth, health:()=>view.rerender({health:saveHealth.mock.lastCall[0]}), user:userEvent.setup(), update:()=>view.rerender({value:persist.mock.lastCall[0]})};
};

test("without selections, guide the user to In plan without inventing a deficit", () => {
  open([]);
  expect(button("Back to library")).toBeTruthy();
  expect(screen.queryByText("0%")).toBeNull();
});

test("confirm label, generate macros from health profile and explore food amounts, keeping creatine separate", async () => {
  const {persist,user,update,saveHealth,health}=open(["Whey protein","Creatine monohydrate"]);
  await user.click(button(/Whey protein/));
  await user.click(button("Use label"));
  await user.type(screen.getByLabelText("Units per day"),"1");
  await user.click(button("Save label"));
  await update();
  expect(button(/Protein 50%/)).toBeTruthy();
  expect(button(/No tracked amounts.*Creatine monohydrate/)).toBeTruthy();
  expect(screen.queryByRole("button",{name:"Targets"})).toBeNull();
  await user.click(button("Set up macro plan"));
  await user.type(screen.getByLabelText("Height (ft)"),"5");
  await user.type(screen.getByLabelText("Inches"),"6");
  await user.type(screen.getByLabelText("Weight (lb)"),"150");
  await user.click(button("Metric"));
  expect(screen.getByLabelText("Height (cm)").value).toBe("167.64");
  await user.type(screen.getByLabelText("Year of birth"),"1986");
  await user.selectOptions(screen.getByLabelText("Sex for estimate"),"Female");
  await user.selectOptions(screen.getByLabelText("Usual activity"),"Low active");
  expect(screen.getByText("111 g")).toBeTruthy();
  await user.click(button("Save to Health Profile"));
  expect(saveHealth.mock.lastCall[0].weightKg).toBe("68.038855");
  await health();
  await user.click(button(/Protein 23%/));
  expect(screen.getByText("86 g left")).toBeTruthy();
  expect(screen.getByText("68 g left with this serving")).toBeTruthy();
  expect(persist.mock.lastCall[0].labels).toHaveLength(1);
  await user.click(button("Labels"));
  await user.click(button(/Whey protein/));
  await user.click(button("Remove label"));
  expect(persist.mock.lastCall[0]).toBeNull();
});

test("manual nutrient quantities survive a failed save without applying a preset", async () => {
  const {user,persist,update}=open(["Vitamin C"]);
  persist.mockRejectedValueOnce(Error("Save failed"));
  await user.click(button(/Vitamin C/));
  await user.type(screen.getByLabelText("Units per day"),"0.5");
  await user.type(screen.getByLabelText("Vitamin C (mg)"),"150");
  await user.click(button("Save label"));
  expect(screen.getByRole("alert").textContent).toBe("Save failed");
  await user.click(button("Save label"));
  await update();
  expect(button(/Vitamin C 83%/)).toBeTruthy();
});

test("the reference list works before setup and keeps plan targets separate from FDA values",async()=>{
  const user=userEvent.setup();
  const view=render(Coverage,{entries:[],today:"2026-04-01",persist:vi.fn(),close:vi.fn()});
  await user.click(button("Daily Values"));
  expect(screen.getByRole("heading",{name:"30 FDA Daily Values"})).toBeTruthy();
  expect(screen.getAllByRole("rowheader")).toHaveLength(30);
  expect(screen.getAllByText("—")).toHaveLength(30);
  expect(screen.queryByText("Energy")).toBeNull();
  const name="Whey protein";
  const value={labels:[{name,units:1,daily:1,product:"Example",nutrients:{protein:25,calories:110}}]};
  const health={birthYear:"1986",sex:"Female",activityLevel:"Low active",heightCm:"167.64",weightKg:"68.038855",
    macroSettings:{protein:25,carbs:50,fat:25,reduction:250}};
  await view.rerender({entries:supplementPlan(undefined,[name]),value,health});
  expect(screen.getByText("Goal · 124 g")).toBeTruthy();
  expect(screen.getByText("50 g")).toBeTruthy();
  expect(screen.getByText("25 g")).toBeTruthy();
  expect(screen.getAllByRole("rowheader")).toHaveLength(30);
  await view.rerender({entries:[]});
  expect(screen.getAllByText("—")).toHaveLength(30);
});
