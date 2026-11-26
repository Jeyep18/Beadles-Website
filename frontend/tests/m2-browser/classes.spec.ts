// Network-mocked synthetic UI tests. Database permission evidence is a separate suite.
import { test, expect, type Page } from "@playwright/test";
import type { ClassRecord, Enrollment, JoinRequest } from "../../src/features/classes/gateway";
const userId = "00000000-0000-4000-8000-000000000001";
const classId = "10000000-0000-4000-8000-000000000001";
async function setup(page: Page, manager: boolean, hasClass = false, pendingOtherClass = false) {
  const user = {
    id: userId,
    email: "synthetic@adnu.edu.ph",
    app_metadata: { provider: "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00Z",
  };
  await page.addInitScript(
    ({ user }) => {
      const encode = (value: unknown) =>
        btoa(JSON.stringify(value))
          .replaceAll("=", "")
          .replaceAll("+", "-")
          .replaceAll("/", "_");
      const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, exp: 4102444800 })}.SYNTHETIC_SIGNATURE`;
      localStorage.setItem(
        "beadle.auth",
        JSON.stringify({
          access_token,
          refresh_token: "SYNTHETIC_REFRESH",
          expires_at: 4102444800,
          expires_in: 3600,
          token_type: "bearer",
          user,
        }),
      );
    },
    { user },
  );
  let classes: ClassRecord[] = hasClass
    ? [
        {
          id: classId,
          main_beadle_id: manager ? userId : "other-manager",
          title: "Synthetic class",
          code: "SYN101",
          section: "A",
          term: "Synthetic term",
          timezone: "Asia/Manila",
              revision: 1, roster_revision: 1, archived_at: null,
        },
      ]
    : [];
  const enrollments: Enrollment[] = [];
  const otherClassId = "10000000-0000-4000-8000-000000000002";
  const requests: JoinRequest[] = pendingOtherClass ? [{
    id: "synthetic-join-request", class_id: otherClassId, user_id: userId,
    roster_name: "Synthetic Beadle", state: "pending", revision: 1, enrollment_id: null,
  }] : [];
  const commands: { action: string; input: Record<string, unknown> }[] = [];
  await page.route(
    "https://synthetic-project.supabase.co/**",
    async (route) => {
      const url = new URL(route.request().url());
      let body: unknown = [];
      if (url.pathname === "/auth/v1/user") body = user;
      else if (url.pathname.endsWith("/rpc/current_user_is_eligible"))
        body = true;
      else if (url.pathname.endsWith("/profiles")) body = [{ id: userId }];
      else if (url.pathname.endsWith("/pilot_beadles"))
        body = manager ? [{ user_id: userId, enabled: true }] : [];
      else if (url.pathname.endsWith("/classes")) body = classes;
      else if (url.pathname.endsWith("/enrollments")) body = enrollments;
      else if (url.pathname.endsWith("/join_requests")) body = requests;
      else if (url.pathname.endsWith("/rpc/m3_workspace"))
        body = {
          serverTime: "2026-11-22T04:00:00Z", sessions: [], drafts: [], records: [], snapshots: [],
          corrections: [], enrollments: [], contact: null, rosterRevision: 1,
        };
      else if (url.pathname.endsWith("/rpc/m2_command")) {
        const { p_action: action, p_input: input } = route
          .request()
          .postDataJSON() as {
          p_action: string;
          p_input: Record<string, unknown>;
        };
        commands.push({ action, input });
        if (action === "create_class") {
          classes = [
            {
              id: classId,
              main_beadle_id: userId,
              title: input.title as string,
              code: input.code as string,
              section: input.section as string,
              term: input.term as string,
              timezone: "Asia/Manila",
              revision: 1, roster_revision: 1, archived_at: null,
            },
          ];
          body = { id: classId };
        } else if (action === "add_roster") {
          for (const [i, name] of (input.names as string[]).entries())
            enrollments.push({
              id: `synthetic-enrollment-${i}`,
              class_id: classId,
              roster_name: name,
              linked_user_id: null,
              eligible_from: "-infinity", eligible_until: null,
            });
          classes[0]!.roster_revision += 1;
          body = { ids: enrollments.map((r) => r.id) };
        } else if (action === "edit_class") {
          classes[0] = { ...classes[0]!, title: String(input.title), revision: 2 };
          body = { id: classId, revision: 2 };
        } else if (action === "rename_enrollment" || action === "end_enrollment") {
          const row = enrollments.find(entry => entry.id === input.enrollment_id)!;
          if (action === "rename_enrollment") row.roster_name = String(input.roster_name);
          else row.eligible_until = String(input.eligible_until);
          classes[0]!.roster_revision += 1;
          body = { id: row.id, revision: classes[0]!.roster_revision };
        } else if (action === "archive_class") {
          classes[0] = { ...classes[0]!, archived_at: "2026-11-22T04:00:00Z", revision: 3 };
          body = { id: classId, revision: 3 };
        } else if (action === "request_join") {
          requests.push({
            id: "synthetic-request",
            class_id: classId,
            user_id: userId,
            roster_name: input.roster_name as string,
            state: "pending",
            revision: 1,
            enrollment_id: null,
          });
          body = { id: "synthetic-request", state: "pending", revision: 1 };
        } else body = { id: "synthetic-result" };
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    },
  );
  return {
    commands,
    approveOtherClass() {
      requests[0] = { ...requests[0]!, state: "approved", revision: 2 };
    },
    exposeOtherClass() {
      classes = [...classes, {
        id: otherClassId, main_beadle_id: "other-manager", title: "Second synthetic class",
        code: "SYN202", section: "B", term: "Synthetic", timezone: "Asia/Manila",
        archived_at: null, revision: 1, roster_revision: 1,
      }];
    },
  };
}
test("permitted main beadle creates class and reviews pasted names", async ({
  page,
}) => {
  const { commands } = await setup(page, true);
  await page.goto("/access/classes");
  await page.getByLabel("Class title", { exact: true }).fill("Synthetic class");
  await page.getByLabel("Subject code", { exact: true }).fill("SYN101");
  await page.getByLabel("Section", { exact: true }).fill("A");
  await page.getByLabel("Term", { exact: true }).fill("Synthetic term");
  await page.getByRole("button", { name: "Create class", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Class management" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Roster", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("Add or paste synthetic roster names")).toBeDisabled();
  await page.getByLabel("I have read and will follow the roster rules.").check();
  await page
    .getByLabel("Add or paste synthetic roster names")
    .fill("Cruz, Amihan\nCruz, Tomas\nPeña, Synthetic");
  expect(commands).toHaveLength(1);
  await page.getByRole("button", { name: "Review names" }).click();
  await expect(
    page.getByRole("heading", { name: "Review 3 new enrollments" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm add enrollments" }).click();
  await expect(
    page.getByLabel("Add or paste synthetic roster names"),
  ).toHaveValue("");
  await page.getByText("Roster (3)", { exact: true }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Peña, Synthetic" }),
  ).toBeVisible();
  expect(commands[1]?.action).toBe("add_roster");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "Read the privacy and data-use notice" }).click();
  await expect(page).toHaveURL(/\/help#privacy$/);
  await expect(page.getByRole("region", { name: "Privacy and data use" })).toBeVisible();
});
test("private fragment is scrubbed and a student submits without roster browsing", async ({
  page,
}) => {
  const { commands } = await setup(page, false);
  const token = "ab".repeat(32);
  await page.goto(`/#join=${token}`);
  await expect(page).toHaveURL("http://127.0.0.1:4174/");
  await expect(page.getByText("Suggested · Invite ready")).toBeVisible();
  await page.getByRole("button", { name: /Student/ }).click();
  await page.getByRole("link", { name: "Continue to classes" }).click();
  await expect(page.getByLabel("Private invitation token")).toHaveValue(token);
  await expect(page.getByText("Roster names", { exact: true })).toHaveCount(0);
  await page
    .getByLabel("Your roster name", { exact: true })
    .fill("Cruz, Synthetic");
  await page.getByRole("button", { name: "Submit access request" }).click();
  await expect(
    page.getByText("Pending main-beadle review", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Private invitation token")).toHaveValue("");
  expect(commands[0]?.action).toBe("request_join");
  expect(
    await page.evaluate(() => sessionStorage.getItem("beadle.join-intent")),
  ).toBeNull();
});
test("approved student sees no manager controls, and logout removes private view", async ({
  page,
}) => {
  await setup(page, false, true);
  await page.goto("/access/classes");
  await expect(
    page.getByText("Student", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create private invitation" }),
  ).toHaveCount(0);
  await expect(page.getByText("Roster names", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await expect(page.getByText("synthetic@adnu.edu.ph", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Account reference")).toHaveValue(userId);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sign in with Google", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Synthetic class", exact: true }),
  ).toHaveCount(0);
});

test("approved second class appears for a signed-in beadle and uses student attendance", async ({ page }) => {
  const { approveOtherClass, exposeOtherClass } = await setup(page, true, true, true);
  await page.goto("/access");
  await expect(page.getByRole("heading", { name: "Attendance", exact: true })).toBeVisible();
  await expect(page.getByText("Roster names", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Classes", exact: true }).click();
  await expect(page.getByText("Pending main-beadle review")).toBeVisible();
  // The requests and classes reads can return different snapshots during an approval.
  approveOtherClass();
  await page.getByRole("button", { name: "Refresh classes" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  const other = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Second synthetic class" }) });
  await expect(other).toHaveCount(0);
  exposeOtherClass();
  await expect(other.getByText("Student", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(other.getByRole("button", { name: "Manage class" })).toHaveCount(0);
  await other.getByRole("button", { name: "Open attendance" }).click();
  await expect(page.getByRole("heading", { name: "My attendance" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create meeting" })).toHaveCount(0);
  await page.getByLabel("Switch class").selectOption(classId);
  await expect(page.getByRole("heading", { name: "Attendance", exact: true })).toBeVisible();
});

test("manager edits class and roster details, ends enrollment, and opens archived history", async ({ page }) => {
  const { commands } = await setup(page, true, true);
  await page.goto("/access/classes");
  await page.getByRole("button", { name: "Manage class" }).click();
  await page.getByLabel("Class title", { exact: true }).fill("Updated practice class");
  await page.getByRole("button", { name: "Save class details" }).click();
  await expect(page.getByRole("heading", { name: "Updated practice class" })).toBeVisible();
  await page.getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByLabel("I have read and will follow the roster rules.").check();
  await page.getByLabel("Add or paste synthetic roster names").fill("Ñolasco, Synthetic");
  await page.getByRole("button", { name: "Review names" }).click();
  await page.getByRole("button", { name: "Confirm add enrollments" }).click();
  await page.getByLabel("Edit roster entry").selectOption("synthetic-enrollment-0");
  await page.getByLabel("Roster name", { exact: true }).fill("Ñolasco, Renamed");
  await page.getByRole("button", { name: "Save roster name" }).click();
  await expect(page.getByLabel("Edit roster entry").locator("option:checked")).toHaveText(/Renamed/);
  await page.getByText("Remove from future attendance", { exact: true }).click();
  await page.getByLabel("Last eligible date (Asia/Manila)").fill("2000-01-01");
  await page.getByLabel("Reason", { exact: true }).first().fill("Synthetic exit");
  await page.getByRole("button", { name: "End enrollment" }).click();
  await expect(page.getByText("Past enrollments (1)", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Details", exact: true }).click();
  await page.getByText("Archive this class", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Archive Updated practice class" }).check();
  await page.getByRole("button", { name: "Confirm archive" }).click();
  await expect(page.getByText("No active classes yet.")).toBeVisible();
  await page.getByText("Archived classes", { exact: true }).click();
  await page.getByRole("button", { name: "View history" }).click();
  await expect(page.getByText("No attendance was published for this class.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create meeting" })).toHaveCount(0);
  expect(commands.map(call => call.action)).toEqual([
    "edit_class", "add_roster", "rename_enrollment", "end_enrollment", "archive_class",
  ]);
});

test("post-sign-in role chooser verifies beadle access and shows developer contact on denial", async ({ page }) => {
  await setup(page, false);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "How will you use Beadle?" })).toBeVisible();
  await page.getByRole("button", { name: /Beadle/ }).click();
  await expect(page.getByRole("heading", { name: "Beadle access required" })).toBeVisible();
  await expect(page.getByText(/John Francis Espiritu/)).toBeVisible();
  await expect(page.getByText(/Facebook/)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("post-sign-in role chooser introduces features for approved beadles", async ({ page }) => {
  await setup(page, true);
  await page.goto("/");
  await page.getByRole("button", { name: /Beadle/ }).click();
  await expect(page.getByRole("heading", { name: "Beadle workspace" })).toBeVisible();
  await page.getByRole("link", { name: "Continue to workspace" }).click();
  await expect(page).toHaveURL(/\/access\/classes$/);
});
