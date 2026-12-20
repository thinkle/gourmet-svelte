<script>
  import { onMount } from "svelte";
  import { Button, ButtonLink, Dialog, Inline, Input, Text } from "contain-css-svelte";
  import { getRecipeShareGrantRequest, setRecipeShareGrantRequest } from "../../data/requests/index.js";

  let { id, title, profile, onclose } = $props();
  let token = $state(null);
  let loaded = $state(false);
  const url = $derived(token ? new URL(`/share/${encodeURIComponent(id)}/${token}`, location.origin).href : "");
  let working = $state(false);
  let error = $state("");
  let message = $state("");
  async function updateShare(action, share) {
    if (working) return;
    working = true;
    error = "";
    message = "";
    try {
      const params = share === undefined ? { _id: id } : { _id: id, share };
      const result = await action.makeRequest({ user: profile, params });
      token = result.token;
      loaded = true;
      if (share !== undefined) message = share ? "Public link is ready." : "This public link is off.";
    } catch {
      loaded = false;
      error = share === undefined ? "Could not check sharing. Try again."
        : "Could not confirm the sharing change. Check the link status before trying again.";
    } finally {
      working = false;
    }
  }

  const checkSharing = () => updateShare(getRecipeShareGrantRequest);
  const setSharing = (share) => updateShare(setRecipeShareGrantRequest, share);
  onMount(() => { void checkSharing(); });

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      message = "Link copied.";
    } catch {
      message = "Select the link and copy it manually.";
    }
  }
</script>

<Dialog modal aria-label="Share recipe" aria-busy={working} class="recipe-share-dialog"
  oncancel={(event) => { if (working && loaded) event.preventDefault(); }} {onclose}>
  <h2>Share recipe</h2>
  <p><strong>{title}</strong></p>
  <p>Anyone with the link can read and forward this recipe without an account.</p>
  {#if error}<p role="alert"><Text warning>{error}</Text></p>{/if}
  {#if !loaded}
    {#if working}<p role="status">Checking the public link…</p>
    {:else}<Button onclick={checkSharing}>Check link status</Button>{/if}
  {:else if token}
    <Input aria-label="Public recipe link" value={url} readonly onclick={(event) => event.currentTarget.select()} />
    <Inline wrap="wrap">
      <Button primary onclick={copyLink} disabled={working}>Copy link</Button>
      <ButtonLink href={url} target="_blank" rel="noopener noreferrer">Open public recipe</ButtonLink>
      <Button danger onclick={() => setSharing(false)} disabled={working}>{working ? "Turning off…" : "Turn off public link"}</Button>
    </Inline>
  {:else}
    <Inline wrap="wrap">
      <Button primary onclick={() => setSharing(true)} disabled={working}>{working ? "Creating link…" : "Create public link"}</Button>
      <Button onclick={onclose} disabled={working}>Cancel</Button>
    </Inline>
  {/if}
  {#if message}<p role="status">{message}</p>{/if}
</Dialog>
