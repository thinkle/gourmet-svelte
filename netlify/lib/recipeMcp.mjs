import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';

const recipeFields = z.strictObject({
    title: z.string().trim().min(1),
    ingredients: z.array(z.union([z.string(), z.record(z.string(), z.unknown())])).optional(),
    instructions: z.union([z.string(), z.array(z.string())]).optional(),
    text: z.array(z.object({ header: z.string().optional(), body: z.string() })).optional(),
    categories: z.array(z.union([z.string(), z.object({ name: z.string() })])).optional(),
});

function withRecipeLink(recipe, origin) {
    if (!recipe?._id) return recipe;
    const url = new URL('/', origin);
    url.hash = new URLSearchParams({ recipes: recipe._id, tab: recipe._id }).toString();
    return { ...recipe, gourmetUrl: url.href };
}

function addTools(server, { scopes, call, findRecipes, origin }) {
    function add(name, description, inputSchema, annotations, action) {
        server.registerTool(name, { description, inputSchema, annotations }, async (args) => {
            const data = await action(args);
            return { structuredContent: data, content: [{ type: 'text', text: JSON.stringify(data) }] };
        });
    }

    async function search({ search, query, category, limit, page }) {
        const term = (search || query || "").trim().replace(/\s+/g, " ");
        if (!term && !category) throw new Error("Enter a recipe name, search terms, or a category.");
        const { result, count, page: nextOffset } = await findRecipes({ search: term, category, limit, page });
        return {
            result: result.map((recipe) => withRecipeLink(recipe, origin)),
            count,
            page: nextOffset,
            nextOffset: nextOffset < count ? nextOffset : null,
        };
    }

    const readOnly = { readOnlyHint: true, openWorldHint: false };
    if (scopes.includes('recipes:read')) {
        add('search_recipes', 'Find recipes in your library. Pass the recipe title or keywords in search. Exact title matches come first. Start with page 0 and use nextOffset for more results. Link results using gourmetUrl as “Open in Gourmet”.', {
            search: z.string().trim().max(200).optional(),
            query: z.string().trim().max(200).optional().describe("Alias for search"),
            category: z.string().trim().max(120).optional(),
            limit: z.number().int().min(1).max(50).default(20),
            page: z.number().int().min(0).max(100000).default(0).describe("Result offset, starting at zero"),
        }, readOnly, search);
        add('get_recipe', 'Read a recipe by its server ID from search. Include the gourmetUrl when showing it to the user.', {
            id: z.string().min(1),
        }, readOnly, async ({ id }) => withRecipeLink(await call('/get', { id }), origin));
    }

    if (scopes.includes('recipes:write')) {
        add('create_recipe', 'Save a new recipe in your Gourmet library. Include the returned gourmetUrl as “Open in Gourmet”.', {
            recipe: recipeFields,
        }, { destructiveHint: false, openWorldHint: false }, async ({ recipe }) => withRecipeLink(await call('', { recipe }), origin));
        add('update_recipe', 'Change fields on a saved recipe. Omitted fields stay as they were. Sending ingredients or recipe text replaces that entire field. Read the recipe first if adding to an existing list. Include the returned gourmetUrl.', {
            id: z.string().min(1),
            recipe: recipeFields.partial(),
        }, { openWorldHint: false }, async ({ id, recipe }) => withRecipeLink(await call('/update', { id, recipe }), origin));
    }
}

function response(message, status, headers = {}) {
    return new Response(message, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

export async function handleRecipeMcp(request, { authenticate, callRecipeApi, searchRecipes }) {
    const origin = new URL(request.url).origin;
    const callerOrigin = request.headers.get('origin');
    if (callerOrigin && callerOrigin !== origin) return response('Origin not allowed.', 403);

    const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '');
    const token = bearer?.[1] ?? request.headers.get('x-api-key');
    const challenge = { 'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"` };
    if (!token) return response('A Gourmet API token or OAuth connection is required.', 401, challenge);

    try {
        const user = await authenticate(token);
        if (!user) return response('A Gourmet API token or OAuth connection is required.', 401, challenge);
        if (request.method !== 'POST') return response('Use POST for this MCP endpoint.', 405, { Allow: 'POST' });

        const server = new McpServer({ name: 'gourmet-recipes', version: '1.0.0' });
        addTools(server, {
            scopes: Array.isArray(user.scopes) ? user.scopes : [],
            origin,
            call: (path, body) => callRecipeApi(token, path, body, user),
            findRecipes: (params) => searchRecipes(user, params),
        });
        const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
        await server.connect(transport);
        try {
            const result = await transport.handleRequest(request);
            const headers = new Headers(result.headers);
            headers.set('Cache-Control', 'no-store');
            return new Response(result.body, { status: result.status, headers });
        } finally {
            await server.close();
        }
    } catch {
        return response('Gourmet could not serve this MCP request.', 500);
    }
}
