<script>
  import { Accordion, Progress } from "contain-css-svelte";
  import RecipeTimerItem from "./RecipeTimerItem.svelte";
  import RecipeTimerAlerts from "./RecipeTimerAlerts.svelte";
  import {
    recipeTimers, recipeTimerDrawer, updateRecipeTimers, declineWaitingTimers, leadRecipeTimer, timerReadout, timerPurpose,
  } from "../app/recipeTimers.svelte.js";
  import { playRecipeTimerSound } from "../app/recipeTimerSound.js";
  import { holdScreenAwake, notifyTimerFinished, clearTimerNotifications, timerAlerts } from "../app/recipeTimerAlerts.svelte.js";

  const running = $derived(recipeTimers.some((timer) => timer.status === "running"));
  // Finished timers keep counting how long ago they went off.
  const ticking = $derived(recipeTimers.some((timer) => timer.status === "running" || timer.status === "finished"));
  const started = $derived(recipeTimers.some((timer) => timer.status !== "ready"));
  const finished = $derived(recipeTimers.filter((timer) => timer.status === "finished"));
  const lead = $derived(leadRecipeTimer(recipeTimers));
  const prefix = { finished: "Time’s up: ", ready: "Ready to start: ", paused: "Paused: " };

  function finishedNow(before) {
    playRecipeTimerSound().catch(() => {});
    const done = recipeTimers.filter((timer) => timer.status === "finished" && !before.has(timer.id));
    if (!done.length) return;
    const [first] = done;
    notifyTimerFinished(
      done.length === 1 ? `Time’s up: ${first.title}` : `${done.length} timers are done`,
      done.map(timerPurpose).join("\n"),
    );
  }

  $effect(() => {
    if (!ticking) return;
    let deadlineTimeout;
    const refresh = () => {
      const before = new Set(recipeTimers.filter((t) => t.status === "finished").map((t) => t.id));
      if (updateRecipeTimers()) finishedNow(before);
      schedule();
    };
    // Besides the display tick, wake exactly at the next deadline: a
    // background tab may stretch the interval, but a single timeout set for
    // the moment a timer ends is the most likely to be on time.
    function schedule() {
      clearTimeout(deadlineTimeout);
      const next = Math.min(...recipeTimers.filter((t) => t.status === "running").map((t) => t.deadline));
      if (Number.isFinite(next)) deadlineTimeout = setTimeout(refresh, Math.max(0, next - Date.now()) + 15);
    }
    const interval = window.setInterval(refresh, 250);
    schedule();
    // Update immediately when the browser restores a backgrounded tab.
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      clearTimeout(deadlineTimeout);
      document.removeEventListener("visibilitychange", refresh);
    };
  });

  // Keep the screen (and so the page and its alarm) awake while timers run.
  $effect(() => {
    holdScreenAwake(running && timerAlerts.keepAwake);
    return () => holdScreenAwake(false);
  });

  $effect(() => {
    if (!finished.length) clearTimerNotifications();
  });
</script>

<!-- Finishing is announced once; the visible drawer stays as it is. -->
<div class="recipe-timer-announce" role="status">
  {#if finished.length}Time’s up: {finished.map((timer) => `${timer.title}, ${timerPurpose(timer)}`).join("; ")}{/if}
</div>

{#if lead}
  <Accordion class="recipe-timer-drawer" highlanderMode={false}>
    <details bind:open={recipeTimerDrawer.open} data-status={lead.status}
      ontoggle={(event) => { if (!event.currentTarget.open) declineWaitingTimers(); }}>
      <summary aria-label="Timers: {recipeTimers.map((t) => `${prefix[t.status] ?? ''}${timerReadout(t)} ${timerPurpose(t)}`).join('; ')}">
        <span class="recipe-timer-drawer-line">
          <svg class="recipe-timer-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="13.5" r="7.5" /><path d="M12 13.5V9.5M9.5 3h5M12 3v3" />
          </svg>
          {#if recipeTimers.length === 1}
            <span class="recipe-timer-readout">{timerReadout(lead)}</span>
            <span class="recipe-timer-drawer-what">{prefix[lead.status] ?? ""}{timerPurpose(lead)}</span>
          {:else}
            <!-- Several timers: just their times, in drawer order. -->
            <span class="recipe-timer-drawer-times">
              {#each recipeTimers as timer (timer.id)}
                <span class="recipe-timer-readout" data-status={timer.status}>{timerReadout(timer)}</span>
              {/each}
            </span>
          {/if}
        </span>
        <Progress class="recipe-timer-drawer-progress"
          state={lead.status === "finished" ? "complete" : lead.status === "running" ? "inprogress" : "uninitiated"}
          value={lead.duration - lead.remaining} max={lead.duration} progressLabel="{lead.title} timer elapsed" />
      </summary>
      <ul class="recipe-timer-list">
        {#each recipeTimers as timer (timer.id)}
          <li><RecipeTimerItem {timer} /></li>
        {/each}
      </ul>
      {#if started}<RecipeTimerAlerts />{/if}
    </details>
  </Accordion>
{/if}
