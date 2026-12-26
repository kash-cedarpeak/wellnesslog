import { beforeAll, expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import Editor from "../../src/Editor.svelte";
import { catalog, exerciseGroups, makeEx } from "../../src/data.js";
import { fitsSession, kindOf } from "../../src/six.js";

// jsdom doesn't implement the browser's dialog methods.
beforeAll(() => {
  const dialog = HTMLDialogElement.prototype;
  dialog.showModal ??= function () {
    this.open = true;
  };
  dialog.close ??= function () {
    this.open = false;
  };
});

const exercise = (name) => catalog.find((entry) => entry.name === name);
const rollers = [
  "Foam Roll · Quads",
  "Foam Roll · Lats",
  "Thoracic Extensions",
  "Foam Roller Angels",
];

test("each exercise has one default lane and explicit choices still win", () => {
  expect(new Set(catalog.map((e) => e.name)).size).toBe(catalog.length);
  for (const e of catalog) expect(exerciseGroups(e, {})).toEqual([e.group]);
  const custom = { groupOverrides: { "Push-Up": ["Core", "Chest", "Arms"] } };
  expect(exerciseGroups(exercise("Push-Up"), custom)).toEqual([
    "Chest",
    "Arms",
    "Core",
  ]);
  expect(exerciseGroups(exercise("Push-Up"), {})).toEqual(["Chest"]);
});

test("group by the movement, not every supporting muscle", () => {
  const rules = [
    [/\bRow$/, "Back"],
    [/Squat|Lunge|Thruster/, "Legs"],
    [/Burpees|Plank/, "Core"],
    [
      /Push-Up|Bench Press|Floor Press|Squeeze Press|Glute Bridge Dumbbell Press|Flag Press|Chest Fly|Floor Fly|Low-to-High Dumbbell Fly/,
      "Chest",
    ],
    [
      /Arm Circles|Inchworm|Hip Mobility|Shoulder Mobility|Stretching|Thoracic Rotation|Pigeon Pose|Seated Glute Stretch/,
      "Warm-up",
    ],
  ];
  for (const [pattern, group] of rules) {
    const matches = catalog.filter((e) => pattern.test(e.name));
    expect(matches.length).toBeGreaterThan(0);
    for (const e of matches) expect(e.group, e.name).toBe(group);
  }
  expect(exercise("Rowing").group).toBe("Cardio");
  expect(exercise("Leg Press").group).toBe("Legs");
  for (const name of [
    "Shoulder Press",
    "Standing Dumbbell Press",
    "Standing Arnold Press",
    "Rear Delt Fly",
  ])
    expect(exercise(name).group).toBe("Shoulders");
  expect(exercise("Warm-up Rally").group).toBe("Tennis");
  expect(
    catalog.filter((e) => e.group === "Mobility").map((e) => e.name),
  ).toEqual(rollers);
});

test("preparation moves can start stretches or join a lift without adding devices", () => {
  for (const e of catalog.filter((e) =>
    ["Warm-up", "Mobility"].includes(e.group),
  )) {
    expect(kindOf(e)).toBe("Stretch Session");
    expect(fitsSession(e, "Strength")).toBe(true);
    expect(fitsSession(e, "Tennis")).toBe(false);
  }
  for (const name of ["Normatec Legs", "Running", "Serve Practice"]) {
    expect(fitsSession(exercise(name), "Strength")).toBe(false);
  }
  expect(fitsSession(exercise("Pigeon Pose"), "Yoga")).toBe(true);
  expect(fitsSession(exercise("Runner’s Lunge"), "Stretch Session")).toBe(true);
  expect(fitsSession(exercise("Back Squat"), "Stretch Session")).toBe(false);
});

test.each(["activity", "template"])(
  "save a mixed Strength %s in workout order",
  async (kind) => {
    const submit = vi.fn();
    const body = {
      id: "mix",
      title: "Session",
      kind: "Strength",
      minutes: 40,
      notes: "",
      exercises: [makeEx("Back Squat", 2, 8)],
      ...(kind === "activity" ? { date: "2035-01-02" } : {}),
    };
    const { container } = render(Editor, {
      draft: { kind, body, id: body.id, version: 1 },
      profile: { custom: [], unit: "lb" },
      templates: [],
      submit,
      video: vi.fn(),
      close: vi.fn(),
      busy: false,
      error: "",
    });
    const click = (name) =>
      fireEvent.click(screen.getByRole("button", { name }));
    await click("Add exercise");
    const filter = screen.getByLabelText("Filter group");
    await fireEvent.change(filter, { target: { value: "Warm-up" } });
    await click("Add Arm Circles");
    await fireEvent.change(filter, { target: { value: "Mobility" } });
    await click("Add Foam Roll · Quads");
    await click("Done (3)");
    await fireEvent.click(
      screen.getAllByRole("button", { name: "Move up" })[1],
    );
    await fireEvent.submit(container.querySelector("form"));
    expect(submit).toHaveBeenCalledOnce();
    const [saved] = submit.mock.calls[0][0];
    expect(saved.kind).toBe(kind);
    expect(saved.body.kind).toBe("Strength");
    expect(saved.body.exercises.map((e) => [e.name, e.mode])).toEqual([
      ["Arm Circles", "sec"],
      ["Back Squat", "reps"],
      ["Foam Roll · Quads", "min"],
    ]);
    expect(saved.body.exercises[1]).toEqual(body.exercises[0]);
  },
);
