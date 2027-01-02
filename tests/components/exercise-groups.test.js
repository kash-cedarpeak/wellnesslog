import "./dialog.js";
import { expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import Editor from "../../src/Editor.svelte";
import Library from "../../src/Library.svelte";
import TennisDrills from "../../src/TennisDrills.svelte";
import { catalog, exerciseGroups, makeEx } from "../../src/data.js";
import { exercisePlayer } from "../../src/sources.js";
import { fitsSession, kindOf } from "../../src/six.js";

const exercise = (name) => catalog.find((entry) => entry.name === name);

function planMobility(kind, templates = [], activity = "Stretch Session") {
  const submit = vi.fn();
  const body = {
    id: "draft", kind: activity, title: activity, option: activity === "Pilates" ? "LifeTime" : "Home",
    minutes: 30, exercises: [], notes: "", time: "08:15",
    ...(kind === "activity" ? { date: "2090-01-02", status: "planned" } : {}),
  };
  render(Editor, {
    draft: { kind, body, id: body.id, version: 0 },
    templates, profile: {custom: [], unit: "lb"}, submit,
    video: vi.fn(), close: vi.fn(), busy: false, error: "",
  });
  const picker = screen.getByRole("combobox", {name: "Start from a template"});
  return {
    submit,
    choose: (label) => fireEvent.change(picker, {
      target: { value: screen.getByRole("option", {name: label}).value },
    }),
  };
}

test("Stretch offers built-in templates without a saved library and can restore a custom draft", async () => {
  const {choose, submit} = planMobility("template");
  expect(screen.queryByText(/Home Stretch guide/)).toBeNull();
  await fireEvent.input(screen.getByLabelText("Title"), {target: {value: "My warmup"}});
  await choose(/Chair and standing/);
  expect(screen.getByText("Wall calf stretch")).toBeTruthy();
  await choose(/Back and shoulders/);
  expect(screen.queryByText("Wall calf stretch")).toBeNull();
  expect(screen.getByText("Side-lying open book")).toBeTruthy();
  await choose("No template");
  expect(screen.getByLabelText("Title").value).toBe("My warmup");
  expect(screen.getByLabelText("Minutes").value).toBe("30");
  expect(screen.queryByText("Side-lying open book")).toBeNull();
  await choose(/Legs and hips/);
  await fireEvent.click(screen.getByRole("button", {name: "Save template"}));
  const [row] = submit.mock.calls[0][0];
  expect(row.body).toMatchObject({id: "draft", minutes: 10, option: "Home"});
  expect(row.body.exercises).toHaveLength(5);
  expect(row.body.date).toBeUndefined();
});

test("Stretch lists only saved stretches and copies them without past completion or changes to the time", async () => {
  const move = makeEx("Wall calf stretch");
  move.sets[0].done = true;
  const {choose, submit} = planMobility("activity", [
    {id:"other", body:{kind:"Yoga", title:"Morning yoga"}},
    {id:"mine", body:{
      kind:"Stretch Session", title:"Post-run", minutes:12, time:"12:00",
      option:"Stretch Zone", exercises:[move], notes:"After running",
    }},
  ]);
  expect(screen.queryByRole("option", {name:/Morning yoga/})).toBeNull();
  await choose(/Post-run/);
  await fireEvent.click(screen.getByRole("button", {name: "Save activity"}));
  const [row] = submit.mock.calls[0][0];
  expect(row.body).toMatchObject({
    id:"draft", title:"Post-run", minutes:12, date:"2090-01-02", time:"08:15",
    status:"planned", option:"Stretch Zone", notes:"After running",
    exercises:[{name:move.name, sets:[{done:false}]}],
  });
  expect(move.sets[0].done).toBe(true);
});

test("Pilates uses saved Pilates classes only and switching activity refreshes the templates", async () => {
  const {choose} = planMobility("activity", [
    {id:"class", body:{kind:"Pilates",title:"Reformer",minutes:50,option:"LifeTime",exercises:[]}},
    {id:"yoga", body:{kind:"Yoga",title:"Slow flow",minutes:40,option:"Class",exercises:[]}},
  ], "Pilates");
  expect(screen.queryByRole("option", {name:/Slow flow/})).toBeNull();
  await choose(/Reformer/);
  expect(screen.getByLabelText("Title").value).toBe("Reformer");
  await fireEvent.change(screen.getByRole("combobox", {name:"Activity"}), {target:{value:"Yoga"}});
  expect(screen.queryByRole("option", {name:/Reformer/})).toBeNull();
  await choose(/Slow flow/);
  expect(screen.getByLabelText("Title").value).toBe("Slow flow");
  expect(screen.getByRole("combobox", {name:"Location"}).value).toBe("Class");
  await choose(/Standing/);
  expect(screen.getByLabelText("Minutes").value).toBe("10");
  expect(screen.getByRole("combobox", {name:"Location"}).value).toBe("Class");
});

const rollers = [
  "Foam Roll · Quads",
  "Foam Roll · Lats",
  "Thoracic Extensions",
  "Foam Roller Angels",
];
const drills = [
  "Deep squat hold", "90/90 hip switches", "Knee-to-wall ankle rocks",
  "Cossack squat", "Supported floor-to-standing transitions", "Couch stretch",
  "Hip controlled articular rotations", "Shoulder controlled articular rotations",
  "Wall angels", "Bear sit hip rotations", "Shin box get-ups", "Squat-to-stand",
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
    [/Squat$|Lunge|Thruster/, "Legs"],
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
  ).toEqual([...rollers, ...drills]);
});

