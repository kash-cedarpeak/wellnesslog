import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { catalog, starter, dateKey, dates, validDb } from "./data.js";
import { supplements, supplementPlan, supplementSummary, intakeMatches, matchesSupplement } from "./guide.js";
import { amazonLink, brandSuggestions } from "./brands.js";
import { exerciseSource, exercisePlayer, sources, videoNotes } from "./sources.js";
import { duplicate, journalOption, journalOptions, journalLog } from "./six.js";
import { chartBuckets } from "./progress.js";
import { diff, displayName, planImport, unpack, request } from "./api.js";
import { checkHealth, emptyHealth, mergeHealth, seriesFor } from "./health.js";
import { labTrend } from "./labTrend.js";

test("lab dates determine spacing and long gaps without inventing results or extrema", () => {
  const trend = labTrend([
    {date:"2024-02", value:"4"},
    {date:"2024", value:"6"},
    {date:"2021", value:"1"},
    {date:"2020", value:"8"},
  ]);
  assert.equal(trend.points.length, 4);
  assert.equal(trend.partial, true);
  assert.deepEqual(trend.segments.map(s=>s.gap), [false,true,false]);
  assert.ok(trend.points[2][0] - trend.points[1][0] > 2.9 * (trend.points[1][0] - trend.points[0][0]));
  assert.ok(trend.points[3][0] - trend.points[2][0] < 11);
  for (const values of [[2,3,40,41],[5,5,5,5],[11,3,9,4]]) {
    const rows = values.map((v,i)=>({date:String(2020-i),value:String(v)}));
    const {points,segments} = labTrend(rows);
    for (const [i,{d}] of segments.entries()) {
      const coords=d.replace(/[MC]/g,"").split(" ").map(Number);
      assert.deepEqual(coords.slice(0,2),points[i]);
      assert.deepEqual(coords.slice(-2),points[i+1]);
      const low = Math.min(coords[1],coords[7]), high = Math.max(coords[1],coords[7]);
      for(const y of [coords[3],coords[5]]) assert.ok(low <= y && y <= high);
    }
  }
  for(const value of ["<3","≥4"]) assert.equal(labTrend([{date:"2021",value},{date:"2010",value:"2"}]),null);
  assert.equal(labTrend([{date:"2020-01-01",value:"3"},{date:"2020",value:"2"}]),null);
});

test("health stays optional, survives backups, and prevents accidental journal replacement", () => {
  const db = { ...starter("2024-03-14"), rest: [] };
  assert.ok(validDb(db));
  const sample = { name:"Lab A", date:"2024-02", value:"7.00", unit:"mg/L" };
  db.health = { goals:"Walk outside", labs:[sample, {...sample,date:"2023"}, {...sample,unit:"nmol/L"}] };
  const rows = planImport(JSON.parse(JSON.stringify(db)), []);
  assert.deepEqual(unpack(rows).health, db.health);
  assert.throws(() => planImport(db, rows.filter(r=>r.kind==="profile")), /health profile/);
  const series = seriesFor(db.health.labs);
  assert.equal(series.length,2);
  assert.deepEqual(series[0].results.map(r=>r.date),["2024-02","2023"]);
  for (const bad of [{date:"2023-02-29"},{value:"1.2.3"},{unit:3},{name:""},{note:"a".repeat(501)}]) {
    assert.throws(()=>planImport({...db,health:{labs:[{...sample,...bad}]}},[]));
  }
});

