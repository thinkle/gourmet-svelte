import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRecipeMcp } from '../lib/recipeMcp.mjs';
import { shoppingRequest, shoppingScope } from '../lib/mcpShopping.mjs';

const address = 'https://dev.gourmetrecipemanager.com/mcp';
const calls = [];
const recipe = { _id: '123', title: 'Soup' };
const shoppingList = {
    listId: 'list-1',
    recipes: [{ recipeId: '123', title: 'Soup', multiplier: 2, found: true }],
    items: [{ key: 'carrot', name: 'carrots', amounts: ['2 lbs'], category: 'Produce', categorySource: 'assigned', state: 'open', sources: [], looseIds: [] }],
    categories: ['Produce'],
    excludedItems: [],
};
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
    callShoppingApi(token, command, input) {
        calls.push({ token, command, input });
        return shoppingList;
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
    assert.deepEqual(reader.result.tools.map(({ name }) => name), ['search_recipes', 'get_recipe', 'get_shopping_list']);
    const editor = await (await rpc('tools/list', {}, 'editor')).json();
    assert.deepEqual(editor.result.tools.map(({ name }) => name), [
        'search_recipes', 'get_recipe', 'get_shopping_list',
        'create_recipe', 'update_recipe',
        'add_shopping_item', 'add_recipe_to_shopping_list',
        'remove_shopping_item', 'remove_recipe_from_shopping_list', 'categorize_shopping_items',
    ]);
});

