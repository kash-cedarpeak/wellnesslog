<script>
  import { request, download } from "./api.js";
  import { ouraScopes } from "./oura.js";
  import Check from "@lucide/svelte/icons/check";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Download from "@lucide/svelte/icons/download";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";

  export let link, connect, reload, removed, busy, message, preview, hasReport, home;
  const status = { ok: "Synced", empty: "No records", incomplete: "Incomplete" };
  let working = "", deleting = false, notice = "";
  const warnings = {
    metrics: "Sleep synced. Some other data was unavailable.",
    wait: "Wait 30 seconds between syncs.",
    busy: "A sync is already in progress. Please try again shortly.",
    revoked: "Oura authorization expired. Reconnect to start again.",
    limited: "Oura’s request limit was reached. Sync will retry later.",
    permission: "Check Daily access in Oura and reconnect.",
    forbidden: "Oura denied sleep access. Check your permissions and membership.",
    key: "The server could not open the saved connection. Contact the site owner.",
  };
  async function exportData() {
    working = "export";
    try {
      const data = await request("oura/sleep?from=0001-01-01&to=9999-12-31&metrics=1");
      if (data.connected) download("oura-data.json", JSON.stringify({ sleep: data.days, metrics: data.metrics }, null, 2));
      else notice = "Reconnect to Oura to see new sleep.";
    } catch {
      notice = "Could not download Oura data. Try again.";
    } finally {
      working = "";
    }
  }
  async function update(disconnect) {
    if (working) return;
    working = disconnect ? "delete" : "sync";
    notice = "";
    try {
      const result = await request(disconnect ? "oura/disconnect" : "oura/sync", {});
      if (result.problem) {
        notice = warnings[result.problem] || "Sync failed. Saved sleep is unchanged.";
      } else if (disconnect) {
        removed();
        notice = "Oura disconnected. Manual entries are unchanged.";
        return;
      } else {
        notice = "Sync complete.";
      }
      await reload();
    } catch {
      notice = "Could not confirm the change. Reload and try again.";
    } finally {
      deleting = false;
      working = "";
    }
  }
  $: disabled = busy || !!working;
</script>

<div class="integration stack">
  <button class="back" on:click={home}><ChevronLeft/>Home</button>
  <section class="panel stack">
    {#if !link}
      <h2>One-time access test</h2>
      <p>Check what your ring can share. This installation does not save Oura data.</p>
      <button class="bright" disabled={disabled} on:click={preview}>{hasReport ? "View access report" : "Preview Oura data"}</button>
    {:else if link.failed}
      <p role="alert">Could not load the Oura connection.</p>
      <button class="outline" disabled={disabled} on:click={() => reload()}>Retry</button>
    {:else if link.connected}
      <h2 class="connected"><Check/>Connected to Oura</h2>
      <div class="sync">
        <div>
          <strong>{link.expanded ? "Automatic sync" : "Sleep and naps"} · Every 30 minutes</strong>
          <small>{link.synced ? "Last synced " + new Date(link.synced).toLocaleString() : "Waiting for the first sync"}</small>
        </div>
        <button class="bright" disabled={disabled || deleting} on:click={() => update(false)}>
          <RefreshCw/>{working === "sync" ? "Syncing…" : "Sync now"}
        </button>
      </div>
      {#if link.problem}
        <p role="alert">{warnings[link.problem] || "The last sync failed. Previously saved data is unchanged."}</p>
      {/if}
      {#if link.expanded}
        <h3>Data access</h3>
        <ul>
          {#each Object.entries(ouraScopes) as [scope, label]}
            <li>{label}<small class:warn={link.coverage?.[scope] === "incomplete"}>
              {link.scopes?.includes(scope) ? status[link.coverage?.[scope]] || "Pending" : "Not granted"}
            </small></li>
          {/each}
        </ul>
      {:else}
        <p>You’re syncing sleep only. You can add activity, readiness, heart rate, workouts, tags, sessions, blood oxygen, stress and heart health. Your saved sleep stays in place.</p>
      {/if}
    {:else}
      <h2>Sync your ring</h2>
      <p>Sync your ring in the Oura app first. Allow Daily for sleep, naps, activity and readiness. Choose whether to include heart rate, workouts, tags, sessions, blood oxygen, stress and heart health.</p>
      <p>WellnessLog saves the selected data every 30 minutes, even when you’re signed out. Access tokens are encrypted. Disconnect here to delete imported data. Manual entries stay separate.</p>
      <button class="bright" disabled={disabled} on:click={connect}>{busy ? "Connecting…" : "Connect Oura"}</button>
    {/if}
    {#if message}<p role="alert">{message}</p>{/if}
    {#if notice}<p role="status">{notice}</p>{/if}
  </section>
  {#if link?.connected}
    <section class="panel stack">
      {#if deleting}
        <h3>Disconnect Oura?</h3>
        <p>Stop syncing and permanently delete this connection and all imported Oura data? Manual entries will stay. You can also revoke permission in Oura.</p>
        <button disabled={disabled} on:click={() => deleting = false}>Keep connection</button>
        <button class="outline warn" disabled={disabled} on:click={() => update(true)}>Disconnect and delete Oura data</button>
      {:else}
        <h3>Manage connection</h3>
        <p>Use the same Oura account to update permissions. Changes apply to future syncs. Previously saved data stays until you disconnect.</p>
        <div class="row wrap">
          <button class="outline" disabled={disabled} on:click={connect}>{busy ? "Connecting…" : link.expanded ? "Update permissions" : "Add more Oura data"}</button>
          <button disabled={disabled} on:click={exportData}><Download/>Download Oura data</button>
        </div>
        <button class="warn" disabled={disabled} on:click={() => deleting = true}>Disconnect Oura</button>
      {/if}
    </section>
  {/if}
</div>
<style>
  .integration { max-width: 46rem; gap: 1rem; }
  .panel { gap: 1rem; }
  h2,h3,ul,p { margin: 0; }
  h2 { font-size: 1.22rem; }
  p,small { color: var(--sub); line-height: 1.5; }
  .back { justify-self: start; align-self: start; }
  .connected { display: flex; align-items: center; gap: .45rem; color: var(--accent); }
  .sync,li { display:flex; justify-content:space-between; align-items:center; gap:.65rem; flex-wrap:wrap; }
  .sync small { display:block; margin-top:.25rem; }
  ul { padding:0; list-style:none; }
  li { padding:.55rem 0; border-top:1px solid var(--edge); }
  button { max-width:100%; height:auto; white-space:normal; }
  .warn, [role="alert"] { color:var(--danger, #ed896c); }
</style>
