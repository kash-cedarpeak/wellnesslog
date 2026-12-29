import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Daily from "../../src/Daily.svelte";
import { defaultSchedule } from "../../src/schedule.js";

afterEach(cleanup);
const day = "2026-06-10";
const button = (name) => screen.getByRole("button", { name });

function open(slot) {
  const daily = defaultSchedule(day);
  daily.groups[0].title = "Morning"; // Saved by an older version.
  daily.groups[0].time = "06:35";
  const base = {
    kind: "profile", id: "me", version: 7,
    body: { daily, plannedSupplements: ["Vitamin C", "Vitamin E"] },
  };
  const submit = vi.fn();
  render(Daily, { initialSlot: slot, base, day, submit, close: vi.fn(), busy: false, error: "" });
  return { user: userEvent.setup(), submit, base };
}

test("a chosen window offers the library list without assigning an item or changing repeat", async () => {
  const { user, submit, base } = open(2);
  await user.click(button("Add supplement"));
  const input = screen.getByRole("combobox", { name: "Item 1" });
  await user.click(input);
  expect(input.value).toBe("");
  const choices = screen.getByRole("listbox").querySelectorAll("li");
  expect([...choices].map(o => o.textContent.trim()).sort()).toEqual(["Vitamin C", "Vitamin E"]);
  await user.click(screen.getByRole("option", { name: "Vitamin C" }));
  await user.click(button("Save template"));
  const next = submit.mock.calls[0][0][0].body;
  expect(next.daily.groups[2].items).toEqual([{name: "Vitamin C", amount: "", done: false}]);
  expect(next.daily.groups[0]).toEqual(base.body.daily.groups[0]);
  expect(next.daily.repeat).toBe("Paused");
  expect(next.plannedSupplements).toEqual(base.body.plannedSupplements);
  expect(base.body.daily.groups[2].items).toEqual([]);
});

test("old Morning windows show Upon Waking and keep their time and the full search", async () => {
  const { user, submit, base } = open(0);
  expect(screen.getByRole("dialog", {name:"Upon Waking supplements"})).toBeTruthy();
  expect(screen.getByLabelText("Upon Waking · Time").value).toBe("06:35");
  await user.click(button("Add supplement"));
  const input = screen.getByRole("combobox", {name:"Item 1"});
  await user.type(input, "magnesium");
  await user.click(screen.getByRole("option", {name:"Magnesium glycinate"}));
  await user.click(button("Save template"));
  const next = submit.mock.calls[0][0][0].body;
  expect(next.daily.groups[0].items[0].name).toBe("Magnesium glycinate");
  expect(next.daily.groups[0].time).toBe("06:35");
  expect(next.plannedSupplements).toEqual(base.body.plannedSupplements);
});
