import { startApi } from '../../src/data/functions/testing/apiHarness.js';
import { loadDB } from '../../src/data/functions/mongoConnect.js';
import { handler } from '../functions/api.js';

const owner = 'owner@example.test';
const other = 'other@example.test';
let api;
let recipes;

beforeAll(async () => {
    api = await startApi();
    const { db } = await loadDB();
    recipes = db.collection('recipes');
});

afterAll(async () => { if (api) await api.stop(); });

beforeEach(async () => {
    await api.reset();
    await recipes.insertMany([
        {
            _id: 'public',
            title: 'Soup',
            share: true,
            owner: { email: owner },
            ingredients: [{ text: 'Onions' }],
            internalMetadata: 'account-only',
        },
        { _id: 'numeric', title: 'Bread', share: 1, owner: { email: owner } },
        { _id: 'private', title: 'Stock', share: 0, owner: { email: owner } },
        { _id: 'invalid-flag', title: 'Bad flag', share: [1], owner: { email: owner } },
        { _id: 'deleted', title: 'Old stock', share: 1, deleted: 1, owner: { email: owner } },
        { _id: 'shopping', title: 'Shopping list', share: 1, isShoppingList: 1, owner: { email: owner } },
        {
            _id: 'parent',
            title: 'Stew',
            ingredients: [{ reference: 'private' }],
            owner: { email: owner },
        },
    ]);
});

async function rpc(mode, params, email) {
    const result = await handler({
        httpMethod: 'POST',
        path: '/.netlify/functions/api',
        queryStringParameters: { mode },
        body: JSON.stringify(params),
    }, email ? { clientContext: { user: { email } } } : {});
    return { status: result.statusCode, data: JSON.parse(result.body) };
}

const read = (_id, email) => rpc('getSharedRecipe', { _id }, email);
const setSharing = (_id, share, email) => rpc('shareRecipe', { _id, share }, email);

describe('public recipe sharing commands', () => {
    it('reads legacy boolean and integer share flags anonymously and returns recipe content only', async () => {
        expect(await read('public')).toEqual({
            status: 200,
            data: { _id: 'public', title: 'Soup', ingredients: [{ text: 'Onions' }] },
        });
        expect(await read('numeric')).toEqual({
            status: 200,
            data: { _id: 'numeric', title: 'Bread' },
        });
    });

    it.each(['private', 'invalid-flag', 'deleted', 'shopping', 'missing'])('withholds %s recipes from the public command', async (_id) => {
        expect((await read(_id)).status).toBe(401);
        expect((await read(_id, owner)).status).toBe(400);
    });

    it('requires sign-in and recipe ownership to change visibility', async () => {
        expect((await setSharing('private', true)).status).toBe(401);
        expect((await setSharing('private', true, other)).status).toBe(400);
        expect((await recipes.findOne({ _id: 'private' })).share).toBe(0);
    });

    it('shares and unshares only the named recipe', async () => {
        expect((await setSharing('parent', true, owner)).data.share).toBe(1);
        expect((await read('parent')).status).toBe(200);
        expect((await recipes.findOne({ _id: 'private' })).share).toBe(0);
        expect((await setSharing('parent', false, owner)).data.share).toBe(0);
        expect((await read('parent')).status).toBe(401);
    });

    it('rejects missing, deleted and shopping records without writing a recipe', async () => {
        for (const _id of ['missing', 'deleted', 'shopping']) {
            expect((await setSharing(_id, false, owner)).status).toBe(400);
        }
        expect(await recipes.countDocuments()).toBe(7);
        expect((await recipes.findOne({ _id: 'deleted' })).share).toBe(1);
        expect((await recipes.findOne({ _id: 'shopping' })).share).toBe(1);
    });
});
