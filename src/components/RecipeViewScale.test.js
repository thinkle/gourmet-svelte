import { describe, it, expect, afterEach } from "vitest";
import { mount, unmount, flushSync, tick } from "svelte";
import RecipeView from "../screens/recipe/RecipeView.svelte";

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} };
let component;
afterEach(async () => { if (component) await unmount(component); document.body.innerHTML = ""; });

const recipe = {
  id: 1, title: "Haluski", text: [], tidyCats: [], color: { bg: "#333", fg: "#fff", accent: "#f80" },
  ingredients: [
    { text: "onion", amount: { amount: 1 } },
    { text: "garlic cloves", amount: { amount: 4, unit: "cloves" } },
  ],
};
recipe.flat = recipe.ingredients;

function show() {
  component = mount(RecipeView, { target: document.body, props: { recipe, stored: () => recipe } });
  flushSync();
}
const countRows = () => document.querySelectorAll(".scale-to");
const inPinnedHead = (el) => Boolean(el.closest(".pane-head"));

describe("recipe scaling controls", () => {
  it("hides the 'With N onion' rows at x1 and keeps the shopping button out of the pinned head", () => {
    show();
    expect(countRows().length).toBe(0);
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Add to shopping list"));
    expect(button).toBeTruthy();
    expect(inPinnedHead(button)).toBe(false);
    expect(inPinnedHead(document.querySelector(".multiplier"))).toBe(true);
  });

  it("shows the count rows, outside the pinned head, once the recipe is scaled", async () => {
    show();
    document.querySelector('.multiplier [aria-label^="Increase"], .multiplier button:last-of-type').click();
    flushSync(); await tick();
    expect(countRows().length).toBe(2);
    for (const row of countRows()) expect(inPinnedHead(row)).toBe(false);
  });
});
