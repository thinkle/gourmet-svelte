import { describe, expect, it } from "vitest";
import { clearOAuthRequest, oauthReturnPath, rememberOAuthRequest } from "./oauthReturn.js";

const search = "?client_id=gourmet_fixture&state=chat&code_challenge=fixture";
const root = { pathname: "/", search: "", hash: "" };

describe("OAuth sign-in return", () => {
  function storage() {
    const values = new Map();
    return { setItem: (k, v) => values.set(k, v), getItem: k => values.get(k), removeItem: k => values.delete(k) };
  }
  it("returns to the pending request and preserves the Identity callback fragment", () => {
    const session = storage();
    rememberOAuthRequest(search, session, 1000);
    expect(oauthReturnPath(root, session, 1200)).toBe("/oauth/authorize" + search);
    expect(oauthReturnPath({ ...root, hash: "#access_token=authenticated" }, session, 1200))
      .toBe("/oauth/authorize" + search + "#access_token=authenticated");
    expect(oauthReturnPath(root, storage(), 1200)).toBeNull();
  });
  it("leaves bookmarks and other routes alone and lets completion clear the request", () => {
    const session = storage();
    rememberOAuthRequest(search, session, 1000);
    expect(oauthReturnPath({ ...root, hash: "#recipes=1" }, session, 1200)).toBeNull();
    expect(oauthReturnPath({ ...root, pathname: "/share/id" }, session, 1200)).toBeNull();
    expect(oauthReturnPath(root, session, 16 * 60 * 1000)).toBeNull();
    clearOAuthRequest(session);
    expect(oauthReturnPath(root, session, 1200)).toBeNull();
  });
});
