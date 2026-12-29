import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import HealthProfile from "../../src/HealthProfile.svelte";

afterEach(cleanup);
const button = (name) => screen.getByRole("button", { name });
const sample = {
  name: "Lab test",
  unit: "mg/L",
  date: "2024-03",
  value: "3.9",
};
const today = "2024-05-14";

test("the full table preserves dates, units and exact readings and links back to a chart", async () => {
  const user = userEvent.setup();
  const labs = [
    sample,
    { ...sample, date: "2024", value: "<5" },
    { ...sample, date: "2024-03-01", value: "0" },
    { ...sample, unit: "", value: "20.0" },
    { ...sample, name: "Another test", value: "81" },
  ];
  const persist = vi.fn();
  render(HealthProfile, { today, persist, health: { labs } });
  await user.type(screen.getByLabelText("Find a test"), "Another");
  await user.click(button("View as table"));
  const table = within(screen.getByRole("table", { name: "Lab results" }));
  expect(
    table.getAllByRole("columnheader").map((cell) => cell.textContent.trim()),
  ).toEqual(["Test and unit", "2024-03-01", "2024-03", "2024"]);
  expect(table.getAllByRole("rowheader")).toHaveLength(3);
  expect(table.getAllByText("—")).toHaveLength(4);
  for (const value of ["0", "20.0", "<5", "81"])
    expect(table.getByText(value)).toBeTruthy();
  expect(button("Add lab results")).toBeTruthy();
  await user.type(screen.getByLabelText("Find a test"), "mg/L");
  expect(table.getAllByRole("rowheader")).toHaveLength(2);
  await user.click(button("Lab test mg/L"));
  expect(screen.getByText("3 results")).toBeTruthy();
  await user.click(button("View as table"));
  await user.click(button("Back to charts"));
  expect(screen.getByText("3 results")).toBeTruthy();
  await user.click(button("View as table"));
  await user.click(button("Edit Lab test 2024-03, 3.9 mg/L"));
  expect(screen.getByLabelText("Result").value).toBe("3.9");
  await user.click(button("Save result"));
  expect(persist).toHaveBeenCalledOnce();
});

