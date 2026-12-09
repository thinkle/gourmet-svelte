<script>
  import { Button, Dialog, Stack } from "contain-css-svelte";
  import AccountIcon from "../../components/AccountIcon.svelte";
  import KeyIcon from "../../components/KeyIcon.svelte";
  import AccountNameDialog from "./AccountNameDialog.svelte";
  import McpConnectionsDialog from "./McpConnectionsDialog.svelte";
  import ApiTokensDialog from "./ApiTokensDialog.svelte";

  let { profile, name, onsave, onsignout, onclose } = $props();
  let section = $state(null);
  const activeLibrary = $derived(profile.remoteUser?.account || profile.email);
  const account = $derived(profile.remoteUser?.dbUser);
  const incomingInvites = $derived((account?.invites ?? [])
    .map((invite) => invite?.email)
    .filter((email) => email && email !== activeLibrary));
  const outgoingInvites = $derived(Array.isArray(account?.linkedAccounts) ? account.linkedAccounts : []);

  function back() {
    section = null;
  }
</script>

{#if section === "name"}
  <AccountNameDialog {name} email={profile.email} {onsave} onclose={back} />
{:else if section === "tokens"}
  <ApiTokensDialog {profile} onclose={back} />
{:else if section === "linked"}
  <Dialog modal aria-label="Linked accounts" onclose={back}>
    <h2>Linked accounts</h2>
    <p>Signed in as <strong>{profile.email}</strong></p>
    <p>Active library <strong>{activeLibrary === profile.email ? "Your library" : activeLibrary}</strong></p>

    <h3>Incoming invitations</h3>
    {#if incomingInvites.length}
      <ul>
        {#each incomingInvites as email}
          <li>{email}</li>
        {/each}
      </ul>
    {:else}
      <p>No pending invitations.</p>
    {/if}

    <h3>People you’ve invited</h3>
    {#if outgoingInvites.length}
      <ul>
        {#each outgoingInvites as email}
          <li>{email}</li>
        {/each}
      </ul>
    {:else}
      <p>You haven’t invited anyone.</p>
    {/if}
    <Button onclick={back}>Back to Settings</Button>
  </Dialog>
{:else if section === "connections"}
  <McpConnectionsDialog {profile} onclose={back} />
{:else}
  <Dialog modal aria-label="Settings" {onclose}>
    <h2>Settings</h2>
    <p>{profile.email}</p>
    <Stack align="start">
      <Button onclick={() => (section = "name")}>
        {#snippet icon()}<AccountIcon />{/snippet}
        Display name
      </Button>
      <Button onclick={() => (section = "tokens")}>
        {#snippet icon()}<KeyIcon />{/snippet}
        API tokens
      </Button>
      <Button onclick={() => (section = "linked")}>Linked accounts</Button>
      <Button onclick={() => (section = "connections")}>Chatbot connections</Button>
      <Button onclick={onsignout}>Sign out</Button>
    </Stack>
  </Dialog>
{/if}
