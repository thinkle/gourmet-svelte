// How an MCP shopping command maps onto the REST shopping resource (card S-7).
// Kept apart from the tool definitions so it can be tested on its own: the MCP
// function itself cannot be loaded under Jest, whose transform is CommonJS while
// the MCP SDK is ESM only.

// The same split shoppingRouter applies: the read needs recipes:read, every
// command needs recipes:write.
export const shoppingScope = (command) => (command === 'read' ? 'recipes:read' : 'recipes:write');

const base = '/.netlify/functions/api/shopping-list';

// Shopping lives beside /recipes, not under it. The read is a GET with query
// parameters; the commands are POSTs with a JSON body.
export function shoppingRequest(command, input) {
    return command === 'read'
        ? { httpMethod: 'GET', path: base, queryStringParameters: input }
        : { httpMethod: 'POST', path: `${base}/${command}`, body: JSON.stringify(input) };
}
