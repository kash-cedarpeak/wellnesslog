import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Coverage from "../../src/NutrientCoverage.svelte";
import { supplementPlan } from "../../src/guide.js";

afterEach(cleanup);
const button = name => screen.getByRole("button",{name});
const open = names => {
  const persist = vi.fn();
  const view = render(Coverage,{entries:supplementPlan(undefined,names),persist,close:vi.fn()});
  return {persist, user:userEvent.setup(), update:()=>view.rerender({value:persist.mock.lastCall[0]})};
};

test("without selections, guide the user to In plan without inventing a deficit", () => {
  open([]);
  expect(button("Back to library")).toBeTruthy();
  expect(screen.queryByText("0%")).toBeNull();
});

test("confirm label, adjust target and explore food amounts, keeping creatine separate", async () => {
  const {persist,user,update}=open(["Whey protein","Creatine monohydrate"]);
  await user.click(button(/Whey protein/));
  await user.click(button("Use label"));
  await user.type(screen.getByLabelText("Units per day"),"1");
  await user.click(button("Save label"));
  await update();
  expect(button(/Protein 50%/)).toBeTruthy();
  expect(button(/No tracked amounts.*Creatine monohydrate/)).toBeTruthy();
  await user.click(button("Targets"));
  await user.type(screen.getByLabelText("Protein (g)"),"100");
  await user.click(button("Save targets"));
  await update();
  await user.click(button(/Protein 25%/));
  expect(screen.getByText("75 g left")).toBeTruthy();
  expect(screen.getByText("57 g left with this serving")).toBeTruthy();
  expect(persist.mock.lastCall[0].labels).toHaveLength(1);
  await user.click(button("Labels"));
  await user.click(button(/Whey protein/));
  await user.click(button("Remove label"));
  expect(persist.mock.lastCall[0]).toEqual({labels:[], targets:{protein:100}});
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
