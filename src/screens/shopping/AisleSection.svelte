<script>
  import { Accordion } from "contain-css-svelte";
  import AisleIcon from "./AisleIcon.svelte";
  import { aisleKind, aisleName } from "./aisleKinds.js";

  let { name, showHeading = true, total = 0, left = 0, children } = $props();
  const kind = $derived(aisleKind(name));
</script>

<section class={kind ? `shopping-aisle themed-aisle aisle-${kind}` : "shopping-aisle"}>
  {#if showHeading}
    <Accordion class="aisle-accordion" highlanderMode={false}>
      <details class="aisle-disclosure" open>
        <summary class="aisle-heading">
          <h4>{#if kind}<AisleIcon {kind} />{/if}{aisleName(name)}</h4>
          {#if total}
            <span class="aisle-count" aria-label="{left} of {total} {total === 1 ? 'item' : 'items'} still to buy">
              {left ? `${left} of ${total} left` : `All ${total} crossed off`}
            </span>
          {/if}
        </summary>
        {@render children?.()}
      </details>
    </Accordion>
  {:else}
    {@render children?.()}
  {/if}
</section>
