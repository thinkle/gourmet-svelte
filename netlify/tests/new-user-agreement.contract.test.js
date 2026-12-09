import { startApi } from '../../src/data/functions/testing/apiHarness.js';
import { loadDB } from '../../src/data/functions/mongoConnect.js';
import { handler } from '../functions/api.js';

let api;
beforeAll(async () => { api = await startApi(); });
afterAll(async () => { if (api) await api.stop(); });

it('preserves linked account scope when an agreement is accepted and retried', async () => {
    const email = 'agreement-member@example.test';
    const linked = 'agreement-owner@example.test';
    const { db } = await loadDB();
    await db.collection('users').insertOne({ email, linked, newUser: true });

    async function call(mode) {
        const response = await handler({
            httpMethod: 'POST',
            path: '/.netlify/functions/api',
            queryStringParameters: { mode },
        }, { clientContext: { user: { email } } });
        expect(response.statusCode).toBe(200);
        return JSON.parse(response.body);
    }

    expect((await call('getUser')).dbUser.newUser).toBe(true);
    expect((await call('markUserNotNew')).dbUser.newUser).toBe(false);

    const profile = await call('getUser');
    expect(profile.account).toBe(linked);
    expect(profile.dbUser).toMatchObject({ email, linked, newUser: false });

    const retried = await call('markUserNotNew');
    expect(retried.dbUser).toMatchObject({ email, linked, newUser: false });
    expect(await db.collection('users').countDocuments({ email })).toBe(1);
});
