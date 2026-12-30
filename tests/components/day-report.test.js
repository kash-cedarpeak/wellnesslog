import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import DailyReport from "../../src/DailyReport.svelte";
import { reportFor, reportRange, reportBrief } from "../../src/dayReport.js";
import { shift } from "../../src/data.js";

afterEach(cleanup);

const day = "2026-07-22";
const next = shift(day, 1);
const local = (time, date = day) => new Date(date + "T" + time).toISOString();
const finished = (r) => r.body.status === "done";
const row = (fields = {}) => ({
  body: { kind: "Walking", title: "Brisk walk", status: "done", time: "12:30", minutes: 30, ...fields },
});
const group = (collection, values, labels, date = day) => ({
  day: date,
  collection,
  samples: [{ day: date, values, labels }],
});
const heart = (time, bpm, date) => {
  const timestamp = local(time, date);
  return group("heartrate", { bpm }, { timestamp }, timestamp.slice(0, 10));
};
const link = {
  connected: true,
  expanded: true,
  metrics: [
    group("daily_activity", { steps: 0 }),
    group("daily_readiness", { score: 82 }),
    group("daily_activity", { steps: 9999 }, null, next),
    heart("11:50", 60),
    heart("12:30", 100),
    heart("12:59", 110),
    heart("13:00", 90),
    heart("15:30", 80),
    heart("00:00", 160, next),
  ],
};
const entries = [
  row(),
  row({ kind: "Yoga", title: "Yoga", status: "planned" }),
  row({ time: "", title: "Untimed" }),
];

test("daily scores retain the Oura date, while heart rate uses local time and the half-open activity window", () => {
  const range = reportRange(day);
  expect(range.from <= day && range.to >= day).toBe(true);
  for (const t of ["00:00", "23:59"]) {
    const utc = local(t).slice(0, 10);
    expect(utc >= range.from && utc <= range.to).toBe(true);
  }
  const r = reportFor(day, entries, finished, link);
  expect(r).toMatchObject({ steps: 0, readiness: 82, avg: 88, count: 5, done: 2, total: 3 });
  expect(r.events).toHaveLength(2);
  expect(r.events[0]).toMatchObject({ name: "Brisk walk", avg: 105, count: 2 });
  expect(r.events[1].start).toBeNull();
  expect(r.hours[12].events).toHaveLength(1);
  expect(r.hours[13].events).toHaveLength(0);
  expect(r.hours[14].avg).toBeNull();
  expect(r.planned[0].name).toBe("Yoga");
});

test("a matching workout adds detail once, sessions stay distinct, midnight clips without shifting another day's readings", () => {
  const metrics = [
    ...link.metrics,
    heart("23:55", 67),
    group(
      "workout",
      { calories: 133 },
      { activity: "walking", start_datetime: local("12:32"), end_datetime: local("13:02") },
    ),
    group(
      "session",
      {},
      { type: "meditation", start_datetime: local("08:00"), end_datetime: local("08:15") },
    ),
  ];
  const r = reportFor(
    day,
    [row(), row({ time: "23:50", kind: "Recovery", option: "Sauna" })],
    finished,
    { ...link, metrics },
  );
  expect(r.events).toHaveLength(3);
  expect(r.done).toBe(2);
  expect(r.events[0].source).toBe("Oura");
  expect(r.events[1]).toMatchObject({ source: "WellnessLog + Oura", calories: 133, avg: 105 });
  expect(r.events[2]).toMatchObject({ name: "Sauna", avg: 67, count: 1 });
  expect(r.hours[23].events).toHaveLength(1);
  expect(r.hours[0].events).toHaveLength(0);
});

test("the whole compact bar opens the report, chart skips gaps and keyboard users can inspect activity overlaps", async () => {
  const props = { day, entries, finished, link, open: vi.fn(), close: vi.fn(), active: false };
  const { rerender, container } = render(DailyReport, props);
  const bar = screen.getByRole("button", { name: /Daily wellness report/ });
  expect(bar.textContent).toContain("2/3");
  await fireEvent.click(bar);
  expect(props.open).toHaveBeenCalledOnce();
  await rerender({ ...props, active: true });
  expect(screen.getByRole("dialog", { name: "Daily wellness report" })).toBeTruthy();
  expect(container.querySelectorAll("line")).toHaveLength(2);
  const slider = screen.getByRole("slider");
  await fireEvent.input(slider, { target: { value: "12" } });
  expect(slider.getAttribute("aria-valuetext")).toContain("105 bpm · 2 readings Brisk walk");
  await fireEvent.input(slider, { target: { value: "14" } });
  expect(slider.getAttribute("aria-valuetext")).toContain("No readings");
  await fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(props.close).toHaveBeenCalledOnce();
});

