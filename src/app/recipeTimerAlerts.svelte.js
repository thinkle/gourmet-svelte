// Making a finished timer reach someone who has walked away from the screen.
//
// What a web page can do, and what it cannot:
// - No browser says whether the phone is muted or how loud it is. The best
//   we can do is ask Safari to treat the alarm as media, which plays through
//   the iPhone silent switch, and offer a test so the volume can be checked.
// - A locked phone freezes the page, so nothing here can ring then. Keeping
//   the screen awake (Screen Wake Lock) while a timer runs keeps the page
//   alive, which is what makes the alarm work on a phone.
// - Notifications help when the tab is in the background on a computer or on
//   Android. iPhones show them only for a site added to the Home Screen.

export const timerAlerts = $state({
  keepAwake: true,
  awake: "off", // "off" | "on" | "unsupported" | "failed"
  notify: notificationSupport(), // "unsupported" | "default" | "granted" | "denied"
});

function notificationSupport() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

// Play the alarm as media so a phone's silent switch does not swallow it.
export function preferPlaybackAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch { /* Not every browser lets a page choose. */ }
}

let sentinel = null;
let wanted = false;

async function acquire() {
  if (!wanted || sentinel || document.visibilityState !== "visible") return;
  if (!("wakeLock" in navigator)) {
    timerAlerts.awake = "unsupported";
    return;
  }
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!wanted) {
      lock.release().catch(() => {});
      return;
    }
    sentinel = lock;
    timerAlerts.awake = "on";
    // The browser drops the lock whenever the page is hidden.
    lock.addEventListener("release", () => {
      if (sentinel === lock) sentinel = null;
      if (timerAlerts.awake === "on") timerAlerts.awake = "off";
    });
  } catch {
    timerAlerts.awake = "failed";
  }
}

function onVisible() {
  if (document.visibilityState === "visible") acquire();
}

// Hold the screen on while any timer runs (and the cook has not opted out).
export function holdScreenAwake(want) {
  wanted = want && timerAlerts.keepAwake;
  if (wanted) {
    document.addEventListener("visibilitychange", onVisible);
    acquire();
  } else {
    document.removeEventListener("visibilitychange", onVisible);
    const lock = sentinel;
    sentinel = null;
    if (timerAlerts.awake !== "unsupported") timerAlerts.awake = "off";
    lock?.release().catch(() => {});
  }
}

let worker = null;
function registerWorker() {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  worker ??= navigator.serviceWorker.register("/timer-sw.js").catch(() => null);
  return worker;
}

export async function askToNotify() {
  if (timerAlerts.notify === "unsupported") return;
  try {
    timerAlerts.notify = await Notification.requestPermission();
    if (timerAlerts.notify === "granted") registerWorker();
  } catch {
    timerAlerts.notify = notificationSupport();
  }
}

export async function notifyTimerFinished(title, body) {
  if (typeof navigator !== "undefined") navigator.vibrate?.([400, 150, 400, 150, 800]);
  if (timerAlerts.notify !== "granted") return;
  const options = { body, tag: "gourmet-timer", renotify: true, requireInteraction: true, icon: "/favicon.png" };
  try {
    // Android only shows notifications through a service worker.
    const registration = await registerWorker();
    if (registration?.showNotification) {
      await registration.showNotification(title, options);
      return;
    }
  } catch { /* Fall back to a page notification below. */ }
  try {
    const note = new Notification(title, options);
    note.onclick = () => { window.focus(); note.close(); };
  } catch { /* The drawer and the sound still say so. */ }
}

// Returning to the page: the drawer is showing it, so the notification can go.
export async function clearTimerNotifications() {
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/timer-sw.js");
    const notes = await registration?.getNotifications({ tag: "gourmet-timer" });
    notes?.forEach((note) => note.close());
  } catch { /* Nothing to clear. */ }
}
