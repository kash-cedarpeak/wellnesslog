import { afterEach, test, vi, expect } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import CheckIn from "../../src/CheckIn.svelte";

afterEach(cleanup);
const button = (name) => screen.getByRole("button", { name, exact: true });

test("a rejected write remains retryable without showing an unsaved answer", async () => {
  const onanswer = vi
    .fn()
    .mockRejectedValueOnce(Error("Couldn’t save"))
    .mockResolvedValueOnce();
  render(CheckIn, { slot: "morning", current: true, onanswer });
  await fireEvent.click(button("Rested"));
  expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t save");
  expect(button("Rested").getAttribute("aria-pressed")).toBe("false");
  await fireEvent.click(button("Rested"));
  expect(onanswer).toHaveBeenCalledTimes(2);
  expect(onanswer).toHaveBeenCalledWith("morning", "Rested");
});
test("stressful evening offers optional fixed context and allows editing", async () => {
  const onanswer = vi.fn();
  const props = { slot: "evening", current: true, onanswer };
  const { rerender } = render(CheckIn, props);
  expect(screen.queryByText("Work")).toBeNull();
  await fireEvent.click(button("Stressful"));
  await rerender({ ...props, value: { evening: "Stressful" } });
  await fireEvent.click(button("Work"));
  expect(onanswer).toHaveBeenLastCalledWith("context", "Work");
  await rerender({
    ...props,
    value: { evening: "Stressful", context: "Work" },
  });
  await fireEvent.click(button("Evening · Stressful · Work"));
  await fireEvent.click(button("Good"));
  expect(onanswer).toHaveBeenLastCalledWith("evening", "Good");
});

import Insights from "../../src/Insights.svelte";
import * as api from "../../src/api.js";
import { shift } from "../../src/data.js";

test("report restricts baseline reads, updates after disconnect and drops stale ring responses", async () => {
  const day = "2026-06-10";
  const history = { connected: true, days: [], metrics: [] };
  for (let i = 0; i < 8; i++) {
    const date = shift(day, -i);
    history.days.push({
      day: date,
      periods: [
        { period: "long_sleep", values: { total_sleep_duration: 25200 } },
      ],
    });
    history.metrics.push({
      day: date,
      collection: "daily_stress",
      samples: [{ values: { stress_high: i ? 1800 : 7800 } }],
    });
  }
  const rows = vi.spyOn(api, "list").mockResolvedValue([]);
  const ring = vi.spyOn(api, "request").mockResolvedValue(history);
  const props = {
    day,
    today: day,
    profile: {},
    link: { connected: true, expanded: true },
    report: { linked: true, daily: {} },
    checkIn: { evening: "Good" },
  };
  const { rerender } = render(Insights, props);
  expect(await screen.findByText("Above usual")).toBeTruthy();
  expect(screen.getByText("Evening · Good")).toBeTruthy();
  expect(rows).toHaveBeenCalledWith("habits", { from: "2026-03-23", to: day });
  expect(ring).toHaveBeenCalledWith(
    "oura/sleep?from=2026-03-23&to=" + day + "&metrics=baseline",
  );
  let finish;
  ring.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await rerender({ ...props, link: { ...props.link, synced: "new" } });
  await rerender({
    ...props,
    link: null,
    report: { linked: false, daily: {} },
  });
  finish(history);
  await screen.findByText("Insufficient data");
  expect(screen.queryByText("Above usual")).toBeNull();
  expect(screen.queryByText("Daytime stress")).toBeNull();
});
