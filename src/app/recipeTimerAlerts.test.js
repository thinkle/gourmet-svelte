import { afterEach, describe, expect, it, vi } from "vitest";
import { holdScreenAwake, timerAlerts, notifyTimerFinished } from "./recipeTimerAlerts.svelte.js";

function fakeWakeLock() {
  const lock = new EventTarget();
  lock.release = vi.fn(async () => lock.dispatchEvent(new Event("release")));
  const request = vi.fn(async () => lock);
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  return { lock, request };
}

afterEach(() => {
  holdScreenAwake(false);
  delete navigator.wakeLock;
  timerAlerts.keepAwake = true;
  timerAlerts.awake = "off";
});

describe("keeping the screen awake", () => {
  it("holds a wake lock while timers run and lets go after", async () => {
    const { lock, request } = fakeWakeLock();
    holdScreenAwake(true);
    await vi.waitFor(() => expect(timerAlerts.awake).toBe("on"));
    expect(request).toHaveBeenCalledWith("screen");
    holdScreenAwake(false);
    expect(lock.release).toHaveBeenCalled();
    expect(timerAlerts.awake).toBe("off");
  });

  it("does not ask when the cook lets the screen sleep", () => {
    const { request } = fakeWakeLock();
    timerAlerts.keepAwake = false;
    holdScreenAwake(true);
    expect(request).not.toHaveBeenCalled();
  });

  it("says so when the browser cannot keep the screen on", async () => {
    holdScreenAwake(true);
    await vi.waitFor(() => expect(timerAlerts.awake).toBe("unsupported"));
  });
});

describe("finishing", () => {
  it("does not notify without permission", async () => {
    const Note = vi.fn();
    vi.stubGlobal("Notification", Note);
    timerAlerts.notify = "default";
    await notifyTimerFinished("Time’s up", "Boil the pasta.");
    expect(Note).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
