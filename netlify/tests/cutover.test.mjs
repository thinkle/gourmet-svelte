import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCutover } from '../../scripts/check-cutover.mjs';
import { handleRecipeMcp } from '../lib/recipeMcp.mjs';

function fixture(failure) {
    let scratch;
    const deleted = [];
    const backend = {
        authenticate: () => ({ scopes: ['recipes:read', 'recipes:write'] }),
        callRecipeApi(token, path, body) {
            if (path === '') {
                scratch = { ...body.recipe, _id: 'scratch' };
                return failure === 'wrong-title' ? { _id: 'other', title: 'Soup' } : scratch;
            }
            assert.equal(path, '/update');
            assert.equal(body.id, 'scratch');
            return Object.assign(scratch, body.recipe);
        },
        searchRecipes() {
            const result = [{ _id: 'other', title: 'Soup' }];
            if (scratch && failure !== 'missing') result.push(scratch);
            return { result, count: result.length, page: result.length };
        },
    };
    async function send(url, options) {
        const request = new Request(url, options);
        assert.equal(new URL(url).origin, 'https://dev.gourmetrecipemanager.com');
        if (url.endsWith('/mcp')) return handleRecipeMcp(request, backend);
        assert.equal(new URL(url).pathname, '/.netlify/functions/api/recipes/delete');
        deleted.push((await request.json()).id);
        scratch = null;
        return Response.json(failure === 'cleanup' ? 0 : 1);
    }
    return { send, deleted };
}

test('checks the dev MCP lifecycle and cleans up just the scratch ID', async () => {
    const { send, deleted } = fixture();
    await checkCutover('test', send);
    assert.deepEqual(deleted, ['scratch']);
});

test('cleans up even when the updated recipe is absent from search', async () => {
    const { send, deleted } = fixture('missing');
    await assert.rejects(checkCutover('test', send), /Search did not return/);
    assert.deepEqual(deleted, ['scratch']);
});

test('refuses an unexpected create result and reports a failed delete', async () => {
    const { send, deleted } = fixture('wrong-title');
    await assert.rejects(checkCutover('test', send), /Cannot identify/);
    assert.deepEqual(deleted, []);
    await assert.rejects(checkCutover('test', fixture('cleanup').send), /confirm scratch cleanup/);
});
