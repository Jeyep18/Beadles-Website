import { expect, type Page } from "@playwright/test";

export async function enterDemo(page: Page) {
  await page.getByRole("button", { name: "Skip" }).click();
  const ack = page.getByRole("checkbox", { name: /All names and attendance records here are fictional/ });
  await expect(ack).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Open the demo classes" })).toBeDisabled();
  await ack.check();
  await page.getByRole("button", { name: "Open the demo classes" }).click();
}

// Below 640px the demo header folds feedback, theme and exit into one menu.
export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;

export async function demoAction(page: Page, name: "Leave feedback" | "Exit demo") {
  if (isPhone(page)) {
    await page.getByRole("button", { name: "Open demo menu" }).click();
    await page.getByRole("menuitem", { name }).click();
  } else {
    await page.getByRole("button", { name: name === "Exit demo" ? /Exit demo/ : name }).click();
  }
}
