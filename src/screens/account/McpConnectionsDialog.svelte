<script>
  import { onMount } from "svelte";
  import { Button, Dialog, Inline, Text } from "contain-css-svelte";
  import { authenticatedFetch } from "../../auth/authenticatedFetch.js";

  let { profile, onclose } = $props();
  let connections = $state([]);
  let busy = $state(true);
  let error = $state("");
  let selected = $state(null);

  async function request(action, params) {
    const response = await authenticatedFetch(profile, `/.netlify/functions/mcp-oauth/${action}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params),
    });
    if (!response.ok) throw new Error("Connection request failed.");
    return response.json();
  }

  async function load() {
    busy = true;
    error = "";
    try {
      ({ connections } = await request("connections", {}));
    } catch {
      error = "Could not load chatbot connections.";
    } finally {
      busy = false;
    }
  }

  async function disconnect() {
    busy = true;
    error = "";
    try {
      await request("disconnect", { id: selected });
      connections = connections.filter(({ _id }) => _id !== selected);
      selected = null;
    } catch {
      error = "Could not disconnect ChatGPT. Try again.";
    } finally {
      busy = false;
    }
  }

  onMount(() => { void load(); });
</script>

<Dialog modal aria-label="Chatbot connections" {onclose}>
  <h2>Chatbot connections</h2>
  {#if error}<p role="alert"><Text warning>{error}</Text></p>{/if}
  {#if selected}
    <p>Disconnect this ChatGPT connection?</p>
    <Inline wrap="wrap">
      <Button danger disabled={busy} onclick={disconnect}>Disconnect</Button>
      <Button disabled={busy} onclick={() => (selected = null)}>Cancel</Button>
    </Inline>
  {:else if busy}
    <p role="status">Loading connections…</p>
  {:else if error}
    <Button onclick={load}>Try again</Button>
  {:else if connections.length}
    <ul>
      {#each connections as connection (connection._id)}
        <li>
          <Inline wrap="wrap">
            <span>ChatGPT · {connection.scopes.includes("recipes:write") ? "Read and write" : "Read only"} · {new Date(connection.createdAt).toLocaleDateString()}</span>
            <Button onclick={() => (selected = connection._id)}>Disconnect</Button>
          </Inline>
        </li>
      {/each}
    </ul>
  {:else}
    <p>No chatbot connections.</p>
  {/if}
</Dialog>
