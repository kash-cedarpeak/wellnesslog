import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Daily from "../../src/Daily.svelte";
import { supplementPlan } from "../../src/guide.js";
import { defaultSchedule } from "../../src/schedule.js";

afterEach(cleanup);
const day = "2026-06-10";
const button = (name) => screen.getByRole("button", { name });
const item = (name) => ({ name, amount: "1 tablet", done: false });

function open(daily, name = "Vitamin C") {
  const entry = supplementPlan(daily).find((s) => s.name === name);
  const base = {
    kind: "profile", id: "me", version: 7,
    body: { daily, theme: "light", health: { labs: [] } },
  };
  const submit = vi.fn();
  render(Daily, { entry, base, day, submit, close: vi.fn(), busy: false, error: "" });
  return { user: userEvent.setup(), submit, base };
}

test("retrying a library add never duplicates an item or changes other profile data", async () => {
  const daily = defaultSchedule(day);
  daily.repeat = "Once";
  daily.groups[2].items = [item("Vitamin E")];
  const { user, submit, base } = open(daily);
  await user.selectOptions(screen.getByLabelText("Time window"), screen.getAllByRole("option")[3]);
  await user.click(button("Add to plan"));
  await user.click(button("Add to plan"));
  expect(submit.mock.calls[0]).toEqual(submit.mock.calls[1]);
  const [saved] = submit.mock.calls[0][0];
  expect(saved).toMatchObject({ id: "me", version: 7, kind: "profile", body: {
    theme: "light", health: base.body.health, daily: { repeat: "Once", start: day },
  } });
  expect(saved.body.daily.groups[2].items).toEqual([item("Vitamin E")]);
  expect(saved.body.daily.groups[3].items).toEqual([{ name: "Vitamin C", amount: "", done: false }]);
  expect(daily.groups[3].items).toEqual([]);
});

test("removing a repeated ingredient lists all windows and preserves other entries", async () => {
  const daily = defaultSchedule(day);
  daily.repeat = "Daily";
  daily.groups[0].items = [item("Vitamin C 500 mg · Sample"), item("Vitamin C + zinc")];
  daily.groups[4].items = [item("Vitamin C")];
  const { user, submit } = open(daily);
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(submit).not.toHaveBeenCalled();
  await user.click(button("Remove from plan"));
  const next = submit.mock.calls[0][0][0].body.daily;
  expect(next.groups[0].items).toEqual([item("Vitamin C + zinc")]);
  expect(next.groups[4].items).toEqual([]);
  expect(next.repeat).toBe("Daily");
  expect(daily.groups[4].items).toHaveLength(1);
});

test("a paused list requires explicit resumption without adding a second copy", async () => {
  const daily = defaultSchedule(day);
  daily.groups[1].items = [item("Vitamin C"), item("Vitamin E")];
  const { user, submit } = open(daily);
  expect(screen.getByText(/Your plan is paused/)).toBeTruthy();
  expect(screen.queryByLabelText("Time window")).toBeNull();
  expect(submit).not.toHaveBeenCalled();
  await user.click(button("Resume daily plan"));
  const next = submit.mock.calls[0][0][0].body.daily;
  expect(next.repeat).toBe("Daily");
  expect(next.groups.flatMap((g) => g.items)).toEqual(daily.groups[1].items);
  expect(daily.repeat).toBe("Paused");
});
