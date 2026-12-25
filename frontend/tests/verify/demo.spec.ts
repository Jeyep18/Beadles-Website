import { enterDemo } from "../support/demo";
import { evidencePath, expect, test } from "../support/verify";

test("a visitor goes from the landing page through the tour to the demo classes", async ({ page, capture }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Try the demo" })).toBeVisible();
  await capture("visitor-1-landing");

  await page.getByRole("link", { name: "Try the demo" }).click();
  await expect(page.getByRole("progressbar", { name: "Tour progress" })).toBeVisible();
  await capture("visitor-2-tour");

  await enterDemo(page);
  await expect(page).toHaveURL(/\/demo\/classes$/);
  await expect(page.getByText("CSMC 313").first()).toBeVisible();
  await capture("visitor-3-classes");
});

test("a beadle marks, publishes, corrects, excuses and reports a meeting", async ({ page, capture }) => {
  await page.goto("/demo/classes/demo-cls-automata/meetings/demo-ses-a4");
  await enterDemo(page);

  const absent = page
    .getByRole("group", { name: "Attendance for Fernandez, Gio" })
    .getByRole("button", { name: "Absent" });
  await absent.click();
  await expect(absent).toHaveAttribute("aria-pressed", "true");
  await capture("beadle-1-draft");

  await page.getByRole("button", { name: "Review publication" }).click();
  await page.getByRole("checkbox", { name: /I checked every eligible roster member/ }).check();
  await capture("beadle-2-review");
  await page.getByRole("button", { name: "Publish attendance" }).click();
  const published = page.getByRole("region", { name: "Published attendance" });
  await expect(published).toBeVisible();
  await capture("beadle-3-published");

  await page.getByRole("button", { name: "Correct attendance for Domingo, Eli" }).click();
  const correction = page.getByRole("dialog", { name: "Correct attendance" });
  await correction.getByRole("radio", { name: "Present" }).click();
  await correction.getByLabel("Reason").fill("Seen arriving on time.");
  await correction.getByRole("checkbox", { name: "I reviewed this published correction." }).check();
  await correction.getByRole("button", { name: "Save correction" }).click();
  await expect(correction).toBeHidden();
  const history = page.getByRole("region", { name: "Correction history" });
  await expect(history).toContainText("Seen arriving on time.");
  await expect(published.getByRole("listitem").filter({ hasText: "Domingo, Eli" })).toContainText("Present");
  await history.scrollIntoViewIfNeeded();
  await capture("beadle-4-corrected");

  await published.getByRole("button", { name: "Mark excused" }).first().click();
  await page.getByRole("button", { name: "Save excused" }).click();
  const excused = published.getByText("Excused", { exact: true });
  await expect(excused).toBeVisible();
  await excused.scrollIntoViewIfNeeded();
  await capture("beadle-5-excused");

  await page.getByRole("button", { name: "Create report" }).click();
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
  await expect(page.getByText("P 5 · A 1 · L 1")).toBeVisible();
  await capture("beadle-6-report");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  await page.getByRole("button", { name: "Confirm and download PDF" }).click();
  await (await downloading).saveAs(evidencePath("beadle-7-report.pdf"));
});

test("a student sees only their own attendance", async ({ page, capture }) => {
  await page.goto("/demo/classes/demo-cls-softeng?view=my-attendance");
  await enterDemo(page);
  const summary = page.getByLabel("Your attendance summary");
  for (const total of [/Meetings held\s*4/, /Absences\s*1/, /Lates\s*1/]) {
    await expect(summary).toContainText(total);
  }
  for (const classmate of ["Garcia, Hana", "Ilagan, Ivo", "Javier, Jo"]) {
    await expect(page.getByText(classmate)).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Review publication" })).toHaveCount(0);
  await capture("student-1-own-attendance");
});
