import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

vi.mock('../stores/userStore.js', async () => {
  const { writable } = await import('svelte/store');
  return { user: writable(null) };
});
vi.mock('../auth/session.js', () => ({ getToken: vi.fn(async () => 'test-jwt') }));
vi.mock('../data/recipeData.js', () => ({ default: { updateRecipe: vi.fn(), addRecipe: vi.fn() } }));

import { user } from '../stores/userStore.js';
import local from '../data/local/dexieApi.js';
import recipeData from '../data/recipeData.js';
import { shopping, live, loadShopping, toggleLiveShopping, setLiveShoppingVisible, setCart, addItem } from './shopping.svelte.js';

let rec;
beforeEach(async () => {
  if (!local.db) await local.connect();
  await local.db.recipes.clear();
  const email = `shop-${crypto.randomUUID()}@example.test`;
  user.set({ email, remoteUser: { dbUser: {} } });
  rec = { _id: 'test-list', title: 'Shopping List', isShoppingList: 1, deleted: 0, savedRemote: 1,
    ingredients: [{ id: 1, text: 'milk' }], images: ['cached-image'], cart: [] };
  await local.updateServerRecipe(structuredClone(rec));
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ recipe: {
    ...rec, images: undefined, liveShopping: { tripId: 'trip-a', revision: 0, seen: {} },
  } }) })));
  await loadShopping();
  setLiveShoppingVisible(false);
  vi.clearAllMocks();
});
afterEach(() => { user.set(null); vi.unstubAllGlobals(); });

it('keeps default shopping free of live network requests', async () => {
  await loadShopping();
  setLiveShoppingVisible(true); setLiveShoppingVisible(false);
  expect(fetch).not.toHaveBeenCalled();
  expect(live.enabled).toBe(false);
});
it('queues live checkmarks separately without dirtying the kept recipe cache', async () => {
  await toggleLiveShopping();
  expect(live.enabled).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  await setCart('milk', true);
  expect(shopping.rec.cart).toEqual(['milk']);
  expect(live.pending).toBe(1);
  const cached = await local.getRecipe(undefined, { mongoId: rec._id });
  expect(cached.cart).toEqual([]);
  expect(cached.savedRemote).toBe(1);
  expect(cached.images).toEqual(['cached-image']);
  expect(recipeData.updateRecipe).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('blocks ordinary list edits while live mode is enabled', async () => {
  await toggleLiveShopping();
  await addItem('eggs');
  expect(shopping.error).toMatch(/Turn live mode off/);
  expect(recipeData.updateRecipe).not.toHaveBeenCalled();
});
it('refuses to join until ordinary offline edits have synced', async () => {
  const cached = await local.getRecipe(undefined, { mongoId: rec._id });
  await local.updateRecipe({ ...cached, savedRemote: 0 });
  await toggleLiveShopping();
  expect(live.enabled).toBe(false);
  expect(live.error).toMatch(/Save and sync/);
  expect(fetch).not.toHaveBeenCalled();
});
it('stops live mode on signout without sending queued changes under another identity', async () => {
  await toggleLiveShopping(); await setCart('milk', true);
  user.set(null);
  expect(get(user)).toBeNull();
  expect(live.enabled).toBe(false);
  expect(live.pending).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('uses the shared library’s list after sync even when an older local list has more items', async () => {
  const profile = get(user);
  const owner = 'shared-library@example.test';
  await local.updateServerRecipe({
    ...structuredClone(rec), owner: { email: profile.email },
    ingredients: [{ id: 1, text: 'milk' }, { id: 2, text: 'parsley' }],
  });
  await local.updateServerRecipe({
    ...structuredClone(rec), _id: 'shared-list', owner: { email: owner },
  });
  user.set({ ...profile, remoteUser: { account: owner, dbUser: { linked: owner } } });

  await loadShopping();

  expect(shopping.rec._id).toBe('shared-list');
  const previous = await local.getRecipe(undefined, { mongoId: rec._id });
  expect(previous.ingredients.map(({ text }) => text)).toEqual(['milk', 'parsley']);
});

it('uses the server-selected list for ordinary sync and edits despite a larger cached duplicate', async () => {
  const canonical = { ...rec, _id: 'current-list', ingredients: [{ id: 1, text: 'parsley' }] };
  await local.updateServerRecipe({
    ...structuredClone(rec), ingredients: [{ id: 1, text: 'milk' }, { id: 2, text: 'eggs' }],
  });
  fetch.mockImplementation(async () => ({ ok: true, json: async () => ({ recipe: structuredClone(canonical) }) }));

  await loadShopping(true);
  expect(shopping.rec._id).toBe(canonical._id);
  await addItem('apples');
  expect(recipeData.updateRecipe).toHaveBeenCalledWith(expect.objectContaining({
    _id: canonical._id,
    ingredients: expect.arrayContaining([expect.objectContaining({ text: 'apples' })]),
  }));
  expect((await local.getRecipe(undefined, { mongoId: rec._id })).ingredients).toHaveLength(2);
});
