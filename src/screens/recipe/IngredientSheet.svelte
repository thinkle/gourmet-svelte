<script>
  import { fly, scale } from "svelte/transition";
  import { Surface } from "contain-css-svelte";

  let { listOnScreen, sheetOpen = $bindable(false), sheetEl = $bindable(), children } = $props();
</script>

{#if !listOnScreen && !sheetOpen}
  <button type="button" class="fab" aria-label="Show ingredients" onclick={() => (sheetOpen = true)}
    in:scale={{ duration: 180, start: 0.6 }} out:scale={{ duration: 120, start: 0.6 }}>
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M4 6.5h2M4 12h2M4 17.5h2M9 6.5h11M9 12h11M9 17.5h11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  </button>
{/if}
{#if sheetOpen}
  <aside class="sheet" aria-label="Ingredients" bind:this={sheetEl} transition:fly={{ y: 320, duration: 220, opacity: 1 }}>
    <Surface class="sheet-surface">{@render children(() => (sheetOpen = false))}</Surface>
  </aside>
{/if}
