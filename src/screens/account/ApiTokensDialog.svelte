<script>
  import { onMount } from "svelte";
  import { Button, Dialog, FormItem, FormProvider, Inline, Input, Option, Select, Text } from "contain-css-svelte";
  import { createApiTokenRequest, listApiTokensRequest, revokeApiTokenRequest } from "../../data/requests/tokenRequests.js";

  let { profile, onclose } = $props();
  const recipeLinkExample = `${location.origin}/#recipes=RECIPE_ID&tab=RECIPE_ID`;
  const mcpUrl = new URL("/mcp", location.origin).href;
  const apiUrl = new URL("/.netlify/functions/api", location.origin).href;

  let tokens = $state(null);
  let busy = $state(false);
  let error = $state("");
  let label = $state("");
  let access = $state("read");
  let newToken = $state("");
  let copyMessage = $state("");
  let revokeTarget = $state(null);
  const activeTokens = $derived(tokens?.filter((token) => !token.revokedAt) ?? []);
  const nameOf = (token) => token.label || token.tokenPreview || "Unnamed token";

  async function run(message, action) {
    if (busy) return;
    busy = true;
    error = "";
    try {
      await action();
    } catch {
      error = message;
    } finally {
      busy = false;
    }
  }

  function list() {
    return run("Could not load API tokens. Try again.", async () => {
      const result = await listApiTokensRequest.makeRequest({ user: profile, params: {} });
      tokens = result.tokens;
    });
  }

  onMount(() => { void list(); });

  function create(event) {
    event.preventDefault();
    if (error || !tokens) return;
    return run("Could not confirm token creation. Refresh the list before trying again.", async () => {
      const scopes = access === "read-write" ? ["recipes:read", "recipes:write"] : ["recipes:read"];
      const result = await createApiTokenRequest.makeRequest({ user: profile, params: { label: label.trim(), scopes } });
      tokens = [result.tokenInfo, ...tokens];
      newToken = result.token;
      copyMessage = "";
      label = "";
    });
  }

  async function copy() {
    const token = newToken;
    try {
      await navigator.clipboard.writeText(token);
      if (token === newToken) copyMessage = "Copied.";
    } catch {
      if (token === newToken) copyMessage = "Select the token and copy it manually.";
    }
  }

  function revoke() {
    if (error || !revokeTarget) return;
    const id = revokeTarget._id;
    return run("Could not confirm revocation. Refresh the list to check the token status.", async () => {
      await revokeApiTokenRequest.makeRequest({ user: profile, params: { _id: id } });
      tokens = tokens.filter((token) => token._id !== id);
      revokeTarget = null;
    });
  }

  function refresh() {
    revokeTarget = null;
    return list();
  }
</script>

<Dialog modal aria-label="API tokens" aria-busy={busy} class="api-tokens-dialog"
  oncancel={(event) => { if (busy) event.preventDefault(); }} {onclose}>
  <h2>API tokens</h2>

  {#if error}
    <p role="alert"><Text warning>{error}</Text></p>
    <Button onclick={refresh} disabled={busy}>Refresh tokens</Button>
  {/if}

  {#if busy && !tokens}
    <p role="status">Loading API tokens…</p>
  {:else if newToken}
    <p>Use this token when configuring your chatbot’s connection to Gourmet. Gourmet only shows it once. Keep it private, like a password.</p>
    <Input aria-label="New API token" value={newToken} readonly autocomplete="off" spellcheck={false}
      onclick={(event) => event.currentTarget.select()} />
    <Inline wrap>
      <Button primary onclick={copy}>Copy token</Button>
      <Button onclick={() => { newToken = ""; copyMessage = ""; }}>Done</Button>
    </Inline>
    {#if copyMessage}<p role="status">{copyMessage}</p>{/if}
  {:else if revokeTarget}
    <h3>Revoke {nameOf(revokeTarget)}?</h3>
    <p>Any app using this token will lose access immediately.</p>
    <Inline wrap>
      <Button danger disabled={busy || !!error} onclick={revoke}>{busy ? "Revoking…" : "Revoke token"}</Button>
      <Button disabled={busy} onclick={() => { revokeTarget = null; }}>Cancel</Button>
    </Inline>
  {:else if tokens}
    <p>A chatbot connected through an MCP server can find recipes in your library
      and save new ones with <strong>Read and write</strong> access.</p>
    <details>
      <summary>MCP setup</summary>
      <p>In ChatGPT, add a custom MCP server with the URL below. Choose
        <strong>OAuth</strong> and <strong>Dynamic client registration</strong>.
        Gourmet will ask you to sign in and approve access.</p>
      <p>In Claude, choose <strong>Add custom connector</strong>. Name it
        <strong>Gourmet</strong> and paste the MCP server URL below.</p>
      <p>In the connector’s custom headers, enter <code>X-API-Key</code> as the
        header name and paste your Gourmet API token as the value.</p>
      <p>If your client asks for a transport, choose <strong>Streamable HTTP</strong>.
        The client must support custom headers.</p>
      <label for="gourmet-mcp-url">Gourmet MCP server URL</label>
      <Input id="gourmet-mcp-url" value={mcpUrl} readonly onclick={(event) => event.currentTarget.select()} />
      <label for="gourmet-api-url">Recipe API URL for a separate MCP server</label>
      <Input id="gourmet-api-url" value={apiUrl} readonly onclick={(event) => event.currentTarget.select()} />
      <p>A separate MCP server can call the recipe API using the same token in the X-API-Key header.
        You can keep using the token until you revoke it.</p>
      <p>To open a recipe from chat, ask your chatbot for an “Open in Gourmet” link
        using this format. Replace both <code>RECIPE_ID</code> values with the
        recipe’s server ID (<code>_id</code>), URL-encoded.</p>
      <Input aria-label="Recipe link format" value={recipeLinkExample} readonly
        onclick={(event) => event.currentTarget.select()} />
      <p>These links open for signed-in users who have access to the recipe.</p>
    </details>
    {#if activeTokens.length}
      <ul class="api-token-list">
        {#each activeTokens as token (token._id)}
          <li>
            <div>
              <strong>{nameOf(token)}</strong>
              <p><small>
                {#if token.label && token.tokenPreview}<code>{token.tokenPreview}</code> · {/if}
                {token.scopes.includes("recipes:write") ? "Read and write" : "Read only"}
              </small></p>
            </div>
            <Button disabled={busy || !!error} aria-label="Revoke {nameOf(token)}" onclick={() => { revokeTarget = token; }}>Revoke</Button>
          </li>
        {/each}
      </ul>
    {:else}
      <p>No active API tokens.</p>
    {/if}

    <form class="api-token-form" onsubmit={create}>
      <h3>Create a token</h3>
      <FormProvider layout="above">
        <FormItem>
          <label for="api-token-label">Label (optional)</label>
          <Input id="api-token-label" bind:value={label} maxlength={100} disabled={busy} />
        </FormItem>
        <FormItem>
          <label for="api-token-access">Access</label>
          <Select id="api-token-access" aria-label="Access" bind:value={access} disabled={busy}>
            <Option value="read">Read only</Option>
            <Option value="read-write">Read and write</Option>
          </Select>
        </FormItem>
      </FormProvider>
      <Button primary type="submit" disabled={busy || !!error}>Create token</Button>
    </form>
  {/if}
</Dialog>
