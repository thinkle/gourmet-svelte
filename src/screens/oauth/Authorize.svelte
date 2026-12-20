<script>
  import { onMount } from "svelte";
  import { Button, Container, Inline, Page, Text } from "contain-css-svelte";
  import { user, startSession, signIn } from "../../auth/session.js";
  import { clearOAuthRequest, rememberOAuthRequest } from "../../app/oauthReturn.js";
  import { authenticatedFetch } from "../../auth/authenticatedFetch.js";

  const params = Object.fromEntries(new URLSearchParams(location.search));
  const write = (params.scope ?? "").split(/\s+/).includes("recipes:write");
  let busy = $state(false);
  let error = $state("");

  onMount(startSession);

  function signInForChatGPT() {
    rememberOAuthRequest(location.search);
    signIn();
  }

  async function decide(decision, allowWrite = false) {
    if (busy) return;
    busy = true;
    error = "";
    try {
      const response = await authenticatedFetch($user, "/.netlify/functions/mcp-oauth/approve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ params, decision, allowWrite }),
      });
      if (!response.ok) throw new Error("Approval failed.");
      const { redirect } = await response.json();
      clearOAuthRequest();
      location.assign(redirect);
    } catch {
      error = "Could not complete the connection. Try again, or restart it from ChatGPT.";
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Connect ChatGPT to Gourmet</title></svelte:head>
<Page>
  <Container maxWidth="34rem" height="auto">
    <h1>Connect ChatGPT to Gourmet</h1>
    {#if $user?.remoteUser?.dbUser?.newUser}
      <p>Finish setting up your Gourmet account, then restart the connection in ChatGPT.</p>
      <a href="/" onclick={() => clearOAuthRequest()}>Open Gourmet</a>
    {:else if $user?.remoteUser?.dbUser}
      <p>Signed in as <strong>{$user.email}</strong>.</p>
      <p>Choose what ChatGPT can do. Read-only access lets it find and open recipes.
        {#if write}Read and write also lets it create or update recipes.{/if}
        After you approve, Gourmet will return you to ChatGPT.</p>
      <Inline wrap="wrap">
        <Button primary disabled={busy} onclick={() => decide("allow")}>Allow read-only access</Button>
        {#if write}
          <Button disabled={busy} onclick={() => decide("allow", true)}>Allow read and write</Button>
        {/if}
        <Button disabled={busy} onclick={() => decide("deny")}>Cancel</Button>
      </Inline>
    {:else}
      <p>Sign in to choose which Gourmet account ChatGPT can access.</p>
      <Button primary onclick={signInForChatGPT}>Sign in to continue</Button>
    {/if}
    {#if error}<p role="alert"><Text warning>{error}</Text></p>{/if}
  </Container>
</Page>
