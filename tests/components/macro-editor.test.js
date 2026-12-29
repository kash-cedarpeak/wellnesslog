import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import MacroPlan from "../../src/MacroPlan.svelte";

afterEach(cleanup);
const health = {
  birthYear:"1986",sex:"Female",activityLevel:"Low active",heightCm:"167.64",weightKg:"68.038855",
  goals:"Example", labs:[{name:"Example",unit:"g",date:"2026",value:"1"}],
};
const button = name => screen.getByRole("button",{name});
const change = (name,value) => fireEvent.input(screen.getByRole("slider",{name}),{target:{value}});

test("the editor previews, cancels and resets without changing stored measurements or labs",async()=>{
  const user=userEvent.setup();
  const persist=vi.fn();
  const view=render(MacroPlan,{health,today:"2026-06-01",persist});
  await user.click(button("Edit plan"));
  await change("Protein",35);
  await change("Protein",25);
  await change("Calorie reduction",250);
  expect(screen.getByText("1,978")).toBeTruthy();
  await user.click(button("Cancel"));
  expect(persist).not.toHaveBeenCalled();
  await user.click(button("Edit plan"));
  expect(screen.getByRole("slider",{name:"Protein"}).value).toBe("20");
  await change("Protein",25);
  await change("Calorie reduction",250);
  persist.mockRejectedValueOnce(Error("Save failed"));
  await user.click(button("Save plan"));
  expect(screen.getByRole("alert").textContent).toBe("Save failed");
  await user.click(button("Save plan"));
  const next = persist.mock.lastCall[0];
  expect(next).toEqual({...health,macroSettings:{protein:25,carbs:50,fat:25,reduction:250}});
  await view.rerender({health:next});
  expect(screen.getByText("124 g")).toBeTruthy();
  await user.click(button("Edit plan"));
  await user.click(button("Reset"));
  expect(screen.getByRole("slider",{name:"Calorie reduction"}).value).toBe("0");
  await user.click(button("Save plan"));
  expect(persist.mock.lastCall[0]).toEqual(health);
  expect(health.macroSettings).toBeUndefined();
});
