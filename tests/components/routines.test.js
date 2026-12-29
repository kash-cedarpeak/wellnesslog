import { expect, test, vi } from "vitest";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Pill from "@lucide/svelte/icons/pill";
import TemplateLane from "../../src/TemplateLane.svelte";
import RecoveryList from "../../src/RecoveryList.svelte";

function supplements(items = []) {
  const cards = ["Upon Waking", "Breakfast", "Lunch", "Dinner", "Evening"].map(
    (title, slot) => ({
      slot,
      body: {
        title,
        time: ["07:00", "09:00", "12:00", "18:00", "21:00"][slot],
        items: slot === 1 ? items : [],
      },
    }),
  );
  const openDaily = vi.fn();
  const scheduleCard = vi.fn();
  render(TemplateLane, {
    name: "Supplements",
    icon: Pill,
    category: 3,
    cards,
    plan: { start: "2026-01-01", repeat: "Paused" },
    openDaily,
    scheduleCard,
  });
  return { cards, openDaily, scheduleCard };
}

test("all five windows open the correct editor, including the first slot", async () => {
  const user = userEvent.setup();
  const { cards, openDaily } = supplements();
  expect(screen.getAllByRole("article")).toHaveLength(5);
  for (const { body, slot } of cards) {
    const edit = screen.getByRole("button", {
      name: `Edit ${body.title} supplements at ${body.time}`,
    });
    await user.click(edit);
    expect(openDaily).toHaveBeenLastCalledWith(slot);
  }
  await user.click(
    screen.getByRole("button", { name: /Daily supplements schedule/ }),
  );
  expect(openDaily).toHaveBeenLastCalledWith();
});

test("using a populated window once and adding to an empty one are separate actions", async () => {
  const user = userEvent.setup();
  const { cards, scheduleCard, openDaily } = supplements([
    { name: "Example A", amount: "2 capsules" },
    { name: "Example B", amount: "1 tablet" },
  ]);
  expect(screen.getByText("3 pills")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Use Breakfast once" }));
  expect(scheduleCard).toHaveBeenCalledExactlyOnceWith(cards[1]);
  expect(openDaily).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Add to Lunch" }));
  expect(openDaily).toHaveBeenCalledExactlyOnceWith(2);
  expect(scheduleCard).toHaveBeenCalledTimes(1);
});

test("unknown quantities show an item count without inventing a pill total", () => {
  supplements([{ name: "Example", amount: "" }]);
  expect(screen.getByText("1 item")).toBeTruthy();
  expect(screen.queryByText(/\d+ pills?/)).toBeNull();
});

test("a multi-session recovery plan rolls over midnight and preserves its order", () => {
  render(RecoveryList, {
    start: "23:50",
    rows: [
      { option: "Normatec Legs", minutes: 20 },
      { option: "Cervical Neck Stretcher", minutes: 10 },
    ],
  });
  const list = screen.getByRole("list", { name: "Recovery sessions" });
  const [first, second] = within(list).getAllByRole("listitem");
  expect(first.textContent).toMatch(/23:50.*Normatec Legs.*20 min/);
  expect(second.textContent).toMatch(
    /00:10 \+1d.*Cervical Neck Stretch.*10 min/,
  );
});
