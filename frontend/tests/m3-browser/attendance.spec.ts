// Synthetic network fixtures exercise UI, never database permissions or real phones.
import { test, expect, type Page } from "@playwright/test";
import type {
  AttendanceRecord,
  Correction,
  Draft,
  Meeting,
} from "../../src/features/attendance/model";
import { PRIVACY_NOTICE_VERSION } from "../../src/features/classes/model";

const userId = "33000000-0000-4000-8000-000000000001";
const cid = "33000000-0000-4000-8000-000000000010";
const sessionId = "meeting-s";

async function setup(
  page: Page,
  options: {
    manager?: boolean;
    losePublish?: boolean;
    startWithDraft?: boolean;
    state?: { failClasses?: boolean; failAuth?: boolean; authStatus?: number };
  } = {},
) {
  const {
    manager = true,
    losePublish = false,
    startWithDraft = manager,
    state = {},
  } = options;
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
      localStorage.setItem(`beadle.onboarding-seen:${user.id}`, "1");
    },
    { user },
  );

  const klass = {
    id: cid,
    main_beadle_id: manager ? userId : "other",
    title: "Synthetic attendance class",
    code: "SYN303",
    section: "A",
    term: "First semester 2026–2027",
    semester: "first",
    school_year: "2026-2027",
    units: 3,
    timezone: "Asia/Manila",
    revision: 1,
    roster_revision: 1,
    archived_at: null,
  };
  const patterns = [
    {
      id: "pat-m3-1",
      class_id: cid,
      weekdays: [1, 2, 3, 4, 5],
      start_time: "09:00:00",
      end_time: "10:30:00",
      position: 0,
    },
  ];
  const roster = Array.from({ length: 24 }, (_, i) => ({
    id: `enrollment-${i}`,
    name:
      i === 0
        ? "Cruz, Amihan"
        : i === 1
          ? "Cruz, Tomas"
          : i === 2
            ? "Peña, Laya Maria Victoria"
            : `Synthetic, Member ${String(i).padStart(2, "0")}`,
  }));

  let sessions: Meeting[] = startWithDraft
    ? [
        {
          id: sessionId,
          class_id: cid,
          local_date: "2026-11-05",
          scheduled_time: "09:00:00",
          scheduled_start: "2026-11-05T01:00:00Z",
          duration_minutes: 90,
          state: "draft",
          revision: 1,
          cancellation_reason: null,
          modality: "f2f",
          pattern_id: "pat-m3-1",
        },
      ]
    : [
        {
          id: sessionId,
          class_id: cid,
          local_date: "2026-11-05",
          scheduled_time: "09:00:00",
          scheduled_start: "2026-11-05T01:00:00Z",
          duration_minutes: 90,
          state: "published",
          revision: 3,
          cancellation_reason: null,
          modality: "f2f",
          pattern_id: "pat-m3-1",
        },
      ];

  let draft: Draft | null = startWithDraft
    ? {
        session_id: sessionId,
        revision: 1,
        base_revision: 1,
        roster_revision: 1,
        roster,
        marks: Object.fromEntries(roster.map((r) => [r.id, "P"])),
        saved_at: "2026-11-05T01:20:00Z",
        retired_at: null,
      }
    : null;

  let records: AttendanceRecord[] = startWithDraft
    ? []
    : [{ session_id: sessionId, enrollment_id: roster[0]!.id, mark: "A", excused: true }];

  let snapshots = startWithDraft
    ? []
    : [
        {
          session_id: sessionId,
          enrollment_id: roster[0]!.id,
          roster_name: roster[0]!.name,
        },
      ];

  const corrections: Correction[] = [];
  const calls: { action: string; input: Record<string, unknown> }[] = [];
  const receipts = new Map<string, unknown>();
  let lost = false;

  await page.route("https://synthetic-project.supabase.co/**", async (route) => {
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
    else if (url.pathname.endsWith("/rpc/current_user_is_eligible")) body = true;
    else if (url.pathname.endsWith("/rpc/activate_pilot_permission")) body = manager;
    else if (url.pathname.endsWith("/rpc/manager_access_open")) body = true;
    else if (url.pathname.endsWith("/rpc/launch_status"))
      body = { applications_open: true, app_hold: false };
    else if (url.pathname.endsWith("/profiles")) body = [{ id: userId }];
    else if (url.pathname.endsWith("/pilot_beadles"))
      body = manager ? [{ user_id: userId, enabled: true }] : [];
    else if (url.pathname.endsWith("/beadle_applications")) body = [];
    else if (url.pathname.endsWith("/privacy_consents"))
      body = [{ notice_version: PRIVACY_NOTICE_VERSION, accepted_at: "2026-11-27T00:00:00Z" }];
    else if (url.pathname.endsWith("/class_schedule_patterns")) body = patterns;
    else if (url.pathname.endsWith("/beadle_contacts")) body = [];
    else if (url.pathname.endsWith("/class_invites")) body = [];
    else if (url.pathname.endsWith("/join_requests")) body = [];
    else if (url.pathname.endsWith("/classes")) body = [klass];
    else if (url.pathname.endsWith("/enrollments"))
      body = (manager ? roster : roster.slice(0, 1)).map((r) => ({
        id: r.id,
        class_id: cid,
        roster_name: r.name,
        linked_user_id: manager ? null : userId,
        eligible_from: "-infinity",
        eligible_until: null,
        removed_at: null,
      }));
    else if (url.pathname.endsWith("/rpc/class_summaries"))
      body = [
        manager
          ? {
              class_id: cid,
              role: "manager",
              student_count: roster.length,
              pending_requests: 0,
              present: null,
              absent: null,
              late: null,
            }
          : {
              class_id: cid,
              role: "student",
              student_count: null,
              pending_requests: null,
              present: 0,
              absent: 1,
              late: 0,
            },
      ];
    else if (url.pathname.endsWith("/rpc/m3_workspace"))
      body = {
        serverTime: "2026-11-27T01:00:00Z",
        sessions,
        drafts: manager && draft ? [draft] : [],
        records,
        snapshots,
        corrections,
        contact: {
          contact: "Synthetic existing class channel",
          revision: 1,
          approved_at: "2026-11-05T02:00:00Z",
        },
        contacts: [{ kind: "messenger", value: "https://m.me/synthetic.beadle" }],
        patterns,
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
        .postDataJSON() as { p_action: string; p_input: Record<string, unknown> };
      calls.push({ action, input });
      const opId = String(input.operation_id);
      if (receipts.has(opId)) {
        body = receipts.get(opId);
      } else {
        if (action === "save_draft" && draft) {
          draft = {
            ...draft,
            marks: input.marks as Draft["marks"],
            revision: draft.revision + 1,
            saved_at: "2026-11-05T01:25:00Z",
          };
        } else if (action === "publish" && draft) {
          sessions = [{ ...sessions[0]!, state: "published", revision: 2 }];
          draft = { ...draft, retired_at: "2026-11-05T01:30:00Z" };
          snapshots = roster.map((r) => ({
            session_id: sessionId,
            enrollment_id: r.id,
            roster_name: r.name,
          }));
          const submittedMarks = input.marks as Record<string, "P" | "A" | "L">;
          records = roster.map((r) => ({
            session_id: sessionId,
            enrollment_id: r.id,
            mark: submittedMarks[r.id]!,
            excused: false,
          }));
        } else if (action === "excuse_absence") {
          const eid = String(input.enrollment_id);
          const nextExcused = Boolean(input.excused);
          sessions = [{ ...sessions[0]!, revision: sessions[0]!.revision + 1 }];
          records = records.map((rec) =>
            rec.enrollment_id === eid ? { ...rec, excused: nextExcused } : rec,
          );
        } else if (action === "correct") {
          const eid = String(input.enrollment_id);
          const nextMark = input.mark as "P" | "A" | "L";
          const prior = records.find((rec) => rec.enrollment_id === eid);
          sessions = [{ ...sessions[0]!, revision: sessions[0]!.revision + 1 }];
          records = records.map((rec) =>
            rec.enrollment_id === eid
              ? { ...rec, mark: nextMark, excused: nextMark === "A" ? Boolean(rec.excused) : false }
              : rec,
          );
          if (prior) {
            corrections.push({
              id: `cor-${corrections.length + 1}`,
              session_id: sessionId,
              enrollment_id: eid,
              before_mark: prior.mark,
              after_mark: nextMark,
              actor_id: userId,
              changed_at: "2026-11-05T02:00:00Z",
              reason: String(input.reason),
              revision: sessions[0]!.revision,
            });
          }
        }
        body = { id: sessionId, session: sessions[0], draft };
        receipts.set(opId, body);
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
  });

  if (manager) {
    await page.goto(`/classes/${cid}/meetings/${sessionId}`);
    await expect(page.getByText(/Draft saved at/)).toBeVisible();
  } else {
    await page.goto(`/classes/${cid}`);
    await expect(page.getByLabel("Your attendance summary")).toBeVisible();
  }
  return { calls };
}

function attendanceGroup(page: Page, name: string) {
  return page.getByRole("group", { name: `Attendance for ${name}` });
}

test("dirty drafts survive same-user auth refresh; SPA links and Back warn", async ({
  page,
}) => {
  await setup(page, { manager: true });
  await attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }).click();
  await page.context().setOffline(true);
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem("beadle.auth")!);
    const channel = new BroadcastChannel("beadle.auth");
    channel.postMessage({ event: "TOKEN_REFRESHED", session });
    channel.close();
  });
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Back to meetings" }).click();
  await expect(page).toHaveURL(new RegExp(`/classes/${cid}/meetings/${sessionId}$`));
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("link", { name: "Back to meetings" }).click();
  await expect(page).toHaveURL(new RegExp(`/classes/${cid}`));

  await page.context().setOffline(false);
  await page.goBack();
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Late" }),
  ).toHaveAttribute("aria-pressed", "false");

  await page.context().setOffline(true);
  await attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Late" }).click();
  const blocked = page.waitForEvent("dialog");
  await page.evaluate(() => history.back());
  await (await blocked).dismiss();
  await expect(page).toHaveURL(new RegExp(`/classes/${cid}/meetings/${sessionId}$`));
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Late" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("direct mark, undo, debounced save, exact publish retry, reasonless excuse, and PDF export", async ({
  page,
}) => {
  const { calls } = await setup(page, { manager: true, losePublish: true });
  await attendanceGroup(page, "Cruz, Tomas")
    .getByRole("button", { name: "Absent" })
    .click();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "false");

  await attendanceGroup(page, "Cruz, Tomas")
    .getByRole("button", { name: "Absent" })
    .click();
  await expect
    .poll(() => calls.filter((c) => c.action === "save_draft").length)
    .toBe(1);
  await expect(page.getByText(/Draft saved at/)).toBeVisible();

  await page
    .getByRole("button", { name: "Review publication", exact: true })
    .click();
  const reviewSheet = page.getByRole("dialog", {
    name: "Review before publishing",
    exact: true,
  });
  await expect(reviewSheet).toBeVisible();
  await expect(
    reviewSheet.getByRole("button", { name: "Publish attendance", exact: true }),
  ).toBeDisabled();
  await reviewSheet
    .getByLabel(
      "I checked every eligible roster member against observed attendance.",
    )
    .check();
  await reviewSheet
    .getByRole("button", { name: "Publish attendance", exact: true })
    .click();

  await expect(
    reviewSheet.getByRole("button", {
      name: "Retry connection / same operation",
    }),
  ).toBeVisible();
  await reviewSheet
    .getByRole("button", { name: "Retry connection / same operation" })
    .click();

  const published = page.getByRole("region", { name: "Published attendance" });
  await expect(published).toBeVisible();
  const retries = calls.filter((c) => c.action === "publish");
  expect(retries).toHaveLength(2);
  expect(retries[0]).toEqual(retries[1]);
  await expect(published.getByRole("definition")).toHaveText(["23", "1", "0"]);

  // Reasonless excuse: no reason textbox, Absent count stays 1, Excused tag appears.
  await published.getByRole("button", { name: "Mark excused" }).click();
  const excuseDialog = page.getByRole("dialog");
  await expect(excuseDialog.getByRole("textbox")).toHaveCount(0);
  await excuseDialog.getByRole("button", { name: "Save excused" }).click();
  await expect(published.getByText("Excused", { exact: true })).toBeVisible();
  const excuseCall = calls.find((c) => c.action === "excuse_absence");
  expect(excuseCall?.input).not.toHaveProperty("reason");
  expect(excuseCall?.input.excused).toBe(true);

  // PDF export dialog shows Beadles++ branding & sharing rule, zero overflow.
  await published.getByRole("button", { name: "Create report" }).click();
  const reportDialog = page.getByRole("dialog");
  await expect(reportDialog.getByText(/Beadles\+\+/)).toBeVisible();
  await expect(
    reportDialog.getByText(/agreed private channel/i),
  ).toBeVisible();
  await reportDialog.getByRole("button", { name: "Close" }).first().click();

  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
});

