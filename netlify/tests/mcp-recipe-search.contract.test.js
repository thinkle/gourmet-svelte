import { searchMcpRecipes } from '../lib/mcpRecipeSearch.js';
import { loadDB } from '../../src/data/functions/mongoConnect.js';
import { startApi } from '../../src/data/functions/testing/apiHarness.js';

let api;
const owner = { account: 'mcp-owner@example.test', scopes: ['recipes:read'] };

beforeAll(async () => {
    api = await startApi();
    const { db } = await loadDB();
    await db.collection('recipes').insertMany([
        { _id: 'exact', title: "Lorna's (Soup)", last_modified: 1 },
        { _id: 'phrase', title: "Grandma's Lorna's (Soup)", last_modified: 2 },
        { _id: 'title-terms', title: "(Soup) by Lorna's", last_modified: 3 },
        { _id: 'body', title: 'Vegetable broth', fullText: "Serve with (Soup) from Lorna's kitchen", last_modified: 4 },
        { _id: 'other-title', title: 'Chocolate Cake', last_modified: 5 },
        { _id: 'only-one-term', title: "Lorna's Salad", last_modified: 6 },
        { _id: 'deleted', title: "Lorna's (Soup)", deleted: 1, last_modified: 7 },
        { _id: 'shopping', title: "Lorna's (Soup)", isShoppingList: 1, last_modified: 8 },
        { _id: 'private', title: "Lorna's (Soup)", owner: { email: 'other@example.test' }, last_modified: 9 },
    ].map(recipe => ({ owner: { email: owner.account }, ...recipe })));
});
afterAll(async () => { if (api) await api.stop(); });

it('ranks exact and partial title matches before body hits, then paginates scoped results', async () => {
    const first = await searchMcpRecipes(owner, { search: "Lorna's (Soup)", limit: 2, page: 0 });
    expect(first.count).toBe(4);
    expect(first.page).toBe(2);
    expect(first.result.map(row => row._id)).toEqual(['exact', 'phrase']);
    const second = await searchMcpRecipes(owner, { search: "Lorna's (Soup)", limit: 2, page: first.page });
    expect(second.result.map(row => row._id)).toEqual(['title-terms', 'body']);
    expect(second.page).toBe(4);
    expect(second.result[1]).not.toHaveProperty('fullText');
});

it('rejects a user without recipe read permission', async () => {
    await expect(searchMcpRecipes({ ...owner, scopes: [] }, { search: 'soup', limit: 1, page: 0 }))
        .rejects.toThrow('Recipe read access is required');
});
