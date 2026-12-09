import { createHash } from 'crypto';
import { handler } from '../functions/mcp-oauth.js';
import { approve, authenticateOAuth, exchange, register } from '../lib/mcpOAuth.js';
import { loadDB } from '../../src/data/functions/mongoConnect.js';
import { startApi } from '../../src/data/functions/testing/apiHarness.js';

const origin = 'https://dev.gourmetrecipemanager.com';
const resource = origin + '/mcp';
const email = 'oauth-fixture@example.invalid';
const redirect = 'https://chatgpt.com/connector_platform_oauth_redirect';
const verifier = 'a'.repeat(43);
const client = register({ redirect_uris: [redirect] });
const request = {
    client_id: client.client_id, redirect_uri: redirect, state: 'test-state', response_type: 'code',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256', resource, scope: 'recipes:read',
};
let api;
let db;
beforeAll(async () => { api = await startApi(); ({ db } = await loadDB()); });
beforeEach(async () => {
    await db.collection('mcp_oauth_grants').deleteMany({});
    await db.collection('users').updateOne({ email }, { $set: { email }, $unset: { linked: '' } }, { upsert: true });
});
afterAll(async () => { if (api) await api.stop(); });

const tokenParams = (code) => ({
    client_id: client.client_id, grant_type: 'authorization_code',
    redirect_uri: redirect, code, code_verifier: verifier, resource,
});
const issueCode = async () => new URL(await approve({ params: request, origin, email, decision: 'allow' })).searchParams.get('code');

it('publishes protected resource and OAuth metadata and limits DCR redirects to ChatGPT', async () => {
    async function get(path) {
        return JSON.parse((await handler({ rawUrl: origin + path, path, httpMethod: 'GET' }, {})).body);
    }
    expect(await get('/.well-known/oauth-protected-resource/mcp')).toMatchObject({ resource, authorization_servers: [origin] });
    expect(await get('/.well-known/oauth-authorization-server')).toMatchObject({ issuer: origin, code_challenge_methods_supported: ['S256'] });
    expect(register({ redirect_uris: ['https://chatgpt.com.example.invalid/connector_platform_oauth_redirect'] })).toBeNull();
    expect(register({ redirect_uris: ['https://chatgpt.com/connector/oauth/example-id'] })).not.toBeNull();
});

it('requires Identity for consent and preserves state on denial', async () => {
    const path = '/.netlify/functions/mcp-oauth/approve';
    const event = { rawUrl: origin + path, path, httpMethod: 'POST', body: JSON.stringify({ params: request, decision: 'deny' }) };
    expect((await handler(event, {})).statusCode).toBe(401);
    const res = await handler(event, { clientContext: { user: { email } } });
    const url = new URL(JSON.parse(res.body).redirect);
    expect(url.searchParams.get('error')).toBe('access_denied');
    expect(url.searchParams.get('state')).toBe('test-state');
    expect(await db.collection('mcp_oauth_grants').countDocuments()).toBe(0);
});

it('binds codes to S256, redirect, and resource, then atomically consumes them once', async () => {
    const code = await issueCode();
    const params = tokenParams(code);
    expect(await exchange({ ...params, code_verifier: 'b'.repeat(43) }, resource)).toBeNull();
    expect(await exchange({ ...params, redirect_uri: 'https://chatgpt.com/connector/oauth/another' }, resource)).toBeNull();
    expect(await exchange(params, 'https://other.example/mcp')).toBeNull();
    const results = await Promise.all([exchange(params, resource), exchange(params, resource)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const token = results.find(Boolean).access_token;
    expect(await authenticateOAuth(token, resource)).toMatchObject({ account: email, scopes: ['recipes:read'] });
    expect(await authenticateOAuth(token, 'https://other.example/mcp')).toBeNull();
    await db.collection('users').updateOne({ email }, { $set: { linked: 'another@example.invalid' } });
    expect(await authenticateOAuth(token, resource)).toBeNull();
});

it('rotates refresh tokens and lets only the account owner disconnect', async () => {
    const first = await exchange(tokenParams(await issueCode()), resource);
    const refresh = { client_id: client.client_id, grant_type: 'refresh_token', refresh_token: first.refresh_token, resource };
    const rotated = await exchange(refresh, resource);
    expect(rotated.refresh_token).not.toBe(first.refresh_token);
    expect(await exchange(refresh, resource)).toBeNull();
    expect(await authenticateOAuth(first.access_token, resource)).toBeNull();

    async function settings(action, user, body = {}) {
        const path = '/.netlify/functions/mcp-oauth/' + action;
        return JSON.parse((await handler({
            rawUrl: origin + path, path, httpMethod: 'POST', body: JSON.stringify(body),
        }, { clientContext: { user: { email: user } } })).body);
    }
    const { connections: [connection] } = await settings('connections', email);
    expect(Object.keys(connection).sort()).toEqual(['_id', 'createdAt', 'scopes']);
    await settings('disconnect', 'someone-else@example.invalid', { id: connection._id });
    expect(await authenticateOAuth(rotated.access_token, resource)).not.toBeNull();
    await settings('disconnect', email, { id: connection._id });
    expect(await authenticateOAuth(rotated.access_token, resource)).toBeNull();
    expect(await exchange({ ...refresh, refresh_token: rotated.refresh_token }, resource)).toBeNull();
});

it('grants write access only when both requested by the chatbot and explicitly approved', async () => {
    const variants = [
        { scope: 'recipes:read recipes:write', allowWrite: false, expected: 'recipes:read' },
        { scope: 'recipes:read recipes:write', allowWrite: true, expected: 'recipes:read recipes:write' },
        { scope: 'recipes:read', allowWrite: true, expected: 'recipes:read' },
    ];
    for (const { scope, allowWrite, expected } of variants) {
        const redirect = await approve({ params: { ...request, scope }, origin, email, decision: 'allow', allowWrite });
        const code = new URL(redirect).searchParams.get('code');
        const token = await exchange(tokenParams(code), resource);
        expect(token.scope).toBe(expected);
        expect((await authenticateOAuth(token.access_token, resource)).scopes).toEqual(expected.split(' '));
    }
});
