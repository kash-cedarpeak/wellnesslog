<script>
  import { request, download } from "./api.js";
  import OuraNight from "./OuraNight.svelte";
  export let link, night, connect, reload, removed, expanded, busy;
  let working = false, deleting = false, message = "";
  const warnings = {
    wait: "Wait 30 seconds between syncs.",
    busy: "A sync is already in progress. Please try again shortly.",
    revoked: "Oura authorization expired. Reconnect to start again.",
    limited: "Oura’s request limit was reached. Sync will retry later.",
    permission: "Check Daily access in Oura and reconnect.",
    forbidden: "Oura denied sleep access. Check your permissions and membership.",
    key: "The server could not open the saved connection. Contact the site owner.",
  };
  async function exportSleep() {
    working = true;
    try {
      const data = await request("oura/sleep?from=0001-01-01&to=9999-12-31");
      if (data.connected) download("oura-sleep.json", JSON.stringify(data.days, null, 2));
      else message = "Reconnect to Oura to see new sleep.";
    } catch {
      message = "Could not download saved sleep. Try again.";
    } finally {
      working = false;
    }
  }
  async function update(disconnect) {
    if (working) return;
    working = true;
    message = "";
    try {
      const result = await request(disconnect ? "oura/disconnect" : "oura/sync", {});
      if (result.problem) {
        message = warnings[result.problem] || "Sync failed. Saved sleep is unchanged.";
      } else if (disconnect) {
        removed();
        return;
      } else {
        message = "Sync complete.";
      }
      await reload();
    } catch {
      message = "Could not confirm the change. Reload and try again.";
    } finally {
      deleting = false;
      working = false;
    }
  }
</script>

<section class="stack">
  {#if link.failed}
    <p role="alert">Could not load the Oura connection.</p>
    <button class="outline" on:click={() => reload()}>Retry</button>
  {:else if link.connected}
    <h3>Sleep sync</h3>
    <small>{link.synced ? "Last synced " + new Date(link.synced).toLocaleString() : "Waiting for the first sync"} · Every 30 minutes</small>
    {#if link.problem}
      <p role="alert">{warnings[link.problem] || "The last sync failed. Previously saved sleep is unchanged."}</p>
    {/if}
    {#if night}<OuraNight {night} {expanded}/>{:else}<small>No saved Oura sleep for the selected day.</small>{/if}
    {#if deleting}
      <p>Stop syncing and permanently delete this connection and all saved Oura sleep? Manual entries will stay. You can also revoke permission in Oura.</p>
      <button class="outline" disabled={working} on:click={() => deleting = false}>Keep connection</button>
      <button class="outline" disabled={working} on:click={() => update(true)}>Disconnect and delete Oura sleep</button>
    {:else}
      <button class="bright" disabled={working} on:click={() => update(false)}>{working ? "Syncing…" : "Sync now"}</button>
      <div class="row wrap">
        <button disabled={working} on:click={exportSleep}>Download Oura sleep</button>
        <button disabled={working} on:click={() => deleting = true}>Disconnect Oura</button>
      </div>
    {/if}
  {:else}
    <h3>Sync sleep and naps</h3>
    <p>Sync your ring in Oura first. Allow Daily access only to save sleep periods, stage estimates and scores. WellnessLog checks the last seven days every 30 minutes, even when you’re signed out. Manual sleep stays separate.</p>
    <p>WellnessLog saves encrypted access tokens on the server. Disconnect here to stop syncing and delete saved Oura sleep.</p>
    <button class="bright" disabled={busy} on:click={() => connect(true)}>Connect and sync sleep</button>
  {/if}
  {#if message}<p role="status">{message}</p>{/if}
</section>
<style>
  section { padding-bottom: 1rem; border-bottom: 1px solid var(--edge); gap:.7rem; }
</style>
