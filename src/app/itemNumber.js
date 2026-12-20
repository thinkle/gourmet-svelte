// The item of an ingredient line, in agreement with its scaled count:
// "1 large egg" doubled reads "2 large eggs"; "3 eggs, whipped until frothy,
// with some parsley" at a third reads "1 egg, whipped until frothy, with some
// parsley".
//
// Ingredient text can be anything, so this changes a line only when it is
// sure:
//   - the recipe is scaled (at x1 the line reads exactly as written);
//   - the number counts the item itself: no unit, or a size or count word
//     ("large", "whole", "each"), never "2 cups chopped onion";
//   - the item's head noun, the last word before the first comma, bracket or
//     " for "/" with "..., is a countable noun on the list below.
// Anything else is shown as stored. The list is short on purpose: a word not
// on it ("garlic", "parsley", "flour") is never inflected.
import { COUNT_UNITS } from "./countable.js";
import { pluralCategory } from "../utils/unitNames.js";
import { getStandardUnit } from "../utils/unitAmounts.js";

// [singular, plural]. Two-word items list their last word; "bell pepper"
// is covered by "pepper", "egg yolk" by "yolk".
const NOUNS = [
  ["egg", "eggs"], ["yolk", "yolks"], ["white", "whites"],
  ["banana", "bananas"], ["avocado", "avocados"], ["lemon", "lemons"], ["lime", "limes"],
  ["orange", "oranges"], ["apple", "apples"], ["pear", "pears"], ["peach", "peaches"],
  ["plum", "plums"], ["apricot", "apricots"], ["nectarine", "nectarines"], ["mango", "mangoes"],
  ["fig", "figs"], ["date", "dates"], ["onion", "onions"], ["shallot", "shallots"],
  ["scallion", "scallions"], ["leek", "leeks"], ["carrot", "carrots"], ["parsnip", "parsnips"],
  ["beet", "beets"], ["turnip", "turnips"], ["radish", "radishes"], ["potato", "potatoes"],
  ["tomato", "tomatoes"], ["cucumber", "cucumbers"], ["zucchini", "zucchini"],
  ["eggplant", "eggplants"], ["pepper", "peppers"], ["jalapeño", "jalapeños"],
  ["jalapeno", "jalapenos"], ["chile", "chiles"], ["chili", "chilies"], ["artichoke", "artichokes"],
  ["clove", "cloves"], ["tortilla", "tortillas"], ["breast", "breasts"], ["thigh", "thighs"],
  ["drumstick", "drumsticks"], ["chop", "chops"], ["sausage", "sausages"], ["fillet", "fillets"],
  ["steak", "steaks"], ["anchovy", "anchovies"], ["sardine", "sardines"], ["bagel", "bagels"],
  ["bun", "buns"], ["roll", "rolls"], ["pita", "pitas"], ["cracker", "crackers"],
  ["cookie", "cookies"], ["marshmallow", "marshmallows"], ["bay leaf", "bay leaves"],
  ["leaf", "leaves"], ["sheet", "sheets"], ["slice", "slices"], ["strip", "strips"],
];
const BY_WORD = new Map();
for (const pair of NOUNS) for (const w of pair) BY_WORD.set(w, pair);

// Where the item's own name ends: "eggs, beaten", "eggs (room temperature)",
// "eggs for brushing", "egg plus 1 yolk".
const HEAD_END = /\s*(?:[,;(\[]|\s(?:for|with|to|or|and|plus|at|in|from|such as)\s)/i;

function countsTheItem(amount) {
  const raw = String(amount?.unit ?? "").trim() || String(amount?.standardUnit ?? "").trim();
  if (!raw) return true;
  return COUNT_UNITS.test(getStandardUnit(raw.toLowerCase()) ?? raw);
}

const matchCase = (like, word) => (like[0] === like[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word);

/** The ingredient's text, its head noun agreeing with `amount` x `mult`. */
export function itemText(text, amount, mult = 1) {
  const s = String(text ?? "");
  if (mult === 1 || !s || !amount || !Number.isFinite(Number(amount.amount))) return s;
  if (!countsTheItem(amount)) return s;
  const cut = s.search(HEAD_END);
  const head = cut < 0 ? s : s.slice(0, cut);
  const m = head.match(/([\p{L}]+(?:\s+[\p{L}]+)?)\s*$/u);
  if (!m) return s;
  // Try the last two words ("bay leaf"), then the last one.
  const lastTwo = m[1].toLowerCase();
  const lastOne = lastTwo.split(/\s+/).pop();
  const [word, pair] = BY_WORD.has(lastTwo) ? [m[1], BY_WORD.get(lastTwo)]
    : BY_WORD.has(lastOne) ? [m[1].split(/\s+/).pop(), BY_WORD.get(lastOne)] : [null, null];
  if (!pair) return s;
  const count = Math.max(Number(amount.amount) || 0, Number(amount.rangeAmount) || 0) * mult;
  const many = amount.rangeAmount != null || pluralCategory(count) !== "one";
  const right = matchCase(word, pair[many ? 1 : 0]);
  if (right === word) return s;
  const at = head.length - head.match(/\s*$/)[0].length - word.length;
  return s.slice(0, at) + right + s.slice(at + word.length);
}
