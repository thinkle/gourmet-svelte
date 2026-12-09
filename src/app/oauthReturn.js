const key = "gourmet.pendingOAuth";
const maxAge = 15 * 60 * 1000;

export function rememberOAuthRequest(search, storage, now = Date.now()) {
  const params = new URLSearchParams(search);
  if (!params.get("client_id") || !params.get("state") || !params.get("code_challenge")) return;
  try {
    (storage ?? globalThis.sessionStorage).setItem(key, JSON.stringify({ search: params.toString(), created: now }));
  } catch {
    // In-page sign-in still works when session storage is unavailable.
  }
}

export function clearOAuthRequest(storage) {
  try { (storage ?? globalThis.sessionStorage).removeItem(key); } catch { /* Storage may be unavailable. */ }
}

export function oauthReturnPath(location, storage, now = Date.now()) {
  if (location.pathname !== "/" || location.search) return null;
  // Keep the Identity fragment so the widget can finish the sign-in.
  if (location.hash && !/^#\/?(?:access_token|error|confirmation_token)=/.test(location.hash)) return null;
  try {
    const pending = JSON.parse((storage ?? globalThis.sessionStorage).getItem(key));
    if (!pending || typeof pending.search !== "string" || !Number.isFinite(pending.created)
      || now - pending.created > maxAge || pending.created > now) return null;
    return "/oauth/authorize?" + new URLSearchParams(pending.search).toString() + location.hash;
  } catch {
    return null;
  }
}
