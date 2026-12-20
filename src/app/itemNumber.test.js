import { describe, it, expect } from "vitest";
import { itemText } from "./itemNumber.js";

const A = (amount, unit) => ({ amount, unit });

describe("item agreement when scaled", () => {
  it("leaves a line as written at x1", () => {
    expect(itemText("egg", A(2, "large"), 1)).toBe("egg");
  });
  it("makes a counted item plural or singular to match", () => {
    expect(itemText("egg", A(1, "large"), 2)).toBe("eggs");
    expect(itemText("eggs, whipped until frothy, with some parsley", A(3), 1 / 3))
      .toBe("egg, whipped until frothy, with some parsley");
    expect(itemText("onion, diced", A(1), 3)).toBe("onions, diced");
    expect(itemText("small potato (about 4 oz)", A(1), 2)).toBe("small potatoes (about 4 oz)");
    expect(itemText("bay leaf", A(1), 2)).toBe("bay leaves");
    expect(itemText("red bell pepper", A(1), 2)).toBe("red bell peppers");
    expect(itemText("Lemon", A(1), 2)).toBe("Lemons");
  });
  it("a piece word that leads the item is the one that agrees", () => {
    expect(itemText("loaf crusty bread, cubed", A(1), 2)).toBe("loaves crusty bread, cubed");
    expect(itemText("ears of corn", A(4), 0.25)).toBe("ear of corn");
    expect(itemText("bulb fennel", A(1), 2)).toBe("bulbs fennel");
    // A piece word alone is the item itself.
    expect(itemText("loaf", A(1), 2)).toBe("loaves");
  });
  it("knows whole fruit and other counted things", () => {
    expect(itemText("strawberries, hulled", A(12), 1 / 12)).toBe("strawberry, hulled");
    expect(itemText("whole chicken", A(1), 2)).toBe("whole chickens");
    expect(itemText("shrimp", A(1), 2)).toBe("shrimp");
  });
  it("half of one is still one", () => {
    expect(itemText("onions", A(2), 0.25)).toBe("onion");
  });
  it("leaves measured items and unknown nouns alone", () => {
    expect(itemText("chopped onion", A(1, "cup"), 2)).toBe("chopped onion");
    expect(itemText("garlic", A(1), 3)).toBe("garlic");
    expect(itemText("parsley, for garnish", A(1), 3)).toBe("parsley, for garnish");
    expect(itemText("egg noodles", A(8, "oz"), 0.5)).toBe("egg noodles");
  });
  it("only the head noun changes, not words after it", () => {
    expect(itemText("egg plus 1 yolk", A(1), 2)).toBe("eggs plus 1 yolk");
    expect(itemText("tortillas for serving", A(8), 0.125)).toBe("tortilla for serving");
  });
});
