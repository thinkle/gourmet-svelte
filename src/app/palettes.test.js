import { describe, expect, it } from "vitest";
import { wordColors, getColor } from "../common/colors.js";
import { palettes, paletteNames, paletteFor, automaticName, isPalette, paletteList, matchingNames, HOUSE } from "./palettes.js";

describe("the palettes a recipe can be given", () => {
  it("names every designed palette, plus the house one, each name unique", () => {
    expect(palettes.length).toBe(wordColors.length + 1);
    expect(new Set(paletteNames).size).toBe(paletteNames.length);
    expect(paletteNames).toContain(HOUSE);
    expect(paletteNames.every((name) => /^[a-z][a-z-]*$/.test(name))).toBe(true);
  });

  it("names them after their own words", () => {
    for (const name of ["chocolate", "christmas", "pumpkin", "japanese", "eggs", "pie"]) {
      expect(isPalette(name)).toBe(true);
    }
    // Renamed where the first word reads badly or is taken: the berry palette
    // matches "blueberr", and "chili" is already the chili-con-carne one.
    expect(isPalette("berry")).toBe(true);
    expect(isPalette("harissa")).toBe(true);
    expect(isPalette("blueberr")).toBe(false);
  });

  it("hands API clients a name and colors for each, and nothing else", () => {
    const list = paletteList();
    expect(list.length).toBe(palettes.length);
    expect(Object.keys(list[0]).sort()).toEqual(["accent", "bg", "fg", "name"]);
    expect(list.every((p) => /^(#|black|white)/.test(p.bg) && p.fg)).toBe(true);
  });
});

describe("which palette a recipe wears", () => {
  const carrot = { title: "Carrot Soup", ingredients: [{ text: "2 carrots" }] };

  it("reads it off the recipe when none is named, exactly as before", () => {
    expect(paletteFor(carrot)).toEqual(getColor(carrot));
    expect(paletteFor({ title: "Supper" })).toEqual(getColor({ title: "Supper" }));
    expect(automaticName(carrot)).toBe("carrot");
    expect(automaticName({ title: "Supper" })).toBe(HOUSE);
  });

  it("wears the one it names instead", () => {
    const named = paletteFor({ ...carrot, palette: "christmas" });
    expect(named).toEqual(palettes.find((p) => p.name === "christmas").color);
    expect(named).not.toEqual(getColor(carrot));
  });

  it("falls back to the automatic choice for a name it does not know, or none", () => {
    for (const palette of ["", null, undefined, "whatever", 7, {}]) {
      expect(paletteFor({ ...carrot, palette })).toEqual(getColor(carrot));
    }
  });

  it("can be asked for the house palette on purpose", () => {
    expect(paletteFor({ title: "Carrot Soup", palette: HOUSE })).toEqual(getColor(null));
  });
});

describe("the German palette", () => {
  it("takes German and Pennsylvania Dutch cooking", () => {
    for (const title of ["Wiener Schnitzel", "Käsespätzle", "Black Forest Cake", "Shoofly Pie", "Scrapple", "Dutch Baby", "Amish Noodles"]) {
      expect(automaticName({ title }), title).toBe("german");
    }
    // A category decides only when nothing in the title does: "Pot Pie" stays pie.
    expect(automaticName({ title: "Grandma's Supper", categories: [{ name: "Pennsylvania Dutch" }] })).toBe("german");
    expect(automaticName({ title: "Sue's Pot Pie", categories: [{ name: "Pennsylvania Dutch" }] })).toBe("pie");
  });

  it("leaves Dutch ovens, Dutch-process cocoa and Swedish food alone", () => {
    expect(automaticName({ title: "Dutch Oven Chicken" })).toBe("chicken");
    expect(automaticName({ title: "Dutch-oven bread" })).toBe("bread");
    expect(automaticName({ title: "Dutch process cocoa brownies" })).toBe("chocolate");
    expect(automaticName({ title: "Swedish Meatballs" })).toBe("nordic");
  });
});

describe("cuisine palettes know their dishes", () => {
  const dishes = {
    greek: ["Moussaka", "Chicken Souvlaki", "Gyros"],
    italian: ["Lasagna", "Fettuccine Alfredo", "Chicken Marsala", "Chicken Parmesan", "Margherita Pizza"],
    indian: ["Palak Paneer", "Butter Chicken", "Aloo Gobi", "Masala Dosa"],
    thai: ["Pad See Ew", "Tom Yum Soup", "Massaman Curry"],
    chinese: ["Lo Mein", "Kung Pao Chicken", "Fried Rice", "Dan Dan Noodles"],
    french: ["Coq au Vin", "Beef Bourguignon", "Crème Brûlée", "Duck Confit"],
    mexican: ["Chicken Enchiladas", "Tamales", "Mole Poblano", "Birria"],
    spanish: ["Paella", "Gazpacho", "Patatas Bravas"],
    vietnamese: ["Pho", "Banh Mi", "Bun Cha"],
    moroccan: ["Jollof Rice", "Shakshuka", "Doro Wat"],
    levant: ["Fattoush", "Lamb Kofta", "Chicken Kebabs"],
    latin: ["Beef Empanadas", "Arepas", "Jerk Chicken"],
    japanese: ["Chicken Katsu", "Gyoza", "Okonomiyaki"],
    korean: ["Bulgogi", "Bibimbap", "Kimchi Fried Rice", "Japchae"],
    nordic: ["Gravlax", "Pierogi"],
  };
  for (const [palette, titles] of Object.entries(dishes)) {
    it(`${palette}: ${titles.join(", ")}`, () => {
      for (const title of titles) expect(automaticName({ title }), title).toBe(palette);
    });
  }

  it("does not take words that only look like dishes", () => {
    const stays = {
      "Chicken and Dumplings": "chicken", // a plain dumpling is not Chinese
      "Macaroni and Cheese": "cheese", // nor is macaroni a macaron
      "Buttered Noodles": HOUSE, // noodles are not Korean
      "Classic Pound Cake": "cake", // lassi
      "Nevada Steak": "beef", // vada
      "Radish Salad": "salad", // dashi
      "Tacoma Stew": "soup", // taco
      "Molasses Cookies": "bread", // mole
    };
    for (const [title, palette] of Object.entries(stays)) expect(automaticName({ title }), title).toBe(palette);
  });
});

describe("the palettes a recipe matches", () => {
  const curry = {
    title: "Thai Fish Curry",
    categories: [{ name: "Asian" }],
    ingredients: [{ text: "2 cups coconut milk" }, { text: "1 stalk lemongrass" }],
  };

  it("lists title matches, then category matches, then ingredient ones, without repeats", () => {
    expect(matchingNames(curry)).toEqual(["ocean", "thai", "curry", "chinese", "coconut"]);
  });

  it("starts with the automatic choice, whatever the recipe", () => {
    for (const r of [curry, { title: "Carrot Soup", ingredients: [{ text: "2 carrots" }] }, { title: "Lasagna" }, { title: "Garlic Naan" }]) {
      expect(matchingNames(r)[0]).toBe(automaticName(r));
    }
  });

  it("is empty when nothing matches", () => {
    expect(matchingNames({ title: "Supper" })).toEqual([]);
    expect(matchingNames(null)).toEqual([]);
  });
});
