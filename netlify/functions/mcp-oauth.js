import { approve, exchange, listConnections, register, resourceMetadata, revokeConnection, revokeOAuth, serverMetadata } from '../lib/mcpOAuth.js';

const json = (statusCode, value) => ({
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(value),
});

export async function handler(event, context) {
    const url = new URL(event.rawUrl);
    const route = event.path.split('/').filter(Boolean).at(-1);
    const origin = url.origin;
    const resource = origin + '/mcp';
    if (event.httpMethod === 'GET') {
        if (route === 'oauth-authorization-server' || route === 'metadata') return json(200, serverMetadata(origin));
        if (route === 'mcp' || route === 'resource' || route === 'oauth-protected-resource') return json(200, resourceMetadata(origin));
    }
    if (event.httpMethod !== 'POST') return json(405, { error: 'invalid_request' });
    if ((event.body?.length ?? 0) > 8192) return json(400, { error: 'invalid_request' });
    try {
        if (route === 'register') {
            const client = register(JSON.parse(event.body || '{}'));
            return client ? json(201, client) : json(400, { error: 'invalid_client_metadata' });
        }
        if (route === 'token' || route === 'revoke') {
            const params = Object.fromEntries(new URLSearchParams(event.body));
            if (route === 'revoke') {
                await revokeOAuth(params, resource);
                return json(200, {});
            }
            const tokens = await exchange(params, resource);
            return tokens ? json(200, tokens) : json(400, { error: 'invalid_grant' });
        }
        if (!['approve', 'connections', 'disconnect'].includes(route)) return json(404, { error: 'invalid_request' });
        const email = context?.clientContext?.user?.email;
        if (!email) return json(401, { error: 'sign_in_required' });
        if (event.headers?.origin && event.headers.origin !== origin) return json(403, { error: 'invalid_request' });
        if (route === 'connections') return json(200, { connections: await listConnections(email, resource) });
        const body = JSON.parse(event.body || '{}');
        if (route === 'disconnect') {
            if (typeof body.id !== 'string') return json(400, { error: 'invalid_request' });
            await revokeConnection(email, resource, body.id);
            return json(200, {});
        }
        const redirect = await approve({ params: body.params || {}, origin, email, decision: body.decision, allowWrite: body.allowWrite });
        return redirect ? json(200, { redirect }) : json(400, { error: 'invalid_request' });
    } catch (error) {
        return error instanceof SyntaxError ? json(400, { error: 'invalid_request' })
            : json(500, { error: 'server_error' });
    }
}
