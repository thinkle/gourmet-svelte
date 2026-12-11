// The shopping list: where it lives and how it is saved.
//
// The list is a stored recipe document (isShoppingList), kept in the local
// Dexie cache and synced like any recipe (see specs/shopping-list.md). Reads
// come from the cache; every change re-reads the cached row, edits it and
// saves it through the kept glue layer (recipeData), so it reaches the server
// the same way a recipe edit does.
//
// With no signed-in database user (fixtures mode, signed out) the save goes to
// the local row only and never touches the glue layer or the network.
import { get } from "svelte/store";
import { user } from "../stores/userStore.js";
import recipeData from "../data/recipeData.js";
import localRecipeData from "../data/local/dexieApi.js";
import { buildList, chooseList, refFor, isRef, itemKey, baseKey } from "./shoppingList.js";
import { parseIngredientText } from "../utils/ingredientParsing.js";
import { getToken } from "../auth/session.js";
import { authenticatedFetch } from "../auth/authenticatedFetch.js";
import { createLiveShopping } from "./liveShopping.js";
import { liveShoppingStore } from "./liveShoppingStorage.js";

export const shopping = $state({ rec: null, loaded: false, error: null, saving: false });
export const live = $state({ enabled: false, pending: 0, status: 'off', error: null, notice: null });

let liveEngine;
let liveScope;
let liveVisible = false;
let liveListId;
let restoring;
const accountKey = (u) => u?.remoteUser?.dbUser ? JSON.stringify([u.email, u.remoteUser.dbUser.linked || u.email]) : null;
let identityKey;
let currentListId;
user.subscribe((u) => {
  const next = accountKey(u);
  if (next === identityKey) return;
  identityKey = next;
  currentListId = undefined;
  liveEngine?.dispose();
  liveEngine = null; liveScope = null; liveListId = null; restoring = null;
  Object.assign(live, { enabled: false, pending: 0, status: 'off', error: null, notice: null });
});

async function configureLive(rec) {
  if (!canReachServer() || !rec?._id) return;
  const scope = JSON.stringify([identityKey, rec._id]);
  if (liveScope === scope) { await restoring; return; }
  liveEngine?.dispose();
  liveScope = scope; liveListId = rec._id;
  const stillCurrent = () => liveScope === scope;
  const engine = createLiveShopping({
    store: liveShoppingStore(scope),
    canPoll: () => stillCurrent() && liveVisible && canReachServer()
      && document.visibilityState === 'visible' && navigator.onLine !== false,
    request: async (action) => {
      const token = await getToken();
      if (!stillCurrent()) throw new Error('Account changed.');
      const response = await fetch('/.netlify/functions/live-shopping', {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ listId: rec._id, ...(action ? { action } : {}) }),
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json();
      if (!response.ok) throw Object.assign(new Error(body.error || 'Could not sync live shopping.'), { status: response.status });
      return body;
    },
    onSnapshot: async (snapshot) => {
      if (!stillCurrent()) return;
      const cached = await localRecipeData.getRecipe(undefined, { mongoId: snapshot._id });
      if (!stillCurrent()) return;
      // Keep cached images and device-local ids; live writes are already confirmed server saves.
      await localRecipeData.updateServerRecipe({ ...structuredClone(snapshot), images: cached?.images || [], savedRemote: 1 });
      if (stillCurrent() && !live.enabled) await loadShopping();
    },
    onChange: ({ recipe, ...state }) => {
      if (!stillCurrent()) return;
      Object.assign(live, state);
      if (recipe) shopping.rec = { ...recipe, id: shopping.rec?.id };
    },
  });
  liveEngine = engine;
  restoring = engine.restore();
  try { await restoring; }
  catch (err) {
    engine.dispose();
    if (stillCurrent()) { liveEngine = null; liveScope = null; restoring = null; }
    throw err;
  }
  if (stillCurrent()) engine.wake();
}

