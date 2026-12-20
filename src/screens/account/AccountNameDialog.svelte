<script>
  import { untrack } from "svelte";
  import { Button, Dialog, FormItem, FormProvider, Inline, Input, Text } from "contain-css-svelte";

  let { name, email, onsave, onclose } = $props();
  let draft = $state(untrack(() => typeof name === "string" ? name : ""));
  let saving = $state(false);
  let error = $state("");
  const changed = $derived(draft.trim().length > 0 && draft.trim() !== name);

  async function save(event) {
    event.preventDefault();
    if (!changed || saving) return;
    saving = true;
    error = "";
    try {
      await onsave(draft.trim());
      onclose();
    } catch {
      error = "Could not save your display name. Try again.";
    } finally {
      saving = false;
    }
  }
</script>

<Dialog modal aria-label="Account" aria-busy={saving} class="account-name-dialog"
  oncancel={(event) => { if (saving) event.preventDefault(); }} {onclose}>
  <h2>Account</h2>
  <p>{email}</p>
  <form onsubmit={save}>
    <FormProvider layout="above">
      <FormItem>
        <label for="account-display-name">Display name</label>
        <Input id="account-display-name" bind:value={draft} disabled={saving} required />
      </FormItem>
    </FormProvider>
    {#if error}<p role="alert"><Text warning>{error}</Text></p>{/if}
    <Inline wrap="wrap">
      <Button primary type="submit" disabled={!changed || saving}>{saving ? "Saving…" : "Save name"}</Button>
      <Button type="button" onclick={onclose} disabled={saving}>Cancel</Button>
    </Inline>
  </form>
</Dialog>
