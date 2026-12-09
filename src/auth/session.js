// Netlify Identity owns the persisted session and refresh credentials.
import netlifyIdentity from "netlify-identity-widget";
import { user } from "../stores/userStore.js";
import { rememberRecipeBookmark } from "../app/recipeTabs.js";

let started = false;

export function startSession() {
  if (started) return;
  started = true;
  netlifyIdentity.on("init", (identityUser) => { if (identityUser) user.login(identityUser); });
  netlifyIdentity.on("login", (identityUser) => { user.login(identityUser); netlifyIdentity.close(); });
  netlifyIdentity.on("logout", () => user.logout());
  netlifyIdentity.init();
}

function openIdentity(mode) {
  rememberRecipeBookmark(location);
  return netlifyIdentity.open(mode);
}

export const signIn = () => openIdentity("login");
export const signUp = () => openIdentity("signup");
export function signOut() {
  user.logout();
  return netlifyIdentity.logout();
}

/** Live shopping refreshes the Identity JWT for each request without copying auth state. */
export async function getToken() {
  const identityUser = netlifyIdentity.currentUser();
  if (!identityUser) throw Object.assign(new Error('Sign in again to resume live shopping.'), { status: 401 });
  return identityUser.jwt();
}
export { user };