test("reload recovers confirmed server draft and offline edits warn and block publish", async ({
  page,
  context,
}) => {
  const { calls } = await setup(page, { manager: true });
  await attendanceGroup(page, "Cruz, Tomas").getByText("Absent", { exact: true }).click();
  await expect
    .poll(() => calls.filter((c) => c.action === "save_draft").length)
    .toBe(1);

  await page.reload();
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");

  await context.setOffline(true);
  await expect(
    page.getByText("Connection error. Changes are not confirmed."),
  ).toBeVisible();
  await attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Late" }).click();
  await expect(
    page.getByRole("button", { name: "Review publication", exact: true }),
  ).toBeDisabled();
  await expect(page.getByText(/may disappear on closure/i)).toBeVisible();

  await context.setOffline(false);
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByText(/Draft saved at/)).toBeVisible();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("student history exposes own published Excused Absent mark and manual-copy fallback", async ({
  page,
}) => {
  await setup(page, { manager: false, startWithDraft: false });
  await expect(
    page.getByRole("region", { name: "Attendance editor" }),
  ).toHaveCount(0);
  await expect(page.getByText("Cruz, Tomas")).toHaveCount(0);

  await page
    .getByRole("button", { name: /Thursday, November 5, 2026: Absent/ })
    .click();
  await expect(
    page.getByText("Excused", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("https://m.me/synthetic.beadle")).toBeVisible();

  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("synthetic denial")) },
      configurable: true,
    }),
  );
  await page.getByRole("button", { name: "Copy details" }).click();
  await expect(page.getByText(/Clipboard unavailable/)).toBeVisible();
  const details = page.getByRole("textbox", { name: "Meeting details" });
  await details.focus();
  await expect(details).toBeFocused();
  await expect(details).toHaveValue(/Meeting meeting-s/);

  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
});

