import { authenticateOAuth } from '../lib/mcpOAuth.js';
import { callMcpRecipeApi } from '../../src/data/functions/api.js';
import { handleRecipeMcp } from '../lib/recipeMcp.mjs';
import { handler as recipeApi } from './api.js';
import { searchMcpRecipes } from "../lib/mcpRecipeSearch.js";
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
            const result = await recipeApi({
                httpMethod: 'POST',
                path: `/.netlify/functions/api/recipes${path}`,
                headers: { 'X-API-Key': token },
                body: JSON.stringify(body),
            }, {});
            const payload = JSON.parse(result.body);
            if (result.statusCode !== 200) throw new Error(payload.error || 'Gourmet recipe request failed.');
            return payload;
        },
    });
}
