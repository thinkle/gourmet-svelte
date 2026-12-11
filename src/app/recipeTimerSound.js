import { preferPlaybackAudio } from "./recipeTimerAlerts.svelte.js";

let context;
let ringtone;

// Unlock audio while the duration button's user gesture is still active.
export function prepareRecipeTimerSound() {
  try {
    preferPlaybackAudio();
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    context ??= new AudioContext();
    if (context.state !== "running") context.resume().catch(() => {});
    ringtone ??= fetch("/phone.wav").then((response) => {
      if (!response.ok) throw new Error("Could not load timer sound");
      return response.arrayBuffer();
    }).then((data) => context.decodeAudioData(data)).catch(() => {
      ringtone = undefined;
      return null;
    });
  } catch { /* The timer tray still reports completion. */ }
}

export async function playRecipeTimerSound() {
  const buffer = await ringtone;
  if (!buffer || context?.state !== "running") return;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}
