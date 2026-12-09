import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('../stores/userStore.js', async () => {
  const { writable } = await import('svelte/store');
  return { user: writable(null) };
});
vi.mock('../auth/session.js', () => ({ getToken: vi.fn() }));
vi.mock('../data/recipeData.js', () => ({ default: { updateRecipe: vi.fn(), addRecipe: vi.fn() } }));
vi.mock('./library.svelte.js', () => ({ library: { status: 'ready', syncing: false, recipes: [
  { id: 7, _id: 'soup', title: 'Soup', ingredients: [
    { text: 'celery, diced', amount: { amount: 3, unit: 'stalks' }, originalText: '3 stalks celery, diced' },
    { text: 'eggs', amount: { amount: 2, unit: '' } },
  ] },
  { id: 8, _id: 'salad', title: 'Salad', ingredients: [
    { text: 'celery, cut lengthwise and trimmed', amount: { amount: 1, unit: 'stalk' }, originalText: '1 stalk celery, cut lengthwise and trimmed' },
  ] },
] } }));

import ShoppingList from '../screens/shopping/ShoppingList.svelte';
import { shopping, live } from './shopping.svelte.js';

const ref = (id, reference) => ({ id, text: reference, reference, amount: { amount: 1, unit: 'recipe' } });
let component;
beforeEach(() => {
  shopping.rec = {
    ingredients: [ref(1, 'soup'), ref(2, 'salad'), { id: 3, text: 'celery' }],
    aisles: { celery: 'Produce', eggs: 'Produce' },
    cart: ['eggs'],
  };
  shopping.error = null;
  Object.assign(live, { enabled: false, status: 'off', pending: 0, error: null, notice: null });
  vi.stubGlobal('fetch', vi.fn());
  component = mount(ShoppingList, { target: document.body, props: { active: true, onopen: vi.fn() } });
  flushSync();
});
afterEach(async () => {
  await unmount(component);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});
const row = (name) => [...document.querySelectorAll('.shopping-row')].find((r) => r.querySelector('.shopping-item-name').textContent.includes(name));

it('tallies each aisle: items still to buy out of the total', () => {
  expect(document.querySelector('.shopping-aisle .aisle-count').textContent.trim()).toBe('1 of 2 left');
});

it('marks an item from more than one recipe in its caption and shows each recipe line in full', () => {
  const source = row('Celery').querySelector('.shopping-item-source');
  expect(source.querySelector('.shopping-source-count').textContent).toBe('2 recipes');
  expect(source.querySelector('.shopping-source-names').textContent).toBe('Soup · Salad · added by hand');
  const lines = [...source.querySelectorAll('.shopping-source-line')].map((l) => l.textContent);
  expect(lines).toEqual(['3 stalks celery, diced', '1 stalk celery, cut lengthwise and trimmed', 'celery']);
});

it('shows a single source without a count', () => {
  shopping.rec = { ...shopping.rec, ingredients: [ref(2, 'salad')] };
  flushSync();
  expect(row('Celery').querySelector('.shopping-source-count')).toBeNull();
  expect(row('Celery').querySelector('.shopping-source-names').textContent).toBe('Salad');
});

it('shrinks a crossed-off item to its name, without the source caption', () => {
  const eggs = row('Eggs');
  expect(eggs.classList.contains('in-cart')).toBe(true);
  expect(eggs.querySelector('.shopping-item-source')).toBeNull();
  expect(row('Celery').classList.contains('in-cart')).toBe(false);
});

it('drops the expander when the only recipe line just restates the row', () => {
  shopping.rec = { ...shopping.rec, cart: [] };
  flushSync();
  const eggs = row('Eggs');
  expect(eggs.querySelector('details')).toBeNull();
  expect(eggs.querySelector('.shopping-source-plain').textContent.trim()).toBe('Soup');
  shopping.rec = { ...shopping.rec, ingredients: [ref(2, 'salad')] };
  flushSync();
  expect(row('Celery').querySelector('details.shopping-item-source')).not.toBeNull();
});