test("only acknowledges saved profiles, retaining drafts on conflict", async () => {
  const user = userEvent.setup();
  const gate = Promise.withResolvers();
  const persist = vi
    .fn()
    .mockRejectedValueOnce(Error("Changed in another tab"))
    .mockReturnValueOnce(gate.promise);
  render(HealthProfile, { today, persist });
  await user.click(button("Create health profile"));
  await user.type(screen.getByLabelText("Family history"), "Example");
  await user.click(button("Save profile"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/another tab/);
  expect(screen.getByLabelText("Family history").value).toBe("Example");
  expect(button("Download pending profile")).toBeTruthy();
  await user.click(button("Save profile"));
  expect(button("Save profile").disabled).toBe(true);
  gate.resolve();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(persist).toHaveBeenCalledWith({ family: "Example", labs: [] });
});

test("the bottom action saves a dated panel together and rejects duplicate tests", async () => {
  const user = userEvent.setup();
  const persist = vi.fn();
  render(HealthProfile, { today, persist });
  expect(screen.getAllByRole("button").at(-1)).toBe(button("Add lab results"));
  expect(screen.queryByRole("button", { name: /upload/i })).toBeNull();
  await user.click(button("Add lab results"));
  expect(button("Upload a report")).toBeTruthy();
  expect(screen.queryByLabelText("Test name")).toBeNull();
  await user.click(button("Enter manually"));
  expect(screen.queryByLabelText("Lab reports")).toBeNull();
  await user.type(screen.getByLabelText("Test name"), "Example A");
  await user.type(screen.getByLabelText("Result"), "6");
  await user.click(button("Add another test on this date"));
  const extra = within(screen.getByRole("group", { name: "Test 2" }));
  await user.type(extra.getByLabelText("Test name"), "Example A");
  await user.type(extra.getByLabelText("Result"), "8");
  await user.click(button("Save 2 results"));
  expect(screen.getByRole("alert").textContent).toMatch(/already/);
  expect(persist).not.toHaveBeenCalled();
  await user.clear(extra.getByLabelText("Test name"));
  await user.type(extra.getByLabelText("Test name"), "Example B");
  await user.click(button("Save 2 results"));
  expect(persist).toHaveBeenCalledTimes(1);
  expect(persist.mock.calls[0][0].labs).toMatchObject([
    { name: "Example A", date: today, value: "6" },
    { name: "Example B", date: today, value: "8" },
  ]);
});

test("a year without tests has a dashed curve and only measured points", () => {
  const health = {
    labs: [sample, { ...sample, date: "2021-01", value: "8.7" }],
  };
  const { container } = render(HealthProfile, {
    health,
    today,
    persist: vi.fn(),
  });
  expect(container.querySelectorAll("figure svg circle")).toHaveLength(2);
  expect(
    container.querySelector("figure path[stroke-dasharray]").getAttribute("d"),
  ).toContain("C");
  expect(screen.getByText(/Dashed curves/)).toBeTruthy();
});

test("add, correct, delete lab results and clear without changing the original", async () => {
  const user = userEvent.setup();
  const persist = vi.fn();
  const health = { medications: "Example", labs: [sample] };
  const { rerender } = render(HealthProfile, { today, persist, health });
  await user.click(button("Add another reading"));
  expect(screen.getByLabelText("Unit").value).toBe("mg/L");
  await user.type(screen.getByLabelText("Result"), "5.1");
  await user.click(button("Save result"));
  const update = persist.mock.calls[0][0];
  expect(update.labs).toHaveLength(2);
  expect(health.labs).toHaveLength(1);
  await rerender({ health: update });
  expect(screen.getByText(/Oldest to newest/)).toBeTruthy();
  expect(screen.getByText("Recorded range 3.9 to 5.1 mg/L")).toBeTruthy();
  await user.click(button("Edit Lab test 2024-03"));
  const field = screen.getByLabelText("Result");
  await user.clear(field);
  await user.type(field, "2.4");
  await user.click(button("Save result"));
  expect(persist.mock.calls[1][0].labs[0].value).toBe("2.4");
  await user.click(button("Edit Lab test 2024-03"));
  await user.click(button("Delete result"));
  await user.click(button("Confirm deletion"));
  expect(persist.mock.calls[2][0].labs).toHaveLength(1);
  await user.click(button("Clear profile"));
  expect(persist).toHaveBeenCalledTimes(3);
  await user.click(button("Clear all health data"));
  expect(persist).toHaveBeenLastCalledWith(null);
});

test("preview before import and keep different units in distinct histories", async () => {
  const user = userEvent.setup();
  const persist = vi.fn();
  const health = { labs: [sample, { ...sample, unit: "mmol/L", value: "8" }] };
  render(HealthProfile, { today, persist, health });
  expect(
    within(screen.getByRole("list")).getAllByRole("listitem"),
  ).toHaveLength(1);
  await user.selectOptions(
    screen.getByRole("combobox"),
    screen.getAllByRole("option")[1],
  );
  expect(screen.getByText("8 mmol/L")).toBeTruthy();
  await user.click(button("Import profile"));
  const file = new File(
    [
      JSON.stringify({
        format: "WellnessLog.health.v1",
        health: { labs: [{ ...sample, date: "2024" }] },
      }),
    ],
    "health.json",
    { type: "application/json" },
  );
  await user.upload(screen.getByLabelText("Profile file"), file);
  expect(await screen.findByText(/1 new result/)).toBeTruthy();
  expect(persist).not.toHaveBeenCalled();
  await user.click(button("Save imported profile"));
  expect(persist.mock.calls[0][0].labs).toHaveLength(3);
});

test("editing health notes keeps body measurements, imported labs and derived macros", async () => {
  const persist = vi.fn();
  const user = userEvent.setup();
  const health = {birthYear:"1986",sex:"Female",activityLevel:"Low active",heightCm:"167.64",weightKg:"68.038855",labs:[sample]};
  render(HealthProfile,{health,persist,today:"2026-05-04"});
  expect(screen.getByText("111 g")).toBeTruthy();
  await user.click(button("Edit profile"));
  await user.type(screen.getByLabelText("Health goals"), "Example");
  await user.click(button("Save profile"));
  expect(persist.mock.lastCall[0]).toEqual({...health,goals:"Example"});
  await user.click(button("Edit measurements"));
  const weight=screen.getByLabelText("Weight (lb)");
  await user.clear(weight);
  await user.type(weight,"160");
  await user.click(button("Save to Health Profile"));
  expect(persist.mock.lastCall[0]).toEqual({...health,weightKg:"72.574779"});
  expect(health.weightKg).toBe("68.038855");
});
