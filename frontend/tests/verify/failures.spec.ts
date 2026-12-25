import type { Page } from "@playwright/test";
import { expect, test } from "../support/verify";

async function publishDraft(page: Page, role: string) {
  await page.goto(`/classes/cls-automata/meetings/ses-draft-1?preview=${role}`);
  await page.getByRole("button", { name: "Review publication" }).click();
  await page.getByRole("checkbox", { name: /I checked every eligible roster member/ }).check();
  await page.getByRole("button", { name: "Publish attendance" }).click();
}

const published = (page: Page) =>
  page.getByRole("region", { name: "Published attendance", includeHidden: true });

test("an offline publish stays unconfirmed and offers the same retry", async ({ page, capture }) => {
  await publishDraft(page, "failure-offline");
  const review = page.getByRole("dialog", { name: "Review before publishing" });
  await expect(review.getByRole("alert")).toContainText("this action is unconfirmed");
  await expect(review.getByRole("button", { name: "Retry connection / same operation" })).toBeEnabled();
  await expect(published(page)).toHaveCount(0);
  await capture("failure-offline");
});

test("an unavailable service sends the beadle to the fallback sheet", async ({ page, capture }) => {
  await publishDraft(page, "failure-unavailable");
  const review = page.getByRole("dialog", { name: "Review before publishing" });
  await expect(review.getByRole("alert")).toContainText("use the approved fallback attendance sheet");
  await expect(review.getByRole("button", { name: "Publish attendance" })).toBeDisabled();
  await expect(review.getByRole("button", { name: "Try publishing again" })).toBeEnabled();
  await expect(published(page)).toHaveCount(0);
  await capture("failure-unavailable");
});

test("a rejected autosave keeps the marks and offers another save", async ({ page, capture }) => {
  await page.goto("/classes/cls-automata/meetings/ses-draft-1?preview=failure-unavailable");
  const late = page
    .getByRole("group", { name: "Attendance for Cruz, Amihan" })
    .getByRole("button", { name: "Late" });
  await late.click();
  const saveAgain = page.getByRole("button", { name: "Save draft again" });
  await expect(saveAgain).toBeEnabled();
  await expect(late).toHaveAttribute("aria-pressed", "true");
  await saveAgain.scrollIntoViewIfNeeded();
  await capture("failure-autosave-rejected");
});

test("an uncertain publish is resolved by retrying the same operation", async ({ page, capture }) => {
  await publishDraft(page, "failure-uncertain-publish");
  const review = page.getByRole("dialog", { name: "Review before publishing" });
  await expect(review.getByRole("alert")).toContainText("possibly lost response");
  await expect(published(page)).toHaveCount(0);
  await capture("failure-uncertain-1-unconfirmed");
  await review.getByRole("button", { name: "Retry connection / same operation" }).click();
  await expect(published(page)).toBeVisible();
  await capture("failure-uncertain-2-resolved");
});
