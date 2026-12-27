<script>
  import { onMount } from "svelte";
  import Modal from "./Modal.svelte";
  import { request } from "./api.js";
  import { sleepDuration } from "./sleep.js";

  export let close, flush, mode = "";
  const scopes = {
    daily: "Daily", heartrate: "Heart rate", workout: "Workouts",
    tag: "Tags", session: "Sessions", spo2: "Blood oxygen",
    stress: "Stress", heart_health: "Heart health",
  };
  const labels = {
    daily_sleep: "Sleep score", sleep: "Sleep periods", daily_activity: "Activity",
    daily_readiness: "Readiness", heartrate: "Latest heart rate", workout: "Workouts",
    enhanced_tag: "Enhanced tags", tag: "Classic tags", session: "Sessions",
    daily_spo2: "Average SpO₂", daily_stress: "Daytime stress",
    daily_cardiovascular_age: "Cardiovascular age", vO2_max: "VO₂ max",
  };
  const statuses = {
    empty: "No records", unauthorized: "Authorization expired",
    forbidden: "Access denied", limited: "Rate limited", unsupported: "Request unsupported",
    unavailable: "Unavailable", partial: "Incomplete",
  };
  const readable = (r) => ["ok", "empty"].includes(r.status);
  const status = (r) => statuses[r.status] ?? (r.count === 1 ? "1 record" : r.count + " records");
  const duration = (seconds) => seconds == null ? "—" : sleepDuration(Math.round(seconds / 60)) || "0m";
  function latest(r) {
    const row = r.days?.reduce((best, d) => !best || d.day > best.day ? d : best, null);
    if (!row || !readable(r)) return "";
    const v = row.values;
    const metrics = {
      daily_activity: [v.steps, " steps"], daily_readiness: [v.score, "/100"],
      daily_sleep: [v.score, "/100"], heartrate: [v.bpm, " bpm"],
      daily_spo2: [v.spo2_percentage, "%"], daily_cardiovascular_age: [v.vascular_age, " years"],
      vO2_max: [v.vo2_max, " mL/kg/min"],
    };
    if (r.route === "daily_stress") return row.day + " · " + duration(v.stress_high) + " stressed · " + duration(v.recovery_high) + " restored";
    const [n, unit] = metrics[r.route] ?? [];
    return n == null ? "" : row.day + " · " + Math.round(n * 10) / 10 + unit;
  }

  let busy = mode === "oura-preview", report, nights = [], passed = 0, closed = false;
  let error = mode === "oura-cancelled" ? "Oura access was cancelled or expired. You can try again." : "";
  async function connect() {
    if (busy) return;
    busy = true;
    error = "";
    try {
      if (!(await flush())) {
        error = "Save your pending edits before connecting.";
        return;
      }
      if (closed) return;
      const { url } = await request("oura/start", {});
      if (!url.startsWith("https://developer.ouraring.com/authorize?")) throw Error();
      if (!closed) location.assign(url);
    } catch {
      error = "Could not start Oura authorization. Reload and try again.";
    } finally {
      busy = false;
    }
  }

  async function preview() {
    try {
      const result = await request("oura/preview", {});
      if (closed) return;
      if (result.problem) {
        error = result.problem === "expired" ? "Your preview expired. Connect again to start a new one." : "Oura could not confirm this connection. Please try again.";
        return;
      }
      const byRoute = Object.fromEntries(result.checks.flatMap(c => c.results ?? []).map(r => [r.route, r]));
      const longest = new Map();
      for (const { day, values } of byRoute.sleep?.days ?? []) {
        if (values.total_sleep_duration > (longest.get(day)?.total_sleep_duration ?? 0)) longest.set(day, values);
      }
      nights = [...longest].sort(([a], [b]) => b.localeCompare(a)).map(([day, v]) => ({
        day, v, score: byRoute.daily_sleep?.days?.find(d => d.day === day)?.values.score,
      }));
      passed = result.checks.filter(c => c.results?.length && c.results.every(readable)).length;
      report = result;
    } catch {
      error = "Could not load the Oura preview. Please reconnect.";
    } finally {
      busy = false;
    }
  }
  onMount(() => {
    if (mode === "oura-preview") preview();
    return () => { closed = true; };
  });
</script>

<Modal title="Oura preview" {close}>
  {#if report}
    <div>
      <small>{report.start} – {report.end} · UTC</small>
      <h3>{passed} of {report.checks.length} scopes readable</h3>
      <p>Empty results count as readable. Closing discards this preview. Your journal stays unchanged.</p>
    </div>
    {#if nights.length}
      <section>
        <h3>Sleep</h3>
        <small>Longest sleep period on each Oura day. Expand for stage estimates.</small>
        {#each nights as {day,v,score}}
          <details>
            <summary>{day} · <strong>{duration(v.total_sleep_duration)}</strong>{score == null ? "" : " · Score " + score}</summary>
            <div class="stages">
              <span>Deep {duration(v.deep_sleep_duration)}</span>
              <span>REM {duration(v.rem_sleep_duration)}</span>
              <span>Light {duration(v.light_sleep_duration)}</span>
              <span>Awake {duration(v.awake_time)}</span>
              {#if v.efficiency != null}<span>Efficiency {v.efficiency}%</span>{/if}
            </div>
          </details>
        {/each}
      </section>
    {/if}
    <section>
      <h3>Access report</h3>
      <small>Expand a scope to see record counts and the latest available measurements.</small>
      {#each report.checks as c}
        {@const results = c.results ?? []}
        {@const failed = results.find(r => !readable(r))}
        <details>
          <summary>
            <strong>{scopes[c.scope]}</strong>
            <span class:warn={!!failed || !results.length}>
              {#if !results.length}Not granted
              {:else if failed}{results.some(readable) ? "Partial access" : status(failed)}
              {:else}{results.some(r => r.count) ? "Readable" : "No records"}{/if}
            </span>
          </summary>
          {#each results as r}
            <div class="source">{labels[r.route]} · {status(r)}
              {#if latest(r)}<small>{latest(r)}</small>{/if}
            </div>
          {:else}
            <small>Oura did not grant this permission. No requests were made.</small>
          {/each}
        </details>
      {/each}
    </section>
    <button class="bright" on:click={close}>Close preview</button>
  {:else if busy}
    <p role="status">{mode === "oura-preview" ? "Checking access to your Oura data…" : "Connecting to Oura…"}</p>
  {:else}
    {#if error}<p role="alert">{error}</p>{/if}
    <h3>Preview the last seven days</h3>
    <p>Sync your ring in the Oura app first. On the next screen, choose which data to share with WellnessLog.</p>
    <p>Daily includes sleep, activity and readiness. You can also share heart rate, workouts, tags, sessions, blood oxygen, stress and heart health.</p>
    <p>This one-time check reads data through the server. It saves no entries or access tokens and won’t sync in the background. Close the preview to discard it.</p>
    <button class="bright" on:click={connect}>Continue to Oura</button>
  {/if}
</Modal>

<style>
  h3 { margin: .25rem 0; }
  details { border-bottom: 1px solid var(--edge); padding: .75rem 0; }
  summary { cursor: pointer; font-variant-numeric: tabular-nums; }
  summary span { margin-left: .45rem; font-size: .87rem; color: var(--sub); }
  .warn, [role="alert"] { color: var(--danger, #ed896c); }
  .stages { display: flex; flex-wrap: wrap; gap: .4rem 1rem; }
  .stages, .source, .source small { margin-top: .55rem; font-size: .92rem; }
  .source small { display: block; }
</style>
