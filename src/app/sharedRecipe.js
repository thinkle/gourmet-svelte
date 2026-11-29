/** Keep every /share path in the public reader, even when the link is invalid. */
export function isSharedRecipePath(pathname) {
  return pathname === "/share" || pathname.startsWith("/share/");
}

export function sharedRecipeId(pathname) {
  const match = /^\/share\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    const id = decodeURIComponent(match[1]);
    return id.trim() && !/[\/\\]/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** A public read uses the existing sharing RPC without an Identity session. */
export async function fetchSharedRecipe(id, signal) {
  const response = await fetch("/.netlify/functions/api?mode=getSharedRecipe", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    credentials: "omit",
    cache: "no-store",
    body: JSON.stringify({ _id: id }),
    signal,
  });
  if (response.status === 401 || response.status === 404) return null;
  if (!response.ok) throw new Error("Shared recipe request failed.");
  return response.json();
}

export function publicSources(sources) {
  return (Array.isArray(sources) ? sources : []).filter(Boolean).map(({ name, url }) => ({
    name: typeof name === "string" ? name : "",
    url: typeof url === "string" && /^https?:\/\//i.test(url.trim()) ? url.trim() : "",
  }));
}
