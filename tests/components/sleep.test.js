import "./dialog.js";
import { expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import SleepEditor from "../../src/SleepEditor.svelte";

const date = "2026-05-04";
function open(body = { date }, version = 0, error = "") {
  const draft = { body, version, id: "night", kind: "wellness" };
  const submit = vi.fn(),
    remove = vi.fn();
  render(SleepEditor, {
    draft,
    today: date,
    close: vi.fn(),
    submit,
    remove,
    busy: false,
    error,
  });
  return { submit, remove, draft };
}
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const hours = (value) =>
  fireEvent.input(screen.getByLabelText("Hours slept"), { target: { value } });

test("fractional sleep duration and independent descriptions save as a completed wellness entry", async () => {
  const { submit } = open();
  await hours("7.5");
  expect(screen.getByText("7h 30m asleep")).toBeTruthy();
  await click("Save sleep");
  expect(screen.getByRole("alert").textContent).toMatch(/at least one/);
  expect(submit).not.toHaveBeenCalled();
  await click("Restful");
  await click("Restless");
  await click("Light");
  await click("Deep");
  await click("Interrupted");
  await click("Interrupted");
  await click("Save sleep");
  expect(submit).toHaveBeenCalledWith([
    {
      kind: "wellness",
      id: "night",
      version: 0,
      body: {
        id: "night",
        type: "Sleep",
        source: "manual",
        title: "Sleep",
        status: "done",
        date,
        minutes: 450,
        states: ["Restless", "Deep"],
        text: "Restless · Deep",
      },
    },
  ]);
});

test("one description suffices and invalid duration cannot be saved", async () => {
  const { submit } = open();
  await hours("0");
  await click("Average");
  await click("Save sleep");
  expect(submit).not.toHaveBeenCalled();
  await hours("0.5");
  await click("Save sleep");
  expect(submit.mock.calls[0][0][0].body.minutes).toBe(30);
});

test("editing a saved night keeps its exact minutes, ID and version until acknowledged", async () => {
  const { submit, remove, draft } = open(
    { date, minutes: 433, states: ["Deep"] },
    4,
    "Please retry",
  );
  expect(screen.getByRole("alert").textContent).toContain("Please retry");
  expect(screen.getByText("7h 13m asleep")).toBeTruthy();
  await click("Light");
  await click("Save sleep");
  expect(submit.mock.calls[0][0][0]).toMatchObject({
    version: 4,
    id: "night",
    body: { minutes: 433, states: ["Light"] },
  });
  expect(draft.body.states).toEqual(["Deep"]);
  await click("Delete sleep entry");
  expect(remove).toHaveBeenCalledWith(draft);
});
