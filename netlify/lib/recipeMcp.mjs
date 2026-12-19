import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';

const recipeFields = z.strictObject({
    title: z.string().trim().min(1),
    ingredients: z.array(z.union([z.string(), z.record(z.string(), z.unknown())])).optional(),
    instructions: z.union([z.string(), z.array(z.string())]).optional(),
    text: z.array(z.object({ header: z.string().optional(), body: z.string() })).optional(),
    categories: z.array(z.union([z.string(), z.object({ name: z.string() })])).optional(),
    // The stored shapes, as GET returns them. Sending either replaces the whole field.
    yields: z.array(z.object({ amount: z.number().nonnegative(), unit: z.string() }).passthrough()).optional()
        .describe('How much the recipe makes: [{amount: 24, unit: "cookies"}].'),
    times: z.array(z.object({
        name: z.string().trim().min(1),
        seconds: z.number().int().nonnegative(),
        text: z.string().optional(),
    }).passthrough()).optional()
        .describe('Recipe times: [{name: "Prep", seconds: 900, text: "15 minutes"}]. Put times here, never in ingredients.'),
});

function withRecipeLink(recipe, origin) {
    if (!recipe?._id) return recipe;
    const url = new URL('/', origin);
    url.searchParams.set('recipe', recipe._id);
    return { ...recipe, gourmetUrl: url.href };
}

const shoppingListId = z.string().trim().min(1).max(200).optional()
    .describe('Which list to act on. Omit to use the same list the app opens: the one with the most entries, then the newest.');

// Send exactly what the caller gave, so an omitted listId stays omitted and the
// API picks its own default list rather than seeing an explicit empty value.
// Keeps `category: null`, which is meaningful: it restores the suggested aisle.
const given = (args) => Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined));

function addTools(server, { scopes, call, callShopping, findRecipes, origin }) {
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
        add('get_shopping_list', 'Read the shopping list: its merged items, the recipes they came from, and the store aisles. Read it before any other shopping command, because those need the exact canonical `key` of an item, which merges aliases and plurals and is not the name you would say out loud. `listId` is null when no list exists yet; reading never creates one.', {
            listId: shoppingListId,
        }, readOnly, ({ listId }) => callShopping('read', given({ listId })));
    }

    if (scopes.includes('recipes:write')) {
        add('create_recipe', 'Save a new recipe in your Gourmet library. Include the returned gourmetUrl as “Open in Gourmet”.', {
            recipe: recipeFields,
        }, { destructiveHint: false, openWorldHint: false }, async ({ recipe }) => withRecipeLink(await call('', { recipe }), origin));
        add('update_recipe', 'Change fields on a saved recipe. Omitted fields stay as they were. Sending ingredients or recipe text replaces that entire field. Read the recipe first if adding to an existing list. Include the returned gourmetUrl.', {
            id: z.string().min(1),
            recipe: recipeFields.partial(),
        }, { openWorldHint: false }, async ({ id, recipe }) => withRecipeLink(await call('/update', { id, recipe }), origin));

        // Every shopping command answers with the whole list as it now stands, so a
        // client never has to read it again afterwards. Removals keep the default
        // destructiveHint; the adds and the recategorize set it false.
        const shopping = { openWorldHint: false };
        add('add_shopping_item', 'Add one loose item to the shopping list, written as you would on paper: "2 lbs carrots". The amount and unit are read with the same parser as recipe ingredients. Only a first add may create a list. If an add comes back uncertain, read the list before sending it again rather than risking a duplicate.', {
            text: z.string().trim().min(1).max(2000),
            listId: shoppingListId,
        }, { ...shopping, destructiveHint: false }, ({ text, listId }) => callShopping('items/add', given({ text, listId })));
        add('add_recipe_to_shopping_list', 'Put a recipe\'s ingredients on the shopping list, using the recipe\'s server ID from search_recipes. The list keeps a reference and a multiplier instead of copying the ingredients, so the items follow later edits to the recipe, and linked sub-recipes are followed too. Adding a recipe that is already on the list ADDS to its multiplier rather than replacing it. Only a first add may create a list; after an uncertain response, read the list instead of adding again.', {
            recipeId: z.string().trim().min(1).max(200),
            multiplier: z.number().positive().max(10000).default(1)
                .describe('Whole batches, not servings: 0.5 for half a batch.'),
            listId: shoppingListId,
        }, { ...shopping, destructiveHint: false }, ({ recipeId, multiplier, listId }) => callShopping('recipes/add', given({ recipeId, multiplier, listId })));
        add('remove_shopping_item', 'Take one merged item off the shopping list. `key` must be the exact canonical key from get_shopping_list. This affects this list only: the key is remembered in `excludedItems` so the item stays off even when a recipe on the list still calls for it, and the source recipes are never changed.', {
            key: z.string().min(1),
            listId: shoppingListId,
        }, shopping, ({ key, listId }) => callShopping('items/remove', given({ key, listId })));
        add('remove_recipe_from_shopping_list', 'Drop a recipe from the shopping list, along with the items it contributed. Pass the `recipeId` that get_shopping_list reports. The recipe itself is not changed.', {
            recipeId: z.string().trim().min(1).max(200),
            listId: shoppingListId,
        }, shopping, ({ recipeId, listId }) => callShopping('recipes/remove', given({ recipeId, listId })));
        add('categorize_shopping_items', 'File one or more items under a store aisle, so the list can be shopped in order. Use exact canonical keys from get_shopping_list. Pass `category` as null to clear a choice and let the suggested aisle apply again.', {
            keys: z.array(z.string().min(1)).min(1).max(100),
            category: z.string().trim().max(100).nullable()
                .describe('The aisle to file these items under, or null to restore the suggestion.'),
            listId: shoppingListId,
        }, { ...shopping, destructiveHint: false, idempotentHint: true }, ({ keys, category, listId }) => callShopping('items/categorize', given({ keys, category, listId })));
    }
}

function response(message, status, headers = {}) {
    return new Response(message, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

export async function handleRecipeMcp(request, { authenticate, callRecipeApi, callShoppingApi, searchRecipes }) {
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
            callShopping: (command, input) => callShoppingApi(token, command, input, user),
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
