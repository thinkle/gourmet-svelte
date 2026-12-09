// Choosing a recipe's palette by how it looks, not only by its name.
import { afterEach, describe, it, expect, vi } from "vitest";
import { mount, unmount, flushSync } from "svelte";
import PaletteChooser from "./PaletteChooser.svelte";
import { palettes } from "../app/palettes.js";

// jsdom has no Popover API; the menu closes itself with it after a pick.
HTMLElement.prototype.hidePopover ??= function () {};
HTMLElement.prototype.showPopover ??= function () {};

let component;
afterEach(async () => { if (component) await unmount(component); document.body.innerHTML = ""; });

function show(props = {}) {
  const onchange = vi.fn();
  component = mount(PaletteChooser, { target: document.body, props: { recipe: { title: "Chocolate cake" }, onchange, ...props } });
  flushSync();
  return { onchange };
}
const choices = () => [...document.querySelectorAll("[role=menuitemradio]")];
const choice = (label) => choices().find((b) => b.textContent.trim() === label);
const swatchOf = (el) => el.querySelector(".palette-swatch");

describe("palette chooser", () => {
  it("offers automatic and every palette, each with its own swatch", () => {
    show();
    expect(choices().length).toBe(palettes.length + 1);
    for (const p of palettes) {
      const s = swatchOf(choice(p.name));
      expect(s, p.name).toBeTruthy();
      expect(s.style.getPropertyValue("--swatch-bg")).toBe(p.color.bg);
    }
  });

  it("shows the automatic palette on the button when none is chosen", () => {
    show();
    const trigger = document.querySelector(".palette-chooser .trigger-label");
    expect(trigger.textContent).toContain("Automatic (chocolate)");
    const chocolate = palettes.find((p) => p.name === "chocolate").color;
    expect(swatchOf(trigger).style.getPropertyValue("--swatch-bg")).toBe(chocolate.bg);
    expect(choice("Automatic (chocolate)").getAttribute("aria-checked")).toBe("true");
  });

  it("shows and marks a chosen palette", () => {
    show({ value: "christmas" });
    const trigger = document.querySelector(".palette-chooser .trigger-label");
    expect(trigger.textContent.trim()).toBe("christmas");
    expect(choice("christmas").getAttribute("aria-checked")).toBe("true");
    expect(choice("Automatic (chocolate)").getAttribute("aria-checked")).toBe("false");
  });

  it("reports a pick by name, and automatic as empty", () => {
    const { onchange } = show({ value: "christmas" });
    choice("pumpkin").click();
    choice("Automatic (chocolate)").click();
    expect(onchange.mock.calls).toEqual([["pumpkin"], [""]]);
  });

  it("offers the recipe's matches first, then the rest A to Z", () => {
    show({ recipe: { title: "Chocolate Pumpkin Pie" } });
    const names = choices().map((b) => b.textContent.trim());
    expect(names.slice(0, 4)).toEqual(["Automatic (chocolate)", "chocolate", "pumpkin", "pie"]);
    const rest = names.slice(4);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
    expect(rest).not.toContain("chocolate");
    expect(document.querySelector("[role=separator]")).toBeTruthy();
  });
});
