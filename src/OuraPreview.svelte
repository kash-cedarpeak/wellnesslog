<script>
  import OuraNight from "./OuraNight.svelte";
  import Modal from "./Modal.svelte";
  import { duration, readable, ouraScopes as scopes } from "./oura.js";

  export let close, clear, start, view, busy, error;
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
  const status = (r) => statuses[r.status] ?? (r.count === 1 ? "1 record" : r.count + " records");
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

</script>

<Modal title="Oura preview" {close}>
  {#if view}
    {@const {report, nights, passed} = view}
    <div>
      <small>{report.start} – {report.end} · UTC</small>
      <h3>{passed} of {report.checks.length} scopes readable</h3>
      <p>Empty results count as readable. Your journal stays unchanged.</p>
      {#if view.connected}
        <small>Reopen this report in Oura Integration until you clear it or reload. This is a one-time check.</small>
      {/if}
    </div>
    {#if nights.length}
      <section>
        <h3>Sleep</h3>
        <small>Daily totals include confirmed naps. Expand for details.</small>
        {#each nights as item}
          <OuraNight night={item}/>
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
    {#if error}<p role="alert">{error}</p>{/if}
    <button class="bright" on:click={close}>Close preview</button>
    <button on:click={clear}>Clear preview</button>
  {:else if busy}
    <p role="status">Connecting to Oura…</p>
  {:else}
    {#if error}<p role="alert">{error}</p>{/if}
    <h3>One-time access test</h3>
    <p>Sync your ring in the Oura app first. On the next screen, choose which data to share with WellnessLog.</p>
    <p>Daily includes sleep, activity and readiness. You can also share heart rate, workouts, tags, sessions, blood oxygen, stress and heart health.</p>
    <p>This separate test saves no records or tokens. Its report stays in this tab until cleared or reloaded.</p>
    <button class="bright" on:click={start}>Continue to Oura</button>
  {/if}
</Modal>

<style>
  h3 { margin: .25rem 0; }
  details { border-bottom: 1px solid var(--edge); padding: .75rem 0; }
  summary { cursor: pointer; font-variant-numeric: tabular-nums; }
  summary span { margin-left: .45rem; font-size: .87rem; color: var(--sub); }
  .warn, [role="alert"] { color: var(--danger, #ed896c); }
  .source, .source small { margin-top: .55rem; font-size: .92rem; }
  .source small { display: block; }
</style>
