import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import HealthProfile from "../../src/HealthProfile.svelte";
import { parseLabPage, reviewRows } from "../../src/labReport.js";
import { readLabReport } from "../../src/readLabReport.js";

vi.mock("../../src/readLabReport.js", () => ({ readLabReport: vi.fn() }));
afterEach(cleanup);
const page = (...lines) =>
  parseLabPage(
    lines
      .flatMap((line, i) =>
        line
          .split(" ")
          .map((text, j) => ({ text, x: j * 90, y: 20 * i, h: 12 }))
          .filter((w) => w.text),
      )
      .reverse(),
  );

test("recognizes current results, limits and units, excluding identifiers and reference intervals", () => {
  const parsed = page(
    "Patient ID: 142",
    "DOB: 03/14/1995",
    "Specimen collection date: 06/11/2024",
    "Reported: 06/12/2024",
    "Page 1 of 2",
    "Reference Range 2.5 - 4.4",
    "Calcium 8.6 - 10.2 mg/dL",
    "A1C 5.60%",
    "CRP < 0.50 mg/L",
    "Fasting glucose 91 H mg/dL 65-89",
    "Platelets 250 x10E3/uL",
    "Potassium 4.2 4.1 4/5/24 mmol/L 3.5-5.5",
    "B12 Pending",
    "Glucose 4.3.4%",
  );
  expect(parsed.dates).toEqual(["2024-06-11"]);
  expect(parsed.rows.map((r) => [r.name, r.value, r.unit])).toEqual([
    ["A1C", "5.60", "%"],
    ["CRP", "<0.50", "mg/L"],
    ["Fasting glucose", "91", "mg/dL"],
    ["Platelets", "250", "x10E3/uL"],
    ["Potassium", "4.2", "mmol/L"],
  ]);
  expect(page("Collection date: April 11, 2024").dates).toEqual(["2024-04-11"]);
  expect(
    page("DOB 5/1/80", "Reported 4/2/24", "Collected: 2/31/24", "Sodium 140")
      .dates,
  ).toEqual([]);
});

test("aligns dated histories spatially without creating values or shifting blanks", () => {
  expect(
    page("Test 2019 2023-Jan 3/14/24", "A1C 5.0%  5.2%", "Glucose  80 0").rows,
  ).toEqual([
    { date: "2019", name: "A1C", value: "5.0", unit: "%" },
    { date: "2024-03-14", name: "A1C", value: "5.2", unit: "%" },
    { date: "2023-01", name: "Glucose", value: "80", unit: "" },
    { date: "2024-03-14", name: "Glucose", value: "0", unit: "" },
  ]);
});

const row = { date: "2024-06-11", name: "Glucose", unit: "mg/dL", value: "91" };
test("flags duplicates and conflicts by name, unit and date, ignoring skipped rows", () => {
  const checks = reviewRows(
    [
      row,
      { ...row, name: "GLUCOSE", value: "87" },
      { ...row, date: "" },
      { ...row, unit: "", include: false },
      { ...row, unit: "", include: true },
      { ...row, unit: "", include: true },
    ],
    [row],
  );
  expect(checks.map((r) => r.issue)).toEqual([
    "Already saved",
    expect.stringContaining("91"),
    expect.stringContaining("valid date"),
    "",
    "",
    expect.stringContaining("Repeated"),
  ]);
});

const button = (name) => screen.getByRole("button", { name });
const fixture = (rows) => ({
  label: "sample.pdf",
  date: "",
  rows,
  image: "data:image/png;base64,AA==",
});
async function open(pages, labs = []) {
  const user = userEvent.setup(),
    persist = vi.fn();
  readLabReport.mockResolvedValueOnce(pages);
  render(HealthProfile, { health: { labs }, today: "2024-08-01", persist });
  await user.click(button("Add lab results"));
  expect(screen.queryByLabelText("Test name")).toBeNull();
  await user.upload(
    screen.getByLabelText("Lab reports"),
    new File(["test"], "sample.pdf", { type: "application/pdf" }),
  );
  await screen.findByRole("dialog", { name: "Report summary" });
  expect(screen.queryByLabelText("Test name")).toBeNull();
  expect(screen.queryByRole("button", { name: "Enter manually" })).toBeNull();
  return { user, persist };
}

test("requires per-page review, clears approval on edits and saves only the corrected fields", async () => {
  const { user, persist } = await open(
    [
      fixture([{ ...row }, { ...row, date: "", value: "89" }]),
      fixture([{ ...row, name: "Protein", unit: "g/dL", value: "7" }]),
    ],
    [row],
  );
  const approve = () => screen.getByLabelText(/I checked/);
  expect(screen.getByLabelText("Include result 1").checked).toBe(false);
  expect(persist).not.toHaveBeenCalled();
  await user.click(button("Set date for page"));
  await user.type(
    screen.getByLabelText("Collection date for this page"),
    "2024-05-10",
  );
  await user.click(button("Apply to all rows"));
  await user.click(approve());
  expect(screen.queryByRole("button", { name: "Save 2 results" })).toBeNull();
  await user.click(button("Review page 2"));
  await user.click(approve());
  expect(button("Save 2 results").disabled).toBe(false);
  await user.click(button("Edit result 1"));
  const value = screen.getByLabelText("Result");
  await user.clear(value);
  await user.type(value, "7.2");
  await user.click(button("Done"));
  expect(approve().checked).toBe(false);
  await user.click(approve());
  await user.click(button("Save 2 results"));
  expect(persist).toHaveBeenCalledExactlyOnceWith({
    labs: [
      row,
      { ...row, date: "2024-05-10", value: "89" },
      { ...row, name: "Protein", unit: "g/dL", value: "7.2" },
    ],
  });
});

test("an empty scan offers another attempt without entering manual mode", async () => {
  const { user, persist } = await open([fixture([])]);
  expect(screen.getByText(/No numeric results/)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  await user.click(button("Start over"));
  expect(button("Enter manually")).toBeTruthy();
  expect(persist).not.toHaveBeenCalled();
});

test("the import summary opens only the chosen reading and discards cancelled edits", async () => {
  const { user, persist } = await open([
    fixture([{ ...row }, { ...row, name: "Test B" }]),
  ]);
  expect(screen.getByText("2 results found")).toBeTruthy();
  expect(screen.queryByRole("img")).toBeNull();
  await user.click(button("View original"));
  expect(screen.getByAltText(/Original lab report/)).toBeTruthy();
  await user.click(button("Edit result 2"));
  expect(screen.getByLabelText("Test name").value).toBe("Test B");
  expect(screen.getAllByLabelText("Result")).toHaveLength(1);
  await user.clear(screen.getByLabelText("Result"));
  await user.click(button("Cancel edit"));
  const added = within(screen.getByRole("group", { name: "Reading 2" }));
  expect(added.getByText("91")).toBeTruthy();
  await user.click(button("Cancel"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(persist).not.toHaveBeenCalled();
});