test("retained history, manual sleep, and revoked access stay separate without exposing journal notes", async () => {
  const manual = row({ type: "Sleep", minutes: 420, states: ["Restful"] });
  const journal = row({ type: "Journal", title: "Private entry", text: "Secret notes" });
  const night = {
    day,
    score: 84,
    periods: [{ period: "long_sleep", values: { total_sleep_duration: 27600 } }],
  };
  const retained = {
    ...link,
    days: [night],
    connected: false,
    retained: true,
    coverage: { heartrate: "incomplete" },
  };
  const props = {
    day,
    entries: [manual, journal],
    finished,
    link: retained,
    open: vi.fn(),
    close: vi.fn(),
    active: true,
  };
  const { rerender, container } = render(DailyReport, props);
  expect(screen.getByText("Oura sync off")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toContain("incomplete");
  expect(container.textContent).toContain("Manual · 7h");
  expect(container.textContent).toContain("7h 40m");
  expect(container.textContent).not.toMatch(/Private entry|Secret notes/);
  await rerender({ ...props, link: { ...retained, erasing: true } });
  expect(container.textContent).not.toMatch(/7h 40m|Readiness|Oura sync off/);
  expect(screen.queryByRole("slider")).toBeNull();
  expect(container.textContent).toContain("Manual · 7h");
});

test("ambiguous matches and activities without start times are kept distinct from Oura", () => {
  const workout = group(
    "workout",
    {},
    { activity: "walking", start_datetime: local("12:30"), end_datetime: local("13:00") },
  );
  const both = reportFor(day, [row()], finished, { ...link, metrics: [workout, workout] });
  expect(both.events.map((e) => e.source)).toEqual(["WellnessLog", "Oura", "Oura"]);
  expect(both.done).toBe(1);
  const untimed = reportFor(day, [row({ time: "" })], finished, { ...link, metrics: [workout] });
  expect(untimed.events).toHaveLength(2);
  expect(untimed.hours[12].events).toHaveLength(1);
});

test("manual days need no ring, and changing the date clears old readings and reports absent values", async () => {
  const props = {
    day,
    entries: [row()],
    finished,
    link: null,
    open: vi.fn(),
    close: vi.fn(),
    active: true,
  };
  const { container, rerender } = render(DailyReport, props);
  expect(container.textContent).toContain("Activity windows");
  expect(container.textContent).not.toMatch(/Avg HR|Readiness|Oura/);
  await rerender({ ...props, link });
  expect(container.textContent).toContain("88 bpm");
  await rerender({
    ...props,
    day: next,
    entries: [],
    link: { connected: true, expanded: true, metrics: [] },
  });
  expect(container.textContent).not.toMatch(/88 bpm|Brisk walk/);
  expect(container.textContent).toContain("No heart rate readings for this day");
  expect(screen.queryByRole("slider")).toBeNull();
});

test("the preview opens the report and avoids journal text, products and double counted sleep", async () => {
  const sleep = { body: { type: "Sleep", minutes: 120, status: "done", states: ["Deep"] } };
  const diary = { body: { type: "Journal", title: "Private title", text: "Private entry", status: "done" } };
  const doses = ["done", "planned"].map(status => ({
    body: { type: "Supplement", status, title: "Product name" },
  }));
  const props = {
    day, today: day, profile: {}, finished, open: vi.fn(), close: vi.fn(), active: false,
    checkIn: { morning: "Rested", evening: "Stressful", context: "Personal" },
    entries: [sleep, diary, ...doses],
    link: { connected: true, days: [{ day, periods: [
      {period:"long_sleep",values:{total_sleep_duration:25200}},
      {period:"late_nap",values:{total_sleep_duration:1800}},
    ] }] },
  };
  const {container,rerender}=render(DailyReport,props);
  const preview=()=>container.querySelector(".previewText");
  expect(preview().textContent).toContain("7h 30m of sleep including a nap");
  expect(preview().textContent).toContain("Supplement tracking is still on your plan");
  expect(preview().textContent).not.toMatch(/Private|Personal|Product name|9h 30m/);
  await fireEvent.click(preview());
  expect(props.open).toHaveBeenCalledOnce();
  await rerender({...props,link:{failed:true},today:next});
  expect(preview().textContent).toContain("2h of sleep");
  expect(preview().textContent).toContain("was left open");
  expect(preview().textContent).not.toContain("Oura");
  await rerender({...props,day:next,link:null,entries:[],checkIn:null});
  expect(preview()).toBeNull();
  expect(screen.getByRole("button",{name:/Daily wellness report/})).toBeTruthy();
});

test("the headline explains the weekly impact without counting future plans, skips or past weeks",()=>{
  const profile={habitGoals:{Cardio:3}};
  const earlier=shift(day,-1);
  const week={
    [earlier]:[row(),row(),row({skipped:true}),row({status:"planned"})],
    [next]:[row()],
    [shift(day,-4)]:[row()]
  };
  function summary(status,when=day){
    const entries=[row({status})];
    return reportBrief(reportFor(day,entries,finished,null),entries,finished,null,when,profile,week);
  }
  expect(summary("planned")).toContain("1 cardio session from your weekly goal");
  expect(summary("done")).toContain("weekly goal of 3 cardio sessions");
  expect(summary("planned",next)).not.toContain("Today’s plan");
  profile.restByCategory={Cardio:[day]};
  expect(summary("planned")).not.toContain("covers the gap");
  expect(summary("done")).not.toContain("Brisk walk");
});

test("sleep comparisons use the configured goal and preserve the subjective check-in",()=>{
  const entries=[row({type:"Sleep",minutes:390})];
  const report=reportFor(day,entries,finished,null);
  const checkIn={morning:"Rested",context:"Personal"};
  const brief=reportBrief(report,entries,finished,checkIn,day,{habitGoals:{sleepHours:8}});
  expect(brief).toContain("1h 30m short of your goal, yet you woke up feeling rested");
  expect(brief).not.toContain("Personal");
  expect(reportBrief(report,entries,finished,checkIn,day,{})).not.toContain("goal");
});
