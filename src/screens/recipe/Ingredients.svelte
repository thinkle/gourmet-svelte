<script>
  import { Surface, Text } from "contain-css-svelte";
  import Ingredients from "./Ingredients.svelte";
  // Every measure of an ingredient, scaled, with its unit named for the number:
  // the first on the amount's line, each other one on a quieter line below it.
  // Each carries a full name and a short one ("tablespoons", "tbsp"); the
  // list's own width picks which shows (gourmet.css, "Ingredient list").
  import { measureParts } from "../../utils/formatMeasure.js";
  import { findRecipe, isRef } from "../../app/shoppingList.js";
  // "1 large egg" doubled reads "2 large eggs", when the noun is one we know.
  import { itemText } from "../../app/itemNumber.js";
  let { recipes = [], onopen, list, mult = 1, active = null, onpick } = $props();
</script>

<ul class="ingredients">
  {#each list ?? [] as ing}
    {#if ing?.ingredients}
      <li class="group">
        <h4>{ing.text}</h4>
        <Ingredients list={ing.ingredients} {mult} {active} {onpick} {recipes} {onopen} />
      </li>
    {:else if ing}
      {@const target = isRef(ing) ? findRecipe(recipes, ing.reference) : null}
      {@const parts = measureParts(ing.amount, ing.altAmounts, mult)}
      <li>
        {#if target && onopen}
        <Surface as="button" type="button" class={["ingredient", "linked-recipe"]}
          aria-label="Open recipe {ing.text || target.title}" onclick={() => onopen(target)}>
          <span class="amount"><Text primary={mult !== 1}>{@render measures(parts)}</Text></span>
          <span class="item">{itemText(ing.text, ing.amount, mult) || target.title}</span>
        </Surface>
        {:else if isRef(ing)}
        <div class="ingredient">
          <span class="amount">{@render measures(parts)}</span>
          <span class="item">{ing.text || "Linked recipe"} <Text muted>(recipe unavailable)</Text></span>
        </div>
        {:else if onpick}
        <Surface as="button" colorRole={active === ing.text ? "note" : null} type="button" class={["ingredient", active === ing.text && "active"]}
          data-ingredient={ing.text} aria-pressed={active === ing.text} onclick={() => onpick(ing.text)}>
          <span class="amount"><Text primary={mult !== 1}>{@render measures(parts)}</Text></span>
          <span class="item">{itemText(ing.text, ing.amount, mult)}</span>
        </Surface>
        {:else}
        <div class="ingredient">
          <span class="amount">{@render measures(parts)}</span>
          <span class="item">{itemText(ing.text, ing.amount, mult)}</span>
        </div>
        {/if}
      </li>
    {/if}
  {/each}
</ul>

{#snippet measures(parts)}{#each parts as m, i}<span class={i ? "alt" : "first"}>{i ? "(" : ""}<span class="unit-long">{m.long}</span><span class="unit-short">{m.short}</span>{i ? ")" : ""}</span>{" "}{/each}{/snippet}
