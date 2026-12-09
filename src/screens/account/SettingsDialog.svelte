<script>
  import { Button, Dialog, Stack } from "contain-css-svelte";
  import AccountIcon from "../../components/AccountIcon.svelte";
  import KeyIcon from "../../components/KeyIcon.svelte";
  import AccountNameDialog from "./AccountNameDialog.svelte";
  import McpConnectionsDialog from "./McpConnectionsDialog.svelte";
  import ApiTokensDialog from "./ApiTokensDialog.svelte";

  let { profile, name, onsave, onsignout, onclose } = $props();
  let section = $state(null);

  function back() {
    section = null;
  }
</script>

{#if section === "name"}
  <AccountNameDialog {name} email={profile.email} {onsave} onclose={back} />
{:else if section === "tokens"}
  <ApiTokensDialog {profile} onclose={back} />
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
      <Button onclick={() => (section = "connections")}>Chatbot connections</Button>
      <Button onclick={onsignout}>Sign out</Button>
    </Stack>
  </Dialog>
{/if}
