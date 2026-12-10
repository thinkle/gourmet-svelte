// The confirmation that stands between a full list and an empty one.
import { afterEach, describe, it, expect, vi } from "vitest";
import { mount, unmount, flushSync } from "svelte";
import ClearListDialog from "../screens/shopping/ClearListDialog.svelte";

let component;
afterEach(async () => { if (component) await unmount(component); document.body.innerHTML = ""; });

const recipes = [{ id: "a", title: "Chili" }, { id: "b", title: "Cornbread" }];
const items = [
  { id: 1, text: "2 lb onions", crossedOff: true },
  { id: 2, text: "ice cream", crossedOff: true },
  { id: 3, text: "limes", crossedOff: true },
  { id: 4, text: "batteries", crossedOff: false },
];

function show(props = {}) {
  const onclear = vi.fn();
  component = mount(ClearListDialog, { target: document.body, props: { recipes, items, onclear, oncancel: vi.fn(), ...props } });
  flushSync();
  return { onclear };
}
const button = (start) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(start));
const box = (label) => document.querySelector(`input[type=checkbox][aria-label="${label}"]`);
const tick = (label, on) => { const el = box(label); el.checked = on; el.dispatchEvent(new Event("change", { bubbles: true })); flushSync(); };
const uncheck = (label) => tick(label, false);
const check = (label) => tick(label, true);

describe("clear-the-list confirmation", () => {
  it("counts each group, ticks recipes and crossed-off items, and names what it would remove", () => {
    show();
    expect(box("Remove 2 recipes").checked).toBe(true);
    expect(box("Remove 3 items you added and crossed off").checked).toBe(true);
    expect(box("Remove 1 item you added and haven't crossed off").checked).toBe(false);
    expect(document.body.textContent).toContain("Chili, Cornbread");
    expect(document.body.textContent).toContain("2 lb onions, ice cream, limes");
    expect(document.body.textContent).toContain("batteries");
    expect(button("Clear 2 recipes and 3 items")).toBeTruthy();
  });

  it("clears the recipes and what was crossed off when confirmed, and keeps what is still to buy", () => {
    const { onclear } = show();
    button("Clear 2 recipes and 3 items").click();
    flushSync();
    expect(onclear).toHaveBeenCalledWith({ recipes: true, crossedOff: true, notCrossedOff: false });
  });

  it("follows the boxes: unticking recipes leaves the items alone", () => {
    const { onclear } = show();
    uncheck("Remove 2 recipes");
    expect(button("Clear 3 items")).toBeTruthy();
    button("Clear 3 items").click();
    flushSync();
    expect(onclear).toHaveBeenCalledWith({ recipes: false, crossedOff: true, notCrossedOff: false });
  });

  it("takes the items still to buy too, once that box is ticked", () => {
    const { onclear } = show();
    check("Remove 1 item you added and haven't crossed off");
    button("Clear 2 recipes and 4 items").click();
    flushSync();
    expect(onclear).toHaveBeenCalledWith({ recipes: true, crossedOff: true, notCrossedOff: true });
  });

  it("will not clear nothing", () => {
    const { onclear } = show();
    uncheck("Remove 2 recipes");
    uncheck("Remove 3 items you added and crossed off");
    const clear = button("Clear");
    expect(clear.disabled).toBe(true);
    clear.click();
    flushSync();
    expect(onclear).not.toHaveBeenCalled();
  });

  it("offers only the group that has anything in it, in the singular when there is one", () => {
    show({ recipes: [{ id: "a", title: "Chili" }], items: [] });
    expect(box("Remove 1 recipe")).toBeTruthy();
    expect(document.querySelectorAll("input[type=checkbox][aria-label]").length).toBe(1);
    expect(button("Clear 1 recipe")).toBeTruthy();
  });

  it("with nothing crossed off, offers the items still to buy, unticked", () => {
    show({ recipes: [], items: [{ id: 4, text: "batteries", crossedOff: false }] });
    expect(document.querySelectorAll("input[type=checkbox][aria-label]").length).toBe(1);
    expect(box("Remove 1 item you added and haven't crossed off").checked).toBe(false);
    expect(button("Clear").disabled).toBe(true);
  });

  it("puts Cancel first and Clear last, so forward is to the right", () => {
    show();
    const labels = [...document.querySelectorAll("button")].map((b) => b.textContent.trim()).filter((t) => t === "Cancel" || t.startsWith("Clear"));
    expect(labels).toEqual(["Cancel", "Clear 2 recipes and 3 items"]);
  });

  it("summarises a long list of names", () => {
    show({ items: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: n, text: `item ${n}`, crossedOff: true })) });
    expect(document.body.textContent).toContain("item 1, item 2, item 3, item 4, item 5, and 2 more");
  });
});
