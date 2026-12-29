<script>
  let {
    icon: Icon, label, hint, checked, disabled, onclick,
    accessibleName = label,
  } = $props();
  const hintId = $props.id();
</script>

<button type="button" role="switch" class="choice"
  aria-label={accessibleName} aria-checked={checked} aria-describedby={hint ? hintId : undefined}
  {disabled} {onclick}>
  <Icon />
  <span>{label}{#if hint}<small id={hintId}>{hint}</small>{/if}</span>
  <span class="track" aria-hidden="true"></span>
</button>

<style>
  .choice .track {
    display: flex;
    align-items: center;
    flex: 0 0 42px;
    height: 24px;
    border-radius: 20px;
    background: var(--sub);
    margin-left: auto;
    padding: 3px;
  }
  .track::after {
    content: "";
    width: 18px;
    height: 18px;
    background: var(--panel);
    border-radius: 50%;
  }
  [aria-checked="true"] .track {
    background: var(--accent);
    justify-content: flex-end;
  }
</style>
