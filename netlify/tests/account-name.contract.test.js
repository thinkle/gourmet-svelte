import { startApi } from '../../src/data/functions/testing/apiHarness.js';
import { loadDB } from '../../src/data/functions/mongoConnect.js';
import { handler } from '../functions/api.js';

const owner = 'cookbook@example.invalid';
const member = 'member@example.invalid';
const links = ['guest@example.invalid'];
let api;

beforeAll(async () => { api = await startApi(); });
afterAll(async () => { if (api) await api.stop(); });

async function rpc(mode, params, email = member) {
    const event = {
        httpMethod: 'POST',
        path: '/.netlify/functions/api',
        queryStringParameters: { mode },
        body: JSON.stringify(params),
        headers: {},
    };
    const response = await handler(event, email ? { clientContext: { user: { email } } } : {});
    return { status: response.statusCode, body: JSON.parse(response.body) };
}

it('renames the signed-in member and keeps the shared library across warm requests', async () => {
    const { db } = await loadDB();
    await db.collection('users').insertMany([
        { email: owner, name: 'Owner' },
        { email: member, name: 'Before', linked: owner, linkedAccounts: links },
    ]);
    await rpc('getUser', {});
    for (const name of ['New name', 'Another name']) {
        const rename = await rpc('changeName', { name });
        expect(rename.status).toBe(200);
        expect(rename.body).toMatchObject({
            email: member, name, account: owner,
            dbUser: { email: member, name, linked: owner, linkedAccounts: links },
        });
        const profile = await rpc('getUser', {});
        expect(profile.body).toMatchObject({ account: owner, dbUser: { name, linked: owner } });
    }
    expect((await rpc('changeName', { name: 42 })).status).toBe(400);
    expect(await db.collection('users').findOne({ email: owner })).toMatchObject({ name: 'Owner' });
    expect(await db.collection('users').findOne({ email: member })).toMatchObject({
        name: 'Another name', linked: owner, linkedAccounts: links,
    });
});

it('requires a signed-in account to change a name', async () => {
    expect((await rpc('changeName', { name: 'Anonymous' }, null)).status).toBe(401);
});