export function setLiveShoppingVisible(visible) { liveVisible = visible; liveEngine?.wake(); }
export const retryLiveShopping = () => liveEngine?.retry();
export async function toggleLiveShopping() {
  try {
    await queue;
    if (live.enabled) { await liveEngine.disable(); await loadShopping(); return; }
    const rec = cachedList(await readRows());
    if (!canReachServer()) throw new Error('Sign in to use live shopping.');
    if (!rec?._id || !rec.savedRemote) throw new Error('Save and sync your shopping list before enabling live mode.');
    if (navigator.onLine === false) throw new Error('Connect once to start live shopping. After that, shopping works offline.');
    await configureLive(rec);
    await liveEngine.enable();
    shopping.error = null;
  } catch (err) { live.error = err.message || String(err); }
}

let localOnly = false;
/** Fixtures mode calls this so nothing can reach the server from it. */
export const useLocalOnly = () => { localOnly = true; };
const canReachServer = () => !localOnly && !!get(user)?.remoteUser?.dbUser;

async function readRows() {
  if (!localRecipeData.db) await localRecipeData.connect();
  const profile = get(user);
  const account = !localOnly && profile?.remoteUser?.dbUser
    ? profile.remoteUser.account || profile.remoteUser.dbUser.linked || profile.email
    : null;
  return localRecipeData.db.recipes.filter((r) => r.isShoppingList
    && (!account || !r.owner?.email || r.owner.email === account)).toArray();
}

function cachedList(rows) {
  return currentListId === undefined
    ? chooseList(rows)
    : rows.find((row) => currentListId === null
      ? !row._id && row.savedRemote === 0
      : row._id === currentListId) ?? null;
}

