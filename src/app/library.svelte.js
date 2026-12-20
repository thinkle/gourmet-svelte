// The signed-in person's recipes, as the screens want them.
//
// Recipes live in the kept local cache (Dexie) and are kept in step with the
// server by the kept sync code. This module shows what the cache has at once,
// starts a sync, and refreshes as recipes arrive.
import Dexie from "dexie";
import { get } from "svelte/store";
import { user } from "../stores/userStore.js";
import { signIn } from "../auth/session.js";
import recipeData, { connectedRemote } from "../data/recipeData.js";
import localRecipeData from "../data/local/dexieApi.js";
import { prepare, isRecipe } from "./lib.js";

export const library = $state({
  /** "signed-out" | "signing-in" | "agreement" | "loading" | "ready" | "error" */
  status: "signed-out",
  recipes: [],
  syncing: false,
  error: null,
  needsSignIn: false,
  who: null,
  account: null,
});

let running = null; // the account a load is in flight or done for
let fixturesMode = false;

// The stored rows as read, by local id: the editor edits these, not the
// screens' prepared copies.
const rows = new Map();
function show(list) {
  rows.clear();
  for (const r of list) rows.set(r.id, r);
  library.recipes = list.filter(isRecipe).map(prepare);
}

/** The stored record for a local id, as it was read (do not mutate). */
export const storedRecipe = (id) => rows.get(id);

/** After a save or delete: show the stored record without re-reading everything. */
export function putRecipe(row) {
  rows.set(row.id, row);
  const i = library.recipes.findIndex((r) => r.id === row.id);
  if (!isRecipe(row)) { if (i >= 0) library.recipes.splice(i, 1); }
  else if (i >= 0) library.recipes[i] = prepare(row);
  else library.recipes.unshift(prepare(row));
}

async function readCache() {
  if (!localRecipeData.db) await localRecipeData.connect();
  show(await localRecipeData.db.recipes.toArray());
}

// Saves made in fixtures mode go to this browser's local cache, where the
// kept sync would upload them at the next sign-in. They must never reach the
// server: if this origin later signs in, that cache is thrown away first.
const FIXTURE_WRITES = "gourmet.fixtureWrites";
function storage(fn) { try { return fn(globalThis.localStorage); } catch { return null; } }
async function dropFixtureWrites() {
  if (!storage((s) => s.getItem(FIXTURE_WRITES))) return;
  localRecipeData.db?.close();
  localRecipeData.db = null;
  await Dexie.delete("Recipes");
  storage((s) => s.removeItem(FIXTURE_WRITES));
}

async function guard() {
  if (!localRecipeData.db) await localRecipeData.connect();
  if (!fixturesMode) return;
  if (get(user) || get(connectedRemote)) throw new Error("Fixtures mode does not save while signed in.");
  storage((s) => s.setItem(FIXTURE_WRITES, "1"));
}

/**
   The data layer the editor saves through: Gourmet's kept recipeData. In
   fixtures mode it refuses to run with anyone signed in, so a save there can
   only reach the local cache.
*/
export const editorData = {
  async updateRecipe(recipe, stamp) {
    await guard();
    return recipeData.updateRecipe(recipe, stamp);
  },
  async addRecipe(recipe) {
    await guard();
    return recipeData.addRecipe(recipe);
  },
};

const isSignInError = (err) =>
  [err?.status, err?.statusCode, err?.code].some((code) => Number(code) === 401)
  || /^(not signed in|unauthorized|no user!?)$/i.test(String(err?.error ?? err?.message ?? err));

function offerSignIn() {
  library.error = null;
  library.needsSignIn = true;
  return signIn();
}

async function load(account, interactive = false) {
  running = account;
  library.error = null;
  library.needsSignIn = false;
  library.syncing = true;
  lastSync = Date.now();
  try {
    await dropFixtureWrites();
    await readCache();
    library.status = library.recipes.length ? "ready" : "loading";
    let pending = false;
    await recipeData.sync(false, {
      // Recipes arrive in batches; show them without re-reading on every one.
      onPartialSync: () => {
        if (pending) return;
        pending = true;
        setTimeout(async () => { pending = false; if (running === account) await readCache(); }, 400);
      },
    });
    if (running !== account) return;
    await readCache();
    library.status = "ready";
  } catch (err) {
    // Signing out while a request is in flight must stay signed out.
    if (running !== account) return;
    if (isSignInError(err)) {
      library.error = null;
      library.needsSignIn = true;
      library.status = library.recipes.length ? "ready" : "error";
      if (interactive) offerSignIn();
      return;
    }
    console.error("Could not load recipes", err);
    library.error = String(err?.error ?? err?.message ?? err);
    // What the cache already had is still worth showing.
    library.status = library.recipes.length ? "ready" : "error";
  } finally {
    if (running === account) library.syncing = false;
  }
}

// Recipes also change on the server while the app is open: the MCP and the
// REST API write there directly, and another device may too. The app used to
// learn of those only at sign-in or on Reload, so its list, search and open
// tabs kept the old copy. Coming back to the app (the tab shown again, or the
// window focused) now syncs quietly, at most once a minute, and an app left
// open and in view syncs every five minutes.
const QUIET_SYNC_GAP = 60 * 1000;
const QUIET_SYNC_EVERY = 5 * 60 * 1000;
let lastSync = 0;
function quietSync() {
  if (fixturesMode || !running || library.syncing || library.needsSignIn) return;
  if (library.status !== "ready" || document.visibilityState === "hidden") return;
  if (Date.now() - lastSync < QUIET_SYNC_GAP) return;
  load(running);
}
if (typeof window !== "undefined") {
  document.addEventListener("visibilitychange", quietSync);
  window.addEventListener("focus", quietSync);
  setInterval(() => { if (Date.now() - lastSync >= QUIET_SYNC_EVERY) quietSync(); }, QUIET_SYNC_GAP);
}

export const reload = () => {
  if (fixturesMode || library.syncing || library.status === "agreement") return;
  const current = get(user);
  if (!current || library.needsSignIn) return offerSignIn();
  if (!running) return user.retrySignIn();
  return load(running, true);
};

user.subscribe((u) => {
  // Fixtures mode never loads an account (and never syncs).
  if (fixturesMode) return;
  if (!u) {
    running = null;
    rows.clear();
    Object.assign(library, { status: "signed-out", recipes: [], syncing: false, error: null, needsSignIn: false, who: null, account: null });
    return;
  }
  const dbUser = u.remoteUser?.dbUser;
  library.who = dbUser?.name || u.username || u.email;
  if (dbUser?.newUser === true) {
    running = null;
    rows.clear();
    Object.assign(library, { status: "agreement", recipes: [], syncing: false, error: null, needsSignIn: false, account: null });
    return;
  }
  const account = dbUser && (u.remoteUser.account || u.email);
  library.account = account || null;
  if (!account) {
    library.error = u.signInError ?? null;
    library.status = u.signInError ? "error" : "signing-in";
    return;
  }
  if (running !== account || library.needsSignIn) load(account);
});

// Design work without signing in: `npm run dev`, then open /?fixtures with a
// local, uncommitted src/app/fixtures.local.json (an array of stored recipes).
const fixtures = import.meta.glob("./fixtures.local.json");
export async function loadFixtures() {
  const file = fixtures["./fixtures.local.json"];
  if (!import.meta.env.DEV || !file) return false;
  fixturesMode = true;
  show((await file()).default);
  Object.assign(library, { status: "ready", who: "Fixtures", account: "fixtures" });
  return true;
}
