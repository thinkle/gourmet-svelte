import { afterEach, describe, expect, it } from "vitest";
import { bodyHtml } from "./recipeText.js";
import { markRecipeTimes } from "./recipeTimerText.js";
import {
  recipeTimers, startRecipeTimer, updateRecipeTimers, toggleRecipeTimer,
  restartRecipeTimer, removeRecipeTimer,
} from "./recipeTimers.svelte.js";

afterEach(() => { recipeTimers.length = 0; });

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