async function refreshCurrentList(create) {
  const profile = get(user);
  const scope = identityKey;
  const response = await authenticatedFetch(profile, '/.netlify/functions/api/shopping-list/current', {
    method: create ? 'POST' : 'GET',
    cache: 'no-store',
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Could not find the shared shopping list.');
  if (scope !== identityKey || get(user) !== profile) throw new Error('Account changed.');
  const { recipe } = body;
  currentListId = recipe?._id ?? null;
  if (!recipe) return cachedList(await readRows());
  if (!localRecipeData.db) await localRecipeData.connect();
  const cached = await localRecipeData.getRecipe(undefined, { mongoId: recipe._id });
  if (cached?.savedRemote === 0) return cached;
  const id = await localRecipeData.updateServerRecipe({ ...recipe, savedRemote: 1 });
  return localRecipeData.getRecipe(id);
}

function canRefresh() {
  return canReachServer() && navigator.onLine !== false;
}

/** Resolve the shared list after sync; use its cached copy between saves. */
export function loadShopping(refresh = false) {
  if (!refresh) return readShopping(false);
  const run = () => readShopping(true);
  queue = queue.then(run, run);
  return queue;
}

async function readShopping(refresh) {
  try {
    const rows = await readRows();
    if (!live.enabled) {
      shopping.rec = cachedList(rows);
      if (refresh && canRefresh()) shopping.rec = await refreshCurrentList(false);
    }
    const rec = live.enabled ? rows.find((r) => r._id === liveListId) : shopping.rec;
    if (rec) {
      try { await configureLive(rec); }
      catch { live.error = 'Could not restore live shopping on this phone. Try enabling it again.'; }
    }
    shopping.error = null;
  } catch (err) {
    console.error("Could not read the shopping list", err);
    shopping.error = String(err?.message ?? err);
  }
  shopping.loaded = true;
}

const blankList = () => ({ title: "Shopping List", isShoppingList: 1, ingredients: [], images: [], deleted: 0, share: 0 });

async function persist(rec) {
  if (canReachServer()) {
    if (rec.id !== undefined) await recipeData.updateRecipe(rec);
    else await recipeData.addRecipe(rec);
  } else {
    rec.last_modified = Date.now();
    rec.savedRemote = 0; // the kept sync uploads it when there is an account
    rec.id = await localRecipeData.updateRecipe(rec);
  }
}

// One change at a time: each re-reads the row, so they must not interleave.
let queue = Promise.resolve();
function change(edit) {
  const run = async () => {
    if (live.enabled || live.status === 'joining') {
      shopping.error = 'Turn live mode off before editing the list. Checkmarks still work in live mode.';
      return;
    }
    shopping.saving = true;
    try {
      let rec;
      if (canRefresh()) {
        try { rec = await refreshCurrentList(true); }
        catch (error) {
          if (!(error instanceof TypeError)) throw error;
        }
      }
      rec ??= cachedList(await readRows()) ?? blankList();
      edit(rec);
      rec.ingredients ??= [];
      await persist(rec);
      await loadShopping();
    } catch (err) {
      console.error("Could not save the shopping list", err);
      shopping.error = String(err?.message ?? err);
    } finally {
      shopping.saving = false;
    }
  };
  queue = queue.then(run, run);
  return queue;
}

const nextId = (rec) => rec.ingredients.reduce((n, i) => Math.max(n, Number(i.id) || 0), 0) + 1;

/** Put a recipe on the list at a multiplier; on the list already, the multipliers add. */
export const addRecipe = (recipe, mult = 1) => change((rec) => {
  const ref = refFor(recipe);
  const there = rec.ingredients.find((i) => isRef(i) && i.reference === ref);
  if (there) there.amount = { ...there.amount, amount: (there.amount?.amount || 1) + mult, unit: "recipe" };
  else {
    const entry = { id: nextId(rec), text: recipe.title, amount: { amount: mult, unit: "recipe" }, reference: ref };
    if (recipe._id) entry.referenceExists = true;
    rec.ingredients.push(entry);
  }
});

export const setRecipeMultiplier = (ref, mult) => change((rec) => {
  const e = rec.ingredients.find((i) => isRef(i) && i.reference === ref);
  if (e && mult > 0) e.amount = { ...e.amount, amount: mult, unit: "recipe" };
});

function pruneTripMarks(rec, recipes) {
  if (!rec.cart?.length && !rec.trip?.length) return;
  const { keys } = buildList(rec, recipes);
  rec.cart = (rec.cart ?? []).filter((key) => keys.has(key));
  rec.trip = (rec.trip ?? []).filter((key) => keys.has(key));
}

export const removeRecipe = (ref, recipes) => change((rec) => {
  rec.ingredients = rec.ingredients.filter((i) => !(isRef(i) && i.reference === ref));
  pruneTripMarks(rec, recipes);
});

/** A loose item, typed the way a cook writes it: "2 lb onions". */
export const addItem = (text) => change((rec) => {
  const clean = (text ?? "").trim();
  if (!clean) return;
  const entry = { ...parseIngredientText(clean), id: nextId(rec) };
  const key = rec.keyAliases?.[baseKey(entry)] ?? baseKey(entry);
  rec.excludedItems = (rec.excludedItems ?? []).filter((k) => k !== key);
  rec.ingredients.push(entry);
});

export const removeItem = (ids, recipes) => change((rec) => {
  rec.ingredients = rec.ingredients.filter((i) => !(i.id !== undefined && !isRef(i) && ids.includes(i.id)));
  pruneTripMarks(rec, recipes);
});

/**
   Take whole groups off the list at once: the recipes on it, and the items
   typed in by hand -- those crossed off (in the cart this trip), those not,
   or both (`items` is shorthand for both). What is remembered for every list
   -- pantry items, aisles, item renames -- is never touched, so clearing the
   list does not undo months of tidying.

   A recipe's ingredients go with the recipe or stay with it; they are never
   hidden one by one here, since a hidden item would stay hidden for the next
   recipe that needs it.

   The per-trip marks (cart, this-trip) are keyed by item, and an item only
   exists while something on the list contributes to it. A half-cleared list
   keeps the items still on it crossed off.
*/
export const clearList = ({ recipes = false, items = false, crossedOff = items, notCrossedOff = items } = {}, sourceRecipes = []) => change((rec) => {
  if (!recipes && !crossedOff && !notCrossedOff) return;
  const inCart = new Set(crossedOff !== notCrossedOff ? crossedOffIds(rec, sourceRecipes) : []);
  rec.ingredients = rec.ingredients.filter((i) => (isRef(i) ? !recipes : !(inCart.has(i.id) ? crossedOff : notCrossedOff)));
  pruneTripMarks(rec, sourceRecipes);
  if (!rec.ingredients.length) rec.excludedItems = [];
});

/** Ids of the items typed in by hand that are crossed off (in the cart) on this trip. */
export const crossedOffIds = (rec, recipes = []) =>
  buildList(rec, recipes).items.filter((item) => item.state === "cart").flatMap((item) => item.looseIds).filter((id) => id !== undefined);

const without = (arr, k) => (arr ?? []).filter((x) => x !== k);
const withKey = (arr, k) => [...new Set([...(arr ?? []), k])];

// The three states of an item (desktop Gourmet's shopping list and pantry, plus the store trip):
//   To buy -> In the cart (this trip) -> gone at "Done shopping"
//   Already have (remembered for every list); "this trip" puts one back in To buy
// All of it is stored on the list document: cart, alreadyHave, alreadyHaveOff, trip.

/** Tap an item into the cart, or back out of it. */
async function liveAction(type, key, on) {
  try { await liveEngine.enqueue(type, key, on); shopping.error = null; }
  catch (err) { shopping.error = err.message || String(err); }
}
export const setCart = (key, on) => live.enabled ? liveAction('cart', key, on) : change((rec) => {
  rec.cart = on ? withKey(rec.cart, key) : without(rec.cart, key);
});

/** "Already have" for good (every list), or out of it again. */
export const setAlreadyHave = (key, on) => change((rec) => {
  rec.trip = without(rec.trip, key);
  rec.cart = without(rec.cart, key);
  if (on) { rec.alreadyHave = withKey(rec.alreadyHave, key); rec.alreadyHaveOff = without(rec.alreadyHaveOff, key); }
  else {
    // alreadyHaveOff also overrides a default or an old recipe's "ignore", which are never written to.
    rec.alreadyHave = without(rec.alreadyHave, key);
    rec.alreadyHaveOff = withKey(rec.alreadyHaveOff, key);
  }
});

/** An Already have item wanted on this trip only. */
export const wantThisTrip = (key) => change((rec) => { rec.trip = withKey(rec.trip, key); });

/** The trip is over: empty the cart and forget this trip's put-backs. */
export const doneShopping = () => live.enabled ? liveAction('done') : change((rec) => { rec.cart = []; rec.trip = []; });

/** Shopping category (aisle) for an item key, remembered for every future list. Empty name clears it. */
export const setCategory = (key, name) => change((rec) => {
  const n = (name ?? "").trim();
  rec.aisles = { ...(rec.aisles ?? {}) };
  if (n) rec.aisles[key] = n;
  else delete rec.aisles[key];
});

/** Save the category order (the full list, as shown). */
export const setCategoryOrder = (names) => change((rec) => { rec.aisleOrder = [...names]; });

/** Rename or merge an item: every ingredient that had these keys is now this key. */
export const renameItem = (baseKeys, currentKey, newName) => change((rec) => {
  const target = (newName ?? "").trim().toLowerCase();
  if (!target) return;
  rec.keyAliases = { ...(rec.keyAliases ?? {}) };
  for (const b of baseKeys) { if (b === target) delete rec.keyAliases[b]; else rec.keyAliases[b] = target; }
  // The item keeps its category and state under the new key.
  const move = (arr) => (arr ?? []).map((k) => (k === currentKey ? target : k));
  rec.cart = move(rec.cart); rec.alreadyHave = move(rec.alreadyHave); rec.trip = move(rec.trip);
  rec.aisles = { ...(rec.aisles ?? {}) };
  if (rec.aisles[currentKey] && !rec.aisles[target]) rec.aisles[target] = rec.aisles[currentKey];
});

export { itemKey };
