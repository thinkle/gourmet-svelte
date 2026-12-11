<script>
  import { Button, Inline, Input, Progress } from "contain-css-svelte";
  import Times from "../utils/times.js";
  import {
    toggleRecipeTimer, adjustRecipeTimer, setRecipeTimerDuration, restartRecipeTimer, extendRecipeTimer,
    removeRecipeTimer, parseTimerInput, clockLabel, timerReadout, timerPurpose,
  } from "../app/recipeTimers.svelte.js";
  import { prepareRecipeTimerSound } from "../app/recipeTimerSound.js";

  let { timer } = $props();

  const name = $derived(`${timer.title}: ${timerPurpose(timer)}`);
  const progressState = $derived(
    timer.status === "finished" ? "complete" : timer.status === "running" ? "inprogress" : "uninitiated",
  );
  const statusLabel = $derived(
    { ready: "Ready", running: "Running", paused: "Paused", finished: "Time’s up" }[timer.status],
  );

  // The length while it waits to start, typed as 12, 4:30 or "1 hour".
  let typed = $state("");
  let editing = $state(false);
  $effect(() => { if (!editing) typed = clockLabel(timer.duration); });

  function commitTyped() {
    editing = false;
    const seconds = parseTimerInput(typed, (text) => Times.getSecondsFromString(text));
    setRecipeTimerDuration(timer, seconds);
    typed = clockLabel(timer.duration);
  }

  function act(fn) {
    return () => { prepareRecipeTimerSound(); fn(timer); };
  }
</script>

<article class="recipe-timer" data-status={timer.status} aria-label="{name} timer">
  <header>
    <strong>{timer.title}</strong>
    <span class="recipe-timer-state">{statusLabel}</span>
  </header>
  <p class="recipe-timer-purpose">{timerPurpose(timer)}</p>

  <div class="recipe-timer-face">
    {#if timer.status === "ready"}
      <Button class="recipe-timer-nudge" aria-label="One minute less" onclick={() => adjustRecipeTimer(timer, -60)}>−1m</Button>
      <Input class="recipe-timer-input" type="text" inputmode="numeric" autocomplete="off"
        aria-label="Timer length for {name}" bind:value={typed}
        onfocus={() => { editing = true; }} onblur={commitTyped}
        onkeydown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
      <Button class="recipe-timer-nudge" aria-label="One minute more" onclick={() => adjustRecipeTimer(timer, 60)}>+1m</Button>
    {:else}
      <span class="recipe-timer-readout" role="timer" aria-label={timer.status === "finished"
        ? `Went off ${Times.getDescription(Math.floor(timer.overdue / 1000))} ago`
        : `${Times.getDescription(Math.ceil(timer.remaining / 1000))} left`}>
        {timerReadout(timer)}
      </span>
    {/if}
  </div>

  <Progress class="recipe-timer-progress" state={progressState}
    value={timer.duration - timer.remaining} max={timer.duration}
    progressLabel="{name} elapsed" />

  <Inline class="recipe-timer-actions">
    {#if timer.status === "ready"}
      <Button primary onclick={act(toggleRecipeTimer)}>Start</Button>
      <Button onclick={act(removeRecipeTimer)}>Cancel</Button>
    {:else if timer.status === "finished"}
      <Button primary onclick={act(removeRecipeTimer)}>Dismiss</Button>
      <Button onclick={() => { prepareRecipeTimerSound(); extendRecipeTimer(timer, 300); }}>+5 min</Button>
      <Button onclick={act(restartRecipeTimer)}>Restart ({clockLabel(timer.length)})</Button>
    {:else}
      <Button primary onclick={act(toggleRecipeTimer)}>{timer.status === "paused" ? "Resume" : "Pause"}</Button>
      <Button class="recipe-timer-nudge" aria-label="One minute less" onclick={() => adjustRecipeTimer(timer, -60)}>−1m</Button>
      <Button class="recipe-timer-nudge" aria-label="One minute more" onclick={() => adjustRecipeTimer(timer, 60)}>+1m</Button>
      {#if timer.status === "paused"}<Button onclick={act(restartRecipeTimer)}>Restart</Button>{/if}
      <Button onclick={act(removeRecipeTimer)}>Cancel</Button>
    {/if}
  </Inline>
</article>
