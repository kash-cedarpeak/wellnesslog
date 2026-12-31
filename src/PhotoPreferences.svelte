<script>
  import {preference,pointsTo} from "./photoPreferences.js";
  let {matches,row=null,commit,disabled}=$props();
  const current=$derived(row&&preference(row));
  const previous=$derived(current&&matches.find(p=>p.query===current.query));
  const checked=$derived(pointsTo(previous,current));
  const target=p=>p.type==="usda"?"USDA "+p.id:p.name+(p.restaurant?" · "+p.restaurant:"");
</script>

{#if current}
  <div class="remember">
    <label>
      <input type="checkbox" {disabled} {checked} onchange={e=>{
        const save=e.currentTarget.checked;
        e.currentTarget.checked=checked;
        commit(current,save);
      }}/>
      Remember this match
    </label>
    <small>{checked?"Saved to your profile. Uncheck to forget.":previous?"Replaces "+target(previous)+" in your profile.":"Saves the match now, without the portion or photo."}</small>
  </div>
{:else if !row && matches.length}
  <details>
    <summary>Remembered matches ({matches.length})</summary>
    {#each matches as ref}
      <div class="entry">
        <span>{ref.query}<small>{target(ref)}</small></span>
        <button class="green" aria-label={"Forget "+ref.query} {disabled} onclick={()=>commit(ref,false)}>Forget</button>
      </div>
    {/each}
  </details>
{/if}

<style>
  label,.entry{display:flex;align-items:center;gap:9px;font-size:.9rem}
  .remember{margin-top:5px}
  input{accent-color:var(--accent);width:17px;height:17px}
  small{color:var(--sub);display:block;margin-top:4px}
  summary{color:var(--accent);cursor:pointer}
  .entry{justify-content:space-between;border-bottom:1px solid var(--edge);padding:9px 0;overflow-wrap:anywhere}
</style>
