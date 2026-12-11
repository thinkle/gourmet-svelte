<script>
  import { Button, Checkbox } from "contain-css-svelte";
  import { timerAlerts, askToNotify } from "../app/recipeTimerAlerts.svelte.js";
  import { prepareRecipeTimerSound, playRecipeTimerSound } from "../app/recipeTimerSound.js";

  // Out of the way, closed: the drawer is for seeing timers. (No browser
  // reports a muted phone, hence the test button.)
  const canWake = $derived(timerAlerts.awake !== "unsupported");

  function testSound() {
    prepareRecipeTimerSound();
    playRecipeTimerSound().catch(() => {});
  }
</script>

<details class="recipe-timer-options">
  <summary>Alarm options</summary>
  <div>
    {#if canWake}
      <Checkbox bind:checked={timerAlerts.keepAwake}>Keep screen on</Checkbox>
    {/if}
    {#if timerAlerts.notify === "default"}
      <Button onclick={askToNotify}>Notify me</Button>
    {:else if timerAlerts.notify === "granted"}
      <span>Notifications on</span>
    {/if}
    <Button onclick={testSound}>Test sound</Button>
  </div>
</details>
