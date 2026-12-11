<script>
  import { Button } from "contain-css-svelte";
  import { timerAlerts, askToNotify } from "../app/recipeTimerAlerts.svelte.js";
  import { prepareRecipeTimerSound, playRecipeTimerSound } from "../app/recipeTimerSound.js";

  const awakeText = $derived({
    on: "Screen stays on while timers run.",
    off: timerAlerts.keepAwake ? "Screen will stay on while timers run." : "Screen may sleep — the alarm can’t ring on a locked phone.",
    unsupported: "This browser can’t keep the screen on: keep this page open and the phone unlocked.",
    failed: "Couldn’t keep the screen on: keep this page open and the phone unlocked.",
  }[timerAlerts.awake]);

  function testSound() {
    prepareRecipeTimerSound();
    playRecipeTimerSound().catch(() => {});
  }
</script>

<section class="recipe-timer-alerts" aria-label="Timer alerts">
  <p>
    {awakeText}
    {#if timerAlerts.awake === "on" || timerAlerts.awake === "off"}
      <Button class="recipe-timer-alerts-action" onclick={() => { timerAlerts.keepAwake = !timerAlerts.keepAwake; }}>
        {timerAlerts.keepAwake ? "Let it sleep" : "Keep screen on"}
      </Button>
    {/if}
  </p>
  <p>
    {#if timerAlerts.notify === "default"}
      Get a notification if you switch away.
      <Button class="recipe-timer-alerts-action" onclick={askToNotify}>Notify me</Button>
    {:else if timerAlerts.notify === "granted"}
      Notifications are on.
    {:else if timerAlerts.notify === "denied"}
      Notifications are blocked for this site in your browser settings.
    {/if}
    We can’t tell if your phone is muted.
    <Button class="recipe-timer-alerts-action" onclick={testSound}>Test sound</Button>
  </p>
</section>
