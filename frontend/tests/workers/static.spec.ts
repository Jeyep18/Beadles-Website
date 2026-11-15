import { test, expect } from "@playwright/test";
for (const path of [
  "/",
  "/access",
  "/auth/callback?code=SYNTHETIC_ONLY",
  "/help",
]) {
  test(`static rewrite preserves ${path}`, async ({ request }) => {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status()).toBe(200);
    expect(await r.text()).toContain('<div id="root">');
    expect(r.headers()["location"]).toBeUndefined();
    expect(r.headers()["referrer-policy"]).toBe("no-referrer");
  });
}
for (const path of ["/assets/missing.js", "/unknown/nested/route"]) {
  test(`missing path is 404: ${path}`, async ({ request }) => {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status()).toBe(404);
  });
}
test("callback reaches the app at its original path and scrubs code", async ({
  page,
}) => {
  await page.goto("/auth/callback?code=SYNTHETIC_ONLY#error=access_denied");
  await expect(
    page.getByRole("heading", { name: "Sign-in unavailable" }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/auth/callback");
  expect(new URL(page.url()).search).toBe("");
  expect(new URL(page.url()).hash).toBe("");
});
test("nested access refresh remains public without configuration", async ({
  page,
}) => {
  await page.goto("/access");
  await page.reload();
  expect(new URL(page.url()).pathname).toBe("/access");
  await expect(
    page.getByRole("heading", { name: /A clearer record/ }),
  ).toBeVisible();
});
