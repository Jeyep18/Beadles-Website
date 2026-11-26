// Synthetic network fixtures exercise UI, never database permissions or real phones.
import { test, expect, type Page } from "@playwright/test";
import type { Draft, Meeting } from "../../src/features/attendance/model";
async function setup(
  page: Page,
  manager = true,
  losePublish = false,
  state: { failClasses: boolean; failAuth?: boolean; authStatus?: number } = {
    failClasses: false,
  },
) {
  const userId = "33000000-0000-4000-8000-000000000001",
    cid = "33000000-0000-4000-8000-000000000010";
  const user = {
    id: userId,
    email: "synthetic-m3@adnu.edu.ph",
    app_metadata: { provider: "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00Z",
  };
  await page.addInitScript(
    ({ user }) => {
      const enc = (value: unknown) =>
        btoa(JSON.stringify(value))
          .replaceAll("=", "")
          .replaceAll("+", "-")
          .replaceAll("/", "_");
      localStorage.setItem(
        "beadle.auth",
        JSON.stringify({
          access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: user.id, exp: 4102444800 })}.SYNTHETIC_SIGNATURE`,
          refresh_token: "SYNTHETIC",
          expires_at: 4102444800,
          expires_in: 3600,
          token_type: "bearer",
          user,
        }),
      );
    },
    { user },
  );
  const klass = {
    id: cid,
    main_beadle_id: manager ? userId : "other",
    title: "Synthetic attendance class",
    code: "SYN303",
    section: "A",
    term: "Synthetic",
    timezone: "Asia/Manila",
    roster_revision: 1,
  };
  const roster = Array.from({ length: 24 }, (_, i) => ({
    id: `enrollment-${i}`,
    name:
      i === 0
        ? "Cruz, Amihan"
        : i === 1
          ? "Cruz, Tomas"
          : `Synthetic, Member ${String(i).padStart(2, "0")}`,
  }));
  let sessions: Meeting[] = manager
    ? []
    : [
        {
          id: "meeting-s",
          class_id: cid,
          local_date: "2026-11-05",
          scheduled_time: "09:00:00",
          scheduled_start: "2026-11-05T01:00:00Z",
          duration_minutes: 90,
          state: "published",
          revision: 3,
          cancellation_reason: null,
        },
      ];
  let draft: Draft | null = null;
  let records = manager
    ? []
    : [{ session_id: "meeting-s", enrollment_id: roster[0]!.id, mark: "L" }];
  let snapshots = manager
    ? []
    : [
        {
          session_id: "meeting-s",
          enrollment_id: roster[0]!.id,
          roster_name: roster[0]!.name,
        },
      ];
  const calls: { action: string; input: Record<string, unknown> }[] = [];
  const receipts = new Map<string, unknown>();
  let lost = false;
  await page.route(
    "https://synthetic-project.supabase.co/**",
    async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/auth/v1/user" && state.failAuth) {
        await route.fulfill({
          status: state.authStatus ?? 503,
          contentType: "application/json",
          body: JSON.stringify({
            message: "Synthetic auth verification failure",
            code: "bad_jwt",
          }),
        });
        return;
      }
      if (url.pathname.endsWith("/classes") && state.failClasses) {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: "Synthetic connection failure" }),
        });
        return;
      }
      let body: unknown = [];
      if (url.pathname === "/auth/v1/user") body = user;
      else if (url.pathname.endsWith("/rpc/current_user_is_eligible"))
        body = true;
      else if (url.pathname.endsWith("/rpc/activate_pilot_permission"))
        body = null;
      else if (url.pathname.endsWith("/profiles")) body = [{ id: userId }];
      else if (url.pathname.endsWith("/pilot_beadles"))
        body = manager ? [{ user_id: userId, enabled: true }] : [];
      else if (url.pathname.endsWith("/classes")) body = [klass];
      else if (url.pathname.endsWith("/enrollments"))
        body = (manager ? roster : roster.slice(0, 1)).map((r) => ({
          id: r.id,
          class_id: cid,
          roster_name: r.name,
          linked_user_id: manager ? null : userId,
          eligible_from: "-infinity",
          eligible_until: null,
        }));
      else if (url.pathname.endsWith("/class_sessions")) body = sessions;
      else if (url.pathname.endsWith("/attendance_drafts"))
        body = manager && draft ? [draft] : [];
      else if (url.pathname.endsWith("/attendance_records")) body = records;
      else if (url.pathname.endsWith("/session_roster")) body = snapshots;
      else if (url.pathname.endsWith("/class_attendance_contacts"))
        body = [
          {
            contact: "Synthetic existing class channel",
            revision: 1,
            approved_at: "2026-11-05T02:00:00Z",
          },
        ];
      else if (url.pathname.endsWith("/rpc/m3_workspace"))
        body = {
          serverTime: "2026-11-06T01:00:00Z",
          sessions,
          drafts: manager && draft ? [draft] : [],
          records,
          snapshots,
          corrections: [],
          contact: {
            contact: "Synthetic existing class channel",
            revision: 1,
            approved_at: "2026-11-05T02:00:00Z",
          },
          rosterRevision: 1,
          enrollments: (manager ? roster : roster.slice(0, 1)).map((r) => ({
            id: r.id,
            roster_name: r.name,
            eligible_from: "-infinity",
            eligible_until: null,
          })),
        };
      else if (url.pathname.endsWith("/rpc/m3_command")) {
        const { p_action: action, p_input: input } = route
          .request()
          .postDataJSON();
        calls.push({ action, input });
        if (receipts.has(input.operation_id))
          body = receipts.get(input.operation_id);
        else {
          if (action === "create_session") {
            sessions = [
              {
                id: "meeting-s",
                class_id: cid,
                local_date: input.local_date,
                scheduled_time: input.scheduled_time,
                scheduled_start: `${input.local_date}T${input.scheduled_time}:00+08:00`,
                duration_minutes: input.duration_minutes,
                state: "draft",
                revision: 1,
                cancellation_reason: null,
              },
            ];
            draft = {
              session_id: "meeting-s",
              revision: 1,
              base_revision: 1,
              roster_revision: 1,
              roster,
              marks: Object.fromEntries(roster.map((r) => [r.id, "P"])),
              saved_at: "2026-11-05T01:20:00Z",
              retired_at: null,
            };
          } else if (action === "save_draft" && draft)
            draft = {
              ...draft,
              marks: input.marks,
              revision: draft.revision + 1,
            };
          else if (action === "publish" && draft) {
            sessions = [{ ...sessions[0]!, state: "published", revision: 2 }];
            draft = { ...draft, retired_at: "2026-11-05T01:30:00Z" };
            snapshots = roster.map((r) => ({
              session_id: "meeting-s",
              enrollment_id: r.id,
              roster_name: r.name,
            }));
            records = roster.map((r) => ({
              session_id: "meeting-s",
              enrollment_id: r.id,
              mark: input.marks[r.id],
            }));
          }
          body = { id: "meeting-s", session: sessions[0], draft };
          receipts.set(input.operation_id, body);
          if (action === "publish" && losePublish && !lost) {
            lost = true;
            await route.abort("failed");
            return;
          }
        }
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    },
  );
  await page.goto("/access");
  await expect(
    page.getByRole("heading", { name: manager ? "Attendance" : "My attendance", exact: true }),
  ).toBeVisible();
  return { calls };
}
function attendanceGroup(page: Page, name: string) {
  return page.getByRole("group", { name: `Attendance for ${name}` });
}

async function create(page: Page) {
  await page.getByLabel("Class-local date, Asia/Manila").fill("2026-11-05");
  await page.getByLabel("Scheduled start time", { exact: true }).fill("09:00");
  await page
    .getByRole("button", { name: "Create meeting", exact: true })
    .click();
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
}
test("dirty drafts survive same-user auth refresh; SPA links and Back warn", async ({
  page,
}) => {
  const state = { failClasses: false, pendingAuth: false };
  await setup(page, true, false, state);
  await create(page);
  await attendanceGroup(page, "Cruz, Tomas").getByText("Absent", { exact: true }).click();
  // Keep edits in the open page without allowing the debounce to save them.
  await page.context().setOffline(true);
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  // The SDK receives the real same-user TOKEN_REFRESHED broadcast protocol.
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem("beadle.auth")!);
    const channel = new BroadcastChannel("beadle.auth");
    channel.postMessage({ event: "TOKEN_REFRESHED", session });
    channel.close();
  });
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("link", { name: "Pilot information", exact: true })
    .click();
  await expect(page).toHaveURL(/\/access$/);
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Classes", exact: true }).click();
  await expect(page).toHaveURL(/\/access$/);
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("link", { name: "Pilot information", exact: true })
    .click();
  await expect(page).toHaveURL(/\/help$/);
  await page.context().setOffline(false);
  await page.goBack();
  await expect(page).toHaveURL(/\/access$/);
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  // Disconnected edits are intentionally not persisted across leaving the page.
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Present" })).toBeChecked();
  await page.context().setOffline(true);
  await attendanceGroup(page, "Cruz, Tomas").getByText("Late", { exact: true }).click();
  const blocked = page.waitForEvent("dialog");
  await page.evaluate(() => history.back());
  await (await blocked).dismiss();
  await expect(page).toHaveURL(/\/access$/);
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Late" })).toBeChecked();
});
test("mobile batch, undo, debounced save and intentional publication safely retry a lost response", async ({
  page,
}) => {
  const { calls } = await setup(page, true, true);
  await create(page);
  await page.getByLabel("Cruz, Tomas", { exact: true }).check();
  await page
    .getByRole("button", { name: "Set selected Absent", exact: true })
    .click();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Present" })).toBeChecked();
  await page
    .getByRole("button", { name: "Set selected Absent", exact: true })
    .click();
  await expect
    .poll(() => calls.filter((c) => c.action === "save_draft").length)
    .toBe(1);
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  await page
    .getByRole("button", { name: "Review publication", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Review publication", exact: true }),
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Publish attendance", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel(
      "I checked every eligible roster member against observed attendance.",
    )
    .check();
  await page
    .getByRole("button", { name: "Publish attendance", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry connection / same operation" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Retry connection / same operation" })
    .click();
  await expect(
    page.getByText("Published · revision 2", { exact: true }),
  ).toBeVisible();
  const retries = calls.filter((c) => c.action === "publish");
  expect(retries).toHaveLength(2);
  expect(retries[0]).toEqual(retries[1]);
  const publishedTotals = page.getByRole("region", { name: "Published attendance" }).getByRole("definition");
  await expect(publishedTotals).toHaveText(["23", "1", "0"]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("reload recovers confirmed server draft and disconnected changes warn and cannot publish", async ({
  page,
  context,
}) => {
  const { calls } = await setup(page);
  await create(page);
  await attendanceGroup(page, "Cruz, Tomas").getByText("Absent", { exact: true }).click();
  await expect
    .poll(() => calls.filter((c) => c.action === "save_draft").length)
    .toBe(1);
  await page.reload();
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  await context.setOffline(true);
  await expect(
    page.getByText("Connection error. Changes are not confirmed."),
  ).toBeVisible();
  await attendanceGroup(page, "Cruz, Tomas").getByText("Late", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Review publication", exact: true }),
  ).toBeDisabled();
  await expect(page.getByText(/may disappear on closure/)).toBeVisible();
  await context.setOffline(false);
  // Close without waiting for debounce; no offline queue exists.
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
});
test("student history exposes own published mark and a selectable manual-copy fallback", async ({
  page,
}) => {
  await setup(page, false);
  await expect(
    page.getByRole("region", { name: "Your published attendance history" }),
  ).toBeVisible();
  const record = page.getByRole("article").filter({ hasText: "2026-11-05" });
  await expect(record.getByText("Late", { exact: true })).toBeVisible();
  await expect(record.getByText(/Asia\/Manila · Revision 3/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Attendance editor" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Report an attendance issue" })
    .click();
  await expect(
    page.getByText("Approved contact: Synthetic existing class channel"),
  ).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("synthetic denial")) },
      configurable: true,
    }),
  );
  await page.getByRole("button", { name: "Copy meeting details" }).click();
  await expect(page.getByText(/Automatic copy unavailable/)).toBeVisible();
  const details = page.getByLabel("Copyable meeting details");
  await details.focus();
  await expect(details).toBeFocused();
  await expect(details).toHaveValue(/Meeting meeting-s/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("mobile control sizing, larger text, keyboard focus and logout cache clearing", async ({
  page,
}) => {
  await setup(page);
  await expect(page.getByRole("button", { name: "Create meeting", exact: true })).toBeInViewport();
  await create(page);
  await page.getByRole("button", { name: "Resume draft" }).click();
  await expect(page.getByRole("heading", { name: "Mark attendance" })).toBeFocused();
  const status = attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Present" });
  const markLabel = attendanceGroup(page, "Cruz, Tomas").getByText("Present", { exact: true });
  expect((await markLabel.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(
    await markLabel.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    ),
  ).toBeGreaterThanOrEqual(16);
  await status.focus();
  await expect(status).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    "BODY",
  );
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  const stored = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
  }));
  expect(stored.local).toEqual(["beadle.auth"]);
  expect(stored.session).not.toContain("attendance");
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Attendance editor" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("beadle.auth")),
  ).toBeNull();
});
test("a failed same-user auth recheck locks writes and retains the open draft until retry", async ({
  page,
}) => {
  const state = { failClasses: false, failAuth: false };
  const { calls } = await setup(page, true, false, state);
  await create(page);
  await attendanceGroup(page, "Cruz, Tomas").getByText("Absent", { exact: true }).click();
  state.failAuth = true;
  await page.evaluate(() => {
    const channel = new BroadcastChannel("beadle.auth");
    channel.postMessage({
      event: "TOKEN_REFRESHED",
      session: JSON.parse(localStorage.getItem("beadle.auth")!),
    });
    channel.close();
  });
  await expect(page.getByText(/Session recheck failed/)).toBeVisible();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Present" })).toBeDisabled();
  await page.waitForTimeout(2100); // Longer than the save debounce: no write while locked.
  expect(calls.filter((call) => call.action === "save_draft")).toHaveLength(0);
  state.failAuth = false;
  await page.getByRole("button", { name: "Recheck session" }).click();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Present" })).toBeEnabled();
  await expect(attendanceGroup(page, "Cruz, Tomas").getByRole("radio", { name: "Absent" })).toBeChecked();
});
test("a definitively rejected same-user session clears private attendance", async ({
  page,
}) => {
  const state = { failClasses: false, failAuth: false, authStatus: 401 };
  await setup(page, true, false, state);
  await create(page);
  await attendanceGroup(page, "Cruz, Tomas").getByText("Absent", { exact: true }).click();
  state.failAuth = true;
  await page.evaluate(() => {
    const channel = new BroadcastChannel("beadle.auth");
    channel.postMessage({
      event: "TOKEN_REFRESHED",
      session: JSON.parse(localStorage.getItem("beadle.auth")!),
    });
    channel.close();
  });
  await expect(
    page.getByRole("region", { name: "Attendance editor" }),
  ).toHaveCount(0);
  await expect(page.getByText("Cruz, Tomas", { exact: true })).toHaveCount(0);
});
