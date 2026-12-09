<script>
  import { Button, Container } from "contain-css-svelte";

  let { onaccept } = $props();
  let saving = $state(false);
  let failed = $state(false);

  async function accept() {
    if (saving) return;
    saving = true;
    failed = false;
    try {
      await onaccept();
    } catch {
      failed = true;
    } finally {
      saving = false;
    }
  }
</script>

<Container maxWidth="40rem" height="auto">
  <article>
    <h2>Welcome to Gourmet</h2>
    <p>Please review this agreement before using Gourmet.</p>
    <p>
      By creating an account here at gourmetrecipemanager.com, you're letting me store your data on my own
      remote database. That allows you to access the same data from multiple devices. You'll also be storing
      data locally in your browser for faster retrieval and search. In theory it should even work
      offline so long as you already have the webpage loaded when the connection dies.
    </p>
    <ol>
      <li>
        I'm trying my best to keep your data in good shape. I won't delete it.
        If you need your data exported, I'll help you get it so you can use it in another format.
        Something could go wrong. If it is absolutely vital to you that you not lose your data,
        please contact me about a backup strategy.
      </li>
      <li>
        I don't intend to pry on your recipe data. I may in the future try to leverage
        collective recipe data to improve this software. I promise not to steal or publish your recipes,
        but I might use or share some of the data you create to train this software to do a better
        job understanding food and recipes.
      </li>
    </ol>
    <p>
      Gourmet helps you clip and keep recipes for personal use. Please don't use it to widely
      share copyrighted material.
    </p>
    {#if failed}
      <p role="alert">Could not confirm your acceptance. Please try again.</p>
    {/if}
    <Button primary disabled={saving} onclick={accept}>{saving ? "Saving…" : "Accept agreement"}</Button>
  </article>
</Container>
