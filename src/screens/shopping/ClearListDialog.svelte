<script>
  // "Clear the list": take the recipes off it, the hand-added items you have
  // crossed off, the hand-added items you have not, or any mix. Each group is
  // a checkbox; recipes and crossed-off items start ticked, items still to
  // buy do not, so the usual answer ("clear what I bought") is one click and
  // anything else is still possible. Groups with nothing in them are not
  // shown. Nothing remembered for every list (pantry, aisles, renames) is
  // touched.
  import { untrack } from "svelte";
  import { Inline, Button, Checkbox, Text } from "contain-css-svelte";

  let { recipes = [], items = [], onclear, oncancel, clearing = false, error = null } = $props();

  const done = $derived(items.filter((item) => item.crossedOff));
  const open = $derived(items.filter((item) => !item.crossedOff));

  // Each opening mounts a fresh dialog; the boxes start as the list was at that moment.
  let takeRecipes = $state(untrack(() => recipes.length > 0));
  let takeDone = $state(untrack(() => items.some((item) => item.crossedOff)));
  let takeOpen = $state(false);

  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const recipeLabel = $derived(count(recipes.length, "recipe"));
  const doneLabel = $derived(`${count(done.length, "item")} you added and crossed off`);
  const openLabel = $derived(`${count(open.length, "item")} you added and haven't crossed off`);
  const itemCount = $derived((takeDone ? done.length : 0) + (takeOpen ? open.length : 0));
  const chosen = $derived([
    takeRecipes && recipes.length ? recipeLabel : null,
    itemCount ? count(itemCount, "item") : null,
  ].filter(Boolean));

  // Long lists are summarised: the first few names, then how many are left.
  const SHOWN = 5;
  const names = (list) => {
    const shown = list.slice(0, SHOWN).join(", ");
    return list.length > SHOWN ? `${shown}, and ${list.length - SHOWN} more` : shown;
  };

  function clear(event) {
    event.preventDefault();
    if (clearing || !chosen.length) return;
    onclear({
      recipes: takeRecipes && recipes.length > 0,
      crossedOff: takeDone && done.length > 0,
      notCrossedOff: takeOpen && open.length > 0,
    });
  }
</script>

<form class="shopping-clear" onsubmit={clear}>
  <fieldset disabled={clearing}>
    <h3>Clear the shopping list?</h3>

    {#if recipes.length}
      <div class="shopping-clear-group">
        <Checkbox bind:checked={takeRecipes} aria-label="Remove {recipeLabel}"><strong>Remove {recipeLabel}</strong></Checkbox>
        <p><small><Text muted>{names(recipes.map((recipe) => recipe.title))}</Text></small></p>
      </div>
    {/if}

    {#if done.length}
      <div class="shopping-clear-group">
        <Checkbox bind:checked={takeDone} aria-label="Remove {doneLabel}"><strong>Remove {doneLabel}</strong></Checkbox>
        <p><small><Text muted>{names(done.map((item) => item.text))}</Text></small></p>
      </div>
    {/if}

    {#if open.length}
      <div class="shopping-clear-group">
        <Checkbox bind:checked={takeOpen} aria-label="Remove {openLabel}"><strong>Remove {openLabel}</strong></Checkbox>
        <p><small><Text muted>{names(open.map((item) => item.text))}</Text></small></p>
      </div>
    {/if}

    <p class="shopping-clear-hint"><Text muted>Pantry items, aisles and item names are remembered, whatever you clear.</Text></p>
    {#if error}<p role="alert"><Text warning>Could not clear the list: {error}</Text></p>{/if}

    <!-- Forward is to the right: Cancel, then Clear. -->
    <Inline wrap="wrap" justify="end">
      <Button type="button" onclick={oncancel}>Cancel</Button>
      <Button primary type="submit" disabled={!chosen.length}>
        {clearing ? "Clearing…" : chosen.length ? `Clear ${chosen.join(" and ")}` : "Clear"}
      </Button>
    </Inline>
  </fieldset>
</form>
