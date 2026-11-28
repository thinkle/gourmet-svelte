import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import ApiTokensDialog from "../screens/account/ApiTokensDialog.svelte";
import { createApiTokenRequest, listApiTokensRequest, revokeApiTokenRequest } from "../data/requests/tokenRequests.js";

vi.mock("../data/requests/tokenRequests.js", () => ({
  createApiTokenRequest: { makeRequest: vi.fn() },
  listApiTokensRequest: { makeRequest: vi.fn() },
  revokeApiTokenRequest: { makeRequest: vi.fn() },
}));

const profile = { email: "cook@example.invalid" };
const existing = { _id: "1", label: "Kitchen MCP", tokenPreview: "sample…token", scopes: ["recipes:read", "recipes:write"] };
const button = (label) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
const press = (label) => { button(label).click(); flushSync(); };
let component;

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() { this.open = true; },
  });
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  listApiTokensRequest.makeRequest.mockResolvedValue({
    tokens: [existing, { ...existing, _id: "2", label: "Revoked token", revokedAt: "2026-11-01" }],
  });
});
afterEach(async () => {
  if (component) await unmount(component);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function show() {
  component = mount(ApiTokensDialog, { target: document.body, props: { profile, onclose: vi.fn() } });
  flushSync();
  await vi.waitFor(() => expect(listApiTokensRequest.makeRequest).toHaveBeenCalledWith({ user: profile, params: {} }));
}

describe("API token management", () => {
  it("lists active token metadata and only reveals a new secret until Done", async () => {
    createApiTokenRequest.makeRequest.mockResolvedValue({
      token: "synthetic-secret",
      tokenInfo: { _id: "3", label: "New integration", tokenPreview: "synt…cret", scopes: ["recipes:read"] },
    });
    await show();
    await vi.waitFor(() => expect(button("Create token")).toBeTruthy());
    expect(document.body.textContent).toContain("Kitchen MCP");
    expect(document.body.textContent).not.toContain("Revoked token");
    const label = document.querySelector("#api-token-label");
    label.value = " New integration ";
    label.dispatchEvent(new Event("input", { bubbles: true }));
    press("Create token");
    await vi.waitFor(() => expect(document.querySelector('[aria-label="New API token"]')?.value).toBe("synthetic-secret"));
    expect(createApiTokenRequest.makeRequest).toHaveBeenCalledWith({
      user: profile, params: { label: "New integration", scopes: ["recipes:read"] },
    });
    press("Done");
    expect(document.querySelector('[aria-label="New API token"]')).toBeNull();
    expect(document.body.textContent).toContain("New integration");
  });

  it("only revokes after confirmation and removes the revoked row", async () => {
    revokeApiTokenRequest.makeRequest.mockResolvedValue({ token: { ...existing, revokedAt: "2026-11-28" } });
    await show();
    await vi.waitFor(() => expect(button("Revoke")).toBeTruthy());
    press("Revoke");
    press("Cancel");
    expect(revokeApiTokenRequest.makeRequest).not.toHaveBeenCalled();
    press("Revoke");
    press("Revoke token");
    expect(revokeApiTokenRequest.makeRequest).toHaveBeenCalledWith({ user: profile, params: { _id: "1" } });
    await vi.waitFor(() => expect(document.body.textContent).toContain("No active API tokens."));
  });

  it("requires a refresh before retrying an unconfirmed creation", async () => {
    createApiTokenRequest.makeRequest.mockRejectedValueOnce(new Error("Connection lost"));
    await show();
    await vi.waitFor(() => expect(button("Create token")).toBeTruthy());
    press("Create token");
    await vi.waitFor(() => expect(button("Refresh tokens")).toBeTruthy());
    expect(button("Create token").disabled).toBe(true);
    press("Refresh tokens");
    await vi.waitFor(() => expect(button("Create token").disabled).toBe(false));
    expect(listApiTokensRequest.makeRequest).toHaveBeenCalledTimes(2);
  });
});