test("320px layout, 44px touch targets, 200% zoom, keyboard focus, and logout cache clearing", async ({
  page,
}) => {
  await setup(page, { manager: true });
  await page.setViewportSize({ width: 320, height: 640 });
  // Poll: the sidebar collapses with a transition after the viewport shrinks.
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);

  const status = attendanceGroup(page, "Cruz, Tomas").getByRole("button", {
    name: "Absent",
  });
  expect((await status.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await status.focus();
  await expect(status).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    "BODY",
  );

  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });

  const stored = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
  }));
  expect(stored.local.some((k) => k.includes("attendance"))).toBe(false);
  expect(stored.session.some((k) => k.includes("attendance"))).toBe(false);

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Attendance editor" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("beadle.auth")),
  ).toBeNull();
});

test("failed same-user auth recheck locks writes and retains open draft until retry", async ({
  page,
}) => {
  const state = { failAuth: false };
  const { calls } = await setup(page, { manager: true, state });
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
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Late" }),
  ).toBeDisabled();
  await page.waitForTimeout(2100);
  expect(calls.filter((call) => call.action === "save_draft")).toHaveLength(0);

  state.failAuth = false;
  await page.getByRole("button", { name: "Recheck session" }).click();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Late" }),
  ).toBeEnabled();
  await expect(
    attendanceGroup(page, "Cruz, Tomas").getByRole("button", { name: "Absent" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("definitively rejected same-user session (401) clears private attendance", async ({
  page,
}) => {
  const state = { failAuth: false, authStatus: 401 };
  await setup(page, { manager: true, state });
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
