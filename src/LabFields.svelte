<script>
  let { row = $bindable() } = $props();
</script>

<label>
  Test name<input
    required
    maxlength="80"
    list="knownTests"
    placeholder="e.g. LDL cholesterol"
    bind:value={row.name}
  />
</label>
<div class="measure">
  <label>
    Result<input
      required
      maxlength="32"
      inputmode="decimal"
      bind:value={row.value}
    />
  </label>
  <label>
    Unit<input placeholder="e.g. mg/dL" maxlength="32" bind:value={row.unit} />
  </label>
</div>
<label>
  Notes<textarea
    rows="2"
    maxlength="500"
    placeholder="Reference range, source or context"
    bind:value={row.note}></textarea>
</label>

<style>
  .measure {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
</style>
