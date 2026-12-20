<script>
  import { Button, Container, Inline, Page, Surface, Text } from "contain-css-svelte";
  import { onMount } from "svelte";
  import AmountInput from "../../components/AmountInput.svelte";
  import { prepare, recipeRole } from "../../app/lib.js";
  import { bodyHtml, scaleAmounts } from "../../app/recipeText.js";
  import { fetchSharedRecipe, publicSources } from "../../app/sharedRecipe.js";
  import IngredientSheet from "../recipe/IngredientSheet.svelte";
  import Ingredients from "../recipe/Ingredients.svelte";
  import RecipeHero from "../recipe/RecipeHero.svelte";

  let { id, token } = $props();
  let recipe = $state(null);
  let status = $state(id ? "loading" : "unavailable");
  let mult = $state(1);
  let controller;
  let listEl = $state();
  let listOnScreen = $state(true);
  let sheetOpen = $state(false);

  $effect(() => {
    if (!listEl) return;
    const observer = new IntersectionObserver(([entry]) => {
      listOnScreen = entry.isIntersecting;
      if (listOnScreen) sheetOpen = false;
    }, { threshold: 0.05 });
    observer.observe(listEl);
    return () => observer.disconnect();
  });

  async function load() {
    if (!id) return;
    controller?.abort();
    const request = new AbortController();
    controller = request;
    status = "loading";
    try {
      const record = await fetchSharedRecipe(id, request.signal, token);
      if (request.signal.aborted) return;
      recipe = record && prepare({ ...record, sources: publicSources(record.sources) });
      status = recipe ? "ready" : "unavailable";
    } catch {
      if (!request.signal.aborted) status = "error";
    }
  }

  onMount(() => {
    load();
    return () => controller?.abort();
  });
</script>

{#snippet ingredientList(close)}
  <Inline wrap="wrap">
    <h2>Ingredients</h2>
    <span class="multiplier"><AmountInput bind:value={mult} label="Multiply the recipe by" /></span>
    {#if close}<button type="button" class="sheet-close" aria-label="Hide ingredients" onclick={close}>×</button>{/if}
  </Inline>
  <Ingredients list={recipe.ingredients} {mult} />
{/snippet}

<svelte:head>
  <title>{recipe ? `${recipe.title} — Gourmet` : "Shared recipe — Gourmet"}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<Page>
  <Container maxWidth="65rem" height="auto">
    {#if recipe}
      <Surface class="recipe-view shared-recipe" style={recipeRole(recipe.color)}>
        <article>
          <RecipeHero {recipe} bind:mult />
          <div class="shared-recipe-columns">
            {#if recipe.flat.length}
              <section aria-label="Ingredients" class="shared-recipe-ingredients" bind:this={listEl}>
                {@render ingredientList()}
              </section>
            {/if}
            {#if recipe.text?.length}
              <section aria-label="Directions" class="recipe-prose">
                {#each recipe.text as block}
                  {#if block.header}<h2>{block.header}</h2>{/if}
                  {@html scaleAmounts(bodyHtml(block.body), mult)}
                {/each}
              </section>
            {/if}
          </div>
        </article>
        {#if recipe.flat.length}
          <IngredientSheet {listOnScreen} bind:sheetOpen children={ingredientList} />
        {/if}
      </Surface>
    {:else if status === "loading"}
      <p role="status">Loading shared recipe…</p>
    {:else if status === "unavailable"}
      <h1>Recipe unavailable</h1>
      <p>This link is invalid or the recipe is no longer shared.</p>
    {:else}
      <h1>Could not load this recipe</h1>
      <p><Text muted>Check your connection and try again.</Text></p>
      <Button onclick={load}>Try again</Button>
    {/if}
  </Container>
</Page>
