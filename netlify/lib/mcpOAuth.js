import { createHash, randomBytes } from 'crypto';
import { getOne, loadDB } from '../../src/data/functions/mongoConnect.js';

const collection = 'mcp_oauth_grants';
const read = 'recipes:read';
const write = 'recipes:write';
const scopes = [read, write];
const accessSeconds = 3600;
const refreshMs = 90 * 86400 * 1000;
const secret = (prefix) => prefix + randomBytes(32).toString('hex');
const hash = (value) => createHash('sha256').update(value).digest('base64url');
const pkce = /^[A-Za-z0-9._~-]{43,128}$/;
const challengePattern = /^[A-Za-z0-9_-]{43}$/;
const callback = /^https:\/\/chatgpt\.com\/(?:connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]{1,150})$/;

export function authorizedRedirects(clientId) {
    if (typeof clientId !== 'string' || !clientId.startsWith('gourmet_') || clientId.length > 2048) return [];
    try {
        const redirects = JSON.parse(Buffer.from(clientId.slice(8), 'base64url').toString());
        return validRedirects(redirects) && clientId === clientIdFor(redirects) ? redirects : [];
    } catch {
        return [];
    }
}

const validRedirects = (redirects) => Array.isArray(redirects) && redirects.length >= 1
    && redirects.length <= 5 && redirects.every(uri => typeof uri === 'string' && callback.test(uri));
const clientIdFor = (redirects) => 'gourmet_' + Buffer.from(JSON.stringify([...new Set(redirects)].sort())).toString('base64url');

export function register(metadata) {
    const redirects = metadata?.redirect_uris;
    if (!validRedirects(redirects) || (metadata.token_endpoint_auth_method && metadata.token_endpoint_auth_method !== 'none')) return null;
    return {
        client_id: clientIdFor(redirects),
        redirect_uris: redirects,
        client_name: 'ChatGPT',
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
    };
}

export function resourceMetadata(origin) {
    return { resource: origin + '/mcp', authorization_servers: [origin], scopes_supported: scopes, bearer_methods_supported: ['header'] };
}

export function serverMetadata(origin) {
    return {
        issuer: origin, authorization_endpoint: origin + '/oauth/authorize',
        token_endpoint: origin + '/oauth/token', registration_endpoint: origin + '/oauth/register',
        revocation_endpoint: origin + '/oauth/revoke', scopes_supported: scopes,
        response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
        token_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'],
        authorization_response_iss_parameter_supported: true,
    };
}

export function authorizationRequest(params, resource) {
    const { client_id, redirect_uri, state, code_challenge } = params;
    if (!authorizedRedirects(client_id).includes(redirect_uri) || params.response_type !== 'code'
        || params.code_challenge_method !== 'S256' || !challengePattern.test(code_challenge ?? '')
        || typeof state !== 'string' || !state || state.length > 1024
        || (params.resource && params.resource !== resource)) return null;
    if (params.scope !== undefined && typeof params.scope !== 'string') return null;
    const requested = [...new Set((params.scope || read).split(/\s+/).filter(Boolean))];
    if (!requested.includes(read) || requested.some(scope => !scopes.includes(scope))) return null;
    return { clientId: client_id, redirectUri: redirect_uri, challenge: code_challenge, state, scopes: requested };
}

async function grants() {
    return (await loadDB()).db.collection(collection);
}

export async function approve({ params, origin, email, decision, allowWrite = false }) {
    const resource = origin + '/mcp';
    const request = authorizationRequest(params, resource);
    if (!request || (decision !== 'allow' && decision !== 'deny')) return null;
    const url = new URL(request.redirectUri);
    url.searchParams.set('state', request.state);
    url.searchParams.set('iss', origin);
    if (decision === 'deny') {
        url.searchParams.set('error', 'access_denied');
    } else {
        const profile = await getOne('users', { email });
        if (!profile || profile.newUser) return null;
        const code = secret('goc_');
        const { state, scopes: requested, ...binding } = request;
        const approvedScopes = requested.filter(scope => scope !== write || allowWrite === true);
        await (await grants()).insertOne({
            _id: secret('gog_'), ...binding, scopes: approvedScopes, email, account: profile.linked || email, resource, codeHash: hash(code),
            codeExpires: new Date(Date.now() + 300000), createdAt: new Date(),
        });
        url.searchParams.set('code', code);
    }
    return url.href;
}

export async function exchange(params, resource) {
    if (!authorizedRedirects(params.client_id).length || (params.resource && params.resource !== resource)
        || params.scope) return null;
    const now = Date.now();
    const filter = { clientId: params.client_id, resource };
    if (params.grant_type === 'authorization_code') {
        if (!params.code || !authorizedRedirects(params.client_id).includes(params.redirect_uri)
            || !pkce.test(params.code_verifier ?? '')) return null;
        Object.assign(filter, {
            codeHash: hash(params.code), codeExpires: { $gt: new Date(now) },
            redirectUri: params.redirect_uri, challenge: hash(params.code_verifier),
        });
    } else if (params.grant_type === 'refresh_token' && params.refresh_token) {
        Object.assign(filter, { refreshHash: hash(params.refresh_token), refreshExpires: { $gt: new Date(now) } });
    } else return null;

    const access = secret('goa_');
    const refresh = secret('gor_');
    // The matched credential is consumed in the same write that issues the new pair.
    const { value } = await (await grants()).findOneAndUpdate(filter, {
        $set: {
            accessHash: hash(access), accessExpires: new Date(now + accessSeconds * 1000),
            refreshHash: hash(refresh), refreshExpires: new Date(now + refreshMs),
        },
        $unset: { codeHash: '', codeExpires: '', challenge: '' },
    }, { returnOriginal: false, upsert: false });
    return value && {
        access_token: access, refresh_token: refresh, token_type: 'Bearer',
        expires_in: accessSeconds, scope: value.scopes.join(' '),
    };
}

export async function authenticateOAuth(token, resource) {
    const grant = await (await grants()).findOne({ resource, accessHash: hash(token), accessExpires: { $gt: new Date() } });
    if (!grant) return null;
    const profile = await getOne('users', { email: grant.email });
    if (!profile || (profile.linked || grant.email) !== grant.account) return null;
    return { email: grant.email, account: grant.account, scopes: grant.scopes, isApiToken: true, oauth: true };
}

export async function revokeOAuth(params, resource) {
    if (!authorizedRedirects(params.client_id).length || !params.token) return;
    const digest = hash(params.token);
    await (await grants()).deleteOne({ resource, clientId: params.client_id, $or: [{ refreshHash: digest }, { accessHash: digest }] });
}

export async function listConnections(email, resource) {
    return (await grants()).find({
        email, resource, refreshExpires: { $gt: new Date() },
    }).project({ _id: 1, scopes: 1, createdAt: 1 }).sort({ createdAt: -1 }).toArray();
}

export async function revokeConnection(email, resource, id) {
    await (await grants()).deleteOne({ email, resource, _id: id });
}
