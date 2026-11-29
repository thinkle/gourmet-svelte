import { handleRecipeMcp } from '../lib/recipeMcp.mjs';
import { handler as recipeApi } from './api.js';
import { getUserFromApiToken } from '../../src/data/functions/tokenFunctions.js';

export const config = { path: '/mcp' };

export default function mcp(request) {
    return handleRecipeMcp(request, {
        authenticate: async (token) => (await getUserFromApiToken(token))?.user,
        async callRecipeApi(token, path, body) {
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
