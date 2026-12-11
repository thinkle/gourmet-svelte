# Recipe timers (R2-5)

## What the user can do

- **Keep** — Activate a recognized duration in recipe instructions or a named time property to start a countdown with that duration. The legacy app opened a preset timer with a separate Play control. R2-5 starts the countdown on activation.
- **Keep** — Run several countdowns at once. Each countdown shows its recipe, its time label or duration, and its remaining time.
- **Keep** — Pause, resume, and reset a timer. Pausing preserves the remaining time. Resetting returns it to its original duration.
- **Keep** — Navigate to the recipe list or to another recipe while a countdown continues. Return to the same timer and elapsed time.
- **Keep** — Notice when a countdown finishes, even while viewing another screen on a phone. The old app played a sound and brought a previously hidden countdown back into view.
- **Keep** — Read recipes with no valid duration as usual. Empty timer state requires no controls. Unsupported phrases remain readable, and audio failure still leaves visible completion feedback.

## Data in and out

Timers use the recipe title, the duration in seconds, and the optional property name or instruction context. Stored recipe time entries supply `{ name, seconds }`; instruction text supplies durations from its existing formatted blocks. Recipe scaling changes ingredient quantities and leaves countdown durations unchanged.

Countdown state belongs to the current browser app session. Starting, pausing, resetting, and finishing do not edit recipes or call a store write, network request, or database. The legacy timer uses `/phone.wav` when the browser allows playback.

## Logic to reuse

- `src/utils/times.js` recognizes recipe durations, converts them to seconds, and formats countdown values. `parseTimes()` emits duration markers in instruction prose, and `extractTimes()` used to supply a separate summary with sentence context.
- `src/utils/timerDrawer.js` renders the countdown as a clock face for a supplied canvas context, including the running and paused treatments. Keep both utility modules unchanged.

## Accidental behavior

The old countdown appeared in a draggable floating box positioned near each duration link. The recipe text and timer summary also used short scheduling delays to apply markup. Keep the countdown and completion behaviors independently of those layout workarounds. The generic legacy Toaster served status messages. Its automatic dismissal is unnecessary for timer completion, which should remain visible until noticed.

## Questions for Tom

The old app allowed setting a custom duration before starting a preset and offered a separate collected list of times from the instructions. R2-5 calls for direct countdowns from instructions and named time properties. Confirm whether duration editing or a separate summary is useful after that flow is in use.

## Revision: timer drawer (2026-12-11, Tom's review)

The first build drew a canvas clock face that never rendered (canvas cannot
paint `currentColor`), started countdowns on click, and labelled them only
with the duration. Tom's notes replaced that with:

- **A drawer in the page footer** built from Contain's `Accordion` (a
  `<details>`) and `Progress`. Closed it is one line: with one timer, its
  digital time and what it is for; with several, just their times in drawer
  order (`8:20 | 7:20 | 12:50`), paused and waiting ones dimmed, finished
  ones in the alert color. A thin bar shows elapsed time for whichever timer
  ends next. It opens when a timer is set and when one finishes.
- **Set, then start.** A duration in the text or a time property sets a
  timer in the drawer. Its length can be nudged (−1m/+1m) or typed (`12`,
  `4:30`, `1:10:00`, `1 hour`) before Start; a running or paused timer can
  still be nudged.
- **What it is for.** Durations in the instructions keep the sentence they
  came from ("Boil the pasta for 12 minutes, then drain."); time properties
  keep their name ("Cook time · 2 hours"). The legacy app did the same via
  `parseTimes`' `timestring`.
- **Actually alerting.** No web API reports whether a phone is muted, and a
  locked phone freezes the page. So, once a timer runs: the screen is kept
  on with the Screen Wake Lock API (can be turned off); Safari is asked to
  play the alarm as media so the silent switch does not swallow it; there is
  a Test sound button; and notifications can be turned on (shown through a
  notification-only service worker, `public/timer-sw.js`, because Android
  requires one; it has no fetch handler and caches nothing). Phones vibrate
  where supported. iPhones show web notifications only for Home Screen apps.

`utils/timerDrawer.js` is no longer used by the UI; it is kept, unchanged.

**Past zero (2026-12-11).** As in the legacy timer, a finished timer keeps
counting below zero in the alert color ("−4:12"), so returning to the page
says how long ago it went off. Its main action is Dismiss; +5 min starts a
five-minute countdown and Restart runs its set length again. A drawer the
alarm opened closes once nothing is ringing, and disappears with the last
timer.

**Quiet drawer (2026-12-11).** Tapping a time pops the drawer up with just
that timer: Start or Cancel. Either answer, like dismissing an alarm, puts
a drawer that opened by itself back down. Alarm settings (keep screen on,
notify me, test sound) sit closed under "Alarm options" at the foot of the
drawer, in a word or two each; no explanatory prose in the drawer.
