import { afterEach, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import NewUserAgreement from "../screens/account/NewUserAgreement.svelte";

let agreement;
afterEach(async () => {
  if (agreement) await unmount(agreement);
  agreement = undefined;
  document.body.replaceChildren();
});

it("prevents duplicate acceptance and offers a retry when saving fails", async () => {
  let reject;
  const onaccept = vi.fn()
    .mockImplementationOnce(() => new Promise((_, failure) => { reject = failure; }))
    .mockResolvedValueOnce(undefined);
  agreement = mount(NewUserAgreement, { target: document.body, props: { onaccept } });

  const button = document.querySelector("button");
  expect(button.textContent).toContain("Accept agreement");
  button.click();
  button.click();
  await tick();

  expect(onaccept).toHaveBeenCalledTimes(1);
  expect(button.disabled).toBe(true);
  expect(button.textContent).toContain("Saving");

  reject(new Error("Offline"));
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Please try again");
  });
  expect(button.disabled).toBe(false);

  button.click();
  await tick();
  expect(onaccept).toHaveBeenCalledTimes(2);
  expect(document.querySelector('[role="alert"]')).toBeNull();
});