test("health imports merge without mutating, duplicating or overwriting results", () => {
  const row = {name:"Test",unit:"",value:"<3",date:"2024-02-29"};
  const file = {format:"WellnessLog.health.v1",health:{labs:[row],goals:"Example"}};
  const initial = {...emptyHealth(),family:"Private"};
  const merged = mergeHealth(initial,file);
  assert.equal(merged.family, initial.family);
  assert.equal(initial.labs.length,0);
  assert.deepEqual(mergeHealth(merged,file),merged);
  assert.throws(()=>mergeHealth({...merged,goals:"Other"},file),/differs/);
  file.health.labs = [{...row,value:"9"}];
  assert.throws(()=>mergeHealth(merged,file),/conflicts/);
  assert.throws(()=>checkHealth({labs:[row,{...row,name:"TEST"}]}), /already/);
  assert.throws(()=>mergeHealth(initial,{}), /JSON/);
});
test("every exercise has a publisher page or written guide, never a bundled player", () => {
  const assets = readdirSync(new URL("../public/", import.meta.url), {recursive: true});
  const forbidden = /^(demos|thumbs)(\/|$)|\.(mp4|webm|mov|m3u8|m4v)$/i;
  assert.deepEqual(assets.filter(path => forbidden.test(path)), []);
  for (const { name, cue } of catalog) {
    const link = exerciseSource(name);
    assert.ok(link || cue?.trim(), name);
    if (!link) continue;
    assert.equal(link.href, sources[name]);
    const url = new URL(link.href);
    assert.equal(url.protocol, "https:");
    assert.doesNotMatch(url.pathname, /\.(mp4|webm|mov|m3u8|gif|png|webp|jpe?g)$|\/(embed|api-next|demos|thumbs)\//i);
  }
  assert.equal(exerciseSource("Custom", {video:"vimeo:12345"}).host, "vimeo.com");
  for (const video of ["/demos/0.mp4", "javascript:alert(1)", "http://example.org", "https://x@y.org", 23]) {
    assert.equal(exerciseSource("Custom", {video}), null);
  }
});

test("exercise players use fixed provider origins and strip input parameters", () => {
  const custom = video => exercisePlayer("Custom", {video})?.src;
  assert.equal(custom("https://youtu.be/0123456789a?extra=1"),
    "https://www.youtube-nocookie.com/embed/0123456789a?autoplay=1&playsinline=1");
  assert.equal(custom("https://vimeo.com/123"), "https://player.vimeo.com/video/123?autoplay=1&dnt=1");
  for (const url of ["https://www.youtube.com.invalid/watch?v=0123456789a", "https://vimeo.com/video/not-a-number", "https://example.com/file.mp4"]) {
    assert.equal(custom(url), undefined);
  }
  for (const [name, page] of Object.entries(sources)) {
    if (!page.startsWith("https://musclewiki.com/")) continue;
    const player = exercisePlayer(name);
    assert.equal(exerciseSource(name).href, page);
    assert.match(player.href, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
    assert.equal(new URL(player.src).hostname, "www.youtube-nocookie.com");
  }
  assert.equal(exercisePlayer("Clubbell High Pull"), null);
  assert.equal(exercisePlayer("Serve Practice").provider, "YouTube");
  assert.equal(exercisePlayer("Posture Pump® 1400-D").href, "https://www.youtube.com/watch?v=p84yctX_-7k");
  assert.equal(exerciseSource("Posture Pump® 1400-D").host, "posturepump.com");
});

test("thumbnails come directly from YouTube for validated IDs only", () => {
  for (const item of catalog) {
    const player = exercisePlayer(item.name, item);
    if (player?.provider !== "YouTube") continue;
    const id = new URL(player.href).searchParams.get("v");
    assert.match(id, /^[\w-]{11}$/);
    assert.equal(player.thumbnail, `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, item.name);
  }
  const thumbnail = video => exercisePlayer("Custom", {video})?.thumbnail;
  assert.equal(thumbnail("https://youtu.be/0123456789a?extra=1"),
    "https://i.ytimg.com/vi/0123456789a/mqdefault.jpg");
  for (const url of ["vimeo:123", "https://youtube.com.invalid/watch?v=0123456789a",
    "https://www.youtube.com/watch?v=0123456789a%2F..", "https://i.ytimg.com/vi/0123456789a/mqdefault.jpg"]) {
    assert.equal(thumbnail(url), undefined);
  }
});

test("Progress stacks completed training by Home category across dates and metrics", () => {
  const week = dates("2026-05-13");
  const days = [
    { day: "2026-05-10", byKind: { "Stretch Zone": { count: 1, minutes: 15 } } },
    { day: "2026-05-11", byKind: {
      Strength: { count: 2, minutes: 60 },
      Running: { count: 1, minutes: 20 },
      Yoga: { count: 1, minutes: 10 },
    } },
    { day: "2026-05-13", byKind: { Tennis: { count: 1, minutes: 45 } } },
  ];
  for (const range of [4, 8, 12]) {
    const bars = chartBuckets(days, week, range, "count");
    assert.equal(bars.length, range);
    assert.deepEqual(bars.slice(-3).map(b => b.value), [0, 1, 5]);
    assert.deepEqual(bars.at(-2).parts, [{ id: 1, value: 1 }]);
    assert.deepEqual(bars.at(-1).parts, [
      { id: 0, value: 2 }, { id: 4, value: 2 }, { id: 1, value: 1 },
    ]);
  }
  const daily = chartBuckets(days, week, 1, "minutes");
  assert.deepEqual(daily.map(b => b.value), [90, 0, 45, 0, 0, 0, 0]);
  assert.deepEqual(daily[0].parts.map(p => p.value), [60, 20, 10]);
  assert.equal(chartBuckets(days, week, 8, "minutes", 4).at(-1).value, 65);
  assert.equal(chartBuckets(days, week, 8, "minutes").at(-1).value, 135);
});

test("older WellnessLog backups round trip, populated journals are protected", () => {
  const db = starter(dateKey()),
    rows = planImport(db, []);
  assert.deepEqual(unpack(rows), { ...db, wellness: [] });
  assert.throws(() => planImport(db, rows));
  assert.ok(validDb(unpack(rows)));
});
test("journal categories preserve legacy entries, copies and JSON round trips", () => {
  const day = dateKey();
  const legacy = { id: "older", type: "Journal", status: "done", date: day, time: "09:15", text: "Earlier entry" };
  assert.equal(journalOption(legacy), "Thoughts");
  assert.equal(journalOption({option: "other"}), "Thoughts");
  assert.deepEqual(journalOptions, ["Thoughts", "Gratitude", "Quote"]);
  const wellness = [legacy, ...journalOptions.map((option, i) =>
    ({...legacy, id: "entry" + i, option, notes: "Saved", text: "Saved"}))];
  const db = {...starter(day), wellness};
  const restored = unpack(planImport(JSON.parse(JSON.stringify(db)), []));
  assert.deepEqual(restored.wellness, wellness);
  const copy = duplicate(wellness[2], day);
  assert.equal(journalOption(copy), "Gratitude");
  assert.equal(copy.text, "");
  assert.equal(copy.notes, "");
  assert.equal(copy.status, "planned");
  assert.equal("option" in legacy, false);
});

test("one change sends just the targeted set weight", () => {
  const a = starter(dateKey()).templates[0],
    b = structuredClone(a);
  b.exercises[0].sets[1].weight = 25;
  assert.deepEqual(diff(a, b), [
    { p: ["exercises", "0", "sets", "1", "weight"], v: 25 },
  ]);
});
test("a planned checklist and its reusable routine survive export and import", () => {
  const db = starter(dateKey());
  const routine = {
    id: "list",
    type: "Supplement",
    time: "09:00",
    title: "Morning",
    text: "D",
    items: [{ name: "D", amount: "1 tablet", done: false }],
    status: "planned",
  };
  db.routines = [routine];
  db.wellness = [
    {
      ...routine,
      id: "entry",
      date: dateKey(),
      items: [{ ...routine.items[0], done: true }],
      status: "done",
    },
  ];
  assert.deepEqual(unpack(planImport(db, [])), db);
});

import { defaultSchedule, supplementQuantity, withSchedule } from "./schedule.js";

test("supplement windows only total explicit pill counts", () => {
  const label = (...amounts) => supplementQuantity(amounts.map(amount => ({amount})))
  assert.equal(label(), "")
  assert.equal(label("1 capsule"), "1 pill")
  assert.equal(label("2 pills · 100 mg", "1 tablet", "2 softgels"), "5 pills")
  for (const unknown of ["", undefined, "1", "1 serving", "200 mg", "1–2 pills", "2 pills twice daily", "1 pill · 2 pills"]) {
    assert.equal(label("2 capsules", unknown), "2 items")
  }
})

test("scheduled windows respect dates, checkoffs, skips and backup restore", () => {
  const day = "2026-11-30";
  const plan = defaultSchedule(day);
  plan.groups[0].items = [{ name: "Sample", amount: "", done: false }];
  plan.groups[0].text = "Sample";
  const week = rows => withSchedule(rows, plan, day, "2026-12-06");
  assert.equal(week([]).length, 0);
  plan.repeat = "Once";
  assert.equal(week([]).length, 1);
  plan.repeat = "Daily";
  plan.end = "2026-12-02";
  const [first, second, third] = week([]);
  first.body.items[0].done = true;
  first.body.status = "done";
  second.body.skipped = true;
  assert.deepEqual(week([first, second]), [first, third]);
  assert.equal(third.body.items[0].done, false);
  const db = {...starter(day),daily:plan,wellness:[first.body, second.body]};
  const restored = unpack(planImport(db, []));
  assert.deepEqual(restored.daily, plan);
  assert.deepEqual(restored.wellness, db.wellness);
  plan.repeat = "Paused";
  assert.deepEqual(week([first, second]), [first]);
});

test("Google display name only replaces the starter label, without editing saved data", () => {
  const profile = { name: "Athlete" };
  assert.equal(displayName(profile, "Sam River"), "Sam River");
  assert.equal(displayName(profile, ""), "Athlete");
  assert.equal(displayName({ name: "Jo" }, "Sam River"), "Jo");
  assert.equal(displayName({ ...profile, customName: true }, "Sam River"), "Athlete");
  assert.deepEqual(profile, { name: "Athlete" });
});

import { scheduled, csv, clean, completeSession } from "./data.js"
import {clockAt, duration, sessionsFor, nextSession, validPlan as validSchedule} from "./recovery.js"

test("Recovery sequences keep local times through templates, copies and backup", () => {
  const day = dateKey()
  const legacy = {title:"Recovery",kind:"Recovery",option:"Normatec Legs",minutes:20,exercises:[]}
  const rows = sessionsFor(legacy)
  assert.equal(rows.length,1)
  while(rows.length<4) rows.push(nextSession(rows))
  assert.deepEqual(rows.map(r=>r.minutes),[20,20,20,10])
  const plan = clean({...legacy,recovery:rows,minutes:duration(rows),time:"23:20"})
  assert.equal(plan.minutes,70)
  assert.equal(clockAt(plan.time,plan.minutes),"00:30 +1d")
  const activity = completeSession(scheduled(plan,day))
  const copy = duplicate(activity,day)
  assert.equal(copy.status,"planned")
  assert.equal(copy.time,plan.time)
  copy.recovery[1].minutes=5
  assert.equal(activity.recovery[1].minutes,20)
  assert.ok(!validSchedule(copy))
  assert.ok(validSchedule(legacy))
  assert.ok(!validSchedule({...plan,time:"24:00"}))
  assert.ok(!validSchedule({...plan,kind:"Running"}))
  const db={...starter(day),sessions:[activity],templates:[plan]}
  const restored=unpack(planImport(JSON.parse(JSON.stringify(db)),[]))
  assert.deepEqual(restored.sessions[0].recovery,rows)
  assert.equal(restored.templates[0].time,"23:20")
  assert.match(csv(db),/23:20.*Normatec Legs.*Normatec Hips.*Venom Back.*Cervical Neck Stretch/)
})

import { templateLanes } from "./six.js"
import { scheduleWithWindows } from "./schedule.js"

test("Journal log rows show the entry type, keep custom titles and preserve full text", () => {
  const text = "Morning walk.\nA second line."
  for (const option of journalOptions) {
    for (const status of ["done", "planned"]) {
      const entry = {title:"Journal", option, text, notes:"Other", status}
      assert.deepEqual(journalLog(entry),{title:option, label:"Journal", text})
    }
  }
  assert.deepEqual(journalLog({notes:text}),{title:"Thoughts",label:"Journal",text})
  assert.deepEqual(journalLog({title:"Evening",option:"Gratitude",text}),
    {title:"Evening",label:"Journal · Gratitude",text})
})

test("Templates group by Home activity and put all five daily slots before custom lists", () => {
  const day = "2026-12-25"
  const template = kind => ({id:kind,body:{kind,title:kind}})
  const rows = ["Strength","Running","Recovery","Pilates"].map(template)
  const routines = ["Journal","Supplement","Meditation"].map(type=>({type,title:type}))
  const snapshot = JSON.stringify({rows,routines})
  const plan = scheduleWithWindows(undefined,day)
  const lanes = templateLanes(rows,routines,plan.groups)
  assert.deepEqual(lanes.map(lane=>lane.length),[1,1,1,6,1,1,1,0])
  assert.deepEqual(lanes[3].map(c=>c.body.title),["Upon Waking","Breakfast","Lunch","Dinner","Evening","Supplement"])
  assert.deepEqual(lanes[3].slice(0,5).map(c=>c.slot),[0,1,2,3,4])
  assert.equal(lanes[3][1].body,plan.groups[1])
  assert.equal(lanes[3][5].body,routines[1])
  assert.equal(lanes[1][0].row,rows[3])
  assert.equal(lanes[6][0].row,rows[2])
  assert.equal(JSON.stringify({rows,routines}),snapshot)
  assert.equal(plan.repeat,"Paused")
  assert.equal(withSchedule([],plan,day,day).length,0)
})

test("Partial schedules keep existing window identities, times and saved checkoffs", () => {
  const day = "2026-12-25"
  const original = defaultSchedule(day)
  original.repeat="Daily"
  original.groups=original.groups.slice(0,2)
  original.groups[1].time="08:45"
  original.groups[1].items=[{name:"Example",amount:"",done:false}]
  const plan=scheduleWithWindows(original,day)
  assert.equal(original.groups.length,2)
  assert.equal(plan.groups.length,5)
  assert.deepEqual(plan.groups[1],original.groups[1])
  const rows=withSchedule([],plan,day,day)
  assert.equal(rows.length,1)
  assert.equal(rows[0].id,"daily-"+day+"-1")
  rows[0].body.items[0].done=true
  assert.equal(withSchedule(rows,plan,day,day)[0].body.items[0].done,true)
  assert.equal(plan.groups[1].items[0].done,false)
})

test("supplement suggestions cover the guide with distinct, direct Amazon US products", () => {
  const listingIds = new Set();
  const informational = new Set(["Repamycin", "SIRT6"]);
  const shoppable = supplements.filter(s => !informational.has(s.name)).map(s => s.name);
  assert.deepEqual(Object.keys(brandSuggestions).sort(), shoppable.sort());
  for (const name of shoppable) {
    const options = brandSuggestions[name];
    if (name === "AKG") assert.equal(options.length, 1);
    else if (["Lysine","CoQ10 ubiquinol"].includes(name)) assert.equal(options.length, 4);
    else assert.ok(options.length >= 2 && options.length <= 3, name);
    // A brand can supply different forms, such as CocoaVia capsules and powder.
    assert.equal(new Set(options.map(o => o.brand + " · " + o.product)).size, options.length, name);
    for (const {brand, product, strength, asin, manual, label, source} of options) {
      assert.ok(brand.trim() && product.trim(), name);
      if (manual) {
        assert.equal(label, undefined);
        assert.equal(strength, undefined);
      } else {
        assert.match(source, /^https:\/\//);
        assert.ok(validNutrition({labels:[{name,product,daily:1,...label}]}),asin);
        assert.match(strength, /\d (?:g|mg|mcg|IU|FU)\b/, asin);
        assert.match(strength, / per (?:\d+ )?(?:capsules?|tablets?|softgels?|gummies|caplets?|serving|packet|scoops?)$/, asin);
      }
      assert.ok(!listingIds.has(asin), asin);
      listingIds.add(asin);
      assert.match(asin, /^B[A-Z0-9]{9}$/);
      assert.equal(amazonLink(asin), "https://www.amazon.com/dp/" + asin);
    }
  }
  assert.equal(listingIds.size,100);
  for (const bad of [null, "", "B123456789?tag=ad", "../redirect", "https://example.org/"]) {
    assert.equal(amazonLink(bad), null);
  }
});

test("Home counts distinct supplements separately from scheduled and taken intakes", () => {
  const items = [
    { name: "Vitamin C 250 mg · Example", amount: "2 capsules", done: true },
    { name: "Vitamin C 1 g · Other", done: false },
    { name: "Lutein + Zeaxanthin", done: false },
    { name: "Lucetin + Zeaxanthin", done: true },
    { name: "Custom blend", done: false },
    { name: " custom   BLEND ", done: true },
    { name: "Different blend", done: false },
  ];
  assert.deepEqual(supplementSummary(items), { unique: 4, scheduled: 7, taken: 3 });
  items[1].done = true;
  assert.deepEqual(supplementSummary(items), { unique: 4, scheduled: 7, taken: 4 });
  assert.deepEqual(supplementSummary([]), { unique: 0, scheduled: 0, taken: 0 });
});

test("Home uses the selected day's remaining windows and separate entries", () => {
  const day = "2026-01-01";
  const plan = { ...defaultSchedule(day), repeat: "Daily" };
  plan.groups[0].items = [{ name: "Vitamin C" }];
  plan.groups[1].items = [{ name: "Vitamin C" }, { name: "Lysine" }];
  const [first, second] = withSchedule([], plan, day, day);
  first.body.skipped = true;
  second.body.items[0].done = true;
  const extra = { id: "extra", body: { type: "Supplement", title: "Extra", date: day, items: [{ name: "Lysine" }] } };
  const rows = withSchedule([first, second, extra], plan, day, day);
  assert.deepEqual(supplementSummary(rows.flatMap(r => r.body.items)), { unique: 2, scheduled: 3, taken: 1 });
});

test("library and intake logs match saved ingredient labels without changing the plan", () => {
  const names = [
    ["Vitamin C", "Vitamin C 250 mg · Sample"],
    ["Berberine & cinnamon", "Berberine (400 mg) & Cinnamon (50 mg) · Example"],
    ["Magnesium glycinate", "Magnesium (Glycinate) · Example"],
    ["Garlic extract", "Aged Garlic Extract 1,200mg"],
    ["Astaxanthin", "Astaxanthin, 4 mg *"],
    ["Vitamin D-3", "Vitamin D-3 1,000 IU"],
    ["Nattokinase", "Nattokinase 1000 FU"],
    ["Lysine", "L-Lysine 500 mg · Superior Labs"],
    ["AKG", "Alpha-Ketoglutaric Acid 1,000 mg · Nutricost"],
    ["CA-AKG", "Calcium alpha-ketoglutarate 1000mg"],
    ["Glucosamine sulphate 2KCl", "Glucosamine Sulphate\u00a02KCl 500mg"],
  ];
  const morning = { items: names.map(([, name]) => ({ name })) };
  const evening = { items: [{ name: "Vitamin C" }, { name: "Vitamin C 1 g · Other" }] };
  const daily = { repeat: "Daily", groups: [morning, evening] };
  const original = structuredClone(daily);
  const library = supplementPlan(daily);
  assert.equal(library.filter(s => s.uses.length).length, names.length);
  for (const [label, name] of names) {
    const entry = library.find(s => s.name === label);
    assert.deepEqual(entry.uses, label === "Vitamin C" ? daily.groups : [morning]);
    assert.ok(intakeMatches({ items: [{ name }] }, label));
  }
  assert.deepEqual(daily, original);
  assert.ok(supplementPlan({ ...daily, repeat: "Paused" }).every(s => !s.uses.length));
  assert.ok(supplementPlan().every(s => !s.uses.length));
});

test("similar names, extra ingredients and brands alone do not put an item in plan", () => {
  const items = ["Vitamin C complex", "Vitamin C 250 mg + Zinc", "My blend · Vitamin C",
    "Niacinamide", "Vitamin K1", "Magnesium citrate", "Berberine", "C3", ""].map(name => ({ name }));
  assert.ok(supplementPlan({ repeat: "Once", groups: [{ items }] }).every(s => !s.uses.length));
});

for (const [legacy, current] of [
  ["Lucetin + Zeaxanthin","Lutein + Zeaxanthin"],
  ["EPA","Omega 3 Fish Oil with EPA and DHA"],
]) test(`${current} still matches previously saved schedules and intake logs`, () => {
  const entry = supplements.find(s => s.name === legacy);
  assert.equal(entry.displayName, current);
  for (const name of [legacy, current]) {
    assert.ok(matchesSupplement(entry, name));
    const row = {items: [{name}]};
    assert.ok(intakeMatches(row, legacy));
    assert.ok(intakeMatches(row, current));
    assert.ok(!intakeMatches(row, "Vitamin C"));
    assert.equal(row.items[0].name, name);
  }
});

import { category, freshRecovery, labels, mobility, scheduleActivities } from "./six.js"
import { recoveryOptions, recoveryLabel } from "./recovery.js"

test("Recovery history moves out of Mobility without changing a single record or total", () => {
  const week = dates("2025-01-08")
  const single = {kind:"Recovery", title:"Recovery", option:"Normatec Legs", minutes:20}
  const grouped = {...single, recovery:[{option:single.option, minutes:20}, {option:"Venom Back", minutes:10}], minutes:30}
  const before = structuredClone([single, grouped])
  for (const body of [single, grouped]) assert.equal(labels[category(body)], "Recovery")
  assert.deepEqual(mobility, ["Pilates", "Yoga", "Stretch Session", "Tai Chi", "Step Mobility"])
  for (const kind of [...mobility, "Stretch Zone", "Mobility"]) assert.equal(labels[category({kind})], "Mobility")
  assert.equal(recoveryLabel(grouped), "2 sessions")
  assert.deepEqual([single, grouped], before)
  const days = [{day:week[0], byKind:{Recovery:{count:2, minutes:50}, Yoga:{count:1, minutes:60}}}]
  for (const [metric, recovery, total] of [["count", 2, 3], ["minutes", 50, 110]]) {
    assert.equal(chartBuckets(days, week, 1, metric, category(grouped))[0].value, recovery)
    assert.equal(chartBuckets(days, week, 1, metric)[0].value, total)
  }
})

test("new Recovery activities and reusable sequences round-trip through backup and CSV", () => {
  const day = dateKey()
  const recovery = recoveryOptions.map(option => ({option, minutes: 12}))
  const template = {...freshRecovery("Normatec Legs"), title:"My routine", recovery, minutes:84, notes:"First only"}
  const entries = scheduleActivities(scheduled(template, day))
  assert.equal(new Set(entries.map(b => b.id)).size, 7)
  assert.equal(entries[0].notes, "First only")
  assert.equal(entries[1].notes, "")
  assert.ok(entries.every(b => !b.time && !b.recovery && b.minutes === 12))
  assert.deepEqual(entries.slice(-3).map(b => b.title), ["Sauna","Steam Room","Thai Massage"])
  const db = {...starter(day), sessions:entries, templates:[template]}
  const restored = unpack(planImport(JSON.parse(JSON.stringify(db)), []))
  assert.deepEqual(restored.sessions, entries)
  assert.deepEqual(restored.templates, [template])
  assert.match(csv(db), /Thai Massage \(12 min\)/)
})

import { sleepDuration, sleepGroups, validSleep } from "./sleep.js"

test("sleep is a separate observation, including in backups, never a workout", () => {
  const day = dateKey()
  const sleep = { id:"night", type:"Sleep", title:"Sleep", status:"done", date:day, minutes:450,
    states:["Deep","Restless","Interrupted"], text:"Deep · Restless · Interrupted" }
  assert.equal(labels[category(sleep)], "Sleep")
  assert.equal(sleepDuration(sleep.minutes), "7h 30m")
  assert.equal(sleepDuration(20), "20m")
  assert.equal(sleepDuration(480), "8h")
  const db = {...starter(day), wellness:[sleep]}
  const copy = unpack(planImport(JSON.parse(JSON.stringify(db)), []))
  assert.deepEqual(copy.wellness, [sleep])
  assert.deepEqual(copy.sessions, db.sessions)
  for (const state of sleepGroups.flatMap(g => g.choices))
    assert.ok(validSleep({...sleep, states:[state]}))
  for (const invalid of [{minutes:0},{minutes:1441},{minutes:30.1},{status:"planned"},
    {states:[]},{states:["Light","Deep"]},{states:["REM"]},{states:["Restful","Restful"]}]) {
    assert.throws(() => planImport({...db, wellness:[{...sleep,...invalid}]}, []))
  }
})

import { homeOrder, toggleCategoryRest, clearWorkoutRest } from "./categories.js";
import { addSession, copyWeek } from "./data.js";
import { fresh } from "./six.js";

test("Home order is independent of the stored category IDs", () => {
  assert.deepEqual(homeOrder.map(c => labels[c]), [
    "Sleep", "Supplements", "Strength", "Cardio", "Mobility", "Recovery", "Journal", "Meditation",
  ]);
});

test("rest days stay independent across categories, workout copies and repeats", () => {
  const day = "2026-06-01", next = "2026-06-08";
  const original = { rest: [next], sessions: [] };
  const strength = toggleCategoryRest(original, "Strength", day);
  const both = toggleCategoryRest(strength, "Cardio", day);
  assert.deepEqual(toggleCategoryRest(both, "Cardio", day).restByCategory.Cardio, []);
  assert.deepEqual(strength.restByCategory, { Strength: [day] });
  assert.equal(clearWorkoutRest(both, [{ kind: "Yoga", date: day }]), both);
  const scheduledRun = addSession(both, scheduled(fresh("Running"), day), 1, day);
  assert.deepEqual(scheduledRun.restByCategory, { Strength: [day], Cardio: [] });
  assert.deepEqual(scheduledRun.rest, []);
  assert.deepEqual(original, { rest: [next], sessions: [] });
  const [copied] = copyWeek({ ...scheduledRun, sessions: scheduledRun.sessions.slice(0, 1) }, day, day);
  assert.deepEqual(copied.restByCategory.Strength, [day, next]);
  assert.deepEqual(clearWorkoutRest(copied, [{kind:"Strength", date:next}]).restByCategory.Strength, [day]);
});

test("category rest survives JSON restore and CSV export without becoming an activity", () => {
  const day = "2026-06-01";
  const initial = { ...starter(day), rest: [], sessions: [] };
  const db = toggleCategoryRest(initial, "Cardio", day);
  const restored = unpack(planImport(db, []));
  assert.deepEqual(restored.restByCategory, { Cardio: [day] });
  assert.equal(restored.sessions.length, 0);
  assert.match(csv(restored), /2026-06-01.*Cardio rest day/);
  assert.ok(validDb(initial));
  for (const restByCategory of [null, [], {Sleep:[day]}, {Strength:[day, day]}, {Cardio:["2026-02-30"]}]) {
    assert.equal(validDb({ ...db, restByCategory }), false);
  }
  assert.equal(validDb({ ...db, sessions: [scheduled(fresh("Walking"), day)] }), false);
  assert.ok(validDb({ ...db, sessions: [scheduled(fresh("Strength"), day)] }));
});

test("home Yoga and Tai Chi keep their location, mobility totals and legacy Yoga history", () => {
  const day = "2026-06-01";
  const home = scheduled(fresh("Yoga"), day);
  const taiChi = scheduled(fresh("Tai Chi"), day);
  const legacy = { ...scheduled(fresh("Yoga"), day), option: "" };
  const inClass = duplicate({ ...home, option: "Class" }, day);
  const db = { ...starter(day), rest: [], sessions: [home, taiChi, legacy, inClass] };
  const restored = unpack(planImport(db, []));
  assert.deepEqual(restored.sessions.map(s => s.option), ["Home", "Home", "", "Class"]);
  assert.equal(restored.sessions[1].kind, "Tai Chi");
  const week = dates(day);
  const byKind = { Yoga: { count: 1, minutes: 60 }, "Tai Chi": { count: 1, minutes: 30 }, "Step Mobility": { count: 1, minutes: 10 } };
  const totals = chartBuckets([{day: week[0], byKind}], week, 1, "minutes");
  assert.deepEqual(totals[0].parts, [{ id: category(home), value: 100 }]);
  assert.match(csv(restored), /Tai Chi/);
});

import { guideMinutes, homeGuides, homeMobilityExercises, homeRoutines } from "./homeMobility.js";
import { fitsSession, kindOf, variants } from "./six.js";
import { makeEx, mobilityTemplates } from "./data.js";

test("home references are complete, searchable and assigned to their own activity", () => {
  assert.deepEqual(Object.keys(homeGuides).sort(), ["Step Mobility", "Stretch Session", "Tai Chi", "Yoga"]);
  for (const [kind, guide] of Object.entries(homeGuides)) {
    assert.equal(guideMinutes(guide), 10);
    assert.equal(mobilityTemplates[kind].length, homeRoutines[kind].length);
    for (const [i, {body}] of mobilityTemplates[kind].entries()) {
      const routine = homeRoutines[kind][i];
      assert.equal(body.kind, kind);
      assert.ok(body.title.includes(routine.label));
      assert.equal(body.minutes, guideMinutes(routine));
      assert.deepEqual(body.exercises, routine.moves.map(([name, minutes]) => makeEx(name, 1, minutes, "min")));
    }
    assert.equal(new URL(guide.link).protocol, "https:");
  }
  for (const exercise of homeMobilityExercises) {
    const {name, homeKind} = exercise;
    assert.equal(catalog.filter(e => e.name === name).length, 1, name);
    assert.ok(exercise.home && exercise.cue && exercise.keywords.includes("Mobility"));
    assert.equal(kindOf(exercise), homeKind);
    assert.equal(labels[category({kind:homeKind})], "Mobility");
    assert.ok(fitsSession(exercise, homeKind));
    assert.ok(!fitsSession(exercise, "Strength"));
    const item = makeEx(name);
    assert.equal(item.mode, "min");
    assert.deepEqual(item.sets, [{qty:exercise.minutes, weight:"", done:false}]);
  }
});

test("every home movement has its own demonstration and keeps its written cue", () => {
  const urls = new Set();
  const names = new Set(homeMobilityExercises.map(e => e.name));
  for (const { name, cue } of homeMobilityExercises) {
    assert.ok(cue?.trim(), name);
    const player = exercisePlayer(name);
    assert.equal(player?.provider, "YouTube", name);
    assert.equal(exerciseSource(name).href, player.href);
    const id = new URL(player.href).searchParams.get("v");
    assert.match(id, /^[\w-]{11}$/);
    assert.equal(player.src, `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`);
    urls.add(player.href);
  }
  assert.equal(urls.size, homeMobilityExercises.length);
  for (const [name, note] of videoNotes) assert.ok(names.has(name) && note.trim(), name);
});

test("home floor routines stay separate and reopen with the saved movements", () => {
  const day = "2026-06-02";
  assert.equal(homeMobilityExercises.length, 40);
  for (const kind of ["Yoga", "Stretch Session"]) {
    const plan = { ...fresh(kind), option:"Home" };
    const choices = homeRoutines[kind];
    assert.equal(choices.length, 3);
    assert.equal(homeMobilityExercises.filter(e => e.homeKind === kind).length, 15);
    for (const routine of choices.slice(1)) {
      assert.equal(guideMinutes(routine), 10);
      assert.equal(routine.moves.length, 5);
      assert.equal(new URL(routine.link).protocol, "https:");
      const exercises = routine.moves.map(([name]) => makeEx(name));
      for (const {name} of exercises) {
        const entry = catalog.find(e => e.name === name);
        assert.equal(entry.group, homeGuides[kind].title);
        assert.ok(entry.keywords.includes("floor"));
      }
      const session = scheduled({ ...plan, minutes:10, exercises }, day);
      const restored = unpack(planImport({ ...starter(day), rest:[], sessions:[session] }, []));
      assert.deepEqual(restored.sessions, [session]);
    }
  }
});

test("Step Mobility and Tai Chi are home only and timed checklists survive backup", () => {
  const day = "2026-06-01";
  for (const kind of ["Step Mobility", "Tai Chi"]) {
    assert.deepEqual(variants[kind], ["Home"]);
    const plan = fresh(kind);
    assert.equal(plan.option, "Home");
    if (kind === "Step Mobility") assert.equal(plan.minutes, 10);
    const guide = homeGuides[kind];
    const exercises = guide.moves.map(([name]) => makeEx(name));
    const session = scheduled({ ...plan, exercises, minutes:guideMinutes(guide) }, day);
    session.exercises[1].sets[0].done = true;
    const restored = unpack(planImport({ ...starter(day), rest:[], sessions:[session] }, []));
    assert.deepEqual(restored.sessions, [session]);
    assert.equal(duplicate(session, day).option, "Home");
    assert.equal(duplicate(session, day).exercises[1].sets[0].done, false);
    assert.ok(csv(restored).includes(kind));
  }
});

import { answer, validCheckIn } from "./checkIn.js";
import { insights, restPattern } from "./insights.js";
import { shift } from "./data.js";

test("check-ins are dated, reversible, strictly typed and back up separately from activities", () => {
  const date="2026-06-08";
  const morning=answer(date,null,"morning","Rested");
  const evening=answer(date,{...morning,version:1},"evening","Stressful");
  assert.equal(evening.version,1);
  const reason=answer(date,evening,"context","Work");
  const revised=answer(date,reason,"evening","Good");
  assert.equal(revised.body.context,undefined);
  assert.equal(revised.body.morning,"Rested");
  assert.equal(answer(date,morning,"morning",null).delete,true);
  const db={...starter(date),wellness:[],habitGoals:{Strength:3,sleepHours:7.5},checkIns:[reason.body]};
  const rows=planImport(db,[]);
  assert.deepEqual(unpack(rows),db);
  assert.equal(rows.find(r=>r.kind==="profile").body.checkIns,undefined);
  for(const patch of [{morning:"other"},{context:"details"},{date:"2026-02-30"},{evening:"Good"},{text:"notes"},{id:"another"}]){
    const b={...reason.body,...patch};
    assert.equal(validCheckIn(b),false);
    assert.throws(()=>planImport({...db,checkIns:[b]},[]));
  }
  assert.throws(()=>planImport({...db,checkIns:[reason.body,reason.body]},[]));
  assert.throws(()=>planImport({...db,habitGoals:{sleepHours:7.8}},[]));
  assert.throws(()=>planImport(db,[reason]));
});

const asOf="2026-06-10";
const onDay=n=>shift(asOf,n);
const logged=(n,fields)=>({id:String(n),body:{date:onDay(n),status:"done",...fields}});
const night=(n,minutes=420)=>({day:onDay(n),periods:[{period:"long_sleep",values:{
  total_sleep_duration:minutes*60,deep_sleep_duration:minutes*10,rem_sleep_duration:minutes*12,efficiency:90}}]});
const stress=(n,min=60)=>({collection:"daily_stress",day:onDay(n),samples:[{values:{stress_high:min*60}}]});
function assess(options={}){
  return insights({day:asOf,today:asOf,rows:[],profile:{},report:{},...options});
}
test("compare main nights against the same source in the previous 28 calendar days only",()=>{
  const days=Array.from({length:7},(_,i)=>night(-i-1));
  const rows=Array.from({length:8},(_,i)=>logged(-i,{type:"Sleep",minutes:420}));
  const link={connected:true,days:[...days,night(0,350)]};
  link.days.at(-1).periods.push({period:"late_nap",values:{total_sleep_duration:6000}});
  assert.equal(assess({link,rows}).sleep.label,"Poor");
  link.days[7]=night(0,390);
  assert.equal(assess({link}).sleep.label,"Fair");
  link.days[7]=night(0);
  assert.equal(assess({link}).sleep.label,"Excellent");
  link.days[7].periods[0].values.efficiency=80;
  link.days[7].periods[0].values.deep_sleep_duration=100;
  assert.equal(assess({link}).sleep.label,"Fair");
  assert.equal(assess({link:{...link,problem:"sync"}}).sleep.label,"Insufficient data");
  link.days[0]=night(-29);
  link.days.push(night(1));
  assert.equal(assess({link,rows}).sleep.label,"Insufficient data");
  assert.equal(assess({link:{...link,erasing:true},rows}).sleep.label,"Good");
  assert.equal(assess({link:{retained:true,days:[...days,{day:asOf,periods:[{period:"late_nap",values:{total_sleep_duration:900}}]}]}}).sleep.label,"Insufficient data");
});
test("stress respects coverage, missing values, zero and an incomplete day",()=>{
  const link={connected:true,metrics:Array.from({length:7},(_,i)=>stress(-i-1))};
  assert.equal(assess({link}).stress.label,"Insufficient data");
  link.metrics.push(stress(0,0));
  assert.equal(assess({link}).stress.label,"In progress");
  assert.equal(assess({link,today:onDay(1)}).stress.label,"Below usual");
  link.metrics[7]=stress(0,105);
  assert.equal(assess({link}).stress.label,"Above usual");
  link.coverage={stress:"incomplete"};
  assert.equal(assess({link}).stress.label,"Insufficient data");
});
test("sustained resting pulse only, with no attribution of emotional stress",()=>{
  const resting=Array.from({length:11},(_,i)=>({at:i*300000,bpm:i<8?65:84}));
  assert.equal(restPattern({resting}).bpm,84);
  assert.equal(restPattern({resting:resting.slice(1)}),null);
  assert.equal(restPattern({resting:[...resting.slice(0,10),{at:5100000,bpm:84}]}),null);
  assert.equal(restPattern({resting,events:[{start:0,end:300000,kind:"Recovery"}]}),null);
  assert.equal(restPattern({resting,events:[{kind:"Tennis"}]}),null);
  const result=assess({link:{connected:true},report:{resting}});
  assert.ok(result.pulse);
  assert.equal(result.stress.label,"Insufficient data");
});
test("streaks exclude future activities, pause rest, distinguish doses and ignore unscheduled days",()=>{
  const rows=[logged(-16,{kind:"Strength"}), logged(-15,{kind:"Strength"}),logged(-1,{kind:"Strength"}),
    logged(1,{kind:"Strength"}),logged(-3,{kind:"Tennis"}),logged(-1,{kind:"Yoga"}),
    logged(-2,{type:"Journal"}),logged(-1,{type:"Journal"}),logged(-1,{type:"Journal"}),
    logged(-3,{kind:"Recovery"}),logged(-1,{kind:"Recovery"}),logged(-6,{type:"Meditation"}),
    logged(-1,{type:"Sleep",minutes:465}),logged(0,{type:"Sleep",minutes:410}),
    logged(-2,{type:"Supplement",items:[{done:true},{done:false}]}),
    logged(-1,{type:"Supplement",items:[{done:true},{done:true}]})];
  const profile={habitGoals:{Strength:2,sleepHours:7.5},restByCategory:{Strength:[onDay(-8)]}};
  const counts=()=>Object.fromEntries(assess({rows,profile}).streaks.map(s=>[s.name,s.count]));
  assert.deepEqual(counts(),{Strength:1,Cardio:1,Mobility:1,Meditation:1,Journal:2,Recovery:2,Supplements:1,Sleep:1});
  rows.push(logged(0,{kind:"Strength"}));
  assert.equal(counts().Strength,2);
  profile.restByCategory={};
  assert.equal(counts().Strength,1);
  profile.daily={start:onDay(-1),repeat:"Daily",groups:[{type:"Supplement",title:"Evening",items:[{name:"Sample"}],status:"planned"}]};
  assert.equal(counts().Supplements,0);
});

import { studyGuide, evidenceTypes } from "./evidence.js";
import { intakeHistory, changeIntake, regimenChanges, matchesHistory, demoPlans } from "./regimen.js";

test("all supplement studies have an explicit interpretation and safe tracking limits", () => {
  for(const entry of supplements) {
    const study=studyGuide(entry.name);
    assert.ok(study.outcome && evidenceTypes[study.evidence] && entry.refs.length, entry.name);
    if(study.signal) assert.ok(study.measure && study.context && study.guidance);
    else assert.equal(study.reviewDays,null);
  }
  assert.equal(studyGuide("Magnesium glycinate").reviewDays,28);
  assert.equal(studyGuide("SIRT6").evidence,"verify");
  assert.equal(studyGuide("Vitamin D-3").signal,null);
});

test("dated records retain repeated doses, explicit skips, unknowns and legacy one-offs", () => {
  const date = "2026-01-01";
  const list = {date,type:"Supplement",items:[{name:"Vitamin C",done:true},{name:"Vitamin C",done:false}]};
  const skipped = changeIntake(list,1,"Skipped");
  assert.equal(skipped.status,"planned");
  assert.equal(changeIntake(skipped,1,"Taken").status,"done");
  assert.deepEqual(changeIntake(skipped,1,"Unlogged").items,list.items);
  const copy = duplicate(skipped,"2026-01-02");
  assert.ok(copy.items.every(i=>!i.done&&!i.skipped));
  const rows=[skipped,{date,type:"Supplement",text:"Old powder",status:"done",dose:"1 scoop"},
    {date,type:"Supplement",text:"Unconfirmed"},{date,type:"Supplement",skipped:true,text:"Skipped"},
    {date,type:"Journal",text:"private"},copy].map(body=>({kind:"wellness",body,version:1}));
  rows.push({...rows[0],version:0});
  const saved = intakeHistory(rows,date);
  assert.deepEqual(saved.map(i=>i.state),["Taken","Skipped","Taken","Unlogged"]);
  assert.equal(saved[2].amount,"1 scoop");
  assert.ok(matchesHistory("Magnesium (glycinate) 100 mg · Example","magnesium glycinate"));
  assert.match(csv({...starter(date),wellness:[skipped]}),/"Supplement","Skipped"/);
});

test("timeline pairs unchanged repeats first, identifies amount, timing and pause edits and round-trips JSON", () => {
  const start="2026-01-01";
  const first={...defaultSchedule(start),repeat:"Daily"};
  first.groups[0].items=[{name:"Lysine",amount:"a"},{name:"Lysine",amount:"b"}];
  const h=demoPlans([],first,null);
  const edited=structuredClone(first);
  edited.groups[0].items.reverse();
  assert.equal(demoPlans(h,edited,null).length,1);
  edited.groups[0].items[1].amount="c";
  const h2=demoPlans(h,edited,start);
  const moved=structuredClone(edited);
  moved.groups[3].items.push(moved.groups[0].items.pop());
  const h3=demoPlans(h2,moved,start);
  const history=demoPlans(h3,{...moved,repeat:"Paused"},start);
  const changes=regimenChanges(history);
  assert.match(changes[0].lines[0].text,/Daily.*Paused/);
  assert.match(changes[1].lines[0].text,/Upon Waking.*Dinner/);
  assert.equal(changes[2].lines.length,1);
  assert.match(changes[2].lines[0].text,/Lysine · a.*Lysine · c/);
  assert.equal(changes[3].baseline,true);
  const rows=planImport({...starter(start),daily:moved},[]);
  const db=unpack([...rows,{kind:"regimen",body:{plans:history}}]);
  assert.deepEqual(planImport(db,[])[0].body.regimenHistory,history);
  assert.throws(()=>planImport(db,[{kind:"regimen"}]),/empty journal/);
});

test("library choices are independent of scheduled times and survive backup import", () => {
  const day = "2026-03-10", daily = defaultSchedule(day);
  daily.repeat = "Daily";
  daily.groups[0].items = [{name:"Vitamin C", amount:"1 tablet", done:false}];
  const original = structuredClone(daily);
  for (const plan of [daily, {...daily,repeat:"Paused"}, undefined]) {
    assert.equal(supplementPlan(plan).some(s=>s.inPlan), false);
    const choices = supplementPlan(plan, ["Vitamin E"]);
    assert.deepEqual(choices.filter(s=>s.inPlan).map(s=>s.name), ["Vitamin E"]);
    assert.equal(choices.find(s=>s.name==="Vitamin E").uses.length, 0);
    assert.equal(choices.find(s=>s.name==="Vitamin C").uses.length, plan===daily ? 1 : 0);
  }
  assert.deepEqual(daily, original);
  const db = {...starter(day), daily, plannedSupplements:["Vitamin E"]};
  const [profile] = planImport(db, []);
  assert.deepEqual(profile.body.plannedSupplements, ["Vitamin E"]);
  assert.deepEqual(profile.body.daily, original);
  assert.throws(()=>planImport(db, [profile]), /supplement selections/);
  for (const bad of ["Vitamin E", ["Vitamin E","Vitamin E"], [""], [42], [" a "]])
    assert.throws(()=>planImport({...db,plannedSupplements:bad},[]));
});

test("Upon Waking matches older Morning checkoffs and does not invent a regimen change", () => {
  const day="2026-03-10", daily=defaultSchedule(day);
  daily.repeat="Daily";
  daily.groups[0].items=[{name:"Vitamin C", amount:"", done:false}];
  const legacy=structuredClone(daily);
  legacy.groups[0].title="Morning";
  const [saved]=withSchedule([],legacy,day,day);
  saved.version=1;
  saved.id="custom";
  saved.body.items[0].done=true;
  assert.deepEqual(withSchedule([saved],daily,day,day),[saved]);
  assert.equal(intakeHistory([saved])[0].window,"Upon Waking");
  assert.equal(saved.body.title,"Morning");
  const history=demoPlans(demoPlans([],legacy,null),daily,day);
  assert.equal(regimenChanges(history).length,1);
});

import { coverage, dailyDoses, doseUnits, coverageGroups, nutrients, dailyIngredients, validNutrition, labelUnit, suggestedAmount } from "./nutrition.js";
import { balanceMacros, defaultSplit, macroRanges, planDetails, validMacroSettings, macroPlan, withMeasurements, measurements, levels } from "./macros.js";

// Snapshots from the earlier five-field format must retain their original amounts.
const presets = {
  "Whey protein": {product:"Example",units:1,nutrients:{protein:25,calories:110,fat:0.5,calcium:370,magnesium:115,zinc:4,vitaminC:15}},
  "Calcium magnesium zinc": {product:"Combo",units:3,nutrients:{calcium:1000,magnesium:400,zinc:25,vitaminD:15}},
  "Vitamin D-3": {product:"D3",units:1,nutrients:{vitaminD:50}},
};
function perDay(name, daily) {
  const { product, units, nutrients } = presets[name];
  return { name, product, units, daily, nutrients };
}

test("daily windows override label defaults once, with separate checked and planned totals", () => {
  const date = "2026-04-12", name = "Whey protein";
  const label = {name, product:"Test", units:1, unit:"scoop", daily:3, nutrients:{protein:25,calcium:300}, ingredients:[]};
  const plan = defaultSchedule(date);
  plan.repeat = "Daily";
  plan.groups[2].items = [{name, amount:"3 scoops"}];
  plan.groups[3].items = [{name, amount:"0.5 scoop"}];
  const lunch = {kind:"wellness", id:"lunch", version:1, body:{
    date, type:"Supplement", title:"Lunch", items:[
      {name:"Whey", amount:"1 scope", done:true},
      {name, amount:"2 scoops", skipped:true},
    ],
  }};
  const doses = dailyDoses(withSchedule([lunch],plan,date,date),date);
  const food = [{name:"Food",servings:1,nutrients:{protein:5}}];
  const chart = (takenOnly, day = doses) => coverage(day, {labels:[label]}, null, food, takenOnly);
  assert.equal(chart(false).rows[0].total,42.5);
  assert.equal(chart(true).rows[0].total,30);
  assert.equal(chart(true).rows.find(r=>r.key==="calcium").total,300);
  assert.equal(chart(true).active.length,1);
  assert.equal(label.daily,3);
  assert.equal(coverage(doses).rows[0].total,0);
  assert.equal(chart(true,dailyDoses([lunch],"2026-04-11")).active.length,0);
  assert.equal(chart(false,new Map([[name,[{skipped:true}]]])).active.length,0);
  assert.equal(chart(false,new Map()).rows[0].total,5);
  const unmatched = new Map([[name,[{amount:"25 g",taken:true}]]]);
  assert.equal(chart(true,unmatched).rows[0].total,5);
  assert.equal(chart(false,unmatched).unmatched.has(name),true);
  assert.equal(chart(false,unmatched).rows[0].total,5);
});

test("a blank uses the label default once and only a checked dose counts as taken", () => {
  const name="Vitamin D-3";
  const label={name,product:"Nature Made · D3 2,000 IU",units:1,daily:2,nutrients:{vitaminD:50}};
  const check=(amounts,takenOnly=true)=>coverage(new Map([[name,amounts]]), {labels:[label]}, null, [], takenOnly);
  const blank={amount:"",taken:true};
  assert.equal(labelUnit(label),"softgel");
  assert.equal(check([blank]).active[0].daily,2);
  assert.equal(check([blank]).rows.find(row=>row.key==="vitaminD").total,100);
  assert.equal(check([blank]).unmatched.size,0);
  assert.equal(check([{amount:"  "}],false).active[0].daily,2);
  assert.equal(check([{amount:""}]).active.length,0);
  assert.equal(check([{...blank,skipped:true}],false).active.length,0);
  assert.equal(check([blank,blank]).active[0].daily,2);
  assert.equal(check([blank,{amount:"1 softgel"}]).active[0].daily,1);
  assert.equal(check([blank,{amount:"1 softgel",taken:true}]).active[0].daily,2);
  assert.equal(check([blank,{amount:""}]).unmatched.size,1);
  assert.equal(check([{amount:"1",taken:true}]).active[0].daily,1);
  assert.equal(check([{amount:"50 mcg",taken:true}]).active.length,0);
  assert.equal(label.unit,undefined);
});

test("recover old label units without changing serving quantities or guessing new products",()=>{
  const mineral={name:"Calcium magnesium zinc",product:"Nature’s Bounty · Calcium Magnesium Zinc with D3",units:3,daily:1,nutrients:{calcium:1000}};
  const b={name:"Vitamin B complex",product:"Nature Made · Super B Complex",units:1,daily:1,nutrients:{thiamin:100}};
  assert.equal(suggestedAmount(mineral,[]),"1 caplet");
  assert.equal(labelUnit({...mineral,unit:"tablet"}),"tablet");
  assert.equal(labelUnit({...b,product:"Custom"}),"unit");
  assert.equal(suggestedAmount(b,[]),"1 tablet");
  const dated=new Map([[mineral.name,[{amount:"3 caplets",taken:true}]],[b.name,[{amount:"1 tablet",taken:true}]]]);
  const chart=coverage(dated, {labels:[mineral,b]},null,[],true);
  assert.equal(chart.unmatched.size,0);
  assert.equal(chart.rows.find(r=>r.key==="calcium").total,1000);
  assert.equal(chart.rows.find(r=>r.key==="thiamin").total,100);
  assert.equal(doseUnits("2 capsules",{unit:"softgel",units:3}),2);
  assert.equal(suggestedAmount({...b,unit:"gummy",daily:3},[{name:b.name,amount:"1 gummy"}]),"2 gummies");
});

test("dose counts use the saved unit unless an explicit unit or servings are given", () => {
  const label={units:2,unit:"capsule"};
  assert.equal(doseUnits("2 CAPSULES · 1,000 mg",label),2);
  assert.equal(doseUnits("0.5 servings",label),1);
  assert.equal(doseUnits("2 gummies",{unit:"gummy"}),2);
  assert.equal(doseUnits("1",label),1);
  for(const amount of ["250 mg", "1 scoop", "2 tablets", "0 capsules", "1-2 capsules", ""]) {
    assert.equal(doseUnits(amount,label),undefined);
  }
});

test("scheduled blank doses use their label defaults while unscheduled labels contribute nothing", () => {
  const whey = perDay("Whey protein", 1);
  const combo = perDay("Calcium magnesium zinc", 1);
  const doses = new Map([[whey.name,[{amount:""}]],[combo.name,[{amount:""}]]]);
  const value = {labels:[whey, combo, perDay("Vitamin D-3", 1)], targets:{protein:100}};
  const macros = macroPlan({birthYear:"1986", sex:"Female", activityLevel:"Low active",
    heightCm:"167.64", weightKg:"68.038855"}, "2026-01-12");
  const {rows,active} = coverage(doses, value, macros);
  const get = k => rows.find(r=>r.key===k);
  assert.deepEqual(active,[whey,combo]);
  assert.equal(get("protein").left,86);
  assert.equal(get("calories").left,2118);
  assert.equal(get("carbs").left,278);
  assert.equal(get("fat").left,73.5);
  assert.equal(coverage(doses, value).rows[0].target,50); // Old overrides are ignored.
  assert.equal(get("calcium").total,370+1000/3);
  assert.equal(get("magnesium").total,115+400/3);
  assert.equal(get("zinc").over,4+25/3-11);
  assert.equal(get("zinc").left,0);
  assert.equal(get("vitaminD").total,5);
  assert.equal(get("vitaminC").total,15);
  assert.equal(get("calcium").parts.length,2);
  assert.equal(get("creatine"),undefined);
  const entries = supplementPlan();
  assert.ok(matchesSupplement(entries.find(s=>s.name==="Creatine monohydrate"),"Creatine 5 g"));
  assert.ok(!matchesSupplement(entries.find(s=>s.name==="Creatine monohydrate"),"Creatinine"));
  assert.ok(coverage(new Map(),value).rows.every(r=>r.total===0));
  assert.equal(coverage(doses,{labels:[perDay("Whey protein",2)]}).rows[0].left,0);
  assert.equal(coverage(doses,{labels:[perDay("Whey protein",0.5)]}).rows[0].total,12.5);
});

test("nutrition survives a full backup and invalid doses and duplicate labels are rejected", () => {
  const labels = Object.keys(presets).map(name=>perDay(name, 1));
  const nutrition = {labels};
  const db = {...starter(dateKey()), nutrition};
  const rows = planImport(db,[]);
  assert.deepEqual(unpack(rows).nutrition,nutrition);
  assert.throws(()=>planImport(db,rows), /nutrient labels/);
  for (const bad of [null, {}, {...nutrition,targets:{fake:20}}, {...nutrition,targets:{protein:NaN}},
      {...nutrition,labels:[...labels,labels[0]]}, ...[{daily:Infinity},{units:0},{daily:-1},
        {nutrients:{}},{nutrients:{protein:"2"}}].map(v=>({targets:{},labels:[{...labels[0],...v}]}))]) {
    assert.equal(validNutrition(bad),false);
    assert.equal(validDb({...db,nutrition:bad}),false);
  }
});

test("adult maintenance equations use age, activity, sex, height and weight", () => {
  const today = "2026-06-01";
  const profile = {heightCm:"170",weightKg:"70",birthYear:"1986",sex:"Female",activityLevel:"Inactive",labs:[]};
  for (const [sex,expected] of [
    ["Male",[2412,2605,2794,3040]],["Female",[2097,2267,2405,2653]],
  ]) {
    assert.deepEqual(levels.map(activityLevel=>macroPlan({...profile,sex,activityLevel},today).calories),expected);
  }
  for (const key of ["sex","heightCm","weightKg","birthYear","activityLevel"]) {
    assert.equal(macroPlan({...profile,[key]:undefined},today),null);
  }
  for (const [field,v] of [["weightKg","-80"],["heightCm","5 ft"],["activityLevel","unknown"],["sex",""]]) {
    assert.throws(()=>checkHealth({...profile,[field]:v}));
  }
  assert.equal(macroPlan({...profile,birthYear:"2008"},today),null);
  assert.ok(macroPlan({...profile,birthYear:"2007"},today));
  assert.deepEqual(mergeHealth(emptyHealth(),{format:"WellnessLog.health.v1",health:profile}),profile);
  assert.throws(()=>mergeHealth(profile,{format:"WellnessLog.health.v1",health:{...profile,heightCm:"172"}}),/Height/);
});

test("metric and imperial measurements round-trip without changing estimates", () => {
  const h=withMeasurements({sex:"Female",birthYear:"1986",activityLevel:"Low active"},{feet:5,inches:6,weight:150},false);
  assert.equal(h.heightCm,"167.64");
  assert.equal(h.weightKg,"68.038855");
  for(const metric of [true,false]) assert.deepEqual(withMeasurements(h, measurements(h,metric),metric),h);
  assert.deepEqual(macroPlan(h,"2026-06-30"),{calories:2228,protein:111,carbs:278,fat:74});
  assert.equal(macroPlan({...h,weightKg:"80"},"2026-06-30").protein,119);
});

test("macro sliders balance every position and preserve the last choice when feasible", () => {
  const split = balanceMacros(defaultSplit,"protein",25);
  assert.deepEqual(split,{protein:25,carbs:50,fat:25});
  assert.deepEqual(balanceMacros(split,"carbs",55,"protein"),{protein:25,carbs:55,fat:20});
  for (let protein=10;protein<=35;protein++) for (let carbs=45;carbs<=65;carbs++) {
    const start={protein,carbs,fat:100-protein-carbs};
    if (start.fat<20 || start.fat>35) continue;
    for (const {key,min,max} of macroRanges) for(const previous of Object.keys(start)) {
      if (previous===key) continue;
      for(let v=min;v<=max;v++) {
        const next=balanceMacros(start,key,v,previous);
        assert.equal(next[key],v);
        assert.ok(validMacroSettings({...next,reduction:0}));
      }
    }
  }
});

test("adjustments persist in profile backups, respect conflicts and follow changing maintenance",()=>{
  const base={birthYear:"1986",sex:"Female",activityLevel:"Low active",heightCm:"167.64",weightKg:"68.038855",labs:[]};
  const macroSettings={protein:25,carbs:50,fat:25,reduction:250};
  const health={...base,macroSettings};
  const day="2026-01-01";
  assert.deepEqual(macroPlan(health,day),{calories:1978,protein:124,carbs:247,fat:55});
  const changed={...health,weightKg:"75"};
  assert.equal(macroPlan(changed,day).calories,macroPlan({...base,weightKg:"75"},day).calories-250);
  assert.equal(planDetails(health,day).maintenance,macroPlan(base,day).calories);
  const file={format:"WellnessLog.health.v1",health};
  assert.deepEqual(mergeHealth(base,file),health);
  assert.deepEqual(mergeHealth(health,file),health);
  assert.throws(()=>mergeHealth({...health,macroSettings:{...macroSettings,reduction:0}},file),/Macro plan differs/);
  assert.deepEqual(unpack(planImport({...starter(day),health},[])).health,health);
  for (const bad of [{protein:24},{fat:26,carbs:49.5,protein:24.5},{protein:36,carbs:44,fat:20},
      {reduction:-25},{reduction:125.1},{reduction:20001},{extra:true}]) {
    assert.throws(()=>checkHealth({...base,macroSettings:{...macroSettings,...bad}}));
  }
  const low=planDetails({...health,birthYear:"1946",heightCm:"140",weightKg:"45",
    activityLevel:"Inactive",macroSettings:{...macroSettings,reduction:500}},day);
  assert.ok(low.amounts.calories>=1000 && low.reduction<500);
  assert.equal(low.amounts.calories,1000);
  for (const reduction of [525,1000,1017,1200]) {
    const adjusted={...base,macroSettings:{...macroSettings,reduction}};
    assert.equal(macroPlan(adjusted,day).calories, Math.max(1000, macroPlan(base,day).calories-reduction));
    assert.deepEqual(unpack(planImport({...starter(day),health:adjusted},[])).health,adjusted);
  }
  assert.equal(low.maintenance-low.amounts.calories,low.reduction);
});

test("coverage groups each FDA reference and plan energy exactly once", () => {
  const referenceKeys=nutrients.filter(n=>n.dv!=null).map(n=>n.key).sort();
  const rows=coverage(new Map(),undefined,{calories:2000,protein:100,carbs:250,fat:67}).rows;
  const displayed=coverageGroups(rows).flatMap(group=>group.items);
  assert.deepEqual(displayed.filter(row=>row.dv!=null).map(row=>row.key).sort(),referenceKeys);
  assert.equal(displayed.find(n=>n.key==="protein").dv,50);
  assert.equal(displayed.find(n=>n.key==="protein").target,100);
  assert.deepEqual(displayed.filter(n=>n.key==="calories").map(n=>n.target),[2000]);
});

import { foods } from "./foodData.js";
import { intake, validFoodLog } from "./nutrition.js";
import { ingredientGroups } from "./ingredientIntake.js";

test("coverage uses the checked fraction of the label and never infers nutrients from extract weight",()=>{
  const name = "Berberine & cinnamon";
  const label = {name,daily:2,...brandSuggestions[name][0].label};
  const doses = new Map([[name,[
    {taken:true,amount:"1 capsule"},{amount:"1 capsule"},{skipped:true,taken:true,amount:"1 capsule"},
  ]]]);
  const chart = intake(doses,{labels:[label]});
  assert.deepEqual(ingredientGroups(chart.active).map(({title,items})=>[title,items[0].name,items[0].total]),[
    ["Botanicals & herbal extracts","Ceylon cinnamon",50],
    ["Other bioactive compounds","Berberine HCl",600],
  ]);
  assert.ok(chart.rows.every(row=>!row.total));
  assert.deepEqual(ingredientGroups(intake(new Map(),{labels:[label]}).active),[]);
  const cinnamon=foods.find(f=>f.fdcId===171320);
  const both=intake(doses,{labels:[{...label,nutrients:{manganese:1}}]},null,[{...cinnamon,servings:1}]);
  const manganese=both.rows.find(row=>row.key==="manganese");
  assert.equal(manganese.foodTotal,0.45412);
  assert.equal(manganese.supplementTotal,0.5);
  assert.equal(manganese.parts.length,1);
  assert.equal(manganese.target,manganese.dv);
});

test("matching ingredient totals retain separate sources, preparations and activity units",()=>{
  const active=[
    {name:"First",units:1,daily:1,ingredients:[
      {name:"Glycine",amount:1,unit:"g"},{name:"Garlic concentrate",amount:36,unit:"mg"},
      {name:"Nattokinase",amount:2000,unit:"FU"},
    ]},
    {name:"Second",units:2,daily:1,ingredients:[
      {name:"glycine",amount:500,unit:"mg"},{name:"Aged garlic extract",amount:600,unit:"mg"},
      {name:"Nattokinase",amount:100,unit:"mg"},{name:"Custom blend",amount:25,unit:"mg"},
    ]},
  ];
  const original=structuredClone(active);
  const [plants,amino,other]=ingredientGroups(active);
  assert.deepEqual(plants.items.map(row=>row.name),["Aged garlic extract","Garlic concentrate"]);
  assert.equal(amino.title,"Amino acids & derivatives");
  assert.equal(amino.items.length,1);
  assert.equal(amino.items[0].total,1250);
  assert.equal(amino.items[0].unit,"mg");
  assert.deepEqual(amino.items[0].sources.map(s=>[s.label.name,s.amount,s.unit]),[["First",1,"g"],["Second",250,"mg"]]);
  assert.deepEqual(other.items.map(row=>[row.name,row.total,row.unit]),[
    ["Custom blend",12.5,"mg"],["Nattokinase",2000,"FU"],["Nattokinase",50,"mg"],
  ]);
  assert.deepEqual(active,original);
});

test("all catalog ingredients are represented without breaking blends into inferred quantities",()=>{
  const labels=Object.values(brandSuggestions).flat().filter(p=>p.label).map(p=>({...p.label,daily:p.label.units}));
  const rows=ingredientGroups(labels).flatMap(group=>group.items);
  assert.equal(rows.flatMap(row=>row.sources).length,labels.flatMap(label=>label.ingredients).length);
  for(const name of ["Bitter melon extract","Bitter melon extract complex","Bitter melon powder","Lycopene & lutein complex"])
    assert.equal(rows.filter(row=>row.name===name).length,1);
});

test("whole foods report their own USDA micronutrient values",()=>{
  for(const [id,key,value] of [[169230,"vitaminB6",0.03705],[169231,"potassium",8.3],[168393,"vitaminC",78.12]])
    assert.equal(foods.find(food=>food.fdcId===id).nutrients[key],value);
});

test("each FDA reference has multiple food sources and food amounts stay separate from the current plan",()=>{
  for(const n of nutrients) assert.ok(foods.filter(f=>f.nutrients[n.key]>0).length>=3,n.key);
  const items=foods.map(({name,portion,nutrients})=>({name,portion,nutrients,servings:1}));
  const day="2026-06-01";
  const log={id:day,date:day,items};
  assert.ok(validFoodLog(log));
  const db={...starter(day),foodLogs:[log]};
  const rows=planImport(db,[]);
  assert.deepEqual(unpack(rows).foodLogs,[log]);
  assert.equal(rows.find(r=>r.kind==="profile").body.foodLogs,undefined);
  assert.throws(()=>planImport(db,rows));
  assert.throws(()=>planImport({...db,foodLogs:[log,log]},[]));
  assert.throws(()=>planImport({...db,foodLogs:[{...log,id:"2026-06-02"}]},[]));
  assert.throws(()=>planImport({...db,foodLogs:[{...log,items:[{...items[0],servings:-1}]}]},[]));
  const almonds=items.find(f=>f.name==="Almonds, raw");
  const label=perDay("Whey protein",1);
  const get=doses=>coverage(doses,{labels:[label]},null,[{...almonds,servings:4}]).rows[0];
  const planned=get(new Map([[label.name,[{amount:"1 serving"}]]]));
  assert.equal(planned.supplementTotal,25);
  assert.equal(planned.foodTotal,1.0152);
  assert.equal(get(new Map()).total,planned.foodTotal);
  assert.equal(planned.total,26.0152);
});

test("old EPA entries and the full fish oil name share a label and daily amount",()=>{
  const date = "2026-05-04";
  const title = "Omega 3 Fish Oil with EPA and DHA";
  const items = [{name:"EPA 1250mg · Sports Research",amount:"1 softgel",done:true},
    {name:title,amount:"1 softgel",done:false}];
  const plan = supplementPlan({groups:[{items}]},["EPA"]).filter(s=>s.inPlan);
  assert.equal(plan[0].displayName,title);
  assert.equal(plan[0].uses.length,1);
  const doses = dailyDoses([{version:1,body:{date,type:"Supplement",title:"Lunch",items}}],date);
  assert.equal(doses.get("EPA").length,2);
  const product = brandSuggestions.EPA.find(p=>p.asin==="B014LDT0ZM");
  const label = {name:"EPA", daily:2, ...product.label};
  assert.equal(suggestedAmount(label,[items[1]]),"1 softgel");
  const chart = coverage(doses,{labels:[label]},null,[],true);
  assert.deepEqual(dailyIngredients(chart.active[0]).map(i=>[i.name,i.amount]),[["EPA",750],["DHA",285],["DPA",25]]);
});

test("AKG and calcium AKG keep separate doses and calcium contributions",()=>{
  const date = "2026-05-04";
  const labels = ["AKG", "CA-AKG"].map(name=>({name, daily:2, ...brandSuggestions[name][0].label}));
  const items = [{name:"AKG 1000mg · Nutricost",amount:"1 capsule",done:true},
    {name:"CA-AKG 1000mg",amount:"2 capsules",done:false}];
  const doses = dailyDoses([{version:1,body:{date,type:"Supplement",title:"Lunch",items}}],date);
  const chart = taken=>coverage(doses,{labels},null,[],taken);
  const calcium = c=>c.rows.find(r=>r.key==="calcium").total;
  assert.equal(calcium(chart(false)),180);
  const taken = chart(true);
  assert.equal(calcium(taken),0);
  assert.deepEqual(taken.active.map(l=>l.name),["AKG"]);
  assert.deepEqual(dailyIngredients(taken.active[0]),[{name:"AKG",amount:500,unit:"mg"}]);
  assert.equal(suggestedAmount(labels[0],[items[1]]),"2 capsules");
});

test("catalog ingredients stay separate from Daily Values, including after backup",()=>{
  const name = "Cocoa flavanols";
  const [powder,capsules] = brandSuggestions[name];
  const saved = {name,product:capsules.brand,daily:1,...capsules.label};
  assert.deepEqual(dailyIngredients(saved),[{name:"Cocoa flavanols",amount:250,unit:"mg"}]);
  const nutrition={labels:[saved]};
  const db={...starter(dateKey()),nutrition};
  assert.deepEqual(unpack(planImport(db,[])).nutrition,nutrition);
  const chart = coverage(new Map([[name,[{amount:""}]]]),nutrition);
  assert.ok(chart.rows.every(r=>!r.total));
  assert.equal(coverage(new Map(),nutrition).active.length,0);
  assert.equal(powder.label.nutrients.iron,3);
  const good = saved.ingredients[0];
  for(const bad of [{ingredients:[]},{ingredients:[{...good,unit:"%"}]},{ingredients:[{...good,amount:0}]},
    {ingredients:[null]},{ingredients:Array(21).fill(good)},{unit:""},{other:1}]){
    assert.equal(validNutrition({labels:[{...saved,...bad}]}),false);
  }
  const combo = brandSuggestions["Calcium magnesium zinc"][1].label;
  assert.equal(combo.nutrients.calcium/combo.units,1000/3);
  assert.deepEqual(brandSuggestions["CA-AKG"].map(p=>p.label.nutrients.calcium),[180,300]);
  assert.deepEqual(brandSuggestions["Vitamin K1/K2 (MK4, MK7)"].map(p=>p.label.nutrients.vitaminK),[3180,6090,550]);
});

import { readPanel, productFields, validCode, lookupProduct } from "./foodScan.js";
import { overlap, sameFood } from "./foodCatalog.js";

test("planned meals and saved foods round-trip without changing legacy eaten totals",()=>{
  const day="2026-06-01";
  const old={name:"Migas",portion:"1 cup",nutrients:{protein:14},servings:1};
  const saved={name:"Vanilla shake",portion:"1 bottle",nutrients:{protein:25},servings:0.5,
    meal:"Lunch",origin:"Open Food Facts",barcode:"012345678905"};
  const items=[old,{...saved,planned:true}];
  const db={...starter(day),foodLogs:[{id:day,date:day,items}],savedFoods:[saved]};
  const copy=unpack(planImport(db,[]));
  assert.deepEqual(copy.savedFoods,db.savedFoods);
  const recipes=[{name:"Breakfast",makes:2,items:[{name:"Egg",portion:"1 egg",servings:2,nutrients:{protein:6}}]}];
  assert.deepEqual(unpack(planImport({...db,recipes},[])).recipes,recipes);
  assert.throws(()=>planImport(db,[{kind:"profile",body:{recipes}}]),/My Recipes/);
  assert.throws(()=>planImport({...db,recipes:[{...recipes[0],makes:0}]},[]));
  assert.deepEqual(copy.foodLogs,db.foodLogs);
  const protein=taken=>coverage(new Map(),{},null,items,taken).rows.find(row=>row.key==="protein").foodTotal;
  assert.equal(protein(true),14);
  assert.equal(protein(false),26.5);
  assert.ok(sameFood(saved,{...saved,name:"Another name"}));
  assert.ok(!sameFood(saved,{...saved,barcode:"12345670"}));
  const label={name:"Whey protein",product:"Isopure Simply Vanilla"};
  assert.equal(overlap("Isopure shake",[label]),label);
  for(const bad of [{meal:"Brunch"},{planned:1},{barcode:12345670},{origin:null},{image:"data"}]){
    assert.ok(!validDb({...db,savedFoods:[{...saved,...bad}]}));
    assert.ok(!validFoodLog({id:day,date:day,items:[{...saved,...bad}]}));
  }
});

test("Nutrition Facts parsing keeps units, ignores percentages and omits ambiguous amounts",()=>{
  const panel=readPanel("Serving size 1 bottle (330 ml)\nCalories 160\nTotal Fat 4g 5%\nTotal Carbohydrate 6 g\nProtein 25g\nCalcium 0.37 g 30%\nVitamin D 2 µg 10%\nIron 2%\nDietary Fiber <1g\nPotassium 1,200mg");
  assert.equal(panel.portion,"1 bottle (330 ml)");
  assert.deepEqual(panel.nutrients,{calories:160,protein:25,carbs:6,fat:4,calcium:370,vitaminD:2,potassium:1200});
});

test("barcode validation and product mapping keep per-serving and per-100g data separate",async()=>{
  assert.ok(validCode("012345678905") && validCode("3017620422003") && validCode("12345670"));
  assert.ok(!validCode("012345678904") && !validCode("1234-5670"));
  await assert.rejects(lookupProduct("012345678904"),/digits/);
  const fish={serving_size:"1 tin",nutriments:{proteins_serving:20,proteins_100g:17,
    calcium_serving:0.35,"vitamin-d_serving":0.000003,fat_100g:11}};
  assert.deepEqual(productFields(fish),{name:"",portion:"1 tin",nutrients:{protein:20,calcium:350,vitaminD:3}});
  assert.deepEqual(productFields({...fish,serving_size:""}),{name:"",portion:"100 g",nutrients:{protein:17,fat:11}});
});

test("meal scans distinguish the daily cap from a busy scanner", async t => {
  const headers = new Headers();
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429, headers }));
  await assert.rejects(request("nutrition/scan", {}), /scanner is busy/);
  headers.set("X-Meal-Scans-Remaining", "0");
  await assert.rejects(request("nutrition/scan", {}), /10 meal photos.*midnight UTC/);
});

import {servingBasis, unitsPerServing, foodMeasure, portionText} from "./foodPortions.js";

test("portions convert mass or volume using explicit label equivalents across dimensions",()=>{
  const count=(label,n,unit,g)=>n/unitsPerServing(servingBasis(label),unit,g);
  assert.equal(count("20 fl oz",32,"fl oz"),1.6);
  assert.equal(count("20 fluid ounces",4,"cup"),1.6);
  assert.equal(count("1 cup",8,"fl oz"),1);
  assert.equal(count("1 1/2 cups",12,"fl oz"),1);
  assert.equal(count("½ cup",8,"tbsp"),1);
  assert.equal(count("100 mL",1,"tsp"),0.05);
  assert.equal(count("1 Tsp (5g)",1,"tbsp"),3);
  assert.equal(count("1 Tsp (5g)",5,"g"),1);
  assert.equal(count("1 cup (244 g)",122,"g"),0.5);
  assert.equal(count("1 scoop (30.5 g)",61,"g"),2);
  assert.equal(count("100 g",1,"tsp",5),0.05);
  assert.equal(count("100 g",5,"g"),0.05);
  assert.equal(count("1 oz (30 g)",60,"g"),2);
  for(const label of ["1 oz","100 g","1 scoop","1-2 cups","0 tsp","1/0 cups","1 large egg (50 g)"]){
    assert.equal(unitsPerServing(servingBasis(label),"tsp"),undefined);
  }
  const oil={name:"Oil",portion:"100 g",servings:0.05,measure:{unit:"tsp",gramsPerTsp:5},nutrients:{fat:100}};
  assert.equal(foodMeasure(oil).amount,1);
  assert.equal(portionText(oil),"1 tsp");
  assert.equal(coverage(new Map(),{},null,[oil],true).rows.find(r=>r.key==="fat").total,5);
});

test("a barcode with only 100 g values honors the printed serving weight",()=>{
  const product={serving_size:"1 tsp (5 g)",quantity:"240 ml",nutrition_data_per:"100g",nutriments:{fat_100g:100,"energy-kcal_100g":900}};
  assert.deepEqual(productFields(product),{name:"",portion:"1 tsp (5 g)",nutrients:{fat:5,calories:45}});
  assert.equal(productFields({...product,serving_size:"1 tsp"}).portion,"100 g");
  assert.equal(productFields({...product,serving_size:"1 tsp",nutrition_data_per:"100ml"}).nutrients.fat,5);
});

test("label scans only scale an explicit per-100 column with a compatible serving",()=>{
  const panel="Serving size 1 tsp (5 g)\nPer 100 g\nCalories 880\nTotal Fat 100g";
  assert.deepEqual(readPanel(panel),{portion:"1 tsp (5 g)",nutrients:{fat:5,calories:44}});
  assert.equal(readPanel(panel.replace(" (5 g)","")).portion,"100 g");
  assert.equal(readPanel(panel.replace("Per 100 g","Per serving")).nutrients.calories,880);
});

test("a barcode with impossible serving data needs independent per-100 amounts to rescale",()=>{
  const product={serving_size:"5 g",nutriments:{fat_serving:100,"energy-kcal_serving":880}};
  assert.deepEqual(productFields(product).nutrients,{fat:100,calories:880});
  Object.assign(product.nutriments,{fat_100g:100,"energy-kcal_100g":880});
  assert.deepEqual(productFields(product).nutrients,{fat:5,calories:44});
  product.nutriments.fat_serving=5;
  product.nutriments["energy-kcal_serving"]=45;
  assert.deepEqual(productFields(product).nutrients,{fat:5,calories:45});
});
