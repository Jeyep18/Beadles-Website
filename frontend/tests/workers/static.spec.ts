import { test, expect } from "@playwright/test";
for (const path of [
  "/",
  "/apply",
  "/demo",
  "/demo/classes",
  "/demo/classes/demo-cls-automata/meetings/demo-ses-a4",
  "/access",
  "/access/classes",
  "/access/account",
  "/classes",
  "/classes/example/meetings/example",
  "/join",
  "/account",
  "/privacy",
  "/feedback",
  "/operator",
  "/guide",
  "/about",
  "/auth/callback?code=SYNTHETIC_ONLY",
  "/help",
]) {
  test(`static rewrite preserves ${path}`, async ({ request }) => {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status()).toBe(200);
    const html = await r.text();
    expect(html).toContain('<div id="root">');
    if (["/", "/privacy", "/guide", "/about", "/demo"].includes(path)) {
      expect(r.headers()["x-robots-tag"]).toBeUndefined();
      expect(html).not.toMatch(/<meta\b[^>]*\bnoindex\b/i);
    } else {
      expect(r.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    }
    expect(r.headers()["location"]).toBeUndefined();
    expect(r.headers()["referrer-policy"]).toBe("no-referrer");
  });
}
test("a direct beta review link serves a private, generic shell", async ({ request }) => {
  const response = await request.get("/beta-review/00000000-0000-4000-8000-000000000012", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(await response.text()).toContain('<div id="root">');
});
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
  const response = await page.goto("/access");
  expect(response?.status()).toBe(200);
  await page.reload();
  // The legacy /access path is served by the static host, then the router
  // redirects it to /classes; wait for that instead of racing it.
  await expect(page).toHaveURL(/\/classes$/);
  await expect(
    page.getByRole("heading", { name: "Sign in to Beadles++" }),
  ).toBeVisible();
});

test("favicon, mascot, and OG preview assets load and static JS avoids no-cache", async ({
  request,
}) => {
  for (const asset of [
    "/apple-touch-icon.png",
    "/og-preview.png",
    "/mascot/kiko-hero.png",
  ]) {
    const r = await request.get(asset, { maxRedirects: 0 });
    expect(r.status()).toBe(200);
  }
  const html = await (await request.get("/")).text();
  const robots = await (await request.get("/robots.txt")).text();
  for (const icon of ["/favicon.ico", "/favicon-32.png", "/favicon-96.png"]) {
    expect(html).toContain(`href="${icon}"`);
    expect(robots).toContain(`Allow: ${icon}$`);
    const response = await request.get(icon, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["x-robots-tag"]).toBeUndefined();
  }
  expect(html).toContain('property="og:image"');
  expect(html).toContain('name="description"');
  const scriptMatch = html.match(/src="(\/assets\/[^"]+\.js)"/);
  expect(scriptMatch?.[1]).toBeTruthy();
  const jsRes = await request.get(scriptMatch![1]!, { maxRedirects: 0 });
  expect(jsRes.status()).toBe(200);
  const cc = jsRes.headers()["cache-control"] ?? "";
  expect(cc).toContain("immutable");
  expect(cc).not.toContain("no-cache");
});

test("the privacy link opens the public notice and survives a reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  const notice = page.getByRole("region", { name: "Privacy and data use" });
  await expect(notice).toBeVisible();
  await page.reload();
  await expect(notice).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toHaveCount(0);
});

test("robots.txt and sitemap.xml allow indexing /demo without opening /demo/*", async ({
  request,
}) => {
  const robots = await request.get("/robots.txt", { maxRedirects: 0 });
  expect(robots.status()).toBe(200);
  const robotsText = await robots.text();
  expect(robotsText).toContain("Allow: /demo$");
  expect(robotsText).toContain("Disallow: /");

  const sitemap = await request.get("/sitemap.xml", { maxRedirects: 0 });
  expect(sitemap.status()).toBe(200);
  const sitemapText = await sitemap.text();
  expect(sitemapText).toContain("<loc>https://beadle-app.pages.dev/demo</loc>");
  expect(sitemapText).not.toContain("/demo/classes");
});
