// Guess a shopping aisle for an item, so the list is grouped before anyone
// has sorted anything. Plain keyword matching, no network, no model.
//
// Three tables: CURATED (below), the desktop app's own default ingredient
// table (aisleDefaults.js), and food words from WordNet (aisleWordnet.js,
// generated) to fill their gaps. An entry matches when all its words are in
// the item's words. The entry with the most words wins; between entries of the
// same length, one holding the item's last word wins ("egg noodles" is
// noodles, "banana bread" is bread); then curated beats desktop beats WordNet.
// Guesses are computed, never stored: only the user's own choices are.
import { DESKTOP_AISLES } from "./aisleDefaults.js";
import { WORDNET_AISLES } from "./aisleWordnet.js";

/** The aisles offered by default, in a sensible walking order. */
export const DEFAULT_AISLES = [
  "Produce", "Bakery", "Dairy & eggs", "Meat", "Seafood Counter", "Deli",
  "Canned", "Rice, Pasta and Grains", "International Aisle", "Baking", "Spices",
  "Oils & Condiments", "Cereal & Breakfast", "Coffee & Tea", "Soda & Water",
  "Juice", "Frozen", "Beer, Wine & Spirits",
];

const CURATED = {
  "Produce": "onion garlic lemon lime orange apple lettuce spinach kale carrot celery potato tomato cilantro parsley basil mint thyme rosemary scallion ginger banana berry cucumber zucchini squash mushroom herb cabbage broccoli cauliflower shallot leek fennel beet radish grape peach pear avocado jalapeno chive dill sage|bell pepper|lemon juice|lime juice|lemon zest|lemon rind|lemon peel|orange zest|green onion|sweet potato|garlic clove",
  "Dairy & eggs": "milk butter cheese yogurt yoghurt cream egg buttermilk parmesan mozzarella cheddar ricotta feta mascarpone|sour cream|half and half|cream cheese|heavy cream|whipping cream",
  "Meat": "chicken beef pork bacon sausage turkey lamb steak veal mutton duck goose chorizo|ground beef|ground turkey|ground pork",
  "Seafood Counter": "anchovy bass cod eel flounder haddock halibut lingcod mahi blowfish catfish herring pike pollock sanddab sardine salmon snapper sole sturgeon swordfish tilapia tilefish trout tuna whitefish whiting roe caviar crab lobster shrimp prawn crayfish abalone clam mussel octopus oyster squid scallop fish surimi|sea bass|red snapper|king crab|rock cod",
  "Deli": "prosciutto salami pastrami mortadella bologna ham hummus olives|cold cuts|deli turkey|sliced turkey|smoked turkey|sliced ham|deli cheese",
  "Bakery": "bread tortilla bagel bun pita naan baguette croissant roll",
  "Baking": "flour sugar yeast chocolate cocoa vanilla molasses cornstarch shortening sprinkle marshmallow extract pecan walnut almond toffee butterscotch soda|baking soda|baking powder|corn syrup|cream of tartar|chocolate chip|graham cracker|vanilla extract|confectioner sugar|powdered sugar|brown sugar|cake mix",
  "Spices": "salt pepper caraway cinnamon nutmeg cumin paprika oregano cayenne turmeric clove cardamom coriander|caraway seed|bay leaf|chili powder|red pepper flake|black pepper|garlic powder|onion powder",
  "Canned": "canned broth stock|canned tomato|tomato paste|tomato sauce|chicken broth|beef stock|vegetable broth|canned tuna|clam juice",
  "Rice, Pasta and Grains": "lentil chickpea pasta spaghetti linguine linguini fettuccine rigatoni fusilli macaroni penne rice noodle couscous quinoa bulgur barley farro polenta|dried bean|dried chickpea|lasagna noodle",
  "International Aisle": "tahini miso nori gochujang tamarind mirin|soy sauce|fish sauce|coconut milk|curry paste|rice vinegar|sesame oil|shrimp paste|chili paste|chilli paste|flat rice noodle|tamarind water|tamarind juice",
  "Oils & Condiments": "oil vinegar ketchup mustard mayonnaise jam salsa honey|peanut butter|cooking spray|nonstick spray|olive oil|maple syrup",
  "Frozen": "frozen|ice cream",
  "Cereal & Breakfast": "cereal oatmeal granola muesli oat pancake waffle|rolled oat|breakfast cereal|granola bar",
  "Coffee & Tea": "coffee tea espresso matcha|coffee bean|ground coffee|tea bag",
  "Soda & Water": "soda seltzer cola water|club soda|sparkling water|tonic water|soft drink|ginger ale",
  "Juice": "juice nectar|orange juice|apple juice|grape juice|cranberry juice",
  "Beer, Wine & Spirits": "wine beer brandy rum vodka whiskey whisky gin bourbon tequila sherry vermouth liqueur|white wine|red wine",
};

const norm = (w) => {
  w = w.toLowerCase();
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && w.endsWith("oes")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};
const words = (s) => String(s).toLowerCase().split(/[^a-zÀ-ſ]+/).filter((w) => w.length > 1).map(norm);

// rank: 2 curated, 1 desktop table, 0 WordNet.
const entries = [];
const add = (aisle, phrase, rank, into = entries) => {
  const w = [...new Set(words(phrase))];
  if (w.length) into.push({ aisle, w, rank });
};
for (const [aisle, spec] of Object.entries(CURATED)) {
  const [singles, ...phrases] = spec.split("|");
  for (const s of singles.split(" ")) add(aisle, s, 2);
  for (const p of phrases) add(aisle, p, 2);
}
// The desktop's broad Pantry and Meat & fish buckets are reference data.
// Reclassify their guesses into today's defaults without changing stored choices.
const curatedEntries = [...entries];
for (const [aisle, keys] of Object.entries(DESKTOP_AISLES)) {
  for (const k of keys.split("|")) {
    let target = aisle;
    if (aisle === "Pantry" || aisle === "Meat & fish") {
      target = bestMatch(k, curatedEntries)?.aisle ?? (aisle === "Pantry" ? "Oils & Condiments" : "Meat");
    }
    add(target, k, 1);
  }
}
// WordNet's words are kept apart so the generator can ask what the app
// guesses without them (scripts/wordnet-aisles.mjs).
const wordnetEntries = [];
for (const [aisle, keys] of Object.entries(WORDNET_AISLES)) {
  for (const k of keys.split("|")) add(aisle, k, 0, wordnetEntries);
}
const allEntries = [...entries, ...wordnetEntries];

/** Prefer specific phrases, then the item's last word, then curated over desktop over WordNet. */
function bestMatch(name, candidates) {
  const list = words(name);
  const have = new Set(list);
  const last = list[list.length - 1];
  const score = (e) => [e.w.length, e.w.includes(last) ? 1 : 0, e.rank];
  let best = null;
  let bestScore = null;
  for (const e of candidates) {
    if (!e.w.every((w) => have.has(w))) continue;
    const sc = score(e);
    if (!best || sc[0] > bestScore[0] || (sc[0] === bestScore[0] && (sc[1] > bestScore[1] || (sc[1] === bestScore[1] && sc[2] > bestScore[2])))) {
      best = e;
      bestScore = sc;
    }
  }
  return best;
}

/** The guessed aisle for an item name, or null when nothing matches. */
export function guessAisle(name, { wordnet = true } = {}) {
  const have = new Set(words(name));
  // Packaging tells you which part of the store to visit, even for produce/fish.
  if (have.has("frozen")) return "Frozen";
  if (have.has("canned") || have.has("tinned")) return "Canned";
  return bestMatch(name, wordnet ? allEntries : entries)?.aisle ?? null;
}
