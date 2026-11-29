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
