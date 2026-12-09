import { startApi } from '../../src/data/functions/testing/apiHarness.js';
import { loadDB } from '../../src/data/functions/mongoConnect.js';
import { handler } from '../functions/api.js';

const owner = 'share-owner@example.test';
const other = 'share-other@example.test';
let api;
let db;

beforeAll(async () => {
    api = await startApi();
    ({ db } = await loadDB());
});
afterAll(async () => { if (api) await api.stop(); });

beforeEach(async () => {
    await api.reset();
    await db.collection('recipe_share_grants').deleteMany({});
    await db.collection('recipes').insertMany([
        { _id: 'soup', title: 'Soup', share: 0, owner: { email: owner }, importedNotes: 'Private' },
        { _id: 'bread', title: 'Bread', owner: { email: owner } },
        { _id: 'old-link', title: 'Legacy', share: true, owner: { email: owner } },
        { _id: 'deleted', title: 'Deleted', deleted: 1, owner: { email: owner } },
        { _id: 'shopping', title: 'Shopping', isShoppingList: 1, owner: { email: owner } },
    ]);
});

async function rpc(mode, params, email) {
    const response = await handler({
        httpMethod: 'POST',
        path: '/.netlify/functions/api',
        queryStringParameters: { mode },
        body: JSON.stringify(params),
    }, email ? { clientContext: { user: { email } } } : {});
    return { status: response.statusCode, headers: response.headers, data: JSON.parse(response.body) };
}

const grant = (_id, share, email = owner) => rpc('setRecipeShareGrant', { _id, share }, email);
const status = (_id, email) => rpc('getRecipeShareGrant', { _id }, email);
const read = (_id, token) => rpc('getSharedRecipe', { _id, token });

it('creates a stable link the owner can retrieve and anyone with the token can read', async () => {
    expect((await status('soup', owner)).data).toEqual({ token: null });
    const [first, second] = await Promise.all([grant('soup', true), grant('soup', true)]);
    expect(first.status).toBe(200);
    expect(first.headers).toMatchObject({ 'Cache-Control': 'no-store' });
    const { token } = first.data;
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(second.data).toEqual({ token });
    expect((await status('soup', owner)).data).toEqual({ token });
    expect((await read('soup', token)).data).toEqual({ _id: 'soup', title: 'Soup' });
    expect((await read('soup', token)).headers).toMatchObject({ 'Cache-Control': 'no-store' });
    expect((await read('soup')).status).toBe(401);
    expect((await read('bread', token)).status).toBe(401);
});

it('does not expose grants or allow writes for anonymous callers or other accounts', async () => {
    expect((await rpc('setRecipeShareGrant', { _id: 'soup', share: true })).status).toBe(401);
    expect((await status('soup', other)).status).toBe(400);
    expect((await grant('soup', true, other)).status).toBe(400);
    expect((await grant('deleted', true)).status).toBe(400);
    expect((await grant('shopping', true)).status).toBe(400);
    expect((await grant('missing', true)).status).toBe(400);
    expect(await db.collection('recipe_share_grants').countDocuments()).toBe(0);
});

it('revokes old URLs across whole-recipe saves, then generates a different token', async () => {
    const { token } = (await grant('soup', true)).data;
    expect((await grant('soup', false, other)).status).toBe(400);
    expect((await read('soup', token)).status).toBe(200);
    expect((await grant('soup', false)).data).toEqual({ token: null });
    await db.collection('recipes').replaceOne({ _id: 'soup' }, {
        _id: 'soup', title: 'Changed by an older app', share: 0, owner: { email: owner },
    });
    expect((await read('soup', token)).status).toBe(401);
    const replacement = (await grant('soup', true)).data.token;
    expect(replacement).not.toBe(token);
    expect((await read('soup', token)).status).toBe(401);
    expect((await read('soup', replacement)).data).toEqual({ _id: 'soup', title: 'Changed by an older app' });
});

it('withholds token-based recipes after deletion or ownership changes', async () => {
    const { token } = (await grant('soup', true)).data;
    await db.collection('recipes').updateOne({ _id: 'soup' }, { $set: { deleted: 1 } });
    expect((await read('soup', token)).status).toBe(401);
    await db.collection('recipes').updateOne({ _id: 'soup' }, { $set: { deleted: 0, 'owner.email': other } });
    expect((await read('soup', token)).status).toBe(401);
});

it('preserves legacy reads and never falls back to them for a supplied invalid token', async () => {
    expect((await read('old-link')).status).toBe(200);
    expect((await read('old-link', 'malformed')).status).toBe(401);
    expect((await read('old-link', 'a'.repeat(64))).status).toBe(401);
    const { token } = (await grant('old-link', true)).data;
    expect((await read('old-link', token)).status).toBe(200);
    await grant('old-link', false);
    expect((await read('old-link', token)).status).toBe(401);
    expect((await read('old-link')).status).toBe(200);
});
