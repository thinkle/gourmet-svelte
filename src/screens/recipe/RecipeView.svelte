<script>
  // One open recipe. The ingredient list must never be out of reach.
  // Wide: ingredients and text side by side, each scrolling on its own.
  // Phone: one column that reads top to bottom; once the ingredients have
  // scrolled away, a floating button brings them back as a sheet over the
  // lower part of the screen, wherever you are in the text.
  import { tick, untrack } from "svelte";
  import { Button, SplitPane, Surface, Text } from "contain-css-svelte";
  import AmountInput from "../../components/AmountInput.svelte";
  import ShoppingIcon from "../../components/ShoppingIcon.svelte";
  import Ingredients from "./Ingredients.svelte";
  import IngredientSheet from "./IngredientSheet.svelte";
  import RecipeShareDialog from "../share/RecipeShareDialog.svelte";
  import RecipeHero from "./RecipeHero.svelte";
  import RecipeEditor from "./RecipeEditor.svelte";
  import { markIngredients, recipeRole } from "../../app/lib.js";
  import { bodyHtml, scaleAmounts } from "../../app/recipeText.js";
  import { markRecipeTimes } from "../../app/recipeTimerText.js";
  import { addRecipeTimer, recipeTimerDrawer } from "../../app/recipeTimers.svelte.js";
  import { prepareRecipeTimerSound } from "../../app/recipeTimerSound.js";
  import { countables, nounFor } from "../../app/countable.js";
  import { shopping, addRecipe } from "../../app/shopping.svelte.js";
  import { refFor, isRef } from "../../app/shoppingList.js";
  import { floatToFrac } from "../../utils/numbers.js";
  import { RecipeEdit } from "../../app/editState.svelte.js";
  /**
     recipe       the screen's prepared copy (for showing)
     stored       the stored record to edit (the raw row; a blank one for a new recipe)
     startEditing open straight into edit mode (a new recipe)
  */
  let { recipe, recipes = [], profile, onopen, stored, startEditing = false, suggestions = [], data, onsaved, ondeleted, onclose, ondirty } = $props();

  // Edit mode, in place: the editor replaces the view in this same tab. It
  // opens on the text block you were reading (`editAt`), so a thought while
  // reading step 4 lands you on step 4's block, not the top of the form.
  let edit = $state(null);
  let editAt = $state(null);
  const beginEdit = () => {
    editAt = readingBlock();
    edit = new RecipeEdit(stored(), { data });
  };
  // The text block nearest the top of the reading pane: the last one whose
  // top has passed the upper third of it. None while the title card shows.
  function readingBlock() {
    if (!textEl || heroOnScreen) return null;
    const line = textEl.getBoundingClientRect().top + textEl.clientHeight / 3;
    let at = null;
    for (const el of textEl.querySelectorAll("[data-block]")) {
      if (el.getBoundingClientRect().top <= line) at = Number(el.dataset.block);
    }
    return at;
  }
  if (untrack(() => startEditing)) beginEdit();
  $effect(() => ondirty?.(Boolean(edit?.dirty)));
  function endEdit() {
    edit = null;
    // A new recipe never saved has nothing to show: close its tab.
    if (startEditing && recipe.id == null) onclose?.();
  }

  let shareOpen = $state(false);
  const canShare = $derived(Boolean(recipe._id && profile?.email && profile.email === recipe.owner?.email));
  const openShare = $derived(canShare ? () => (shareOpen = true) : undefined);

  let mult = $state(1);
  // How many times this recipe is on the shopping list already (0 if not).
  const onList = $derived(shopping.rec?.ingredients?.find((i) => isRef(i) && i.reference === refFor(recipe))?.amount?.amount ?? 0);
  const cartLabel = $derived(onList ? `Add to shopping list (on it ×${floatToFrac(onList)})` : "Add to shopping list");
  let width = $state(1000);
  const wide = $derived(width >= 720);

  // The ingredient both sides are pointing at.
  let active = $state(null);
  let listEl = $state();   // the ingredient list in the page (pane or inline)
  let sheetEl = $state();  // the same list inside the phone sheet
  let textEl = $state();   // the scrolling text (pane, or the whole column on a phone)

  // Once the title card has scrolled away, a slim bar with the title, Share
  // and Edit takes its place at the top of the text.
  let heroEl = $state();
  let heroOnScreen = $state(true);
  $effect(() => {
    if (!heroEl || !textEl) return;
    const seen = new IntersectionObserver(([e]) => (heroOnScreen = e.isIntersecting), { root: textEl, threshold: 0 });
    seen.observe(heroEl);
    return () => seen.disconnect();
  });

  // Phone only: is the in-page ingredient list on screen, and is the sheet up?
  let listOnScreen = $state(true);
  let sheetOpen = $state(false);
  $effect(() => {
    if (wide || !listEl) return;
    const seen = new IntersectionObserver(([e]) => (listOnScreen = e.isIntersecting), { root: textEl, threshold: 0.05 });
    seen.observe(listEl);
    return () => seen.disconnect();
  });
  // The open timer drawer covers the bottom of the screen, where the sheet
  // and its button live, so the two never show at once.
  const sheetAllowed = $derived(!wide && !listOnScreen && !recipeTimerDrawer.open);
  // Scrolling back up to the list itself puts the sheet away.
  $effect(() => { if (!sheetAllowed) sheetOpen = false; });

  // <amount> in the text scales with the multiplier, like the ingredient list.
  const blocks = $derived((recipe.text ?? []).map((t) => {
    const html = markIngredients(scaleAmounts(bodyHtml(t.body), mult), recipe.ingredients);
    return { header: t.header, html: markRecipeTimes(html) };
  }));
  const count = $derived(recipe.flat.length);
  // The whole-item counts ("With 2 eggs") set the multiplier directly. They
  // only show once the recipe is scaled, so at ×1 the list starts right away.
  const countRows = $derived(countables(recipe));
  let countsFocused = $state(false);
  const showCounts = $derived(countRows.length > 0 && (mult !== 1 || countsFocused));

  // Keep the marked-up mentions in the text in step with `active`.
  $effect(() => {
    const now = active;
    void blocks; // the text is redrawn when the multiplier changes
    textEl?.querySelectorAll("ing").forEach((el) => el.classList.toggle("active", el.getAttribute("target") === now));
  });

  // From a list: light up its mentions and bring the first into view.
  async function pickIngredient(text) {
    active = active === text ? null : text;
    await tick();
    if (active) textEl?.querySelector("ing.active")?.scrollIntoView({ block: wide ? "center" : "start", behavior: "smooth" });
  }
  // A duration sets a timer in the drawer; it starts from there. The sound
  // is unlocked now, while this click still counts as a user gesture.
  function setTimer(label, seconds, context = "") {
    prepareRecipeTimerSound();
    addRecipeTimer({ title: recipe.title, label, seconds, context });
  }

  // From the text: light up the ingredient and bring it into view, in its
  // pane, or on a phone in the sheet when the list has scrolled away.
  async function pickMention(event) {
    const duration = event.target.closest?.("button.recipe-time[data-seconds]");
    if (duration) {
      setTimer(duration.textContent, Number(duration.dataset.seconds), duration.dataset.context);
      return;
    }
    const el = event.target.closest?.("ing");
    if (!el) return;
    active = el.getAttribute("target");
    if (sheetAllowed) sheetOpen = true;
    await tick();
    const where = !wide && sheetOpen ? sheetEl : listEl;
    where?.querySelector(".ingredient.active")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
</script>

{#snippet head(onclose)}
  <Surface as="header" class="pane-head">
    <h2>Ingredients</h2>
    <!-- `scaled` marks a multiplier worth printing; x1 is not. -->
    <span class="multiplier" class:scaled={mult !== 1}><AmountInput bind:value={mult} label="Multiply the recipe by" /></span>
    {#if onclose}<button type="button" class="sheet-close" aria-label="Hide ingredients" onclick={onclose}>×</button>{/if}
  </Surface>
  <!-- Only the heading and the multiplier stay pinned; the rest scrolls with
       the list. "With 2 eggs" appears once the recipe is scaled (and stays
       while you are typing in it, even if it lands back on ×1). -->
  {#if showCounts || !onclose}
    <div class="pane-tools" onfocusin={(e) => {
      if (e.target.closest(".scale-to")) countsFocused = true;
    }} onfocusout={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) countsFocused = false;
    }}>
      {#if showCounts}
        {#each countRows as c}
          <span class="scale-to scaled">With
            <AmountInput times={false} whole unit={nounFor(c, c.base * mult)} label="Scale the recipe to this many {c.many}"
              bind:value={() => c.base * mult, (v) => (mult = v / c.base)} />
          </span>
        {/each}
      {/if}
      {#if !onclose}
        <Button onclick={() => addRecipe(recipe, mult)}>
          {#snippet icon()}<ShoppingIcon kind="cart" />{/snippet}
          Add to shopping list
        </Button>
        {#if onList}<Text muted>On the list ×{floatToFrac(onList)}</Text>{/if}
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet list()}
  {#if count}
    <Ingredients list={recipe.ingredients} {mult} {active} onpick={pickIngredient} {recipes} {onopen} />
  {:else}<p><Text muted>No ingredients.</Text></p>{/if}
{/snippet}

{#snippet stickyBar()}
  <!-- Laid over the top of the scrolling text from outside it, so it sits
       at the pane's very top whatever the pane's padding; it slides down
       over the text when shown and takes no room. -->
  <div class="recipe-sticky" class:shown={!heroOnScreen} inert={heroOnScreen}>
    <Surface colorRole="recipe" class="recipe-sticky-bar">
      <span class="recipe-sticky-title">{recipe.title}</span>
      <Button class="band-action" aria-label={cartLabel} title={cartLabel} onclick={() => addRecipe(recipe, mult)}>
        {#snippet icon()}<ShoppingIcon kind="cart" />{/snippet}
      </Button>
      {#if openShare}<Button class="band-action" onclick={openShare}>Share</Button>{/if}
      <Button class="band-action" onclick={beginEdit}>Edit</Button>
    </Surface>
  </div>
{/snippet}

{#snippet hero()}
  <div bind:this={heroEl}>
    <RecipeHero {recipe} bind:mult onedit={beginEdit} onshare={openShare} onsettimer={setTimer} />
  </div>
{/snippet}

{#snippet prose()}
  <div class="recipe-prose">
    {#each blocks as b, i}
      <div class="prose-block" data-block={i}>
        {#if b.header}<h2>{b.header}</h2>{/if}
        {@html b.html}
      </div>
    {:else}<p><Text muted>No instructions.</Text></p>{/each}
  </div>
{/snippet}

{#if edit}
  <RecipeEditor {edit} {recipes} color={recipe.color} {suggestions} focusBlock={editAt}
    onsaved={(row) => { onsaved?.(row); edit = null; }}
    onclose={endEdit}
    ondeleted={(row) => { edit = null; ondeleted?.(row); }} />
{:else}
<div class="recipe-frame" bind:clientWidth={width}>
<Surface class={["recipe-view", wide && "wide"]} style={recipeRole(recipe.color)}>
  {#if wide}
    <SplitPane leftWidth="22rem" height="100%" resizerLabel="Resize the ingredients" resizeBehavior="preserve-left">
      {#snippet left()}
        <section class="pane ingredients-pane" bind:this={listEl} aria-label="Ingredients">
          {@render head()}{@render list()}
        </section>
      {/snippet}
      {#snippet right()}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <div class="pane-frame">
          {@render stickyBar()}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <article class="pane text-pane" bind:this={textEl} onclick={pickMention}>
            {@render hero()}
            {@render prose()}
          </article>
        </div>
      {/snippet}
    </SplitPane>
  {:else}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <div class="pane-frame">
      {@render stickyBar()}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <article class="pane column" class:sheet-up={sheetOpen} bind:this={textEl} onclick={pickMention}>
        {@render hero()}
        <section class="ingredients-inline" bind:this={listEl} aria-label="Ingredients">
          {@render head()}{@render list()}
        </section>
        {@render prose()}
      </article>
    </div>

    <IngredientSheet listOnScreen={!sheetAllowed} bind:sheetOpen bind:sheetEl>
      {#snippet children(close)}
        {@render head(close)}{@render list()}
      {/snippet}
    </IngredientSheet>
  {/if}
</Surface>
</div>
{/if}

{#if canShare && shareOpen}
  {#key profile}
    <RecipeShareDialog id={recipe._id} title={recipe.title} {profile} onclose={() => (shareOpen = false)} />
  {/key}
{/if}
