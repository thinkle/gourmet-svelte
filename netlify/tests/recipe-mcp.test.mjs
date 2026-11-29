import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRecipeMcp } from '../lib/recipeMcp.mjs';

const address = 'https://dev.gourmetrecipemanager.com/mcp';
const calls = [];
const recipe = { _id: '123', title: 'Soup' };
const backends = {
    authenticate(token) {
        if (token === 'reader') return { scopes: ['recipes:read'] };
        if (token === 'editor') return { scopes: ['recipes:read', 'recipes:write'] };
        return null;
    },
    callRecipeApi(token, path, body) {
        calls.push({ token, path, body });
        return recipe;
    },
    searchRecipes(user, params) {
        calls.push({ scopes: user.scopes, params });
        return { result: [recipe], count: 1, page: params.page + 1 };
    },
};

function rpc(method, params, token = 'reader', extras = {}) {
    const headers = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json', ...extras };
    if (token) headers.Authorization = `Bearer ${token}`;
    return handleRecipeMcp(new Request(address, {
        method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }), backends);
}

test('authenticates every request and rejects browser origins outside Gourmet', async () => {
    assert.equal((await rpc('tools/list', {}, '')).status, 401);
    assert.equal((await rpc('tools/list', {}, 'revoked')).status, 401);
    assert.equal((await rpc('tools/list', {}, 'reader', { Origin: 'https://other.example' })).status, 403);
    assert.equal((await rpc('tools/list', {}, '', { 'X-API-Key': 'reader' })).status, 200);
});

test('initializes stateless Streamable HTTP and advertises only tools the token can use', async () => {
    const init = await rpc('initialize', {
        protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' },
    });
    assert.equal(init.status, 200);
    assert.equal(init.headers.get('mcp-session-id'), null);
    assert.equal((await init.json()).result.serverInfo.name, 'gourmet-recipes');
    const reader = await (await rpc('tools/list', {})).json();
    assert.deepEqual(reader.result.tools.map(({ name }) => name), ['search_recipes', 'get_recipe']);
    const editor = await (await rpc('tools/list', {}, 'editor')).json();
    assert.deepEqual(editor.result.tools.map(({ name }) => name), ['search_recipes', 'get_recipe', 'create_recipe', 'update_recipe']);
});

test('search results carry links and use the scoped summary API', async () => {
    const result = await (await rpc('tools/call', { name: 'search_recipes', arguments: { search: 'soup' } })).json();
    assert.equal(result.result.structuredContent.result[0].gourmetUrl, 'https://dev.gourmetrecipemanager.com/#recipes=123&tab=123');
    assert.equal(result.result.structuredContent.nextOffset, null);
    assert.deepEqual(calls.at(-1), { scopes: ['recipes:read'], params: { search: 'soup', category: undefined, limit: 20, page: 0 } });
});

test('keeps writes permission-scoped and delegates allowed fields to the recipe API', async () => {
    const params = { name: 'update_recipe', arguments: { id: '123', recipe: { title: 'New soup' } } };
    const before = calls.length;
    const denied = await (await rpc('tools/call', params)).json();
    assert.ok(denied.error || denied.result.isError);
    assert.equal(calls.length, before);
    const allowed = await (await rpc('tools/call', params, 'editor')).json();
    assert.equal(allowed.result.structuredContent._id, '123');
    assert.deepEqual(calls.at(-1), { token: 'editor', path: '/update', body: { id: '123', recipe: { title: 'New soup' } } });
});


test('maps query to search and rejects a missing search instead of returning the whole library', async () => {
    const before = calls.length;
    const empty = await (await rpc('tools/call', { name: 'search_recipes', arguments: {} })).json();
    assert.ok(empty.result.isError);
    assert.equal(calls.length, before);
    const result = await (await rpc('tools/call', { name: 'search_recipes', arguments: { query: '  Lorna   soup ' } })).json();
    assert.equal(result.result.isError, undefined);
    assert.equal(calls.at(-1).params.search, 'Lorna soup');
});
