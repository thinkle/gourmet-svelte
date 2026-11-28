export const recipeTimers = $state([]);
let nextId = 0;

// The deadline is based on wall time so returning to a throttled background
// tab catches up without waiting through the ticks the browser skipped.
export function startRecipeTimer(title, label, seconds, now = Date.now()) {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const duration = Math.ceil(seconds * 1000);
  recipeTimers.push({
    id: ++nextId, title, label, duration, remaining: duration,
    deadline: now + duration, status: "running",
  });
}

export function updateRecipeTimers(now = Date.now()) {
  let finished = false;
  for (const timer of recipeTimers) {
    if (timer.status !== "running") continue;
    timer.remaining = Math.max(0, timer.deadline - now);
    if (timer.remaining === 0) {
      timer.status = "finished";
      finished = true;
    }
  }
  return finished;
}

export function toggleRecipeTimer(timer, now = Date.now()) {
  if (timer.status === "running") {
    // A deadline that passed between display updates is handled by the tick.
    if (timer.deadline <= now) return;
    timer.remaining = timer.deadline - now;
    timer.status = "paused";
  } else if (timer.status === "paused") {
    timer.deadline = now + timer.remaining;
    timer.status = "running";
  }
}

export function restartRecipeTimer(timer, now = Date.now()) {
  timer.deadline = now + timer.duration;
  timer.remaining = timer.duration;
  timer.status = "running";
}

export function removeRecipeTimer(timer) {
  const index = recipeTimers.indexOf(timer);
  if (index >= 0) recipeTimers.splice(index, 1);
}
