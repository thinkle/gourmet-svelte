import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import SettingsDialog from "../screens/account/SettingsDialog.svelte";

let component;

afterEach(async () => {
  if (component) await unmount(component);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function openLinkedAccounts(remoteUser) {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() { this.open = true; },
  });
  component = mount(SettingsDialog, {
    target: document.body,
    props: { profile: { email: "cook@example.invalid", remoteUser }, onclose: vi.fn() },
  });
  flushSync();
  [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "Linked accounts").click();
  flushSync();
  return document.querySelector('dialog[aria-label="Linked accounts"]');
}

it("shows the active shared library without listing it as a pending invitation", () => {
  const dialog = openLinkedAccounts({
    account: "owner@example.invalid",
    dbUser: {
      invites: [{ email: "owner@example.invalid" }, { email: "friend@example.invalid" }],
      linkedAccounts: ["guest@example.invalid"],
    },
  });

  expect(dialog.textContent).toContain("cook@example.invalid");
  expect(dialog.textContent).toContain("owner@example.invalid");
  expect([...dialog.querySelectorAll("li")].map((item) => item.textContent.trim())).toEqual([
    "friend@example.invalid",
    "guest@example.invalid",
  ]);
  [...dialog.querySelectorAll("button")].find((button) => button.textContent.trim() === "Back to Settings").click();
  flushSync();
  expect(document.querySelector('dialog[aria-label="Settings"]')).toBeTruthy();
});

it("shows empty invitation lists for a personal library", () => {
  const dialog = openLinkedAccounts({ dbUser: {} });
  expect(dialog.textContent).toContain("Your library");
  expect(dialog.textContent).toContain("No pending invitations.");
  expect(dialog.textContent).toContain("You haven’t invited anyone.");
});
