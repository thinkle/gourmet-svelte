<script>
  import { Button, Inline, Surface } from "contain-css-svelte";
  import RecipeTimerClock from "./RecipeTimerClock.svelte";
  import { recipeTimers, updateRecipeTimers, toggleRecipeTimer, restartRecipeTimer, removeRecipeTimer } from "../app/recipeTimers.svelte.js";
  import { playRecipeTimerSound, prepareRecipeTimerSound } from "../app/recipeTimerSound.js";

  const running = $derived(recipeTimers.some((timer) => timer.status === "running"));
  const completed = $derived(recipeTimers.filter((timer) => timer.status === "finished"));

  $effect(() => {
    if (!running) return;
    const refresh = () => {
      if (updateRecipeTimers()) playRecipeTimerSound().catch(() => {});
    };
    const interval = window.setInterval(refresh, 250);
    // Update immediately when the browser restores a backgrounded tab.
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  });
</script>

<Surface as="section" class="recipe-timer-tray" aria-label="Recipe timers">
  <div role="status" class="recipe-timer-status">
    {#if completed.length}
      <strong>Time’s up!</strong>
      {completed.map((timer) => `${timer.title} (${timer.label})`).join(", ")}
    {/if}
  </div>
  <ul class="recipe-timer-list">
    {#each recipeTimers as timer (timer.id)}
      <li class:finished={timer.status === "finished"}>
        <RecipeTimerClock seconds={Math.ceil(timer.remaining / 1000)} paused={timer.status !== "running"} />
        <div>
          <strong>{timer.title}</strong>
          <div>{timer.label}{timer.status === "paused" ? " · Paused" : ""}</div>
          <Inline wrap>
            {#if timer.status !== "finished"}
              <Button aria-label="{timer.status === 'paused' ? 'Resume' : 'Pause'} {timer.title} {timer.label} timer"
                onclick={() => { prepareRecipeTimerSound(); toggleRecipeTimer(timer); }}>
                {timer.status === "paused" ? "Resume" : "Pause"}
              </Button>
            {/if}
            <Button aria-label="Restart {timer.title} {timer.label} timer"
              onclick={() => { prepareRecipeTimerSound(); restartRecipeTimer(timer); }}>Restart</Button>
            <Button aria-label="{timer.status === 'finished' ? 'Dismiss' : 'Cancel'} {timer.title} {timer.label} timer"
              onclick={() => removeRecipeTimer(timer)}>
              {timer.status === "finished" ? "Dismiss" : "Cancel"}
            </Button>
          </Inline>
        </div>
      </li>
    {/each}
  </ul>
</Surface>
