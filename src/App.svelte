<script>
  import { scheduleWithWindows, withSchedule } from "./schedule.js"
  const demo = import.meta.env.MODE === "demo"
  async function entries(kind, params) {
    const rows = await list(kind, params)
    return kind === "wellness" ? withSchedule(rows, profile.daily, params.from, params.to) : rows
  }
  async function signOut() {
    if (!(await flush())) return
    try {
      await request("logout", {})
      location.replace("/")
    } catch (e) { error = e.message }
  }

  import SleepEditor from "./SleepEditor.svelte"
  import OuraPreview from "./OuraPreview.svelte"
  import OuraIntegration from "./OuraIntegration.svelte"
  import Watch from "@lucide/svelte/icons/watch"
  import { duration as ouraDuration, sleepDay, beginOura, finishOura } from "./oura.js"
  import OuraNight from "./OuraNight.svelte"
  import DailyReport from "./DailyReport.svelte"
  import CheckIn from "./CheckIn.svelte"
  import { answer, weeklyGoals } from "./checkIn.js"
  import { reportRange } from "./dayReport.js"
  import { sleepDuration } from "./sleep.js"
  import RecoveryList from "./RecoveryList.svelte"
  import { recoveryLabel, recoveryName, recoveryOptions } from "./recovery.js"
  import Period from "./Period.svelte"
  import { chartBuckets, training } from "./progress.js"
  let range=8,allRecords=false,selectedTraining=null
  $: cutoff=day<today && week[6]<today?week[6]:today
  $: buckets=chartBuckets(stats.days,week,range,weeklyMinutes?'minutes':'count',selectedTraining)
  $: high=Math.max(...buckets.map(x=>x.value),1)
  $: taken=records.flatMap(r=>r.body.items||[]).filter(i=>i.done).length
  $: lifts=Object.entries(stats.lifts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
  function inspectBar(start){
    if(range===1){tab=-1;go(6,start)}
    else{range=1;go(5,start)}
  }
  const pretty=d=>fmt(d,{month:'short',day:'numeric',year:'numeric'})

  import CopyDay from "./CopyDay.svelte"
  import TemplateLane from "./TemplateLane.svelte"
  import Daily from "./Daily.svelte"
  import SwitchRow from "./SwitchRow.svelte"
  import SupplementLabels from "./SupplementLabels.svelte"
  let supplementView = "List"
  import SupplementHistory from "./SupplementHistory.svelte"
  import NutrientCoverage from "./NutrientCoverage.svelte"
  import Nutrition from "./Nutrition.svelte"
  import Utensils from "@lucide/svelte/icons/utensils"
  import { reusable } from "./recipes.js"
  import { displayAmount } from "./nutrition.js"
  import StudyGuide from "./StudyGuide.svelte"
  import {studyGuide} from "./evidence.js"
  import {changeIntake, entryTitle, intakeState, windowLabel} from "./regimen.js"
  let historyOpen = false
  let coverageOpen = false
  import { homeOrder, restCategories, toggleCategoryRest, clearWorkoutRest } from "./categories.js"
  import {labels,cardio,mobility,category,variants,kindOf,fresh,freshRecovery,recoveryCategory,sleepCategory,journalOption,journalLog,templateLanes} from "./six"
  const order=[0,4,1,recoveryCategory,5,sleepCategory,3,2],symbols=[Dumbbell,Wind,NotebookPen,Pill,Footprints,Moon,Leaf,BedDouble]
  const hints=['Weights and bodyweight','Pilates, yoga, stretch, Tai Chi and step mobility','Thoughts and reflections','Daily schedule or one list','Tennis, walking, running, cycling and stair climber','Self Guided or Meditation App','Compression, heat, steam and massage','Hours slept and how it felt']
  let browsingWeek="",directPick=false
  function logSleep(row) {
    error = ""
    editWell = row || {kind:"wellness", id:uid(), version:0, body:{date:day}}
    show = "sleep"
  }
  function planInCard(c){
    if(c===sleepCategory) return logSleep()
    if((c===2 || c===5) && !routines.some(r=>category(r)===c)) return beginWell(c===2 ? "Journal" : "Meditation")
    chooseCategory(c)
    directPick=true
  }
  async function changeWeek(step){
    if(!(await flush()))return
    browsingWeek=shift(week[0],step*7)
    expanded="";logDay=""
    await refresh()
  }
  let which=0
  function chooseCategory(c,template=false){directPick=false;which=c;pickTemplate=template;show='pick'}

  $: supplements = supplementPlan(profile?.daily, profile?.plannedSupplements);
  import BrandSuggestions from "./BrandSuggestions.svelte";
  import HealthProfile from "./HealthProfile.svelte";
  import HeartPulse from "@lucide/svelte/icons/heart-pulse";
  import {supplementPlan, supplementSummary, topics, matchesSupplement, intakeMatches} from "./guide"; let topic="";
  const palette=["#c4a4ff","#76caff","#ff909c","#bcdf73","#ffbe78","#68dfc8","#9faeff","#f3a4dd","#f6d762","#bac8d6"]
  function paint(tag){return palette[topics.indexOf(tag)]||"var(--accent)"}
  async function filterFunction(tag){
    detailName=""
    if(page!==9) await go(9)
    supplementView="List"
    query="";scope="All items";topic=tag
    await tick()
    document.querySelector('.topicGrid [aria-pressed="true"]')?.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
import {Sun,Sunrise,Sunset,CirclePlay} from "@lucide/svelte";import { onMount, tick } from "svelte";
  import {
    House,
    CalendarDays,
    Dumbbell,
    TennisBall,
    Layers,
    ChartNoAxesCombined,
    History,
    BookOpen,
    Settings,
    Database,
    LogOut,
    Menu,
    X,

    Plus,
    ChevronLeft,
    ChevronRight,
    Pencil,
    Trash2,
    Check,
    Moon,
    Leaf,
    BedDouble,
    Heart,
    Wind,
    Pill,
    NotebookPen,
    Footprints,
    Activity as Pulse,
    Target,
    Clock,
    Trophy,
    Copy,
  } from "@lucide/svelte";
  import WellEditor from "./WellEditor.svelte";
  import Modal from "./Modal.svelte";
  import Activity from "./Activity.svelte";
  import Editor from "./Editor.svelte";
  import Library from "./Library.svelte";
  import TennisDrills from "./TennisDrills.svelte";
  import Video from "./Video.svelte";
  import {
    dateKey,
    weekStart,
    dates,
    fmt,
    span,
    shift,
    uid,
    clean,
    scheduled,
    starter,
    copyWeek,
    units,
    csv,
    bodyGroups,
    catalog,
    exerciseGroups,
  } from "./data";
  import { autosaver } from "./autosave.js";
  import {
    open,
    canPreviewOura,
    canSyncOura,
    displayName,
    list,
    save,
    key,
    request,
    download,
    unpack,
    planImport,
    diff,
  } from "./api";
  const brand = import.meta.env.VITE_BRAND || "WellnessLog";
  const pages = [
    "Home",
    "Planner",
    "Exercise library",
    "Templates",
    "Wellness",
    "Progress",
    "Log",
    "Data & export",
    "Settings","Supplement library",
  ];
  const icons = [
    House,
    CalendarDays,
    Dumbbell,
    Layers,
    BookOpen,
    ChartNoAxesCombined,
    History,
    Database,
    Settings,Pill,
  ];
  const intro = [
    "Your training and recovery at a glance.",
    "Plan activities, classes and daily routines.",
    "Find a movement or add your own.",
    "Build routines you can use again.",
    "Supplements, meditation, and space to think.",
    "Review your consistency and personal records.",
    "Review recent entries and completion by category.",
    "Download a copy of your private journal.",
    "Personalize your training log.","Browse by function and review benefits, cautions and research.",
  ];
  const tennisPage = pages.length;
  pages.push("Tennis Drills");
  icons.push(TennisBall);
  intro.push("Watch a drill or use + to plan a tennis session.");
  const ouraPage = pages.length;
  pages.push("Oura Integration");
  icons.push(Watch);
  intro.push("Manage your ring connection and automatic sync.");
  const healthPage = pages.length;
  pages.push("Health Profile");
  icons.push(HeartPulse);
  intro.push("Keep your medical history and lab results together.");
  const nutritionPage = pages.length;
  pages.push("Nutrition");
  icons.push(Utensils);
  intro.push("Log meals, plan ahead and track nutrients.");
  let picks={}
  const shortName=b=>({'Empty stomach':'Empty stomach','With breakfast':'Breakfast','With lunch':'Lunch','With dinner':'Dinner','At bedtime':'Bedtime'}[b.title]||entryTitle(b)||b.type)
  function searchSupp(s,q){return [s.name,s.displayName,s.group,...s.tags,s.keywords,studyGuide(s.name)?.outcome,...s.uses.map(x=>x.title)].join(' ').toLowerCase().includes(q.trim().toLowerCase())}
  let detailName="", scope="All items", opened="",tab=-1,logRows=[]
  $: detail = detailName ? supplements.find(s=>s.name===detailName) : null
  const planSections = ["In Plan", "Out of Plan"]
  const planSection = s => s.inPlan ? planSections[0] : planSections[1]
  let planError=""
  $: if (!detailName) planError=""
  const tabs=["Workouts","Wellness Activities","Journal Entries","Supplement Intake"]
  $: records=logRows.filter(r=>r.body.date===day&&intakeMatches(r.body,query))
  $: document.documentElement.dataset.theme=(page===8&&settings?settings.theme:profile?.theme)||"dark"
  let expanded = "",
    logDay = "",
    pickTemplate = false;
  const finished = (r) =>
    r.body.status === "done" || (r.kind === "wellness" && !r.body.status);
  $: byDay = Object.fromEntries(
    week.map((d) => [
      d,
      [...sessions, ...well].filter(r => r.body.date === d).sort((a,b)=>(a.body.time||"99").localeCompare(b.body.time||"99")),
    ]),
  );
  $: entriesToday = browsingWeek?[]:byDay[day] || [];
  $: daySupplements = entriesToday.filter(r=>r.body.type==="Supplement").flatMap(r=>r.body.items ?? []);
  $: dailyLog =
    logDay === day && entriesToday.length > 0 && entriesToday.every(finished);
  $: routines = profile?.routines || [];
  function choosePlan(template = false) {
    pickTemplate = template;
    show = "choose";
  }
  function beginWell(type, source = null, routine = false) {
    wellness(type);
    editWell.routine = routine;
    if (source)
      editWell.body = {
        ...structuredClone(source),
        date: day,
        id: editWell.id,
        status: "planned",
      };
    if (routine && source) {
      editWell.id = source.id;
      editWell.version = 1;
    }
  }
  function removeRoutine(id) {
    if (
      confirm("Remove this template? Scheduled entries will stay in your log.")
    )
      submit([
        {
          ...key(base),
          body: { ...profile, routines: routines.filter((r) => r.id !== id) },
        },
      ]);
  }
  function checkWell(row, index, state) {
    let body = structuredClone(row.body);
    if (index != null) {
      body = changeIntake(body, index, state);
    } else {
      body.status = finished(row) ? "planned" : "done";
    }
    submit([{ ...key(row), body }]);
  }
  function openDate(d, complete) {
    expanded = "";
    logDay = complete ? d : "";
    if (week.includes(d) && [0, 1].includes(page)) {
      const changed = day !== d;
      browsingWeek="";day = d;
      if (changed && page === 0) loadOura();
      return;
    }
    go(0, d);
  }
  let evening = new Date().getHours() >= 17, checkIns = new Map();
  $: checkIn = checkIns.get(day);
  let today = dateKey(),
    day = today,
    page = demo ? ({"#templates": 3, "#supplements": 9}[location.hash] ?? 0) : 0,
    menu = false,
    ready = false,
    busy = false,
    error = "",
    msg = "",
    base,
    profile,
    templates = [],
    sessions = [],
    stats = { days: [], lifts: {}, total: 0 },
    historyRows = [],
    offset = 0,
    query = "",
    changes = [],
    well = [],
    show = "",
    draft,
    preview,
    clip = "",
    editWell,
    custom,
    settings,
    now = Date.now(),
    end = 0,
    stamp = "",
    loading = false;
  let usage = { current: 0, history: 0 },
    weeklyMinutes = false,
    groups = [],
    exerciseName = "";
  let generation = 0,
    timeout,
    writing = false,
    dirty = new Set(),
    original = new Map(),
    saveError = "";
  $: week = dates(browsingWeek||day);
  $: selected = sessions.filter((r) => r.body.date === day);
  $: count = stats.days
    .filter((d) => d.day >= week[0] && d.day <= week[6])
    .reduce((s, d) => s + d.count, 0);
  $: minutes = stats.days
    .filter((d) => d.day >= week[0] && d.day <= week[6])
    .reduce((s, d) => s + d.minutes, 0);
  function time(v) {
    return new Date(v).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
  }
  function notify(s) {
    msg = s;
    setTimeout(() => {
      if (msg === s) msg = "";
    }, 3500);
  }
  function setBase(rows) {
    base = rows.find((r) => r.kind === "profile");
    profile = base.body;
    profile.daily = scheduleWithWindows(profile.daily,today)
    profile.theme ||= "dark"
    for (const row of rows) {
      if (row.kind !== "template") continue
      const t = row.body
      if (t.kind === "Stretch Zone") {
        t.kind = "Stretch Session"
        t.option = "Stretch Zone"
        if (t.title === "Stretching Session at StretchZone") t.title = "Stretch Session"
      }
      if (t.kind === "Pilates") t.option ||= "LifeTime"
    }
    templates = rows
      .filter((r) => r.kind === "template")
      .sort((a, b) => a.body.title.localeCompare(b.body.title));
  }
  let ouraEnabled = false, ouraBusy = false, ouraMessage = "";
  let ouraView = null;
  let ouraLink = null, ouraGeneration = 0;
  $: storedSleep = ouraLink?.days?.find(n => n.day === day);
  $: savedNight = storedSleep ? sleepDay(storedSleep) : null;
  $: ouraNight = ouraLink?.connected || ouraLink?.retained ? savedNight : ouraView?.nights.find(n => n.day === day);
  async function loadOura() {
    if (!canSyncOura()) return;
    const g = ++ouraGeneration;
    const selectedDay = day;
    const report = page === 0 && day <= today;
    const { from, to } = report ? reportRange(day) : { from: day, to: day };
    try {
      const data = await request("oura/sleep?from=" + from + "&to=" + to + (report ? "&metrics=1" : ""));
      if (g === ouraGeneration) ouraLink = { ...data, selectedDay };
    } catch {
      if (g === ouraGeneration) ouraLink = { failed: true };
    }
  }
  function removeOura() {
    ouraGeneration++;
    ouraLink = { connected: false };
    ouraView = null;
    ouraMessage = "";
  }
  async function connectOura(sync, manage = false) {
    if (ouraBusy || (sync && ouraLink?.connected && !manage)) return;
    ouraBusy = true;
    ouraMessage = "";
    ouraMessage = await beginOura(request, flush, sync);
    if (ouraMessage) ouraBusy = false;
  }
  function openPreview() {
    ouraMessage = "";
    show = "oura";
  }
  async function returnFromOura(cancelled) {
    ouraBusy = true;
    await tick();
    if (page === 0) document.querySelector(".bucket7")?.scrollIntoView({ block: "center" });
    const result = await finishOura(request, cancelled, loadOura);
    ouraBusy = false;
    ouraMessage = result.message || "";
    if (result.view) {
      ouraView = result.view;
      show = "oura";
    }
  }
  async function start() {
    try {
      let rows = await open();
      if (!rows) {
        location.replace("/signin");
        return;
      }

      setBase(rows);
      await refresh();
      ouraEnabled = canPreviewOura();
      if (["#oura-preview", "#oura-cancelled"].includes(location.hash)) {
        const cancelled = location.hash === "#oura-cancelled";
        window.history.replaceState(null, "", location.pathname + location.search);
        if (ouraEnabled) {
          ready = true;
          await returnFromOura(cancelled);
        }
      }
    } catch (e) {
      error = e.message;
    } finally {
      ready = true;
    }
  }
  onMount(() => {
    start();
    const checkSync = setInterval(() => {
      if (!document.hidden && (ouraLink?.connected || ouraLink?.retained || ouraLink?.erasing)) loadOura();
    }, 5 * 60 * 1000);
    const timer = setInterval(() => {
      evening = new Date().getHours() >= 17;
      const nextDate = dateKey();
      if (today !== nextDate) {
        const rollover =
          page === 0 && !browsingWeek && day === today && !draft && !show && !busy;
        today = nextDate;
        if (rollover) go(0);
      }
    }, 1000);
    const leave = (e) => {
      if (dirty.size || writing || busy) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const hide = () => {
      if (document.hidden) flush();
      else loadOura();
    };
    const restore = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("beforeunload", leave);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      clearInterval(checkSync);
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", hide);
    };
  });
  const activitySave = autosaver();
  function queue(row) {
    dirty.add(row);
    stamp = "Saving…";
    clearTimeout(timeout);
    timeout = setTimeout(flush, 550);
  }
  async function flush() {
    clearTimeout(timeout);
    if (writing) return writing;
    if (!dirty.size) return true;
    writing = (async () => {
      try {
        await activitySave.resume();
        while (dirty.size) {
          const batch = [...dirty];
          const bodies = batch.map((r) => structuredClone(r.body));
          const rows = batch.map((r, i) => ({
            ...key(r),
            patch: diff(original.get(r.id), bodies[i]),
          }));
          const changed = rows.filter((r) => r.patch.length);
          const accept = (result) => {
            let j = 0;
            batch.forEach((r, i) => {
              if (rows[i].patch.length) {
                Object.assign(r, result[j++]);
                original.set(r.id, bodies[i]);
              }
              if (!diff(bodies[i], r.body).length) dirty.delete(r);
            });
          };
          if (changed.length) {
            await activitySave.write(changed, bodies.filter((_, i) => rows[i].patch.length), accept);
          } else accept([]);
        }
        sessions = [...sessions];
        saveError = "";
        stamp = "Auto saved @ " + time(new Date());

        return true;
      } catch (e) {
        stamp = "Unsaved";
        saveError = e.message;
        return false;
      }
    })();
    const ok = await writing;
    writing = false;
    return ok;
  }
  async function recordAnswer(field, choice) {
    if (busy || loading) throw Error("Please try again.");
    const date = day;
    const update = answer(date,checkIn,field,choice);
    busy = true;
    try {
      const [result] = await save([update]);
      checkIns = new Map(checkIns).set(date, {...update,version:result.version});
    } catch (e) {
      if (e.message.startsWith("Changed")) {
        await refresh();
        if (!error) error = "This check-in changed elsewhere. Review it and try again.";
        return;
      }
      throw Error("Couldn’t confirm this check-in. Please try again.");
    } finally {
      busy = false;
    }
  }
  async function refresh() {
    let g = ++generation;
    if(!expanded) loading = true;
    try {
      const params = { offset, q: query };
      const tasks = [];
      if ([0, 6, ouraPage].includes(page) && canSyncOura()) tasks.push(loadOura());
      if ([0, 1].includes(page)) {
        const days = dates(browsingWeek||day);
        tasks.push(
          list("week", { from: days[0], to: days[6] }).then((weekRows) => {
            if (g !== generation) return;
            const rows = weekRows.filter(r=>r.kind==="activity");
            well = withSchedule(weekRows.filter(r=>r.kind==="wellness"), profile.daily, days[0], days[6]);
            checkIns = new Map(weekRows.filter(r=>r.kind==="checkin").map(r=>[r.id,r]));
            sessions = rows;
            original = new Map(
              rows.map((r) => [r.id, structuredClone(r.body)]),
            );
            const last = rows
              .map((r) => r.updated)
              .sort()
              .at(-1);
            stamp = last ? "Last saved @ " + time(last) : "";
          }),
        );
      }
      if (page === 5)
        tasks.push(request("stats?today=" + (dates(day)[6]<today?dates(day)[6]:today)).then((v) => {if(g===generation)stats=v}));
      if (page === 6)
        tasks.push(Promise.all(['activity','wellness'].map(kind=>entries(kind,{from:day,to:day}))).then(a=>{if(g===generation)logRows=a.flat().sort((x,y)=>(x.body.time||"99").localeCompare(y.body.time||"99"))}));
      if (page === 4)
        tasks.push(entries("wellness", params).then(v => { if (g === generation) well = v; }));
      if (page === 7)
        tasks.push(
          list("changes").then((v) => (changes = v)),
          request("usage").then((v) => (usage = v)),
        );
      if (page === 8) settings = { habitGoals:{}, ...structuredClone(profile), name: displayName(profile) };
      await Promise.all(tasks);
    } catch (e) {
      error = e.message;
    } finally {
      if (g === generation) {
        loading = false;
        if (page === 1 && innerWidth < 800)
          tick().then(() =>
            document
              .querySelector(".week .selected")
              ?.scrollIntoView({ block: "nearest", inline: "center" }),
          );
      }
    }
  }
  async function go(p, d, view = "List") {
    menu = false;
    logDay = "";
    expanded = "";
    if (!(await flush())) return;
    browsingWeek="";day = d || (p === 0 || p===6 || p===5 ? today : day);
    if (p===9) supplementView=view;
    topic="";scope="All items";page = p; window.scrollTo(0,0);
    query = "";
    offset = 0;
    error = "";
    await refresh();
  }
  function close() {
    draft = null;
    show = "";
    preview = null;
    error = "";
  }
  async function submit(rows) {
    if (busy) return;
    if (!(await flush()) || busy) return;
    busy = true;
    error = "";
    try {
      const first = rows[0];
      if (!rows.some(r => r.kind === "profile")) {
        const activities = rows.filter(r => r.kind === "activity" && r.body).map(r => r.body);
        const updated = clearWorkoutRest(profile, activities);
        if (updated !== profile) rows.push({ ...key(base), body: updated });
      }
      await save(rows);
      close();
      if (rows.some((r) => ["template", "profile"].includes(r.kind)))
        setBase(await list("base"));
      if (
        (first.kind === "activity" ||
          (first.kind === "wellness" && page !== 4)) &&
        first.body
      ) {
        if(day!==first.body.date)expanded="";if (day !== first.body.date || first.body.status !== "done")
          logDay = "";
        day = first.body.date; picks[category(first.body)]=first.id;
        page=0;
      }
      await refresh();
      if(!expanded)notify(demo ? "Saved in preview" : "Saved");
    } catch (e) {
      error = e.message;
    } finally {
      busy = false;
    }
  }
  async function erase(r) {
    if (!confirm("Delete this entry?") || !(await flush())) return;
    expanded = "";
    if (r.kind === "wellness" && r.id.startsWith("daily-")) {
      const {date, title, id} = r.body;
      await submit([{...key(r), body:{date,title,id,type:"Supplement",text:"Skipped",skipped:true}}]);
    } else await submit([{ ...key(r), delete: true }]);
  }
  function video(name, play = false) {
    clip = {name, play};
  }
  function manage(e) {
    exerciseName = e.name;
    groups = exerciseGroups(e, profile).filter((g) => g !== e.group);
    show = "groups";
  }
  async function reveal(name) {
    clip = "";
    tab=0;await go(6,day);
    query = name;
    await refresh();
  }
  async function selectDay(d) {
    await go(0, d);
    await tick();
    if (innerWidth < 800)
      document
        .querySelector(".week .selected")
        ?.scrollIntoView({ block: "nearest", inline: "center" });
  }
  async function edit(r) {
    if (!(await flush())) return;
    error = "";
    preview = null;
    draft = { ...key(r), body: structuredClone(r.body) };
  }
  function create(template = false, source = null, ex = null) {
    let body = source
      ? clean(source)
      : {
          title: "",
          kind: "Strength",
          minutes: 45,
          id: uid(),
          notes: "",
          exercises: ex ? [ex] : [],
        };
    if(ex){
      const def=[...catalog,...profile.custom].find(e=>e.name===ex.name)
      body.kind=def?kindOf(def):"Strength"
      body.title=ex.name
      body.option=def?.homeKind ? "Home" : variants[body.kind]?.[0]||""
      if (def?.homeKind) body.minutes=def.minutes
      if (body.kind === "Tennis") body.minutes=ex.sets[0].qty
    }
    if (!template) body = scheduled(body, day);
    edit({
      kind: template ? "template" : "activity",
      id: body.id,
      body,
      version: 0,
    });
  }
  function wellness(type, r) {
    error = "";
    editWell = r
      ? structuredClone(r)
      : {
          kind: "wellness",
          version: 0,
          id: uid(),
          body: {
            type, option:type==="Meditation"?"Self Guided":"",
            date: page < 2 ? day : today,
            status:
              page === 4 || (page < 2 && day < today) ? "done" : "planned",
            time: new Date().toTimeString().slice(0, 5),
            text: "",
            dose: "",
            minutes: 10,
          },
        };
    editWell.body.id = editWell.id;
    if (r && !editWell.body.status) editWell.body.status = "done";
    show = "well";
  }
  const foodJournal = {
    read: (from, to) => list("food", {from, to}),
    supplements: date => entries("wellness", {from:date, to:date}),
    async write(body, version) {
      const [ack] = await save([{kind:"food", id:body.date, body, version}]);
      return ack.version;
    },
  };
  const saveHealth = health => saveProfileField("health", health)
  async function togglePlanned(entry) {
    planError = "";
    const names = new Set(profile.plannedSupplements);
    if (entry.inPlan) names.delete(entry.name);
    else names.add(entry.name);
    try {
      await saveProfileField("plannedSupplements", names.size ? [...names] : null);
    } catch (e) {
      planError = e.message;
    }
  }
  async function saveProfileField(field, value) {
    if (busy || !(await flush()) || busy) throw Error("Finish pending changes before saving.");
    busy = true;
    try {
      const body = { ...profile };
      if (value == null) delete body[field];
      else body[field] = value;
      const [ack] = await save([{ ...key(base), body }]);
      base = { ...base, ...ack, body };
      profile = body;
      notify(demo ? "Saved in preview" : "Saved");
    } finally {
      busy = false;
    }
  }
  async function preferences() {
    try {
      const updated = { ...settings, name: settings.name.trim() };
      updated.habitGoals = Object.fromEntries(Object.entries(settings.habitGoals).filter(([,n])=>n!=null));
      if (!updated.name) throw Error("Enter a name.");
      if (updated.name !== displayName(profile)) updated.customName = true;
      else updated.name = profile.name;
      let rows = [{ ...key(base), body: updated }];
      if (settings.unit !== profile.unit) {
        const data = await list("export"),
          converted = units(unpack(data), settings.unit);
        const lookup = {
          activity: new Map(converted.sessions.map((b) => [b.id, b])),
          template: new Map(converted.templates.map((b) => [b.id, b])),
        };
        for (const r of data.filter((x) =>
          ["activity", "template"].includes(x.kind),
        )) {
          rows.push({ ...key(r), body: lookup[r.kind].get(r.id) });
        }
      }
      await submit(rows);
    } catch (e) {
      error = e.message;
    }
  }
  async function exportData(format) {
    try {
      const db = unpack(await list("export"));
      download(
        today + "." + format,
        format === "csv" ? csv(db) : JSON.stringify(db, null, 2),
      );
    } catch (e) {
      error = e.message;
    }
  }
  async function restore(f) {
    if (!f) return;
    if (f.size > 64 * 1024 * 1024) {
      error = "File exceeds 64 MiB";
      return;
    }
    try {
      const data = JSON.parse(await f.text());
      const rows = planImport(data, await list("export"));
      if (
        confirm(
          "Import " +
            data.sessions.length +
            " activities and replace starter templates and settings?",
        )
      )
        await submit(rows);
    } catch (e) {
      error = e.message;
    }
  }
  function styleFor(s) {
    return s?.kind === "Tennis"
      ? "tennis"
      : s?.kind === "Strength"
        ? "strength"
        : "cardio";
  }
  let dailySlot = null
  function openDaily(slot = null) {
    dailySlot = slot
    show = "daily"
  }
  $: lanes = templateLanes(templates, routines, profile?.daily?.groups || [])
  function previewTemplate({row,body}) {
    if (row) preview = row
    else { editWell = body; show = "peek" }
  }
</script>

<svelte:window on:keydown={e=>{if(e.key==="Escape")menu=false}}/><svelte:head><title>{brand} · Activity Planner</title></svelte:head>
{#snippet logo()}<div class="logo">
    <img width="33" src="/logo.svg" alt="" />{brand}
  </div>{/snippet}
{#if !ready || !profile}<div class="load">
    {@render logo()}
    <p>{error || "Opening your journal…"}</p>
    {#if error}<button on:click={() => location.reload()}>Retry</button>{/if}
  </div>
{:else}
  <div class="topline">
   <div class="rail">
    <button class="word" on:click={()=>go(0)}>{@render logo()}</button>
    <div class="primaryNav" role="navigation" aria-label="Main">{#each [0,nutritionPage,6,5] as n}
     <button class:active={page===n} aria-current={page===n ? "page" : undefined} on:click={()=>{if(n===6)tab=-1;go(n)}}><svelte:component this={icons[n]}/>{pages[n]}</button>
    {/each}</div>
    <div class="row actions">
     <button title="Settings" aria-label="Settings" on:click={()=>go(8)}><Settings/></button>
     <button title="Apps" aria-label="Apps" aria-expanded={menu==='apps'} on:click={()=>menu=menu==='apps'?'':'apps'}><span class="dots">{#each Array(9) as _}<i></i>{/each}</span></button>
     <button class="user" title={displayName(profile)} aria-label="Account" on:click={()=>menu=menu==='user'?'':'user'}>{Array.from(displayName(profile))[0].toUpperCase()}</button>
    </div>
    {#if menu}
     <button class="dismiss" aria-label="Dismiss" on:click={()=>menu=false}></button>
     <div class="popover">
      {#if menu==='apps'}
        {#if ouraEnabled}<button on:click={() => go(ouraPage)}><Watch/>Oura Integration</button>{/if}
        {#each [healthPage,3,2,tennisPage,9,7] as n}<button on:click={()=>go(n)}><svelte:component this={icons[n]}/>{pages[n]}</button>{/each}
      {:else}
       {#if demo}
       <button on:click={()=>location.reload()}><History/>Reset demo</button>
       {:else}
       <button on:click={signOut}><LogOut/>{displayName(profile)} · Sign out</button>
       {/if}
      {/if}
     </div>
    {/if}
   </div>
  </div>
  <main class="preview">
    <header class:historyHeader={page===6||page===5} class:homeHeader={page===0}>
      <div>
        <h1>{pages[page]}</h1>
        {#if page!==5&&page!==6}<p class="sub">{page===0?span(browsingWeek||day):intro[page]}</p>{/if}
      </div>
      {#if page!==0}
      <div class="row wrap headTools">
        {#if page===6||page===5}<Period {day} {today} weekly={page===5} select={d=>go(page,d)}/>{/if}
        {#if page === 2}<button
            class="bright"
            on:click={() => {
              custom = {
                name: "",
                equipment: "Bodyweight",
                group: "Core",
                mode: "reps",
                video: "",
              };
              show = "custom";
            }}
          >
            <Plus />Add exercise
          </button>
        {:else if page === 3}<button
            class="bright"
            on:click={() => choosePlan(true)}
          >
            <Plus />New template
          </button>
        {:else if page === 4}<button
            class="bright"
            on:click={() => choosePlan()}
          >
            <Plus />New entry
          </button>
        {/if}
      </div>
      {/if}
    </header>
    {#if error}<div class="warning" role="alert">{error}</div>{/if}
    {#if saveError}<div class="warning">
        {saveError}<button on:click={flush}>Retry</button><button
          on:click={() => download("pending.json", JSON.stringify([...dirty]))}
        >
          Download pending edits
        </button>
      </div>{/if}
    {#if loading}<p>Loading…</p>
    {:else if page === nutritionPage}
      <Nutrition {profile} entries={supplements} {today} {foodJournal} {saveProfileField}
        library={()=>go(9)} labelsPage={()=>go(9,undefined,"Labels")}/>
    {:else if page === healthPage}
      <HealthProfile health={profile.health} {today} persist={saveHealth} />
    {:else if page === ouraPage && ouraEnabled}
      <OuraIntegration link={ouraLink} reload={loadOura} removed={removeOura}
        connect={() => connectOura(true, true)} busy={ouraBusy} message={ouraMessage}
        preview={openPreview} hasReport={!!ouraView} home={() => go(0)}/>
    {:else if page === 0 || page === 1}
      <div class="weekFrame">
       <button class="weekArrow" aria-label="Previous week" on:click={()=>changeWeek(-1)}><ChevronLeft/></button>
       <div class="dateRail planning">
        {#each week as d}
          {@const plans = byDay[d]}
          {@const complete = plans.length > 0 && plans.every(finished)}
          <button
            aria-pressed={!browsingWeek && day === d}
            aria-label={fmt(d) +
              (complete
                ? " · View completed log"
                : " · " + plans.length + " planned")}
            class:complete
            class:chosen={!browsingWeek && day === d}
            class:currentDay={d === today}
            on:click={() => openDate(d, complete)}
          >
            <span class="todayTag">{d===today?"Today":""}</span><span>{fmt(d, { weekday: "short" })}</span><b>{+d.slice(-2)}</b>
            {#if complete}<Check />{:else if plans.length}<i
              ></i>{:else if profile.rest.includes(d)}<Moon />{:else}<i
                class="vacant"
              ></i>{/if}
            {#if true}<small>
                {plans.length
                  ? (entryTitle(plans[0].body) || plans[0].body.type) +
                    (plans.length > 1 ? " +" + (plans.length - 1) : "")
                  : profile.rest.includes(d)
                    ? "Rest day"
                    : "Open"}
              </small>{/if}
          </button>
        {/each}
      </div>
      <button class="weekArrow" aria-label="Next week" on:click={()=>changeWeek(1)}><ChevronRight/></button></div>
      {#if browsingWeek}
       <section class="chooseDay" role="status"><CalendarDays/><h2>Choose a day</h2><p>Select a date above to see its plan or add activities.</p></section>
      {:else}
      <div class="row spread wrap dayHead">
        <h2>
          {day === today ? "Today" : fmt(day, { weekday: "long", day: "numeric", month: "short" })}
        </h2>
        <div class="row wrap tools">
          {#if day > today && entriesToday.length}
             {@const doneCount=entriesToday.filter(finished).length}
             <span class="dayCount"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9" pathLength="100" stroke-dasharray={100*doneCount/entriesToday.length+' 100'}/></svg>{doneCount} / {entriesToday.length}<span>complete</span></span>
          {/if}
          {#if dailyLog}<button class="green" on:click={()=>{tab=-1;go(6,day)}}>View daily log</button>{/if}
          <button title="Copy day" aria-label="Copy day" class="outline copyDay" on:click={()=>show="copy"}><Copy/></button>
        </div>
        {#if day <= today}
          <DailyReport {day} {today} {profile} {byDay} checkIn={checkIn?.body} entries={entriesToday} {finished}
            link={ouraLink?.selectedDay === day || ouraLink?.failed ? ouraLink : null}
            open={()=>show="dailyReport"} active={show==="dailyReport"} {close}/>
        {/if}
      </div>
<div class="fourGrid">
 {#each homeOrder as c}
 {@const rr=entriesToday.filter(r=>category(r.body)===c)}
 {@const canRest=!rr.length && restCategories.includes(labels[c])}
 {@const wholeRest=canRest && !selected.length && profile.rest.includes(day)}
 {@const resting=canRest && profile.restByCategory?.[labels[c]]?.includes(day)}
 {@const totalMin=rr.reduce((m,r)=>m+(r.body.minutes||0),0)}
 {@const action = c===sleepCategory ? 'Log sleep' : c===2 ? (day<=today ? 'Add journal entry' : 'Plan journal entry') : c===5 ? 'Add meditation' : 'Plan '+labels[c]}
 <section class={'bucket bucket'+c}>
  <div class="row cardHead">
   <svelte:component this={symbols[c]}/>
   <h2>{labels[c]}</h2>
   {#if c===sleepCategory && ouraEnabled}
    {#if ouraBusy}
      <span class="ouraLink" role="status">Connecting…</span>
    {:else if ouraLink?.connected}
      <span class="ouraLink connected"><Check/>Connected to Oura</span>
    {:else if ouraLink?.retained}
      <span class="ouraLink connected">Oura sync off</span>
    {:else if ouraLink?.erasing || ouraLink?.failed}
      <button class="ouraLink" on:click={() => go(ouraPage)}>Check Oura</button>
    {:else if ouraLink}
      <button class="ouraLink" on:click={() => connectOura(true)}>Connect Oura</button>
    {:else}
      <button class="ouraLink" on:click={openPreview}>{ouraView ? "Oura preview" : "Connect Oura"}</button>
    {/if}
   {/if}
  </div>
  {#if c===sleepCategory}
    {#if ouraMessage && show !== "oura"}<small role="alert">{ouraMessage}</small>{/if}
    {#if ouraEnabled && ouraLink?.connected === false && !ouraLink.retained && !ouraLink.erasing && !ouraBusy}
      <small>Choose what to share in Oura. WellnessLog syncs every 30 minutes and includes imports in encrypted backups. Allow Daily for sleep.</small>
    {/if}
    <small>
      {#if ouraBusy && !ouraNight}Syncing with Oura…
      {:else if rr.length}{sleepDuration(totalMin)} {ouraNight ? "logged manually" : "asleep"}
      {:else if ouraNight}Oura sleep{ouraNight.score == null ? "" : " · Score " + ouraNight.score}{ouraNight.naps ? " · " + ouraNight.naps + (ouraNight.naps === 1 ? " nap" : " naps") : ""}
      {:else if day>today}Log sleep when you wake up
      {:else if ouraLink?.erasing}Oura deletion pending
      {:else if ouraLink?.retained}No saved Oura sleep for this day
      {:else if ouraLink?.connected}{ouraLink.problem ? "Check sync in Apps → Oura Integration" : "No Oura sleep for this day"}
      {:else if ouraView && day >= ouraView.report.start && day <= ouraView.report.end}
        {ouraView.sleepReadable ? "No Oura sleep for this day" : "Oura sleep unavailable"}
      {:else}How did you sleep?{/if}
    </small>
  {:else if wholeRest || resting}
    <small class="restStatus"><Moon/>{wholeRest ? "Full rest day" : "Rest day"}</small>
  {:else if c===recoveryCategory && rr.length}
    {@const done=rr.filter(finished)}
    <small>{done.length} of {rr.length} complete · {done.reduce((m,r)=>m+r.body.minutes,0)} / {totalMin} min</small>
  {:else if c===3}
    {@const skipped=rr.reduce((n,r)=>n+(r.body.items?.filter(i=>i.skipped).length||0),0)}
    {@const summary=supplementSummary(rr.flatMap(r=>r.body.items ?? [{name:r.body.text, done:finished(r)}]))}
    {#if summary.scheduled}
      <small class="intakeSummary">
        {summary.unique} unique {summary.unique===1?'supplement':'supplements'} <span class="divider">·</span>
        <span class="scheduled">{summary.scheduled} scheduled {summary.scheduled===1?'intake':'intakes'}</span>
        <strong>{summary.taken} of {summary.scheduled} taken{#if skipped} · {skipped} skipped{/if}</strong>
      </small>
    {:else}
      <small>Nothing scheduled</small>
    {/if}
  {:else}
  <small>{c===2&&!rr.length&&day<=today?'A space for your thoughts':!rr.length?'Nothing scheduled':c===2?rr.length+(rr.length===1?' entry':' entries'):totalMin+' min · '+rr.filter(finished).length+' of '+rr.length+' complete'}</small>
  {/if}
  <div class="pills">
   {#if c===sleepCategory && ouraNight}
    <button class="ouraSleep" on:click={() => show = "ouraNight"}>
      Oura · {ouraDuration(ouraNight.v.total_sleep_duration)}<ChevronRight/>
    </button>
   {/if}
   {#each rr as r,i}
    {@const b=r.body}
    <button class:completed={finished(r)} on:click={()=>c===sleepCategory ? logSleep(r) : expanded=r.id} title={'Open '+(entryTitle(b)||b.type)+(b.time?' · '+b.time:'')}>
     {#if finished(r)}<Check/>{/if}
     {#if c===sleepCategory}
       {b.states.join(" · ")}{#if rr.length>1}<span>{sleepDuration(b.minutes)}</span>{/if}
     {:else}
     {c===2&&finished(r)?journalOption(b)+(b.time?" · "+b.time:"")+(rr.filter(t=>t.body.time===b.time).length>1?" · "+(i+1):""):c===recoveryCategory?recoveryLabel(b):c===4?b.kind:c===1?(b.kind==="Stretch Session"?"Stretch":b.kind):shortName(b)}
     {#if c===recoveryCategory}
       <span>{b.minutes} min{b.time ? " · " + b.time : ""}</span>
     {:else if !b.type && b.time}<span>{b.time}</span>{/if}
     {/if}
     {#if c===3&&b.items&&!finished(r)}<span>{b.items.filter(i=>i.done).length}/{b.items.length}</span>{:else if c!==3}<ChevronRight/>{/if}
    </button>
   {/each}
   {#if c!==sleepCategory || day<=today}
     <button class="cardPlus" title={action} aria-label={action} on:click={()=>planInCard(c)}><Plus/></button>
   {/if}
  </div>
  {#if day<=today && (c===sleepCategory || c===2)}
    {@const slot = c===sleepCategory ? "morning" : "evening"}
    {#if day===today || checkIn?.body?.[slot]}
      {#key day}
        <CheckIn {slot} value={checkIn?.body} onanswer={recordAnswer} disabled={busy}
          current={day===today && (slot==="evening" ? evening : !evening)}/>
      {/key}
    {/if}
  {/if}
 </section>
 {/each}
</div>
{#if expanded&&entriesToday.some(r=>r.id===expanded)}
 {@const row=entriesToday.find(r=>r.id===expanded)}
 {@const b=row.body}
 <Modal title={row.kind==='activity'?'Activity details':b.type==='Journal'&&finished(row)?journalOption(b):entryTitle(b)||b.type} close={async()=>{if(await flush())expanded=''}}>
 {#if row.kind==='activity'}
  <small aria-live="polite">{stamp}</small>
  <Activity {row} {profile} {video} {queue} edit={r=>{expanded='';edit(r)}} copy={r=>{expanded='';create(false,r.body)}} toTemplate={r=>{expanded='';create(true,r.body)}} remove={erase}/>
 {:else}
  <div class="row spread wrap"><span>{fmt(b.date)} · {b.time} {b.type==='Meditation'?' · '+b.minutes+' min':''}</span><small>{finished(row)?'Completed':'Planned'}</small></div>
  {#if b.type==="Meditation"}<label>Method<select value={b.option||"Self Guided"} on:change={e=>submit([{...key(row),body:{...b,option:e.currentTarget.value}}])}><option>Self Guided</option><option>Meditation App</option></select></label>{/if}
  {#if b.items}
   <div class="checkList">
    {#each b.items as item,i}
     <div class="row" class:taken={item.done}>
      <input type="checkbox" disabled={busy} aria-label={"Taken "+item.name} checked={item.done} on:change={()=>checkWell(row,i,item.done?"Unlogged":"Taken")}/>
      <button on:click={()=>{const found=supplements.find(x=>matchesSupplement(x,item.name));if(found)detailName=found.name;else {wellness('Supplement',row);expanded=''}}}>{item.name}{item.flag?' *':''}</button>
      <small>{displayAmount(item,profile.nutrition,daySupplements) || 'Unspecified'}</small>
      {#if b.date<=today}
        <button class="skipIntake" disabled={busy} aria-label={(item.skipped?"Undo skip ":"Skip ")+item.name}
          aria-pressed={!!item.skipped} on:click={()=>checkWell(row,i,item.skipped?"Unlogged":"Skipped")}>{item.skipped?"Skipped":"Skip"}</button>
      {/if}
     </div>
    {/each}
   </div>
   <small>Check taken items or mark a skip. An empty box alone means unlogged. Select a name for details. Check amounts against the product label.</small>
   {#if b.notes}<p>{b.notes}</p>{/if}
  {:else}<p class="entryCopy">{b.text}</p>{/if}
  <div class="row wrap">
    <button class="outline" on:click={()=>{wellness(b.type,row);expanded=''}}><Pencil/>{b.type==='Journal'?(finished(row)?'Edit entry':'Write entry'):b.items?'Edit list':'Edit'}</button>
    {#if b.type==="Journal" && day<=today}<button class="green" on:click={()=>{expanded="";wellness("Journal")}}>New entry</button>{:else if !b.items && b.type!=="Journal"}<button class="green" disabled={busy} on:click={()=>checkWell(row)}>{finished(row)?"Reopen":"Mark complete"}</button>{/if}
    <button title="Delete entry" class="compact" on:click={()=>erase(row)}><Trash2/></button>
  </div>
 {/if}
 </Modal>
{/if}
{#if !selected.length}        <button
          class="gapabove"
          on:click={() =>
            submit([
              {
                ...key(base),
                body: {
                  ...profile,
                  rest: profile.rest.includes(day)
                    ? profile.rest.filter((d) => d !== day)
                    : [...profile.rest, day],
                },
              },
            ])}
        >
          <Moon />{profile.rest.includes(day)
            ? "Remove rest day"
            : "Mark rest day"}
        </button>
      {/if}
    {/if}
    {:else if page === tennisPage}
      <TennisDrills {profile} {video} add={(ex) => create(false, null, ex)} />
    {:else if page === 2}<Library
        {profile}
        {video}
        {manage}
        add={(ex) => create(false, null, ex)}
      />
    {:else if page === 3}
      {#each [3,0,4,1,recoveryCategory,5,2] as c}
        <TemplateLane name={labels[c]} icon={symbols[c]} category={c} cards={lanes[c]}
          plan={profile.daily} {openDaily} {previewTemplate}
          add={()=>chooseCategory(c,true)}
          editCard={({row,body})=>row ? edit(row) : beginWell(body.type,body,true)}
          removeCard={({row,body})=>row ? erase(row) : removeRoutine(body.id)}
          scheduleCard={({row,body})=>row ? create(false,body) : beginWell(body.type,body)}
        />
      {/each}
    {:else if page===9}
      <div class="seg supplementViews" role="group" aria-label="Supplement library">
        {#each ["List","Labels","History"] as view}
          <button aria-pressed={supplementView===view} on:click={()=>supplementView=view}>{view}</button>
        {/each}
      </div>
      {#if supplementView==="History"}
        <section class="panel stack supplementPage">
          <h2>Supplement history</h2>
          <SupplementHistory {today}/>
        </section>
      {:else if supplementView==="Labels"}
        <SupplementLabels entries={supplements} value={profile.nutrition} {today} {foodJournal}
          persist={value=>saveProfileField("nutrition",value)} showList={()=>supplementView="List"}/>
      {:else}
      <div class="row filters"><input type="search" placeholder="Search supplements or functions" aria-label="Find supplement" bind:value={query}/>
      <select aria-label="Library filter" bind:value={scope}><option>All items</option>{#each planSections as section}<option>{section}</option>{/each}</select></div>
      <div class="topicGrid" role="group" aria-label="Browse by function">
       {#each ["",...topics] as tag}
       <button style:--hue={paint(tag)} aria-pressed={topic===tag} on:click={()=>topic=tag===topic?"":tag}>{tag||'All Functions'} <span>{supplements.filter(s=>(!tag||s.tags.includes(tag)) && (scope==='All items'||planSection(s)===scope) && searchSupp(s,query)).length}</span></button>
       {/each}
      </div>
      <small class="guideHint">Topics include areas of research. A match doesn’t guarantee a benefit.</small>
      {#each planSections as category}
       {@const matches=supplements.filter(s=>planSection(s)===category && (!topic||s.tags.includes(topic)) && searchSupp(s,query))}
       {#if scope==='All items'||scope===category}
        <h2 class="laneTitle">{category} <small>{matches.length}</small></h2>
        <div class="exerciseCards reference">
        {#each matches as s (s.name)}
          <div class="moveCard">
            <button type="button" class="suppDetails" aria-label={s.displayName ?? s.name} aria-haspopup="dialog" on:click={()=>detailName=s.name}>
              <span class="mealIcon"><Pill/></span>
              <span class="grow">
                <span class="suppName">{s.displayName ?? s.name}</span>
                <span class="guideTopics miniTags">{#each s.tags as tag}
                  <span style:--hue={paint(tag)}>{tag}</span>
                {/each}</span>
              </span>
              <ChevronRight/>
            </button>
          </div>
        {:else}<p>No matches.</p>{/each}
        </div>
       {/if}
      {/each}
      {/if}
    {:else if page===6}
     <div class="feedSummary">
      <b>{records.filter(finished).length} of {records.length} completed</b>
      <span>{records.filter(r=>finished(r)&&![2,3,sleepCategory].includes(category(r.body))).reduce((n,r)=>n+r.body.minutes,0)} active min</span>
      {#if records.some(r=>r.body.type==="Sleep")}
        <span>{sleepDuration(records.filter(r=>r.body.type==="Sleep").reduce((n,r)=>n+r.body.minutes,0))} {savedNight ? "manual sleep" : "asleep"}</span>
      {/if}
      {#if savedNight}<span>{ouraDuration(savedNight.v.total_sleep_duration)} Oura sleep</span>{/if}
      <span>{taken} {taken===1?"dose":"doses"} taken</span>
     </div>
     <div class="feedFilters">{#each [-1,...order] as c}<button class:active={tab===c} on:click={()=>tab=c}>{c===-1?'All':labels[c]}</button>{/each}</div>
     {#if tab===3}
       <button class="green" on:click={()=>coverageOpen=true}><ChartNoAxesCombined/>Nutrient coverage</button>
     {/if}
     {#if savedNight && (tab===-1 || tab===sleepCategory)}
       <section class="panel"><strong>Oura sleep</strong><OuraNight night={savedNight}/></section>
     {/if}
     <div class="stream">
     {#each records.filter(r=>tab===-1||category(r.body)===tab) as r (r.id)}
       {@const b=r.body}
       {@const c=category(b)}
       {@const journal=c===2 ? journalLog(b) : null}
       {@const excerpt=journal ? journal.text : b.notes}
       <details>
        <summary><span class="feedTime">{b.time||'—'}</span>
         <svelte:component this={symbols[c]} class={'sym sym'+c}/>
         <span class="feedInfo"><strong>{journal?.title || entryTitle(b) || b.type}</strong>
          {#if journal}
            <small>{journal.label}</small>
          {:else if c===sleepCategory}
            <small>{sleepDuration(b.minutes)} · {b.states.join(" · ")}</small>
          {:else}
            <small>{labels[c]}{b.option && (c!==recoveryCategory || recoveryLabel(b)!==b.title)?' · '+recoveryLabel(b):''}{c===3?' · '+(b.items||[]).filter(i=>i.done).length+' of '+(b.items||[]).length+' taken':' · '+b.minutes+' min'}{b.exercises?.length?' · '+b.exercises.filter(e=>e.sets.every(t=>t.done)).length+'/'+b.exercises.length+' exercises':''}</small>
          {/if}
          {#if excerpt}<span class="excerptLine">{excerpt}</span>{/if}
         </span>
         <span class:green={finished(r)} class="feedStatus">{finished(r)?'Completed':b.status==='active'||b.items?.some(i=>i.done)?'In progress':'Planned'}</span><ChevronRight/>
        </summary>
        <div class="feedDetail">
         {#if b.recovery}<RecoveryList rows={b.recovery} start={b.time}/>{/if}
         {#each b.items||[] as i}<p>{intakeState(i)} · {i.name} · {i.amount||'Amount unspecified'}</p>{/each}
         {#each b.exercises||[] as ex}<p><b>{ex.name}</b> · {ex.sets.map(t=>(t.done?'✓ ':'○ ')+t.qty+' '+ex.mode+(t.weight?' × '+t.weight+' '+profile.unit:'')).join(' / ')}</p>{#if ex.note}<p>{ex.note}</p>{/if}{/each}
         {#if c===sleepCategory}
           <button class="outline" on:click={()=>logSleep(r)}><Pencil/>Edit sleep</button>
         {:else if excerpt||(!b.items&&b.text)}<p>{excerpt||b.text}</p>{:else if !b.exercises?.length&&!b.items}<p>No notes for this session.</p>{/if}
        </div>
       </details>
     {:else}{#if !savedNight || (tab!==-1 && tab!==sleepCategory)}<p class="gapabove">No entries for this date and category.</p>{/if}{/each}
     </div>
    {:else if page === 5}
      <div class="metricGrid four">
        {#each [[Target, count + " / " + profile.goal, "Weekly goal"], [Clock, minutes + " min", "Active minutes"], [Pulse, stats.streak + (stats.streak === 1 ? " day" : " days"), cutoff===today?"Current streak":"Streak at week end"], [Check, stats.total, "Total through "+fmt(cutoff)]] as [icon, value, label]}
          <div class="panel">
            <p><svelte:component this={icon} />{label}</p>
            <h2>{value}</h2>
          </div>
        {/each}
      </div>
      <section class="panel trend">
        <div class="trendHead">
         <div><h2>{range===1?'Daily activity':'Weekly activity'}</h2>
           <small>{pretty(buckets[0].start)} – {pretty(week[6])}</small>
         </div>
         <div class="trendControls">
          <div class="seg" role="group" aria-label="Chart period">{#each [1,4,8,12] as n}
             <button aria-label={n===1?'1 week':n+' weeks'} aria-pressed={range===n} on:click={()=>range=n}>{n}W</button>
          {/each}</div>
          <div class="seg" role="group" aria-label="Chart metric">
            <button aria-pressed={!weeklyMinutes} on:click={()=>weeklyMinutes=false}>Activities</button>
            <button aria-pressed={weeklyMinutes} on:click={()=>weeklyMinutes=true}>Minutes</button>
          </div>
         </div>
        </div>
        <div class="trendPlot" class:dense={range===12} style:grid-template-columns={'repeat('+buckets.length+', minmax(0,1fr))'}>
         {#each buckets as b}
          {@const future=b.start>today}
          {@const unit=weeklyMinutes?' min':b.value===1?' activity':' activities'}
          {@const breakdown=b.parts.map(p=>labels[p.id]+' '+p.value).join(', ')}
          {@const hint=(range===1?pretty(b.start):span(b.start))+' · '+(future?'Upcoming':b.value+unit+(breakdown?' · '+breakdown:''))}
          <button type="button" class="bar" disabled={future} on:click={()=>inspectBar(b.start)} class:recent={b.start===week[0]&&range>1||range===1&&b.start===today} aria-label={hint+(future?'':range===1?' · Open log':' · Open week')} title={hint}>
           <b>{future?'–':b.value}</b>
           <span class="barStack" aria-hidden="true" style:height={(b.value?134*b.value/high:2)+'px'}>
             {#each b.parts as part}
               <i class={'bucket'+part.id} style:flex-grow={part.value}></i>
             {/each}
           </span>
           <small>{range===1?fmt(b.start,{weekday:'short'}):fmt(b.start,{month:'short'})}{#if range!==1}<span>{+b.start.slice(-2)}</span>{/if}</small>
          </button>
         {/each}
        </div>
        <div class="trendLegend" role="group" aria-label="Filter chart by activity">
          {#each training as id}
            <button type="button" class={'bucket'+id} aria-pressed={selectedTraining===id}
              title={selectedTraining===id?'Show all activities':'Show only '+labels[id]}
              on:click={()=>selectedTraining=selectedTraining===id?null:id}>
              <i aria-hidden="true"></i>{labels[id]}
            </button>
          {/each}
        </div>
      </section>
      <section class="panel prList">
        <div class="row wrap spread">
        <h2 class="row"><Trophy class="green" /> Personal records</h2>
        <small>Through {pretty(cutoff)}</small>
        </div>
        {#each lifts.slice(0,allRecords?lifts.length:5) as [name,w]}
          <div class="prRow"><span>{name}</span><b>{w} {profile.unit}</b></div>
        {:else}<p>Complete weighted sets to see your records.</p>{/each}
        {#if lifts.length>5}<button class="green" on:click={()=>allRecords=!allRecords}>{allRecords?'Show fewer':'Show all '+lifts.length+' records'}</button>{/if}
      </section>
    {:else if page === 7}
      <div class="panel stack">
        <h2>Backups</h2>
        <p>
          {(usage.current / 1048576).toFixed(2)} MiB of 12 MiB in use · {(
            usage.history / 1048576
          ).toFixed(2)} MiB of change history
        </p>
        <p>
          JSON includes your health profile, activities, settings, templates and wellness
          entries. Keep your downloads private. CSV contains training history
          only.
        </p>
        <div class="row wrap">
          <button class="bright" on:click={() => exportData("json")}>
            Download JSON
          </button><button class="outline" on:click={() => exportData("csv")}>
            Export CSV
          </button>
        </div>
        <label>
          Import a compatible JSON backup into an empty account<input
            type="file"
            accept=".json"
            on:change={(e) => restore(e.target.files[0])}
          />
        </label>
      </div>
      <div class="panel stack gapabove">
        <h2>Recent changes</h2>
        <p>
          Undo the latest change to a record. Undoing a new record removes it.
          Units must be changed in Settings.
        </p>
        {#each changes as r}
          <div class="row spread">
            <div>
              {r.title}<small>
                {new Date(r.saved).toLocaleString()} · v{r.version}
              </small>
            </div>
            {#if r.kind !== "profile" && !r.deleted}<button
                class="outline"
                on:click={() => {
                  if (confirm("Undo the last change to this entry?"))
                    submit([{ ...key(r), undo: true }]);
                }}
              >
                Undo
              </button>{:else if r.deleted}<button
                class="outline"
                on:click={() => submit([{ ...key(r), undo: true }])}
              >
                Restore
              </button>{/if}
          </div>
        {/each}
      </div>
    {:else if page === 8 && settings}
      <form class="panel stack" on:submit|preventDefault={preferences}>
      <label>Theme<select bind:value={settings.theme}><option value="dark">Dark</option><option value="light">Light</option></select></label>
        <label>
          Name<input required maxlength="50" bind:value={settings.name} />
        </label>
        <label>
          Weekly goal<input
            type="number"
            min="1"
            max="28"
            required
            bind:value={settings.goal}
          />
        </label>
        <details>
          <summary>Personal streak goals</summary>
          <p>Optional. Apply these targets to the past 12 weeks. Leave blank to track completed schedules and logged nights.</p>
          {#each weeklyGoals as name}
            <label>{name} sessions per week
              <input type="number" min="1" max="28" placeholder="As scheduled" bind:value={settings.habitGoals[name]} />
            </label>
          {/each}
          <label>Sleep hours per night
            <input type="number" min="1" max="24" step="0.25" placeholder="Sleep logged" bind:value={settings.habitGoals.sleepHours} />
          </label>
        </details>
        <label>
          Weight unit<select bind:value={settings.unit}>
            <option>lb</option><option>kg</option>
          </select>
        </label>
        <p>
          Changing units converts existing weights in your activities and
          templates.
        </p>
        <button class="bright" disabled={busy}>Save settings</button>
      </form>
    {/if}
    {#if demo}<footer>Demo · Changes reset on reload</footer>{/if}
  </main>
  {#if coverageOpen}
    <NutrientCoverage {foodJournal} entries={supplements} value={profile.nutrition} {today} saved={reusable(profile)}
      initialDate={(page===0 || page===6) && day<=today ? day : today}
      health={profile.health} library={()=>{coverageOpen=false;go(9)}}
      labelsPage={()=>{coverageOpen=false;go(9,undefined,"Labels")}}
      persist={value=>saveProfileField("nutrition", value)} close={()=>coverageOpen=false}/>
  {/if}
  {#if historyOpen}
    <Modal title="Supplement history" close={()=>historyOpen=false}>
      <SupplementHistory entry={detail} {today}/>
    </Modal>
  {/if}
  {#if detail}
    <Modal title={detail.displayName ?? detail.name} close={()=>detailName=""}>
      <SwitchRow icon={Pill} label="In plan" checked={detail.inPlan}
        disabled={busy} onclick={()=>togglePlanned(detail)} />
      {#if planError}<small role="alert">{planError}</small>{/if}
      {#if detail.uses.length}
        <small>Scheduled · {detail.uses.map(g=>[windowLabel(g.title),g.time].filter(Boolean).join(" · ")).join(", ")}</small>
      {/if}
      <div class="guideTopics">{#each detail.tags as tag}<button style:--hue={paint(tag)} title={"Show all · "+tag} on:click={()=>filterFunction(tag)}>{tag}</button>{/each}</div>
      <section class="guideText"><h3>Potential benefits</h3><p>{detail.benefit}</p></section>
      <section class="guideText guideCaution"><h3>Cautions</h3><p>{detail.caution}</p></section>
      <button class="green" on:click={()=>historyOpen=true}>View intake and regimen changes</button>
      <StudyGuide entry={detail}/>
      <BrandSuggestions name={detail.name}/>
      <section class="guideRefs"><h3>Research</h3>
       {#each detail.refs as source}
         <article><a href={source.url} title={source.title} target="_blank" rel="noopener noreferrer"><span>{source.journal} · {source.year}</span><ChevronRight size={16}/></a>
         <p>{source.summary}</p>
         <details><summary>Article title</summary><small>{source.title}</small></details></article>
       {/each}</section>
      {#if detail.uses.length}
      <button class="outline" on:click={()=>{let name=detail.name;detailName="";tab=3;go(6,day).then(()=>query=name)}}>View intake log</button>
      {/if}
      <small>Verify labels and check for interactions with a pharmacist before use.</small>
    </Modal>
  {/if}
  {#if draft}<Editor
      {draft}
      {templates}
      {profile}
      {close}
      {submit}
      {busy}
      {error}
      {video}
    />{/if}
  {#if preview}<Modal title="Activity preview" {close}>
      <Activity row={preview} {profile} {video} preview /><button
        class="bright"
        on:click={() => create(false, preview.body)}
      >
        Schedule
      </button>
    </Modal>{/if}
  {#if show==='copy'}
   <CopyDay {profile} {day} entries={entriesToday} {templates} {routines} {close} {submit} {busy} {error}/>
  {:else if show==='daily'}
   <Daily initialSlot={dailySlot} {base} {day} {close} {submit} {busy} {error}/>
  {:else if show==='choose'}
   <Modal title={pickTemplate?'New template':'Plan activity'} {close}>
   <div class="sixChoices">
    {#each order.filter(c=>c!==sleepCategory || (!pickTemplate && day<=today)) as c}
    <button class="choice" on:click={()=>c===sleepCategory?logSleep():chooseCategory(c,pickTemplate)}>
      <svelte:component this={symbols[c]}/><span>{labels[c]}<small>{hints[c]}</small></span>
    </button>
    {/each}
   </div>
   </Modal>
  {:else if show==='pick'}
   <Modal title={labels[which]} close={()=>directPick?close():choosePlan(pickTemplate)}>
    <div class="stack">
    {#if directPick && restCategories.includes(labels[which])}
      {@const hasWorkout=selected.some(r=>category(r.body)===which)}
      {@const allDay=!selected.length && profile.rest.includes(day)}
      {@const marked=allDay || !!profile.restByCategory?.[labels[which]]?.includes(day)}
      <SwitchRow icon={Moon} label="Rest day" accessibleName={labels[which]+' rest day'}
        checked={marked && !hasWorkout} disabled={busy || hasWorkout || allDay}
        hint={hasWorkout ? 'Move or remove the workout first.'
          : allDay ? 'Remove the full rest day on Home first.' : fmt(day)}
        onclick={()=>submit([{...key(base),body:toggleCategoryRest(profile,labels[which],day)}])} />
    {/if}
    {#if which===3}
      <button class="choice" on:click={()=>openDaily()}><Pill/><span>Daily supplements<small>Five windows · {profile.daily.repeat}</small></span><ChevronRight/></button>
      <button class="choice" on:click={()=>beginWell('Supplement',null,pickTemplate)}><Plus/>Separate supplement list</button>
      <button class="choice" on:click={()=>{close();coverageOpen=true}} aria-label="Nutrient coverage"><ChartNoAxesCombined/><span>Nutrient coverage<small>Food, supplements and FDA Daily Values</small></span></button>
      <button class="choice" on:click={()=>historyOpen=true}><Pill/><span>Supplement history<small>Intake and regimen changes</small></span></button>
    {:else if which===5||which===2}
      <button class="choice" on:click={()=>beginWell(which===5?'Meditation':'Journal',null,pickTemplate)}><Plus/>{which===5?'Meditation':'Journal entry'}</button>
    {:else if which===recoveryCategory}
      {#each recoveryOptions as option}
        <button class="choice" on:click={()=>{close();create(pickTemplate,freshRecovery(option))}}><Plus/>{recoveryName(option)}</button>
      {/each}
    {:else}
      {#each (which===4?cardio:which===1?mobility:['Strength']) as kind}
       <button class="choice" on:click={()=>{close();create(pickTemplate,fresh(kind))}}><Plus/>{kind==='Strength'?'New strength session':kind==='Stretch Session'?'Stretch':kind}</button>
      {/each}
    {/if}
    {#if !pickTemplate}
      {@const matches=templates.filter(t=>category(t.body)===which)}
      {@const routinesHere=routines.filter(t=>category(t)===which)}
      {#if matches.length||routinesHere.length}<h3>From a template</h3>{/if}
      {#each matches as t}
       <button class="choice" on:click={()=>{close();create(false,t.body)}}><Layers/><span>{t.body.title}<small>{t.body.minutes} min</small></span><ChevronRight/></button>
      {/each}
      {#each routinesHere as r}
       <button class="choice" on:click={()=>beginWell(r.type,r)}><Layers/>{r.title}</button>
      {/each}
    {/if}
    </div>
   </Modal>
  {:else if show === "peek"}
    <Modal title={editWell.title} {close}>
      <p>
        {editWell.type} · {editWell.time}
        {editWell.type === "Meditation" ? editWell.minutes + " min" : ""}
      </p>
      <p>{editWell.text}</p>
      {#if editWell.items}<p>{editWell.notes}</p>{/if}
      <button
        class="bright"
        on:click={() => beginWell(editWell.type, editWell)}
      >
        Schedule
      </button>
    </Modal>
  {:else if show === "oura"}
    <OuraPreview {close} view={ouraView} busy={ouraBusy} error={ouraMessage}
      start={() => connectOura(false)} clear={() => { ouraView = null; close(); }}/>
  {:else if show === "ouraNight" && ouraNight}
    <Modal title="Oura sleep" {close}>
      <OuraNight night={ouraNight} expanded/>
    </Modal>
  {:else if show === "sleep"}
    <SleepEditor draft={editWell} {today} {close} {submit} {busy} {error} remove={erase}/>
  {:else if show === "well"}
    <WellEditor afterJournal={async date=>{day=date;page=0;await refresh()}} draft={editWell} windows={page===6 ? logRows : well} {close} {submit} {busy} {error} {base} />
  {:else if show === "custom"}
    <Modal title="Add exercise" {close}>
      <form
        class="stack"
        on:submit|preventDefault={() => {
          if (
            [...profile.custom, ...catalog].some(
              (e) => e.name.toLowerCase() === custom.name.trim().toLowerCase(),
            )
          ) {
            error = "This exercise already exists.";
            return;
          }
          submit([
            {
              ...key(base),
              body: { ...profile, custom: [...profile.custom, custom] },
            },
          ]);
        }}
      >
        <label>
          Name<input required maxlength="120" bind:value={custom.name} />
        </label>
        <label>
          Equipment<input
            required
            maxlength="120"
            bind:value={custom.equipment}
          />
        </label>
        <label>
          Group<select bind:value={custom.group}>
            {#each bodyGroups as g}<option>{g}</option>{/each}
          </select>
        </label>
        <label>
          Measure<select bind:value={custom.mode}>
            <option>reps</option><option>min</option><option>sec</option>
          </select>
        </label>
        <label>
          Exercise guide or video URL<input
            type="url"
            pattern="https://.*"
            bind:value={custom.video}
          />
        </label>
        <p>{error}</p>
        <button class="bright" disabled={busy}>Save exercise</button>
      </form>
    </Modal>
  {/if}
  {#if show === "groups"}<Modal title={exerciseName} {close}>
      <p>
        Show this exercise in additional groups. Every group uses the same
        history and weight records.
      </p>
      {#each bodyGroups.filter((g) => g !== [...catalog, ...profile.custom].find((x) => x.name === exerciseName)?.group) as g}
        <label class="row">
          <input type="checkbox" bind:group={groups} value={g} />{g}
        </label>
      {/each}
      <button
        class="bright"
        disabled={busy}
        on:click={() =>
          submit([
            {
              ...key(base),
              body: {
                ...profile,
                groupOverrides: {
                  ...profile.groupOverrides,
                  [exerciseName]: groups,
                },
              },
            },
          ])}
      >
        Save groups
      </button>
    </Modal>{/if}
  {#if clip}<Video
      name={clip.name}
      play={clip.play}
      history={!draft && !preview ? reveal : null}
      custom={profile.custom.find((e) => e.name === clip.name)}
      close={() => (clip = "")}
    />{/if}
  {#if msg}<div class="notice" role="status">{msg}</div>{/if}
{/if}
