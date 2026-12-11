import { afterEach, describe, expect, it } from "vitest";
import { bodyHtml } from "./recipeText.js";
import { markRecipeTimes } from "./recipeTimerText.js";
import {
  recipeTimers, recipeTimerDrawer, startRecipeTimer, updateRecipeTimers, toggleRecipeTimer,
  restartRecipeTimer, removeRecipeTimer, addRecipeTimer, adjustRecipeTimer, setRecipeTimerDuration,
  leadRecipeTimer, declineWaitingTimers, parseTimerInput, clockLabel, timerPurpose, extendRecipeTimer, timerReadout,
} from "./recipeTimers.svelte.js";
import Times from "../utils/times.js";

afterEach(() => { recipeTimers.length = 0; recipeTimerDrawer.open = false; recipeTimerDrawer.auto = false; });

function marked(html) {
  const element = document.createElement("div");
  element.innerHTML = markRecipeTimes(html);
  return element;
}

describe("recipe timer buttons", () => {
  it("preserves the instructions while making durations including ranges clickable", () => {
    const input = "Bake 10–12 minutes, rest 1 hour 30 minutes, then hold 2 seconds.";
    const output = marked(bodyHtml(input));
    expect(output.textContent).toBe(input);
    expect([...output.querySelectorAll("button")].map((button) => [button.textContent, Number(button.dataset.seconds)]))
      .toEqual([["10–12 minutes", 720], ["1 hour 30 minutes", 5400], ["2 seconds", 2]]);
  });

  it("leaves links, ingredient markup, and amounts intact", () => {
    const output = marked('<p><a href="/other">3 minutes</a> <ing target="yeast">yeast</ing> <amount>2 cups</amount> then wait <em>4 minutes</em>.</p>');
    expect(output.querySelector("a").innerHTML).toBe("3 minutes");
    expect(output.querySelector("ing").getAttribute("target")).toBe("yeast");
    expect(output.querySelector("amount").innerHTML).toBe("2 cups");
    expect(output.querySelector("em > button").textContent).toBe("4 minutes");
  });

  it("remembers the sentence each duration came from", () => {
    const output = marked(bodyHtml("Salt the water well. Boil the pasta for 12 minutes, then drain. Toss with sauce for 2 minutes."));
    expect([...output.querySelectorAll("button")].map((button) => button.dataset.context)).toEqual([
      "Boil the pasta for 12 minutes, then drain.", "Toss with sauce for 2 minutes.",
    ]);
  });

  it("reads the sentence across inline markup", () => {
    const output = marked('<p>Simmer the <ing target="beans">beans</ing> for <em>40 minutes</em>.</p>');
    expect(output.querySelector("button").dataset.context).toBe("Simmer the beans for 40 minutes.");
  });

  it("does not turn user-provided markup into controls", () => {
    const output = marked(bodyHtml('<p><button data-seconds="1">Click me</button>, add 3 cups, then wait 0 seconds.</p>'));
    expect(output.querySelector("button")).toBeNull();
  });
});

describe("recipe timer countdowns", () => {
  it("keeps independent deadlines even when background ticks are skipped", () => {
    startRecipeTimer("Soup", "2 seconds", 2, 1000);
    startRecipeTimer("Bread", "8 seconds", 8, 1500);
    expect(updateRecipeTimers(4250)).toBe(true);
    expect(recipeTimers.map(({ title, status, remaining }) => [title, status, remaining])).toEqual([
      ["Soup", "finished", 0], ["Bread", "running", 5250],
    ]);
    expect(updateRecipeTimers(5000)).toBe(false);
    expect(updateRecipeTimers(9500)).toBe(true);
  });

  it("pauses, resumes, restarts and dismisses the same timer", () => {
    startRecipeTimer("Tea", "Steep", 10, 0);
    const [timer] = recipeTimers;
    toggleRecipeTimer(timer, 1500);
    updateRecipeTimers(4000);
    expect(timer).toMatchObject({ status: "paused", remaining: 8500 });
    toggleRecipeTimer(timer, 5000);
    updateRecipeTimers(7000);
    expect(timer).toMatchObject({ status: "running", remaining: 6500 });
    restartRecipeTimer(timer, 7000);
    expect(timer).toMatchObject({ status: "running", remaining: 10000, deadline: 17000 });
    removeRecipeTimer(timer);
    expect(recipeTimers).toHaveLength(0);
  });
});

