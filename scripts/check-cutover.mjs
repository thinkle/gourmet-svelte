import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const origin = 'https://dev.gourmetrecipemanager.com';

export async function checkCutover(token, send = fetch) {
    if (!token?.trim() || token.startsWith('goa_')) throw new Error('Set GOURMET_API_TOKEN to a read/write API token.');
    async function post(path, body) {
        const response = await send(origin + path, {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
            headers: {
                Authorization: 'Bearer ' + token,
                Accept: 'application/json, text/event-stream',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
        return response.json();
    }
    async function call(name, args) {
        const { result } = await post('/mcp', {
            jsonrpc: '2.0', id: randomUUID(), method: 'tools/call', params: { name, arguments: args },
        });
        if (result?.isError || !result?.structuredContent) throw new Error(name + ' failed');
        return result.structuredContent;
    }

    const title = 'Gourmet scratch ' + randomUUID();
    console.log('Scratch title for manual cleanup if interrupted:', title);
    // Check read access before writing to the shared library.
    await call('search_recipes', { search: title });
    const created = await call('create_recipe', { recipe: { title } });
    const id = created._id;
    if (created.title !== title || typeof id !== 'string' || !id) {
        throw new Error('Cannot identify scratch recipe safely. Check the printed title manually.');
    }
    const updated = title + ' updated';
    try {
        await call('update_recipe', { id, recipe: { title: updated } });
        const found = await call('search_recipes', { search: updated });
        if (!found.result.some(row => row._id === id && row.title === updated)) {
            throw new Error('Search did not return the updated scratch recipe.');
        }
    } finally {
        // MCP exposes no recipe delete tool. Never delete an ID from search.
        const count = await post('/.netlify/functions/api/recipes/delete', { id });
        if (count !== 1) throw new Error('Could not confirm scratch cleanup.');
    }
    const after = await call('search_recipes', { search: updated });
    if (after.result.some(row => row._id === id)) throw new Error('Scratch recipe still visible.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await checkCutover(process.env.GOURMET_API_TOKEN);
        console.log('Dev MCP create, update, search and REST cleanup passed.');
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