test("home mobility drills have distinct demos, written cues and short timed sets", () => {
  const videos = new Set();
  for (const name of drills) {
    const item = exercise(name);
    expect(item).toMatchObject({ home: true, homeKind: "Stretch Session" });
    expect(item.cue.trim()).toBeTruthy();
    const player = exercisePlayer(name);
    expect(player?.provider, name).toBe("YouTube");
    videos.add(player.src);
    const entry = makeEx(name);
    if (name === "Deep squat hold") {
      expect(entry.mode).toBe("sec");
      expect(entry.sets.map(s => s.qty)).toEqual([30, 30, 30]);
      expect(item.minutes).toBe(2);
    } else {
      expect(entry.mode).toBe("min");
      expect(entry.sets).toEqual([{ qty: 1, weight: "", done: false }]);
      expect(item.minutes).toBe(1);
    }
  }
  expect(videos.size).toBe(drills.length);
});

test("Asian squat finds a timed Mobility hold without changing strength squats", async () => {
  const add = vi.fn();
  render(Library, { profile: { custom: [] }, add, video: vi.fn() });
  await fireEvent.change(screen.getByLabelText("Filter group"), { target: { value: "Mobility" } });
  await fireEvent.click(screen.getByLabelText("Home"));
  expect(screen.getAllByRole("button", { name: /^Add / })).toHaveLength(drills.length);
  const search = screen.getByLabelText("Search exercises");
  for (const value of ["Asian squat", "ASIAN SQUATS", "resting squat", "deep squat"]) {
    await fireEvent.input(search, { target: { value } });
    expect(screen.getByRole("button", { name: "Add Deep squat hold" })).toBeTruthy();
  }
  await fireEvent.click(screen.getByRole("button", { name: "Add Deep squat hold" }));
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ name: "Deep squat hold", mode: "sec" }));
  expect(exercise("Deep squat hold").equipment).toBe("Bodyweight");
  expect(makeEx("Goblet Squat").mode).toBe("reps");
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

test("exercise browsing excludes other activities even with saved secondary groups", async () => {
  const profile = {
    custom: [
      { name: "Custom curl", group: "Arms", equipment: "Cable" },
      { name: "Custom ride", group: "Cardio", equipment: "Bike" },
    ],
    groupOverrides: { Cycling: ["Legs"], "Steam Room": ["Core"], Singles: ["Arms"] },
  };
  const { container } = render(Library, { profile, add: vi.fn(), video: vi.fn() });
  const groups = Array.from(screen.getByLabelText("Filter group").options, o => o.value);
  const names = Array.from(container.querySelectorAll(".gearWatch"), e => e.textContent);
  for (const group of ["Tennis", "Cardio", "Recovery"]) {
    expect(groups).not.toContain(group);
    for (const entry of [...catalog, ...profile.custom].filter(e => e.group === group))
      expect(names).not.toContain(entry.name);
  }
  expect(names).toEqual(expect.arrayContaining([
    "Custom curl", "Back Squat", "Arm Circles", ...rollers,
    ...catalog.filter(e => e.homeKind).map(e => e.name),
  ]));
  expect(screen.getByRole("group", { name: "Filter by equipment" }).textContent)
    .not.toMatch(/Racket|compression boots|Neck Stretcher|Bike|Sauna/i);
  await fireEvent.input(screen.getByLabelText("Search exercises"), { target: { value: "steam room" } });
  expect(container.querySelector(".moveCard")).toBeNull();
});

test("all tennis videos are available in the separate searchable drills library", async () => {
  const video = vi.fn(), add = vi.fn();
  const { container } = render(TennisDrills, { profile: { custom: [] }, video, add });
  const drills = catalog.filter(e => e.group === "Tennis");
  expect(drills).toHaveLength(10);
  expect(container.querySelectorAll(".moveCard")).toHaveLength(10);
  for (const { name } of drills) {
    await fireEvent.click(screen.getByRole("button", { name: "Play " + name + " on YouTube" }));
    expect(video).toHaveBeenLastCalledWith(name, true);
  }
  expect(add).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole("button", { name: "Strokes 5" }));
  await fireEvent.input(screen.getByLabelText("Search tennis drills"), { target: { value: "serve" } });
  expect(container.querySelectorAll(".moveCard")).toHaveLength(1);
  await fireEvent.click(screen.getByRole("button", { name: "Add Serve Practice" }));
  expect(add).toHaveBeenCalledWith(makeEx("Serve Practice"));
});

test("tennis templates retain existing drills and accept new drills from the picker", async () => {
  const submit = vi.fn();
  const body = {
    id: "court", title: "Practice", kind: "Tennis", minutes: 45, notes: "",
    exercises: [makeEx("Warm-up Rally")],
  };
  const { container } = render(Editor, {
    draft: { kind: "template", body, id: body.id, version: 1 },
    profile: { custom: [], unit: "lb" }, templates: [], submit, video: vi.fn(),
    close: vi.fn(), busy: false, error: "",
  });
  const click = name => fireEvent.click(screen.getByRole("button", { name }));
  await click("Add drill");
  expect(screen.getByRole("button", { name: "Added Warm-up Rally" }).disabled).toBe(true);
  await click("Add Groundstrokes");
  await click("Done (2)");
  await fireEvent.submit(container.querySelector("form"));
  const [row] = submit.mock.calls[0][0];
  expect(row.body.kind).toBe("Tennis");
  expect(row.body.exercises.map(e => e.name)).toEqual(["Warm-up Rally", "Groundstrokes"]);
});