describe("setting a timer before it starts", () => {
  it("waits for Start, opens the drawer and keeps what it is for", () => {
    const timer = addRecipeTimer({ title: "Pasta", label: "12 minutes", seconds: 720, context: "Boil the pasta for 12 minutes." });
    expect(recipeTimerDrawer.open).toBe(true);
    expect(timer).toMatchObject({ status: "ready", remaining: 720000, duration: 720000 });
    expect(timerPurpose(timer)).toBe("Boil the pasta for 12 minutes.");
    updateRecipeTimers(10_000_000);
    expect(timer.status).toBe("ready");
    toggleRecipeTimer(timer, 1000);
    expect(timer).toMatchObject({ status: "running", deadline: 721000 });
  });

  it("does not stack a duplicate of a timer still waiting to start", () => {
    const first = addRecipeTimer({ title: "Pasta", label: "12 minutes", seconds: 720, context: "Boil." });
    const again = addRecipeTimer({ title: "Pasta", label: "12 minutes", seconds: 720, context: "Boil." });
    expect(again).toBe(first);
    toggleRecipeTimer(first, 0);
    addRecipeTimer({ title: "Pasta", label: "12 minutes", seconds: 720, context: "Boil." });
    expect(recipeTimers).toHaveLength(2);
  });

  it("names a property timer by its property", () => {
    const timer = addRecipeTimer({ title: "Stew", label: "2 hours", seconds: 7200, context: "Cook time" });
    expect(timerPurpose(timer)).toBe("Cook time · 2 hours");
  });

  it("adjusts the length before starting and the time left while running", () => {
    const timer = addRecipeTimer({ title: "Eggs", label: "7 minutes", seconds: 420 });
    adjustRecipeTimer(timer, 60);
    expect(timer).toMatchObject({ duration: 480000, remaining: 480000 });
    adjustRecipeTimer(timer, -600);
    expect(timer).toMatchObject({ duration: 1000, remaining: 1000 });
    expect(setRecipeTimerDuration(timer, 300)).toBe(true);
    toggleRecipeTimer(timer, 0);
    expect(setRecipeTimerDuration(timer, 60)).toBe(false);
    adjustRecipeTimer(timer, 60, 100_000);
    expect(timer).toMatchObject({ remaining: 260000, deadline: 360000, duration: 360000 });
  });

  it("opens the drawer when a timer finishes", () => {
    startRecipeTimer("Tea", "Steep", 2, 0);
    expect(recipeTimerDrawer.open).toBe(false);
    updateRecipeTimers(2000);
    expect(recipeTimerDrawer.open).toBe(true);
  });

  it("puts finished timers first, then the soonest to finish", () => {
    const slow = startRecipeTimer("Bread", "1 hour", 3600, 0);
    const soon = startRecipeTimer("Eggs", "7 minutes", 420, 0);
    addRecipeTimer({ title: "Rice", label: "18 minutes", seconds: 1080 });
    updateRecipeTimers(1000);
    expect(leadRecipeTimer()).toBe(soon);
    updateRecipeTimers(420_000);
    expect(leadRecipeTimer()).toBe(soon);
    removeRecipeTimer(soon);
    expect(leadRecipeTimer()).toBe(slow);
  });
});

describe("timer text", () => {
  it("reads typed lengths", () => {
    const words = (text) => Times.getSecondsFromString(text);
    expect(parseTimerInput("12", words)).toBe(720);
    expect(parseTimerInput("4:30", words)).toBe(270);
    expect(parseTimerInput("1:10:00", words)).toBe(4200);
    expect(parseTimerInput("1 hour 20 minutes", words)).toBe(4800);
    expect(parseTimerInput("4:75", words)).toBeNaN();
    expect(parseTimerInput("", words)).toBeNaN();
  });

  it("shows a digital readout", () => {
    expect(clockLabel(545_000)).toBe("9:05");
    expect(clockLabel(720_000)).toBe("12:00");
    expect(clockLabel(3_849_000)).toBe("1:04:09");
    expect(clockLabel(400)).toBe("0:01");
    expect(clockLabel(0)).toBe("0:00");
  });
});

