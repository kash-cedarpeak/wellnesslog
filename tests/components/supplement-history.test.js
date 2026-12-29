import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import SupplementHistory from "../../src/SupplementHistory.svelte";
import StudyGuide from "../../src/StudyGuide.svelte";
import { list } from "../../src/api.js";

vi.mock("../../src/api.js", () => ({ list: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const entry = { name: "Magnesium glycinate" };
const today = "2026-01-12";
const plan = {
  start: today,
  repeat: "Daily",
  groups: [
    { title: "Dinner", time: "18:00", items: [entry, { name: "Other" }] },
  ],
};
const rows = [
  {
    kind: "wellness",
    version: 1,
    body: {
      type: "Supplement",
      date: today,
      items: [
        { name: "Magnesium (glycinate) 100 mg · Example", done: true },
        { name: "Other", done: false },
        { ...entry, skipped: true },
      ],
    },
  },
  {
    kind: "regimen",
    body: {
      plans: [
        { plan, saved: null },
        { plan: { ...plan, repeat: "Paused" }, saved: "2026-01-12T15:04:00Z" },
      ],
    },
  },
];

test("ingredient history includes aliases and repeat changes without unrelated products", async () => {
  list.mockResolvedValue(rows);
  const user = userEvent.setup();
  render(SupplementHistory, { today, entry, close: vi.fn() });
  await screen.findByText(/100 mg/);
  expect(list).toHaveBeenCalledWith("supplements");
  expect(screen.queryByText("Other")).toBeNull();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Regimen changes" }));
  screen.getByText(/Daily.*Paused/);
  screen.getByText("Save date unknown");
  expect(screen.queryByText(/Other/)).toBeNull();
});
test("failed requests are retryable and the whole history is searchable", async () => {
  list.mockRejectedValueOnce(Error("Offline")).mockResolvedValueOnce(rows);
  const user = userEvent.setup();
  render(SupplementHistory, { today, close: vi.fn() });
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("Other");
  await user.type(screen.getByRole("searchbox"), "other");
  expect(screen.getAllByRole("article")).toHaveLength(1);
});
test("a tracking suggestion includes confounders and distinguishes logs from study outcomes", () => {
  render(StudyGuide, { entry });
  screen.getByText(/28 days/);
  screen.getByText(/training load/);
  screen.getByText(/Limited human evidence/);
});
