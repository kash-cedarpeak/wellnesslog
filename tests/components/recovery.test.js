import "./dialog.js";
import { expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import Editor from "../../src/Editor.svelte";
import { scheduled } from "../../src/data.js";
import { freshRecovery } from "../../src/six.js";

function edit(body, version = 0, kind = "activity") {
  const submit = vi.fn();
  render(Editor, {
    draft: { body, id: body.id, kind, version },
    templates: [],
    profile: { custom: [], unit: "lb" },
    close: vi.fn(),
    video: vi.fn(),
    submit,
    busy: false,
    error: "",
  });
  return submit;
}

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (i, value) =>
  fireEvent.change(screen.getByLabelText("Recovery type " + i), {
    target: { value },
  });

test("add another activity saves consecutive independent entries and repeats the sequence", async () => {
  const plan = scheduled(freshRecovery("Sauna"), "2035-12-31");
  plan.time = "23:40";
  const submit = edit(plan);
  await click("Add another activity");
  await choose(2, "Steam Room");
  await click("Add another activity");
  await choose(3, "Thai Massage");
  await fireEvent.change(screen.getByLabelText(/Repeat weekly/), {
    target: { value: "1" },
  });
  await click("Save activities");
  expect(submit).toHaveBeenCalledOnce();
  const rows = submit.mock.calls[0][0];
  expect(new Set(rows.map((r) => r.id)).size).toBe(6);
  expect(
    rows.every(
      (r) => !r.body.recovery && r.body.status === "planned" && !r.version,
    ),
  ).toBe(true);
  expect(
    rows.map(({ body: b }) => [b.title, b.date, b.time, b.minutes]),
  ).toEqual([
    ["Sauna", "2035-12-31", "23:40", 15],
    ["Steam Room", "2035-12-31", "23:55", 10],
    ["Thai Massage", "2036-01-01", "00:05", 60],
    ["Sauna", "2036-01-07", "23:40", 15],
    ["Steam Room", "2036-01-07", "23:55", 10],
    ["Thai Massage", "2036-01-08", "00:05", 60],
  ]);
});

const previous = {
  ...freshRecovery("Normatec Legs"),
  title: "Evening recovery",
  time: "23:50",
  minutes: 40,
  recovery: [
    { option: "Normatec Legs", minutes: 20 },
    { option: "Venom Back", minutes: 20 },
  ],
};

test("editing grouped history retains one completed entry on the original date", async () => {
  const body = {
    ...scheduled(previous, "2024-02-29"),
    status: "done",
    notes: "Kept",
  };
  const submit = edit(body, 3);
  await click("Save activity");
  expect(submit).toHaveBeenCalledWith([
    { kind: "activity", id: body.id, body, version: 3 },
  ]);
});

test("a template stays reusable and opens as separate activities on scheduling", async () => {
  const submit = edit(previous, 0, "template");
  await choose(2, "Sauna");
  await click("Save template");
  const rows = submit.mock.calls[0][0];
  expect(rows).toHaveLength(1);
  expect(rows[0].body.recovery[1]).toEqual({ option: "Sauna", minutes: 15 });
  expect(previous.recovery[1].option).toBe("Venom Back");
});

test("invalid duration keeps the sequence open and removable", async () => {
  const submit = edit(scheduled(freshRecovery("Sauna"), "2035-01-02"));
  await click("Add another activity");
  await fireEvent.input(screen.getByLabelText("Session 1 minutes"), {
    target: { value: "1440" },
  });
  await click("Save activities");
  expect(screen.getByRole("alert").textContent).toMatch(/24 hours/);
  expect(submit).not.toHaveBeenCalled();
  await click("Remove session 1");
  await click("Save activity");
  expect(submit.mock.calls[0][0][0].body.title).toBe("Normatec Legs");
});
