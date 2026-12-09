// Sync must never let a server recipe choose its own slot in the local cache.
import { vi, it, expect } from "vitest";
import Dexie from "dexie";
import indexedDB from "fake-indexeddb";
import IDBKeyRange from "fake-indexeddb/lib/FDBKeyRange";
import { testRecs } from "../common/mocks/recipes.js";

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;

let mockServer = [];
let failAdd = false;

vi.mock("../stores/userStore.js", () => ({
  user: {
    subscribe(fn) {
      fn({ remoteUser: { dbUser: {} } });
      return () => {};
    },
  },
}));

vi.mock("./remoteRecipeData.js", () => ({
  RecipeData: () => ({
    async addRecipe(recipe) {
      if (failAdd) throw new Error("Network unavailable");
      const saved = { ...recipe, _id: "new-shopping-list" };
      mockServer.push(saved);
      return saved;
    },
    async getRecipes({ query } = {}) {
      let result = mockServer;
      if (query && query._id && query._id.$in) {
        result = mockServer.filter((r) => query._id.$in.includes(r._id));
      }
      // return copies, as a real HTTP response would
      result = JSON.parse(JSON.stringify(result));
      return { result, count: result.length, page: result.length };
    },
  }),
}));

import recipeData from "./recipeData.js";
import localRecipeData from "./local/dexieApi.js";

function serverRec(_id, title, id) {
  let rec = JSON.parse(JSON.stringify(testRecs.standard));
  delete rec.id;
  delete rec.localid;
  rec._id = _id;
  rec.title = title;
  rec.last_modified = 1000;
  if (id !== undefined) {
    rec.id = id;
  }
  return rec;
}

async function allLocal() {
  return (await localRecipeData.getRecipes()).result;
}

it("syncs every server recipe into an empty cache, whatever `id` they carry", async () => {
  await localRecipeData.connect();
  await localRecipeData.db.recipes.clear();
  // Newest first, as the server sends them
  mockServer = [
    serverRec("m1", "new 1"),
    serverRec("m2", "new 2"),
    serverRec("m3", "new 3"),
    serverRec("m4", "old 1", 1),
    serverRec("m5", "old 2", 2),
    serverRec("m6", "old 3", 3),
    serverRec("m7", "shared id A", 7),
    serverRec("m8", "shared id B", 7),
  ];
  await recipeData.sync(false, {});
  let local = await allLocal();
  expect(local.length).toBe(mockServer.length);
  for (let s of mockServer) {
    let found = await localRecipeData.getRecipe(undefined, { mongoId: s._id });
    expect(found).toBeDefined();
    expect(found.title).toBe(s.title);
  }
  expect(new Set(local.map((r) => r.id)).size).toBe(local.length);
});

it("a second sync updates a changed recipe in place", async () => {
  let before = await allLocal();
  let beforeIds = {};
  before.forEach((r) => (beforeIds[r._id] = r.id));
  mockServer = mockServer.map((r) =>
    r._id === "m4" ? { ...r, title: "old 1 EDITED", last_modified: 2000 } : r
  );
  await recipeData.sync(false, {});
  let after = await allLocal();
  expect(after.length).toBe(before.length);
  let edited = await localRecipeData.getRecipe(undefined, { mongoId: "m4" });
  expect(edited.title).toBe("old 1 EDITED");
  expect(edited.id).toBe(beforeIds["m4"]);
  after.forEach((r) => expect(r.id).toBe(beforeIds[r._id]));
});

// A recipe written through the API before it stamped last_modified sits in the
// cache with no timestamp. Once the server does have one, the change has to
// reach us: an undated cached copy must not read as up to date.
it("picks up a change to a cached recipe that has no last_modified", async () => {
  await localRecipeData.connect();
  await localRecipeData.db.recipes.clear();
  mockServer = [serverRec("m9", "undated")];
  delete mockServer[0].last_modified;
  await recipeData.sync(false, {});
  let cached = await localRecipeData.getRecipe(undefined, { mongoId: "m9" });
  expect(cached.last_modified).toBeUndefined();

  mockServer = [{ ...mockServer[0], title: "undated EDITED", last_modified: 3000 }];
  await recipeData.sync(false, {});
  let edited = await localRecipeData.getRecipe(undefined, { mongoId: "m9" });
  expect(edited.title).toBe("undated EDITED");
  expect(edited.id).toBe(cached.id);
});

// The other way round there is nothing to compare, so the cache stands: those
// recipes must not be re-fetched on every sync.
it("leaves a dated cached copy alone when the server copy has no timestamp", async () => {
  await localRecipeData.connect();
  await localRecipeData.db.recipes.clear();
  mockServer = [serverRec("m10", "dated")];
  await recipeData.sync(false, {});
  mockServer = [{ ...serverRec("m10", "server has no stamp") }];
  delete mockServer[0].last_modified;
  await recipeData.sync(false, {});
  let cached = await localRecipeData.getRecipe(undefined, { mongoId: "m10" });
  expect(cached.title).toBe("dated");
});

it("retries a shopping list whose first upload failed", async () => {
  await localRecipeData.db.recipes.clear();
  mockServer = [];
  failAdd = true;
  const list = { title: "Shopping List", isShoppingList: 1, ingredients: [{ id: 1, text: "apples" }] };
  try {
    await recipeData.addRecipe(list);
    const pending = await localRecipeData.getRecipe(list.id);
    expect(pending.savedRemote).toBe(0);
  } finally {
    failAdd = false;
  }

  await recipeData.sync(false, {});
  expect(mockServer).toHaveLength(1);
  expect(mockServer[0].ingredients).toEqual([{ id: 1, text: "apples" }]);
  const cached = await localRecipeData.getRecipe(list.id);
  expect(cached._id).toBe("new-shopping-list");
  expect(cached.savedRemote).toBe(1);
});
