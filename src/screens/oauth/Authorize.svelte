<script>
  import { onMount } from "svelte";
  import { Button, Container, Inline, Page, Text } from "contain-css-svelte";
  import { user, startSession, signIn } from "../../auth/session.js";
  import { authenticatedFetch } from "../../auth/authenticatedFetch.js";

  const params = Object.fromEntries(new URLSearchParams(location.search));
  const write = (params.scope ?? "").split(/\s+/).includes("recipes:write");
  let busy = $state(false);
  let error = $state("");

  onMount(startSession);

  async function decide(decision) {
    if (busy) return;
    busy = true;
    error = "";
    try {
      const response = await authenticatedFetch($user, "/.netlify/functions/mcp-oauth/approve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ params, decision }),
      });
      if (!response.ok) throw new Error("Approval failed.");
      const { redirect } = await response.json();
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
      <a href="/">Open Gourmet</a>
    {:else if $user?.remoteUser?.dbUser}
      <p>Signed in as <strong>{$user.email}</strong>.</p>
      <p>ChatGPT will be able to find and read recipes in your Gourmet library{write ? " and create or update recipes" : ""}. You can disconnect it in Settings.</p>
      <Inline wrap>
        <Button primary disabled={busy} onclick={() => decide("allow")}>Allow access</Button>
        <Button disabled={busy} onclick={() => decide("deny")}>Cancel</Button>
      </Inline>
    {:else}
      <p>Sign in to choose which Gourmet account ChatGPT can access.</p>
      <Button primary onclick={signIn}>Sign in</Button>
    {/if}
    {#if error}<p role="alert"><Text warning>{error}</Text></p>{/if}
  </Container>
</Page>