test('search results carry links and use the scoped summary API', async () => {
    const result = await (await rpc('tools/call', { name: 'search_recipes', arguments: { search: 'soup' } })).json();
    assert.equal(result.result.structuredContent.result[0].gourmetUrl, 'https://dev.gourmetrecipemanager.com/?recipe=123');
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

test('update_recipe passes times and yields through in their stored shape', async () => {
    const times = [{ name: 'Active', seconds: 1800, text: '30 minutes' }];
    const yields = [{ amount: 48, unit: 'cookies' }];
    const result = await (await rpc('tools/call', { name: 'update_recipe', arguments: { id: '123', recipe: { times, yields } } }, 'editor')).json();
    assert.equal(result.result.isError, undefined);
    assert.deepEqual(calls.at(-1).body, { id: '123', recipe: { times, yields } });
    const bad = await (await rpc('tools/call', { name: 'update_recipe', arguments: { id: '123', recipe: { times: [{ name: 'Bake', seconds: 'soon' }] } } }, 'editor')).json();
    assert.ok(bad.error || bad.result.isError);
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

test('reads the shopping list without a write scope and never invents a listId', async () => {
    const result = await (await rpc('tools/call', { name: 'get_shopping_list', arguments: {} })).json();
    assert.equal(result.result.isError, undefined);
    assert.equal(result.result.structuredContent.listId, 'list-1');
    // No listId was given, so none is sent: the API picks the app's default list.
    assert.deepEqual(calls.at(-1), { token: 'reader', command: 'read', input: {} });
    const chosen = await (await rpc('tools/call', { name: 'get_shopping_list', arguments: { listId: 'list-2' } })).json();
    assert.equal(chosen.result.isError, undefined);
    assert.deepEqual(calls.at(-1).input, { listId: 'list-2' });
});

test('keeps shopping commands behind the write scope', async () => {
    const writeTools = [
        ['add_shopping_item', { text: '2 lbs carrots' }],
        ['add_recipe_to_shopping_list', { recipeId: '123' }],
        ['remove_shopping_item', { key: 'carrot' }],
        ['remove_recipe_from_shopping_list', { recipeId: '123' }],
        ['categorize_shopping_items', { keys: ['carrot'], category: 'Produce' }],
    ];
    for (const [name, args] of writeTools) {
        const before = calls.length;
        const denied = await (await rpc('tools/call', { name, arguments: args })).json();
        assert.ok(denied.error || denied.result.isError, `${name} must refuse a read-only token`);
        assert.equal(calls.length, before, `${name} must not reach the API`);
    }
});

test('sends each shopping command to its own path with the arguments the API expects', async () => {
    const expected = [
        [{ name: 'add_shopping_item', arguments: { text: '  2 lbs carrots  ' } },
            { command: 'items/add', input: { text: '2 lbs carrots' } }],
        [{ name: 'add_recipe_to_shopping_list', arguments: { recipeId: '123' } },
            { command: 'recipes/add', input: { recipeId: '123', multiplier: 1 } }],
        [{ name: 'add_recipe_to_shopping_list', arguments: { recipeId: '123', multiplier: 0.5, listId: 'list-1' } },
            { command: 'recipes/add', input: { recipeId: '123', multiplier: 0.5, listId: 'list-1' } }],
        [{ name: 'remove_shopping_item', arguments: { key: 'carrot' } },
            { command: 'items/remove', input: { key: 'carrot' } }],
        [{ name: 'remove_recipe_from_shopping_list', arguments: { recipeId: '123' } },
            { command: 'recipes/remove', input: { recipeId: '123' } }],
        // null clears the choice and restores the suggested aisle, so it must survive.
        [{ name: 'categorize_shopping_items', arguments: { keys: ['carrot', 'carrot', 'leek'], category: null } },
            { command: 'items/categorize', input: { keys: ['carrot', 'carrot', 'leek'], category: null } }],
    ];
    for (const [params, want] of expected) {
        const result = await (await rpc('tools/call', params, 'editor')).json();
        assert.equal(result.result.isError, undefined, `${params.name} failed`);
        assert.equal(result.result.structuredContent.listId, 'list-1');
        assert.deepEqual(calls.at(-1), { token: 'editor', ...want });
    }
});

test('refuses shopping arguments the API would reject anyway', async () => {
    const bad = [
        ['add_shopping_item', {}],
        ['add_shopping_item', { text: '   ' }],
        ['add_recipe_to_shopping_list', { recipeId: '123', multiplier: 0 }],
        ['add_recipe_to_shopping_list', { recipeId: '123', multiplier: 10001 }],
        ['categorize_shopping_items', { keys: [], category: 'Produce' }],
        ['categorize_shopping_items', { keys: Array(101).fill('carrot'), category: 'Produce' }],
        ['categorize_shopping_items', { keys: ['carrot'] }],
    ];
    for (const [name, args] of bad) {
        const before = calls.length;
        const result = await (await rpc('tools/call', { name, arguments: args }, 'editor')).json();
        assert.ok(result.error || result.result.isError, `${name} ${JSON.stringify(args)} should be refused`);
        assert.equal(calls.length, before, `${name} must not reach the API`);
    }
});

test('maps shopping commands onto the shopping resource, never the recipe resource', async () => {
    const read = shoppingRequest('read', { listId: 'list-1' });
    assert.deepEqual(read, {
        httpMethod: 'GET',
        path: '/.netlify/functions/api/shopping-list',
        queryStringParameters: { listId: 'list-1' },
    });
    for (const command of ['items/add', 'recipes/add', 'items/remove', 'recipes/remove', 'items/categorize']) {
        const sent = shoppingRequest(command, { key: 'carrot' });
        assert.equal(sent.httpMethod, 'POST');
        assert.equal(sent.path, `/.netlify/functions/api/shopping-list/${command}`);
        assert.equal(sent.body, '{"key":"carrot"}');
        assert.equal(sent.queryStringParameters, undefined);
        // `recipes/add` is a shopping command, not the recipe resource: what matters
        // is that nothing lands under /api/recipes.
        assert.ok(!sent.path.startsWith('/.netlify/functions/api/recipes'),
            'shopping must not be routed under the recipe resource');
    }
});

test('asks for the same scope the shopping API enforces', () => {
    assert.equal(shoppingScope('read'), 'recipes:read');
    for (const command of ['items/add', 'recipes/add', 'items/remove', 'recipes/remove', 'items/categorize']) {
        assert.equal(shoppingScope(command), 'recipes:write');
    }
});
