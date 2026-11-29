import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSharedRecipe, isSharedRecipePath, publicSources, sharedRecipeId } from "./sharedRecipe.js";

afterEach(() => vi.unstubAllGlobals());

describe("public sharing route", () => {
  it("keeps legacy links, including a trailing slash, on the public reader", () => {
    expect(sharedRecipeId("/share/11-mf4l--7ncy")).toBe("11-mf4l--7ncy");
    expect(sharedRecipeId("/share/11-mf4l--7ncy/")).toBe("11-mf4l--7ncy");
    expect(sharedRecipeId("/share/old%20recipe")).toBe("old recipe");
    expect(isSharedRecipePath("/share")).toBe(true);
    expect(isSharedRecipePath("/share/a/b")).toBe(true);
    expect(isSharedRecipePath("/shared")).toBe(false);
    expect(sharedRecipeId("/share")).toBeNull();
    expect(sharedRecipeId("/share/%")).toBeNull();
    expect(sharedRecipeId("/share/a%2Fb")).toBeNull();
  });

  it("uses only the public RPC and sends no credentials", async () => {
    const recipe = { title: "Salsa" };
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => recipe });
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await expect(fetchSharedRecipe("old-id", signal)).resolves.toEqual(recipe);
    expect(fetch).toHaveBeenCalledWith("/.netlify/functions/api?mode=getSharedRecipe", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      credentials: "omit",
      cache: "no-store",
      body: '{"_id":"old-id"}',
      signal,
    });
  });

  it("does not distinguish private or absent recipes and leaves network errors retryable", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ status: 401 })
      .mockResolvedValueOnce({ status: 404 })
      .mockResolvedValueOnce({ status: 500 }));
    await expect(fetchSharedRecipe("private")).resolves.toBeNull();
    await expect(fetchSharedRecipe("missing")).resolves.toBeNull();
    await expect(fetchSharedRecipe("error")).rejects.toThrow();
  });

  it("keeps public source labels without forwarding executable URLs", () => {
    expect(publicSources([null, { name: "Source", url: " JAVASCRIPT:alert(1)" }, { url: " https://example.com/ " }])).toEqual([
      { name: "Source", url: "" },
      { name: "", url: "https://example.com/" },
    ]);
  });
});
