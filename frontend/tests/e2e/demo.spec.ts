import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// Local preview build without Supabase config: also proves the attendance demo
// works while feedback storage is unavailable.

async function enterDemo(page: Page) {
  await page.getByRole("button", { name: "Skip" }).click();
  const ack = page.getByRole("checkbox", { name: /All names and attendance records here are fictional/ });
  await expect(ack).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Open the demo classes" })).toBeDisabled();
  await ack.check();
  await page.getByRole("button", { name: "Open the demo classes" }).click();
}

// Below 640px the demo header folds feedback, theme and exit into one menu.
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;

async function demoAction(page: Page, name: "Leave feedback" | "Exit demo") {
  if (isPhone(page)) {
    await page.getByRole("button", { name: "Open demo menu" }).click();
    await page.getByRole("menuitem", { name }).click();
  } else {
    await page.getByRole("button", { name: name === "Exit demo" ? /Exit demo/ : name }).click();
  }
}

test("direct /demo shows onboarding with the feedback banner and no horizontal scroll", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173")) external.push(new URL(r.url()).origin);
  });
  await page.goto("/demo");
  const banner = page.getByRole("region", { name: "Feedback announcement" });
  const menuTrigger = page.getByRole("button", { name: "Open demo menu" });
  if (isPhone(page)) {
    await expect(menuTrigger).toBeVisible();
    await expect(banner).toBeHidden();
  } else {
    await expect(banner.getByRole("button", { name: "Leave feedback" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Exit demo/ })).toBeVisible();
  }
  await expect(page.getByRole("progressbar", { name: "Tour progress" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);

  // Keyboard: open and dismiss feedback without losing the tour position.
  await page.getByRole("button", { name: "Next" }).click();
  const returnFocus = isPhone(page) ? menuTrigger : banner.getByRole("button", { name: "Leave feedback" });
  await returnFocus.focus();
  await page.keyboard.press("Enter");
  if (isPhone(page)) {
    const menu = page.getByRole("menu");
    await expect(menu).toContainText("Demo edits reset on refresh.");
    await menu.getByRole("menuitem", { name: "Leave feedback" }).focus();
    await page.keyboard.press("Enter");
  }
  const dialog = page.getByRole("dialog", { name: "Feedback on Beadles++" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/can't be sent right now/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(returnFocus).toBeFocused();
  await expect(page.getByRole("progressbar", { name: "Tour progress" })).toHaveAttribute("aria-valuenow", "2");
  expect(external).toEqual([]);
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({
    local: 0,
    session: 0,
  });
});

test("beadle workflow publishes, corrects, excuses and downloads a demo PDF", async ({ page }) => {
  await page.goto("/demo/classes/demo-cls-automata/meetings/demo-ses-a4");
  await enterDemo(page);

  const gio = page.getByRole("group", { name: "Attendance for Fernandez, Gio" });
  await gio.getByRole("button", { name: "Absent" }).click();
  await expect(gio.getByRole("button", { name: "Absent" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(gio.getByRole("button", { name: "Absent" })).toHaveAttribute("aria-pressed", "false");
  await gio.getByRole("button", { name: "Absent" }).click();

  // Opening feedback mid-draft keeps the unsaved mark.
  await demoAction(page, "Leave feedback");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(gio.getByRole("button", { name: "Absent" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Review publication" }).click();
  await page.getByRole("checkbox", { name: /I checked every eligible roster member/ }).check();
  await page.getByRole("button", { name: "Publish attendance" }).click();
  const published = page.getByRole("region", { name: "Published attendance" });
  await expect(published).toBeVisible();

  await page.getByRole("button", { name: "Correct attendance for Domingo, Eli" }).click();
  const correction = page.getByRole("dialog", { name: "Correct attendance" });
  await correction.getByRole("radio", { name: "Present" }).click();
  await correction.getByLabel("Reason").fill("Seen arriving on time.");
  await correction.getByRole("checkbox", { name: "I reviewed this published correction." }).check();
  await correction.getByRole("button", { name: "Save correction" }).click();
  await expect(correction).toBeHidden();
  await expect(page.getByRole("region", { name: "Correction history" })).toContainText("Seen arriving on time.");

  await published.getByRole("button", { name: "Mark excused" }).first().click();
  await page.getByRole("button", { name: "Save excused" }).click();
  await expect(published.getByText("Excused").first()).toBeVisible();

  await page.getByRole("button", { name: "Create report" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const confirm = page.getByRole("button", { name: "Confirm and download PDF" });
  if (await confirm.isVisible()) await confirm.click();
  const download = await downloadPromise;
  const pdf = await readFile((await download.path())!, "latin1");
  expect(pdf).toContain("Demo \\267 synthetic records \\267 Revision");
  // Draft PPLPAPP, Gio marked Absent, Eli corrected Absent to Present.
  expect(pdf).toContain("Totals: P 5   A 1   L 1");

  // Refresh restores the seed: the meeting is a draft again after re-entry.
  await page.reload();
  await enterDemo(page);
  await expect(page.getByRole("button", { name: "Review publication" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Attendance for Fernandez, Gio" }).getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "false");

  await demoAction(page, "Exit demo");
  await expect(page).toHaveURL(/127\.0\.0\.1:4173\/$/);
  await expect(page.getByRole("link", { name: "Try the demo" })).toBeVisible();
});

test("two visitors start identically and keep independent edits", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  for (const page of [a, b]) {
    await page.goto("/demo/classes/demo-cls-automata/meetings/demo-ses-a4");
    await enterDemo(page);
  }
  const gio = (page: Page) =>
    page.getByRole("group", { name: "Attendance for Fernandez, Gio" }).getByRole("button", { name: "Absent" });
  await gio(a).click();
  await expect(gio(a)).toHaveAttribute("aria-pressed", "true");
  await expect(gio(b)).toHaveAttribute("aria-pressed", "false");
  await a.context().close();
  await b.context().close();
});

test("student view shows only the visitor's own published attendance", async ({ page }) => {
  await page.goto("/demo/classes/demo-cls-softeng?view=my-attendance");
  await enterDemo(page);
  await expect(page.getByText("Excused").first()).toBeVisible();
  for (const classmate of ["Garcia, Hana", "Ilagan, Ivo", "Javier, Jo"]) {
    await expect(page.getByText(classmate)).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Review publication" })).toHaveCount(0);
});

test("landing offers the demo first with an honest metrics state", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Try the demo" })).toHaveAttribute("href", "/demo");
  await expect(page.getByRole("link", { name: "Try the demo" })).toHaveAccessibleDescription("No sign-in needed");
  await expect(page.getByRole("region", { name: "Feedback announcement" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Demo feedback" })).toBeVisible();
  await expect(page.getByText("Demo response count unavailable.")).toBeVisible();
  await page.getByRole("link", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole("progressbar", { name: "Tour progress" })).toBeVisible();
});

test("an existing saved session is neither read nor changed by the demo", async ({ page }) => {
  const sentinel = JSON.stringify({ synthetic: "saved-session-sentinel" });
  await page.goto("/");
  await page.evaluate((value) => localStorage.setItem("beadle.auth", value), sentinel);
  await page.goto("/demo/classes");
  await enterDemo(page);
  await expect(page.getByText("CSMC 313").first()).toBeVisible();
  await demoAction(page, "Exit demo");
  await expect(page).toHaveURL(/127\.0\.0\.1:4173\/$/);
  expect(await page.evaluate(() => localStorage.getItem("beadle.auth"))).toBe(sentinel);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k !== "beadle.auth"))).toEqual([]);
});
