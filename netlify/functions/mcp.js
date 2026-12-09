import { authenticateOAuth } from '../lib/mcpOAuth.js';
import { callMcpRecipeApi } from '../../src/data/functions/api.js';
import { handleRecipeMcp } from '../lib/recipeMcp.mjs';
import { handler as recipeApi } from './api.js';
import { searchMcpRecipes } from "../lib/mcpRecipeSearch.js";
import { shoppingCommand, shoppingError } from '../lib/shoppingListApi.js';
import { shoppingRequest, shoppingScope } from '../lib/mcpShopping.mjs';
import { getUserFromApiToken, touchApiToken } from '../../src/data/functions/tokenFunctions.js';

export const config = { path: '/mcp' };

export default function mcp(request) {
    const resource = new URL('/mcp', request.url).href;
    return handleRecipeMcp(request, {
        authenticate: async (token) => token.startsWith('goa_') && /^Bearer /i.test(request.headers.get('authorization') || '')
            ? authenticateOAuth(token, resource) : (await getUserFromApiToken(token))?.user,
        async searchRecipes(user, params) {
            const results = await searchMcpRecipes(user, params);
            if (user.apiTokenId) await touchApiToken(user.apiTokenId);
            return results;
        },
        async callRecipeApi(token, path, body, user) {
            if (user.oauth) return callMcpRecipeApi(user, path, body);
            return callApi(token, {
                httpMethod: 'POST',
                path: `/.netlify/functions/api/recipes${path}`,
                body: JSON.stringify(body),
            }, 'Gourmet recipe request failed.');
        },
        // Shopping is a sibling resource of /recipes, so it needs its own call:
        // the read is a GET with query parameters, and shoppingRouter authenticates
        // on its own and knows nothing about MCP OAuth grants.
        async callShoppingApi(token, command, input, user) {
            if (user.oauth) {
                // Going straight to shoppingCommand skips the HTTP layer, and with it
                // the router's scope check. Tool registration already gates on the
                // same scope; this is the backstop for that bypass.
                if (!(user.scopes || []).includes(shoppingScope(command))) {
                    throw shoppingError(403, 'Insufficient scope');
                }
                return shoppingCommand(user.account, command, input);
            }
            return callApi(token, shoppingRequest(command, input), 'Gourmet shopping-list request failed.');
        },
    });
}

async function callApi(token, event, failure) {
    const result = await recipeApi({ ...event, headers: { 'X-API-Key': token } }, {});
    const payload = JSON.parse(result.body);
    if (result.statusCode !== 200) throw new Error(payload.error || failure);
    return payload;
}
