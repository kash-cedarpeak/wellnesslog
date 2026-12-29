<script>
  import LibrarySearch from "./LibrarySearch.svelte";
  import { labelUnit, savedLabel, suggestedAmount, withLabelUnit } from "./nutrition.js";

  let { name = $bindable(), amount = $bindable(), profile, otherItems,
    nameLabel = "Name", amountLabel = "Amount", captions = false } = $props();
  let automatic = $state(false);
  let label = $derived(savedLabel(profile.nutrition, name));
  let suggestion = $derived(suggestedAmount(label, otherItems));

  function setName(next) {
    name = next;
    if (automatic || !amount?.trim()) {
      amount = suggestedAmount(savedLabel(profile.nutrition, next), otherItems);
      automatic = true;
    }
  }

  function finishAmount() {
    if (!label) return;
    const text = amount?.trim();
    if (!text) {
      amount = suggestion;
      automatic = true;
    } else amount = withLabelUnit(text, label);
  }
</script>

<LibrarySearch label={nameLabel} caption={captions ? "Name" : ""}
  planned={profile.plannedSupplements} bind:value={()=>name, setName}/>
<label>
  {captions ? "Amount" : ""}
  <input aria-label={amountLabel} maxlength="100" bind:value={amount}
    placeholder={suggestion || (label ? "Enter " + labelUnit(label) + " count" : captions ? "e.g. 1 capsule" : "Amount")}
    oninput={()=>automatic=false} onblur={finishAmount}/>
</label>
