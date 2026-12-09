import { startApi } from './testing/apiHarness.js';
import { handler } from './api.js';
import { loadDB } from './mongoConnect.js';
import { userCache } from './userFunctions.js';

const owner = 'owner@example.test';
const guest = 'guest@example.test';
const other = 'other@example.test';
let api;
let users;

beforeAll(async () => {
    api = await startApi();
    const { db } = await loadDB();
    users = db.collection('users');
});

afterAll(async () => {
    await api?.stop();
});

beforeEach(async () => {
    await users.deleteMany({});
    await users.insertMany([
        { email: owner, name: 'Owner', newUser: false },
        { email: guest, name: 'Guest', newUser: false, preferences: { multiplier: 2 } },
        { email: other, name: 'Other' },
    ]);
    for (const email of [owner, guest, other]) delete userCache[email];
});

async function request(email, mode, params = {}) {
    const result = await handler({
        httpMethod: 'POST',
        path: '/.netlify/functions/api',
        queryStringParameters: { mode },
        body: JSON.stringify(params),
    }, {
        clientContext: email ? { user: { email } } : {},
    });
    return { status: result.statusCode, body: JSON.parse(result.body) };
}

it('returns and persists fresh linked and personal account profiles on accept and leave', async () => {
    const add = await request(owner, 'addLinkedAccounts', { accounts: [guest] });
    expect(add).toMatchObject({
        status: 200, body: { account: owner, dbUser: { name: 'Owner', linkedAccounts: [guest] } },
    });

    const invitation = await request(guest, 'getUser');
    expect(invitation.body.dbUser.invites.map((entry) => entry.email)).toEqual([owner]);
    const accepted = await request(guest, 'acceptLinkedAccount', { account: owner });
    expect(accepted).toMatchObject({
        status: 200, body: { account: owner, dbUser: { email: guest, name: 'Guest', linked: owner } },
    });
    expect(await users.findOne({ email: guest })).toMatchObject({
        linked: owner, preferences: { multiplier: 2 },
    });
    expect(userCache[guest]).toMatchObject({ email: guest, linked: owner });
    expect(userCache[guest].dbUser).toBeUndefined();

    const left = await request(guest, 'removeLinkedAccount');
    expect(left).toMatchObject({ status: 200, body: { account: guest, dbUser: { email: guest, name: 'Guest' } } });
    expect(left.body.dbUser.linked).toBeUndefined();
    expect((await users.findOne({ email: guest })).linked).toBeUndefined();
    expect(userCache[guest].linked).toBeUndefined();
    expect((await request(guest, 'removeLinkedAccount')).body.account).toBe(guest);
});

it('keeps concurrent invitations and account fields changed after profile caching', async () => {
    await request(owner, 'getUser');
    await users.updateOne({ email: owner }, { $set: { name: 'Updated' } });
    const results = await Promise.all([
        request(owner, 'addLinkedAccounts', { accounts: [guest] }),
        request(owner, 'addLinkedAccounts', { accounts: [other, guest] }),
    ]);
    expect(results.map(({ status }) => status)).toEqual([200, 200]);
    const persisted = await users.findOne({ email: owner });
    expect(persisted.name).toBe('Updated');
    expect(persisted.linkedAccounts.slice().sort()).toEqual([guest, other].sort());
});

it('replaces outgoing invitations while preserving an existing link under current semantics', async () => {
    await users.updateOne({ email: guest }, { $set: {
        linked: owner,
        invites: [{ email: owner }],
    } });
    const set = await request(owner, 'setLinkedAccounts', { accounts: [other] });
    expect(set).toMatchObject({ status: 200, body: { dbUser: { linkedAccounts: [other] } } });

    const linked = await request(guest, 'getUser');
    expect(linked.body.account).toBe(owner);
    expect(linked.body.dbUser.linked).toBe(owner);
    expect(linked.body.dbUser.invites).toBeUndefined();
});

it('rejects unauthorized, uninvited, and malformed transitions', async () => {
    expect((await request(null, 'addLinkedAccounts', { accounts: [guest] })).status).toBe(401);
    expect((await request(guest, 'acceptLinkedAccount', { account: owner })).status).toBe(400);
    expect((await request(guest, 'acceptLinkedAccount', { account: [owner] })).status).toBe(400);
    expect((await request(owner, 'setLinkedAccounts', { accounts: 'bad input' })).status).toBe(400);
    expect((await users.findOne({ email: guest })).linked).toBeUndefined();
    expect((await users.findOne({ email: owner })).linkedAccounts).toBeUndefined();
});

it('does not recreate an account when a pending invitation write has an old cached profile', async () => {
    await request(owner, 'getUser');
    await users.deleteOne({ email: owner });
    expect((await request(owner, 'addLinkedAccounts', { accounts: [guest] })).status).toBe(400);
    expect(await users.findOne({ email: owner })).toBeNull();
});

it('keeps a linked shopper’s edits visible to both accounts through sync', async () => {
    await users.updateOne({ email: guest }, { $set: { linked: owner } });
    const added = await request(owner, 'addRecipe', {
        recipe: { title: 'Shopping List', isShoppingList: 1, ingredients: [], images: [] },
    });
    expect(added).toMatchObject({ status: 200, body: { owner: { email: owner } } });
    const recipe = { ...added.body, ingredients: [{ id: 1, text: 'parsley' }] };
    const saved = await request(guest, 'updateRecipe', { recipe });
    expect(saved).toMatchObject({ status: 200, body: { owner: { email: owner } } });
    for (const email of [owner, guest]) {
        const synced = await request(email, 'getRecipes', { query: { isShoppingList: 1 } });
        expect(synced.body.result).toContainEqual(expect.objectContaining({
            _id: recipe._id, ingredients: [expect.objectContaining({ text: 'parsley' })],
        }));
    }
});

it('creates shopping lists in the active shared library', async () => {
    await users.updateOne({ email: guest }, { $set: { linked: owner } });
    const added = await request(guest, 'addRecipe', {
        recipe: { title: 'Shopping List', isShoppingList: 1, ingredients: [], images: [] },
    });
    expect(added).toMatchObject({ status: 200, body: { owner: { email: owner } } });
});
