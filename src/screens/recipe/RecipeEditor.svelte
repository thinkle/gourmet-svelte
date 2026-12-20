<script>
  // One open recipe in edit mode, in place of the view: the same two panes
  // (ingredients on the left, everything else on the right; one column on a
  // phone, or a phone on its side), with Save, Revert, Cancel and Delete above.
  import { Bar, Button, Inline, SplitPane, Surface, Text } from "contain-css-svelte";
  import IngredientsEditor from "./edit/IngredientsEditor.svelte";
  import DetailsEditor from "./edit/DetailsEditor.svelte";
  import PhotosEditor from "./edit/PhotosEditor.svelte";
  import TextEditor from "./edit/TextEditor.svelte";
  import { ask } from "../../app/confirm.svelte.js";
  import { recipeRole } from "../../app/lib.js";
  import { untrack } from "svelte";

  /** @type {{ edit: import("../../app/editState.svelte.js").RecipeEdit, color: {bg: string, fg: string}, suggestions?: string[], recipes?: object[], onsaved: (row: object) => void, onclose: () => void, ondeleted: (row: object) => void }} */
  let { edit, color, recipes = [], suggestions = [], focusBlock = null, onsaved, onclose, ondeleted } = $props();
  // Opened from a text block in the view: start on that block's editor.
  let textPane = $state();
  $effect(() => {
    if (focusBlock == null || !textPane) return;
    const block = untrack(() => textPane.querySelectorAll(".text-block-editor")[focusBlock]);
    if (!block) return;
    // Scroll this pane only: scrollIntoView would also scroll the app's own
    // page and push the Save row and the tabs out of sight.
    textPane.scrollTop += block.getBoundingClientRect().top - textPane.getBoundingClientRect().top - 16;
  });
  let photosBusy = $state(false);
  let width = $state(1000);
  let height = $state(1000);
  // Two panes need height as well as width: a phone on its side has the
  // width, but two panes a few lines tall each are no use for editing.
  const wide = $derived(width >= 720 && height >= 440);

  const FIELD_NAMES = { title: "title", categories: "categories", rating: "rating", yields: "yields", times: "times",
    sources: "sources", images: "photos", ingredients: "ingredients", text: "text" };
  const what = $derived(edit.changed.map((f) => FIELD_NAMES[f] ?? f).join(", "));

  async function save() {
    if (photosBusy) return;
    const saved = await edit.save();
    if (saved && !edit.dirty) onsaved?.(saved);
  }
  async function revert() {
    if (edit.dirty && !(await ask({ title: "Undo all changes?", body: `Your changes to ${what} will be lost.`, yes: "Undo changes", danger: true }))) return;
    edit.revert();
  }
  async function cancel() {
    if (edit.dirty && !(await ask({ title: "Stop editing without saving?", body: `Your changes to ${what} will be lost.`, yes: "Discard changes", no: "Keep editing", danger: true }))) return;
    onclose?.();
  }
  async function remove() {
    const title = edit.original.title || "this recipe";
    if (!(await ask({ title: `Delete ${title}?`, body: "It goes from your recipe list on every device.", yes: "Delete", danger: true }))) return;
    if (await edit.remove()) ondeleted?.(edit.original);
  }
  function onkeydown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  }
</script>

{#snippet actions()}
  <!-- Above the scrolling pane, not in it: Save is in reach wherever you are. -->
  <Surface class="edit-actions">
  <Bar>
    <h2>{edit.isNew ? "New recipe" : "Editing"}</h2>
    <Inline wrap="wrap">
      {#if edit.status === "saving"}<Text muted>Saving…</Text>
      {:else if edit.status === "error"}<Text warning role="alert">Not saved: {edit.error}</Text>
      {:else if edit.dirty}<Text muted>Unsaved changes</Text>{/if}
      <Button primary onclick={save} disabled={photosBusy || edit.status === "saving" || !edit.dirty}>
        {edit.status === "error" ? "Try again" : "Save"}
      </Button>
      <Button onclick={revert} disabled={!edit.dirty}>Revert</Button>
      <Button onclick={cancel}>Cancel</Button>
      {#if !edit.isNew}<Button danger onclick={remove}>Delete</Button>{/if}
    </Inline>
  </Bar>
  </Surface>
{/snippet}

{#snippet ingredients()}
  <Surface as="header" class="pane-head"><h2>Ingredients</h2></Surface>
  <IngredientsEditor {edit} {recipes} />
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="recipe-frame" bind:clientWidth={width} bind:clientHeight={height}>
<Surface class={["recipe-view", "recipe-editor", wide && "wide"]} style={recipeRole(color)} {onkeydown}>
  {#if wide}
    <SplitPane leftWidth="24rem" height="100%" resizerLabel="Resize the ingredients" resizeBehavior="preserve-left">
      {#snippet left()}
        <section class="pane ingredients-pane" aria-label="Ingredients">{@render ingredients()}</section>
      {/snippet}
      {#snippet right()}
        <div class="pane-frame">
          {@render actions()}
          <div class="pane text-pane" bind:this={textPane}>
            <DetailsEditor {edit} {suggestions} />
            <PhotosEditor {edit} bind:busy={photosBusy} />
            <TextEditor {edit} />
          </div>
        </div>
      {/snippet}
    </SplitPane>
  {:else}
    <div class="pane-frame">
      {@render actions()}
      <div class="pane column" bind:this={textPane}>
        <DetailsEditor {edit} {suggestions} />
        <section class="ingredients-inline" aria-label="Ingredients">{@render ingredients()}</section>
        <PhotosEditor {edit} bind:busy={photosBusy} />
        <TextEditor {edit} />
      </div>
    </div>
  {/if}
</Surface>
</div>
