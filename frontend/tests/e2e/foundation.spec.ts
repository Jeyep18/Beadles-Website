import { test, expect } from "@playwright/test";
test("unconfigured login is honest and causes no external requests", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173"))
      external.push(new URL(r.url()).origin);
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Sign-in unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeDisabled();
  expect(external).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("nested route refresh and public navigation", async ({ page }) => {
  await page.goto("/access");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Sign in to Beadles++" }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/Beadles\+\+/);
  await page.getByRole("link", { name: "Apply", exact: true }).click();
  await expect(page).toHaveURL(/\/apply$/);
  await expect(page).toHaveTitle(/Apply for the beadle beta \| Beadles\+\+/);
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page).toHaveTitle(/Privacy notice \| Beadles\+\+/);
  await expect(
    page.getByRole("heading", { name: "Privacy and data use" }),
  ).toBeVisible();
  await page.goto("/missing");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});
test("callback codes and errors are removed without configuration", async ({
  page,
}) => {
  await page.goto("/auth/callback?code=SYNTHETIC_ONLY#error=access_denied");
  await expect(
    page.getByRole("heading", { name: "Sign-in unavailable" }),
  ).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(new URL(page.url()).hash).toBe("");
});
test("connection feedback explains offline limitation", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await context.setOffline(true);
  await expect(
    page.getByText("Offline. Sign-in and verification need a connection."),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(
    page.getByText("Offline. Sign-in and verification need a connection."),
  ).toHaveCount(0);
});