describe("after a timer goes off", () => {
  it("counts how long ago, below zero", () => {
    const timer = startRecipeTimer("Pasta", "12 minutes", 720, 0);
    updateRecipeTimers(720_000);
    expect(timerReadout(timer)).toBe("−0:00");
    updateRecipeTimers(720_000 + 252_400);
    expect(timer).toMatchObject({ status: "finished", remaining: 0, overdue: 252_400 });
    expect(timerReadout(timer)).toBe("−4:12");
  });

  it("closes the drawer the alarm opened once the alarm is dismissed", () => {
    const pasta = startRecipeTimer("Pasta", "12 minutes", 720, 0);
    startRecipeTimer("Bread", "1 hour", 3600, 0);
    updateRecipeTimers(720_000);
    expect(recipeTimerDrawer).toMatchObject({ open: true, auto: true });
    removeRecipeTimer(pasta);
    expect(recipeTimers).toHaveLength(1);
    expect(recipeTimerDrawer).toMatchObject({ open: false, auto: false });
  });

  it("leaves a drawer the cook opened alone", () => {
    const pasta = startRecipeTimer("Pasta", "12 minutes", 720, 0);
    startRecipeTimer("Bread", "1 hour", 3600, 0);
    recipeTimerDrawer.open = true;
    updateRecipeTimers(720_000);
    removeRecipeTimer(pasta);
    expect(recipeTimerDrawer.open).toBe(true);
  });

  it("takes five more minutes, or the whole length again", () => {
    const timer = startRecipeTimer("Pasta", "12 minutes", 720, 0);
    updateRecipeTimers(800_000);
    extendRecipeTimer(timer, 300, 800_000);
    expect(timer).toMatchObject({ status: "running", remaining: 300_000, duration: 300_000, overdue: 0, deadline: 1_100_000 });
    expect(recipeTimerDrawer.open).toBe(false);
    updateRecipeTimers(1_100_000);
    restartRecipeTimer(timer, 1_200_000);
    expect(timer).toMatchObject({ status: "running", remaining: 720_000, duration: 720_000, deadline: 1_920_000 });
  });

  it("restarts at the length it was set to, not a later nudge", () => {
    const timer = addRecipeTimer({ title: "Eggs", label: "7 minutes", seconds: 420 });
    adjustRecipeTimer(timer, 60);
    toggleRecipeTimer(timer, 0);
    adjustRecipeTimer(timer, 120, 0);
    updateRecipeTimers(600_000);
    restartRecipeTimer(timer, 600_000);
    expect(timer.remaining).toBe(480_000);
  });
});

describe("the drawer asks, then gets out of the way", () => {
  it("pops up for a timer just set and goes down once it starts", () => {
    startRecipeTimer("Bread", "1 hour", 3600, 0);
    const eggs = addRecipeTimer({ title: "Eggs", label: "7 minutes", seconds: 420 });
    expect(recipeTimerDrawer).toMatchObject({ open: true, auto: true });
    toggleRecipeTimer(eggs, 0);
    expect(recipeTimerDrawer).toMatchObject({ open: false, auto: false });
  });

  it("goes down, or away, when the timer is cancelled", () => {
    const eggs = addRecipeTimer({ title: "Eggs", label: "7 minutes", seconds: 420 });
    removeRecipeTimer(eggs);
    expect(recipeTimers).toHaveLength(0);
    expect(recipeTimerDrawer.open).toBe(false);
  });

  it("stays open if the cook opened it", () => {
    const bread = startRecipeTimer("Bread", "1 hour", 3600, 0);
    recipeTimerDrawer.open = true;
    toggleRecipeTimer(bread, 1000);
    toggleRecipeTimer(bread, 2000);
    expect(recipeTimerDrawer.open).toBe(true);
  });
});

describe("closing the drawer", () => {
  it("drops timers that were never started and keeps the rest", () => {
    const bread = startRecipeTimer("Bread", "1 hour", 3600, 0);
    addRecipeTimer({ title: "Eggs", label: "7 minutes", seconds: 420 });
    recipeTimerDrawer.open = false;
    declineWaitingTimers();
    expect(recipeTimers).toEqual([bread]);
  });

  it("leaves no drawer when the only timer was never started", () => {
    addRecipeTimer({ title: "Eggs", label: "7 minutes", seconds: 420 });
    recipeTimerDrawer.open = false;
    declineWaitingTimers();
    expect(recipeTimers).toHaveLength(0);
  });
});
