<script>
  // The colors a recipe wears. Automatic by default -- Gourmet reads them off
  // the title, the categories and a few telling ingredients -- and otherwise
  // one of the same designed palettes. Every choice shows its own swatch, so
  // a palette is picked by how it looks; the name is there to type to. The
  // palettes the recipe's own words match come first, best first; then the
  // rest, alphabetically.
  import { DropdownMenu, Text } from "contain-css-svelte";
  import { palettes, automaticName, isPalette, matchingNames } from "../app/palettes.js";

  /** @type {{ recipe: object, value?: string, onchange: (name: string) => void }} */
  let { recipe, value = "", onchange } = $props();

  const automatic = $derived(automaticName(recipe));
  const chosen = $derived(isPalette(value) ? value : "");
  const colorOf = (name) => palettes.find((p) => p.name === name)?.color ?? {};
  const shown = $derived(colorOf(chosen || automatic));
  const matches = $derived(matchingNames(recipe));
  const others = $derived(
    palettes.map((p) => p.name).filter((n) => !matches.includes(n)).sort((a, b) => a.localeCompare(b)),
  );
</script>

{#snippet swatch(color)}
  <span class="palette-swatch" aria-hidden="true"
    style="--swatch-bg: {color.bg}; --swatch-accent: {color.accent ?? color.fg};"></span>
{/snippet}

{#snippet choice(name, label, color)}
  <li>
    <button type="button" role="menuitemradio" aria-checked={chosen === name}
      class="palette-choice" onclick={() => onchange(name)}>
      {@render swatch(color)}<span>{label}</span>
    </button>
  </li>
{/snippet}

<DropdownMenu class="palette-chooser" aria-label="Colors">
  {#snippet label()}
    <span class="palette-choice">{@render swatch(shown)}<span>{chosen || `Automatic (${automatic})`}</span></span>
  {/snippet}
  {@render choice("", `Automatic (${automatic})`, colorOf(automatic))}
  {#each matches as name (name)}
    {@render choice(name, name, colorOf(name))}
  {/each}
  <li role="separator" class="palette-divider"></li>
  {#each others as name (name)}
    {@render choice(name, name, colorOf(name))}
  {/each}
</DropdownMenu>
{#if chosen}
  <p class="palette-note"><Text muted>This recipe keeps the {chosen} palette whatever it is called.</Text></p>
{:else}
  <p class="palette-note"><Text muted>Chosen from the recipe itself, and it changes as the recipe does.</Text></p>
{/if}
