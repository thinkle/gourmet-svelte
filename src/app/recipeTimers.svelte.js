// Countdowns for the current app session. A timer is "ready" (set, not yet
// started), "running", "paused" or "finished". Each keeps the recipe it came
// from and the instruction it was read from, so a finished timer still says
// what it was for ("Boil the pasta for 12 minutes.").
export const recipeTimers = $state([]);
export const recipeTimerDrawer = $state({ open: false });
let nextId = 0;

const MIN_DURATION = 1000;

function timerFrom({ title, label, context = "", seconds }) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const duration = Math.ceil(seconds * 1000);
  return {
    id: ++nextId, title, label, context, duration, remaining: duration,
    deadline: null, status: "ready",
  };
}

// Set a timer without starting it, and bring the drawer up to show it.
// Asking again for a timer that is still waiting to start shows that one
// rather than stacking a duplicate.
export function addRecipeTimer(details) {
  const timer = timerFrom(details);
  if (!timer) return null;
  const waiting = recipeTimers.find((t) => t.status === "ready" && t.title === timer.title
    && t.label === timer.label && t.context === timer.context);
  recipeTimerDrawer.open = true;
  if (waiting) return waiting;
  recipeTimers.push(timer);
  return recipeTimers[recipeTimers.length - 1];
}

// The deadline is based on wall time so returning to a throttled background
// tab catches up without waiting through the ticks the browser skipped.
export function startRecipeTimer(title, label, seconds, now = Date.now(), context = "") {
  const timer = timerFrom({ title, label, context, seconds });
  if (!timer) return null;
  timer.deadline = now + timer.duration;
  timer.status = "running";
  recipeTimers.push(timer);
  return recipeTimers[recipeTimers.length - 1];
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
  if (finished) recipeTimerDrawer.open = true;
  return finished;
}

// Start a ready timer, pause a running one, resume a paused one.
export function toggleRecipeTimer(timer, now = Date.now()) {
  if (timer.status === "running") {
    // A deadline that passed between display updates is handled by the tick.
    if (timer.deadline <= now) return;
    timer.remaining = timer.deadline - now;
    timer.status = "paused";
  } else if (timer.status === "paused" || timer.status === "ready") {
    timer.deadline = now + timer.remaining;
    timer.status = "running";
  }
}

// Add or take away time. Before it starts this changes the timer's length;
// once it runs, the time left (and the length, so the bar stays honest).
export function adjustRecipeTimer(timer, seconds, now = Date.now()) {
  if (timer.status === "finished") return;
  const left = timer.status === "running" ? timer.deadline - now : timer.remaining;
  const next = Math.max(MIN_DURATION, left + seconds * 1000);
  const change = next - left;
  timer.duration = Math.max(MIN_DURATION, timer.duration + change);
  timer.remaining = next;
  if (timer.status === "running") timer.deadline = now + next;
  if (timer.status === "ready") timer.duration = next;
}

// Type a new length for a timer that has not started.
export function setRecipeTimerDuration(timer, seconds) {
  if (timer.status !== "ready" || !Number.isFinite(seconds) || seconds <= 0) return false;
  timer.duration = timer.remaining = Math.max(MIN_DURATION, Math.round(seconds * 1000));
  return true;
}

export function restartRecipeTimer(timer, now = Date.now()) {
  timer.deadline = now + timer.duration;
  timer.remaining = timer.duration;
  timer.status = "running";
}

export function removeRecipeTimer(timer) {
  const index = recipeTimers.indexOf(timer);
  if (index >= 0) recipeTimers.splice(index, 1);
  if (!recipeTimers.length) recipeTimerDrawer.open = false;
}

// The one the collapsed drawer shows: anything finished, then whatever will
// finish soonest, then a paused or waiting timer.
export function leadRecipeTimer(timers = recipeTimers) {
  const rank = { finished: 0, running: 1, paused: 2, ready: 3 };
  return [...timers].sort((a, b) => rank[a.status] - rank[b.status] || a.remaining - b.remaining)[0] ?? null;
}

// Read what someone typed as a length: "12" is minutes, "4:30" is m:ss,
// "1:10:00" is h:mm:ss, and words like "1 hour 20 minutes" also work.
export function parseTimerInput(text, fromWords) {
  const value = String(text ?? "").trim();
  if (!value) return NaN;
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 60;
  const clock = value.match(/^(?:(\d+):)?(\d{1,3}):(\d{1,2})$/);
  if (clock) {
    const [, h = 0, m, s] = clock;
    if (Number(s) > 59) return NaN;
    return Number(h) * 3600 + Number(m) * 60 + Number(s);
  }
  return fromWords ? fromWords(value) : NaN;
}

// A digital readout: 9:05, 12:00, 1:04:09.
export function clockLabel(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// What a timer is for, in the recipe's words: the instruction sentence when
// there is one ("Boil the pasta for 12 minutes."), else its name and length.
export function timerPurpose(timer) {
  const { context, label } = timer;
  if (context && label && !context.includes(label)) return `${context} · ${label}`;
  return context || label || "";
}
