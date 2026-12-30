<script>
  import { amazonLink, brandSuggestions } from "./brands.js";

  let { name } = $props();
  const products = $derived((brandSuggestions[name] ?? [])
    .map(item => ({ ...item, href: amazonLink(item.asin) }))
    .filter(item => item.href));
</script>

{#if products.length}
  <section class="guideText" aria-label="Brand suggestions">
    <h3>Brand suggestions</h3>
    <ul>
      {#each products as item (item.asin)}
        <li>
          <div class="brandLine">
            <a href={item.href} target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"
              aria-label={`${item.brand} · ${item.product} on Amazon US (opens in a new tab)`}>{item.brand}</a>
            <span>{item.strength?.replace(/(\d) (g|mg|mcg|IU|FU)\b/g, "$1\u00a0$2") ?? "Check your bottle"}</span>
          </div>
          <small>{item.product}</small>
        </li>
      {/each}
    </ul>
    <small>Check the label for serving size and ingredients. Ratings don’t establish safety or effectiveness.</small>
  </section>
{/if}

<style>
  ul { list-style: none; margin: 5px 0; padding: 0; }
  li { padding: 10px 0; }
  li + li { border-top: 1px solid var(--edge); }
  .brandLine {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 10px;
    line-height: 1.5;
    font-size: .94rem;
    overflow-wrap: anywhere;
  }
  a {
    padding: 5px 0;
    margin: -5px 0;
    font-weight: 600;
    color: var(--accent);
    text-underline-offset: 3px;
    text-decoration-thickness: 1px;
  }
  a:is(:hover,:focus-visible) { text-decoration-thickness: 2px; }
  .brandLine span { font-size: .88rem; font-weight: 500; text-wrap: pretty; }
  small { display: block; line-height: 1.45; font-size: .85rem; color: var(--sub); }
</style>
