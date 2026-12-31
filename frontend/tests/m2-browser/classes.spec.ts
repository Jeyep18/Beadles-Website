// Network-mocked synthetic UI tests for V3/V4 Beadles++ class & application flows.
// Database permission evidence lives in tests/database/ (PGlite) and backend native suites.
import { test, expect, type Page } from "@playwright/test";
import type {
  BeadleApplication,
  CapacityRequest,
  ClassRecord,
  Enrollment,
  JoinRequest,
  SchedulePattern,
} from "../../src/features/classes/gateway";
import {
  DEFAULT_CLASS_ALLOWANCE,
  PRIVACY_NOTICE_VERSION,
  RESPONSIBILITY_VERSION,
} from "../../src/features/classes/model";

const userId = "00000000-0000-4000-8000-000000000001";
const classId = "10000000-0000-4000-8000-000000000001";
const otherClassId = "10000000-0000-4000-8000-000000000002";

async function setup(
  page: Page,
  options: {
    manager?: boolean;
    managerAccessOpen?: boolean;
    activationOpen?: boolean;
    classCreationOpen?: boolean;
    capacityRequestsOpen?: boolean;
    suspended?: boolean;
    classAllowance?: number;
    responsibilityVersion?: string | null;
    hasClass?: boolean;
    managedClassCount?: number;
    hasSecondStudentClass?: boolean;
    skipOnboarding?: boolean;
    application?: BeadleApplication | null;
    capacityRequests?: CapacityRequest[];
  } = {},
) {
  const {
    manager = true,
    managerAccessOpen = true,
    activationOpen = false,
    classCreationOpen = true,
    capacityRequestsOpen = false,
    suspended = false,
    hasClass = false,
    managedClassCount,
    hasSecondStudentClass = false,
    skipOnboarding = true,
  } = options;
  let currentClassAllowance = options.classAllowance ?? DEFAULT_CLASS_ALLOWANCE;
  let isManager = manager;
  let isSuspended = suspended;
  let respVersion: string | null =
    options.responsibilityVersion !== undefined
      ? options.responsibilityVersion
      : manager
        ? RESPONSIBILITY_VERSION
        : null;
  let application: BeadleApplication | null = options.application ?? null;
  let capacityRequests: CapacityRequest[] = [...(options.capacityRequests ?? [])];
  const capacityReceipts = new Map<string, { id: string; state: string }>();
  let createdCount = 0;
  const user = {
    id: userId,
    email: "synthetic@adnu.edu.ph",
    app_metadata: { provider: "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00Z",
  };
  await page.addInitScript(
    ({ user, skipOnboarding }) => {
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
      if (skipOnboarding) {
        localStorage.setItem(`beadle.onboarding-seen:${user.id}`, "1");
      }
    },
    { user, skipOnboarding },
  );

  let classes: ClassRecord[] = [];
  const patterns: SchedulePattern[] = [];
  const enrollments: Enrollment[] = [];
  const requests: JoinRequest[] = [];

  if (managedClassCount && managedClassCount > 0) {
    for (let i = 0; i < managedClassCount; i += 1) {
      const id =
        i === 0
          ? classId
          : `10000000-0000-4000-8000-${String(i + 10).padStart(12, "0")}`;
      classes.push({
        id,
        main_beadle_id: userId,
        title: `Managed class ${i + 1}`,
        code: `SYN${101 + i}`,
        section: String.fromCharCode(65 + i),
        term: "First semester 2026–2027",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        timezone: "Asia/Manila",
        revision: 1,
        roster_revision: 1,
        archived_at: null,
      });
    }
  } else if (hasClass) {
    classes.push({
      id: classId,
      main_beadle_id: manager ? userId : "other-manager",
      title: "Synthetic class",
      code: "SYN101",
      section: "A",
      term: "First semester 2026–2027",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      timezone: "Asia/Manila",
      revision: 1,
      roster_revision: 1,
      archived_at: null,
    });
    patterns.push({
      id: "pat-1",
      class_id: classId,
      weekdays: [1, 3],
      start_time: "09:00:00",
      end_time: "10:00:00",
      position: 0,
    });
    if (!manager) {
      enrollments.push({
        id: "enr-own-1",
        class_id: classId,
        roster_name: "Cruz, Amihan",
        linked_user_id: userId,
        eligible_from: "-infinity",
        eligible_until: null,
        removed_at: null,
      });
    }
  }
  if (hasSecondStudentClass) {
    classes.push({
      id: otherClassId,
      main_beadle_id: "other-manager",
      title: "Second synthetic class",
      code: "SYN202",
      section: "B",
      term: "First semester 2026–2027",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      timezone: "Asia/Manila",
      revision: 1,
      roster_revision: 1,
      archived_at: null,
    });
    enrollments.push({
      id: "enr-own-2",
      class_id: otherClassId,
      roster_name: "Cruz, Amihan",
      linked_user_id: userId,
      eligible_from: "-infinity",
      eligible_until: null,
      removed_at: null,
    });
  }

  const commands: { action: string; input: Record<string, unknown> }[] = [];

  await page.route("https://synthetic-project.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    const canManageNow = isManager && !isSuspended && managerAccessOpen;
    const visibleClasses = classes.filter(
      (c) =>
        (c.main_beadle_id === userId && canManageNow) ||
        enrollments.some((e) => e.class_id === c.id && e.linked_user_id === userId),
    );
    let body: unknown = [];
    if (url.pathname === "/auth/v1/user") body = user;
    else if (url.pathname.endsWith("/rpc/current_user_is_eligible")) body = true;
    else if (url.pathname.endsWith("/rpc/activate_pilot_permission"))
      body = canManageNow;
    else if (url.pathname.endsWith("/rpc/manager_access_open"))
      body = managerAccessOpen;
    else if (url.pathname.endsWith("/rpc/beadle_applications_open"))
      body = true;
    else if (url.pathname.endsWith("/rpc/launch_status"))
      body = {
        applications_open: true,
        app_hold: false,
        activation_open: activationOpen,
        class_creation_open: classCreationOpen,
        capacity_requests_open: capacityRequestsOpen,
      };
    else if (url.pathname.endsWith("/profiles")) body = [{ id: userId }];
    else if (url.pathname.endsWith("/pilot_beadles"))
      body = isManager
        ? [
            {
              user_id: userId,
              enabled: !isSuspended,
              class_allowance: currentClassAllowance,
              activated_at: "2026-11-28T00:00:00Z",
              responsibility_version: respVersion,
            },
          ]
        : [];
    else if (url.pathname.endsWith("/beadle_applications"))
      body = application ? [application] : [];
    else if (url.pathname.endsWith("/class_capacity_requests"))
      body = capacityRequests;
    else if (url.pathname.endsWith("/privacy_consents"))
      body = [{ notice_version: PRIVACY_NOTICE_VERSION, accepted_at: "2026-11-27T00:00:00Z" }];
    else if (url.pathname.endsWith("/beadle_contacts")) body = [];
    else if (url.pathname.endsWith("/class_schedule_patterns")) body = patterns;
    else if (url.pathname.endsWith("/class_invites")) body = [];
    else if (url.pathname.endsWith("/classes")) body = visibleClasses;
    else if (url.pathname.endsWith("/enrollments")) body = enrollments;
    else if (url.pathname.endsWith("/join_requests")) body = requests;
    else if (url.pathname.endsWith("/rpc/class_summaries"))
      body = visibleClasses.map((c) => {
        const isMgr = c.main_beadle_id === userId && canManageNow;
        return isMgr
          ? {
              class_id: c.id,
              role: "manager",
              student_count: enrollments.filter((e) => e.class_id === c.id && !e.removed_at).length,
              pending_requests: requests.filter((r) => r.class_id === c.id && r.state === "pending").length,
              present: null,
              absent: null,
              late: null,
            }
          : {
              class_id: c.id,
              role: "student",
              student_count: null,
              pending_requests: null,
              present: 2,
              absent: 0,
              late: 1,
            };
      });
    else if (url.pathname.endsWith("/rpc/m3_workspace")) {
      const payload = route.request().postDataJSON() as { p_class?: string };
      const targetId = payload?.p_class ?? classId;
      body = {
        serverTime: "2026-11-28T04:00:00Z",
        sessions: [],
        drafts: [],
        records: [],
        snapshots: [],
        corrections: [],
        enrollments: enrollments.filter((e) => e.class_id === targetId && !e.removed_at),
        contact: null,
        contacts: [],
        patterns: patterns.filter((p) => p.class_id === targetId),
        rosterRevision: classes.find((c) => c.id === targetId)?.roster_revision ?? 1,
      };
    } else if (url.pathname.endsWith("/rpc/m2_command")) {
      const { p_action: action, p_input: input } = route.request().postDataJSON() as {
        p_action: string;
        p_input: Record<string, unknown>;
      };
      commands.push({ action, input });
      if (action === "request_class_capacity") {
        const opId = String(input.operation_id ?? "");
        const existingReceipt = capacityReceipts.get(opId);
        if (existingReceipt) {
          body = existingReceipt;
        } else {
          const requestedSlots = Number(input.requested_slots);
          const id = `cap-synthetic-${capacityRequests.length + 1}`;
          capacityRequests = [
            {
              id,
              user_id: userId,
              requested_slots: requestedSlots,
              reason: String(input.reason ?? "").trim(),
              status: "pending",
              granted_slots: null,
              allowance_before: currentClassAllowance,
              allowance_after: null,
              decision_note: null,
              created_at: "2026-12-31T08:00:00Z",
              reviewed_at: null,
              notice_version: String(
                input.notice_version ?? PRIVACY_NOTICE_VERSION,
              ),
            },
            ...capacityRequests,
          ];
          const receipt = { id, state: "pending" };
          if (opId) capacityReceipts.set(opId, receipt);
          body = receipt;
        }
      } else if (action === "activate_manager_access") {
        isManager = true;
        isSuspended = false;
        respVersion = String(input.responsibility_version ?? RESPONSIBILITY_VERSION);
        body = { id: userId, state: "active" };
      } else if (action === "create_class") {
        const activeOwned = classes.filter(
          (c) => c.main_beadle_id === userId && !c.archived_at,
        ).length;
        if (activeOwned >= currentClassAllowance) {
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ message: "Class limit reached." }),
          });
          return;
        }
        createdCount += 1;
        const newClassId =
          createdCount === 1
            ? classId
            : `10000000-0000-4000-8000-${String(createdCount).padStart(12, "0")}`;
        classes = [
          ...classes,
          {
            id: newClassId,
            main_beadle_id: userId,
            title: String(input.title),
            code: String(input.code),
            section: String(input.section),
            term: "First semester 2026–2027",
            semester: (input.semester as ClassRecord["semester"]) ?? "first",
            school_year: String(input.school_year ?? "2026-2027"),
            units: Number(input.units ?? 3),
            timezone: "Asia/Manila",
            revision: 1,
            roster_revision: 1,
            archived_at: null,
          },
        ];
        for (const [i, name] of ((input.names as string[]) ?? []).entries()) {
          enrollments.push({
            id: `synthetic-enrollment-${createdCount}-${i}`,
            class_id: newClassId,
            roster_name: name,
            linked_user_id: null,
            eligible_from: "-infinity",
            eligible_until: null,
            removed_at: null,
          });
        }
        body = { id: newClassId };
      } else if (action === "edit_class") {
        const idx = classes.findIndex((c) => c.id === input.class_id);
        if (idx >= 0) {
          classes[idx] = {
            ...classes[idx]!,
            title: String(input.title),
            revision: classes[idx]!.revision + 1,
          };
        }
        body = { id: String(input.class_id), revision: 2 };
      } else if (action === "add_roster") {
        const cls = classes.find((c) => c.id === input.class_id);
        const ids: string[] = [];
        for (const [i, name] of ((input.names as string[]) ?? []).entries()) {
          const id = `added-enrollment-${enrollments.length + i}`;
          enrollments.push({
            id,
            class_id: String(input.class_id),
            roster_name: name,
            linked_user_id: null,
            eligible_from: "-infinity",
            eligible_until: null,
            removed_at: null,
          });
          ids.push(id);
        }
        if (cls) cls.roster_revision += 1;
        body = { ids };
      } else if (action === "rename_enrollment") {
        const row = enrollments.find((e) => e.id === input.enrollment_id);
        if (row) row.roster_name = String(input.roster_name);
        body = { id: String(input.enrollment_id) };
      } else if (action === "remove_enrollment") {
        const idx = enrollments.findIndex((e) => e.id === input.enrollment_id);
        if (idx >= 0) enrollments.splice(idx, 1);
        body = { id: String(input.enrollment_id) };
      } else if (action === "request_join") {
        requests.push({
          id: "synthetic-request",
          class_id: classId,
          user_id: userId,
          roster_name: String(input.roster_name),
          state: "pending",
          revision: 1,
          enrollment_id: null,
        });
        body = { id: "synthetic-request", state: "pending", revision: 1 };
      } else if (action === "submit_beadle_application") {
        application = {
          id: "app-synthetic-1",
          user_id: userId,
          applicant_email: user.email,
          applicant_name: String(input.applicant_name),
          referral_source:
            typeof input.referral_source === "string" ? input.referral_source : null,
          status: "pending",
          notice_version: String(input.notice_version ?? PRIVACY_NOTICE_VERSION),
          submitted_at: "2026-11-28T03:00:00Z",
          reviewed_at: null,
        };
        body = { id: application.id, state: "pending" };
      } else {
        body = { id: "synthetic-result" };
      }
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });

  return {
    commands,
    applyCapacityDecision(decision: {
      status: "approved" | "partially_approved" | "declined";
      grantedSlots: number;
      note: string | null;
      reviewedAt?: string;
    }) {
      const pending = capacityRequests.find((r) => r.status === "pending");
      if (!pending) return;
      const after = currentClassAllowance + decision.grantedSlots;
      currentClassAllowance = after;
      capacityRequests = capacityRequests.map((r) =>
        r.id === pending.id
          ? {
              ...r,
              status: decision.status,
              granted_slots: decision.grantedSlots,
              allowance_after: after,
              decision_note: decision.note,
              reviewed_at: decision.reviewedAt ?? "2026-12-31T09:00:00Z",
            }
          : r,
      );
    },
  };
}

test("permitted main beadle creates class via V3 wizard without 320px overflow", async ({
  page,
}) => {
  const { commands } = await setup(page, { manager: true });
  await page.goto("/classes/new");
  await page.getByLabel("Class title", { exact: true }).fill("Synthetic class");
  await page.getByLabel("Subject code", { exact: true }).fill("SYN101");
  await page.getByLabel("Section", { exact: true }).fill("A");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("checkbox", { name: "Mon (M)" }).locator("..").click();
  await page.getByRole("checkbox", { name: "Wed (W)" }).locator("..").click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Surname", { exact: true }).fill("Cruz");
  await page.getByLabel("Given name", { exact: true }).fill("Amihan");
  await page.getByRole("button", { name: "Add student" }).click();
  await page.getByLabel("Surname", { exact: true }).nth(1).fill("Peña");
  await page.getByLabel("Given name", { exact: true }).nth(1).fill("Synthetic");
  await page.getByRole("button", { name: "Continue" }).click();

  await page
    .getByRole("checkbox", {
      name: /I verified these student names against the official class list/,
    })
    .click();
  await page
    .getByRole("checkbox", {
      name: /I shared the privacy notice and obtained affirmative informed consent/,
    })
    .click();
  await page.getByRole("button", { name: "Create class" }).click();

  await expect(page).toHaveURL(new RegExp(`/classes/${classId}$`));
  await expect(
    page.getByRole("heading", { name: "Synthetic class" }),
  ).toBeVisible();
  await expect(page.getByText("Peña, Synthetic")).toBeVisible();
  expect(commands[0]?.action).toBe("create_class");

  await page.setViewportSize({ width: 320, height: 640 });
  // Poll: the desktop sidebar collapses with a transition after the resize.
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    )
    .toBe(true);
});

test("private invite fragment is scrubbed and a student joins without roster browsing", async ({
  page,
}) => {
  const { commands } = await setup(page, {
    manager: false,
    skipOnboarding: false,
  });
  const token = "ab".repeat(32);
  await page.goto(`/#join=${token}`);
  await expect(page).toHaveURL("http://127.0.0.1:4174/join");
  await expect(
    page.getByRole("heading", { name: "Join via invitation link" }),
  ).toBeVisible();
  await expect(page.getByText("Class list", { exact: true })).toHaveCount(0);
  await page.getByLabel("Surname").fill("Cruz");
  await page.getByLabel("Given name").fill("Synthetic");
  await page.getByRole("button", { name: "Request to join" }).click();
  await expect(page.getByText(/Join request sent/i)).toBeVisible();
  expect(commands[0]?.action).toBe("request_join");
  expect(
    await page.evaluate(() => sessionStorage.getItem("beadle.join-intent")),
  ).toBeNull();
});

test("approved student sees no manager controls and sign-out clears private state", async ({
  page,
}) => {
  await setup(page, { manager: false, hasClass: true });
  await page.goto("/classes");
  await expect(page.getByRole("main").getByText("Synthetic class")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create class" })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByText("synthetic@adnu.edu.ph").first()).toBeVisible();
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Synthetic class" }),
  ).toHaveCount(0);
});

test("dual-role beadle sees manager view on managed class and student view on enrolled class", async ({
  page,
}) => {
  await setup(page, {
    manager: true,
    hasClass: true,
    hasSecondStudentClass: true,
  });
  await page.goto("/classes");
  const main = page.getByRole("main");
  await expect(
    main.getByText("Synthetic class", { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByText("Second synthetic class", { exact: true }),
  ).toBeVisible();

  await page.setViewportSize({ width: 320, height: 640 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);

  await page.goto(`/classes/${otherClassId}`);
  await expect(
    page.getByRole("heading", { name: "Second synthetic class" }),
  ).toBeVisible();
  await expect(page.getByLabel("Your attendance summary")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Take attendance" }),
  ).toHaveCount(0);

  await page.goto(`/classes/${classId}`);
  await expect(
    page.getByRole("button", { name: "Take attendance" }),
  ).toBeVisible();
});

test("closed approvals hide manager controls while keeping student access", async ({
  page,
}) => {
  await setup(page, {
    manager: true,
    managerAccessOpen: false,
    hasClass: true,
    hasSecondStudentClass: true,
  });
  await page.goto("/classes");
  await expect(page.getByText(/manager access is currently paused/i)).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Second synthetic class", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Synthetic class", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create class" })).toHaveCount(0);

  await page.goto("/apply");
  await expect(
    page.getByRole("heading", { name: "Your beadle access is paused" }),
  ).toBeVisible();
  await expect(page.getByLabel(/Full name/i)).toHaveCount(0);
});

test("closed approvals keep /apply open to people without manager access", async ({
  page,
}) => {
  const { commands } = await setup(page, {
    manager: false,
    managerAccessOpen: false,
  });
  await page.goto("/apply");
  await expect(page.getByLabel(/Verified university email/i)).toHaveValue(
    "synthetic@adnu.edu.ph",
  );
  await page.getByLabel(/Full name/i).fill("Cruz, Amihan");
  await page.getByLabel(/How did you hear about Beadles\+\+/i).fill("Department group");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: /Submit access request/i }).click();
  await expect(
    page.getByRole("heading", { name: /Pending review/i }),
  ).toBeVisible();
  expect(commands[0]?.action).toBe("submit_beadle_application");
});

test("approved application reports paused manager access", async ({ page }) => {
  await setup(page, {
    manager: true,
    managerAccessOpen: false,
    application: {
      id: "synthetic-approved-application",
      user_id: userId,
      applicant_email: "synthetic@adnu.edu.ph",
      applicant_name: "Fictional Applicant",
      referral_source: null,
      status: "approved",
      notice_version: PRIVACY_NOTICE_VERSION,
      submitted_at: "2026-11-28T03:00:00Z",
      reviewed_at: "2026-11-28T04:00:00Z",
    },
  });
  await page.goto("/apply");
  await expect(page.getByText("Your request was approved. Beadle access is currently paused.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create class" })).toHaveCount(0);
});

test("manager edits class details, adds/renames/removes student cleanly", async ({
  page,
}) => {
  const { commands } = await setup(page, { manager: true, hasClass: true });
  await page.goto(`/classes/${classId}/edit`);
  await page.getByLabel("Class title", { exact: true }).fill("Updated practice class");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Class details and schedule saved.")).toBeVisible();

  await page.getByLabel("Surname").fill("Ñolasco");
  await page.getByLabel("Given name").fill("Synthetic");
  await page
    .getByRole("checkbox", { name: /I shared the privacy notice and obtained informed consent/i })
    .click();
  await page.getByRole("button", { name: "Add to class list" }).click();
  await expect(page.getByText("Students added to the class list.")).toBeVisible();

  await page.goto(`/classes/${classId}`);
  await expect(
    page.getByRole("heading", { name: "Updated practice class" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit Ñolasco, Synthetic" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit student" });
  await editDialog.getByLabel("Given name").fill("Renamed");
  await editDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Ñolasco, Renamed")).toBeVisible();

  await page.getByRole("button", { name: "Edit Ñolasco, Renamed" }).click();
  await page
    .getByRole("dialog", { name: "Edit student" })
    .getByRole("button", { name: "Remove student" })
    .click();
  await page
    .getByRole("alertdialog", { name: "Remove student from class?" })
    .getByRole("button", { name: "Remove student" })
    .click();

  expect(commands.map((c) => c.action)).toEqual([
    "edit_class",
    "add_roster",
    "rename_enrollment",
    "remove_enrollment",
  ]);
});

test("a new student can skip the tour and reach their authorized classes", async ({ page }) => {
  await setup(page, { manager: false, skipOnboarding: false });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Was I marked present/ })).toBeVisible();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page).toHaveURL(/\/classes$/);
  await expect(page.getByRole("link", { name: "Create class" })).toHaveCount(0);
  await expect(page.getByText("New: Take the Beadles++ tour")).toHaveCount(0);
});

test("new user acknowledges once, creates two classes, and is stopped at the class slot limit", async ({
  page,
}) => {
  const { commands } = await setup(page, {
    manager: false,
    activationOpen: true,
    classCreationOpen: true,
    classAllowance: 2,
  });

  async function completeWizard(title: string, code: string, section: string) {
    await page.getByLabel("Class title", { exact: true }).fill(title);
    await page.getByLabel("Subject code", { exact: true }).fill(code);
    await page.getByLabel("Section", { exact: true }).fill(section);
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("checkbox", { name: "Mon (M)" }).locator("..").click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByLabel("Surname", { exact: true }).fill("Cruz");
    await page.getByLabel("Given name", { exact: true }).fill("Amihan");
    await page.getByRole("button", { name: "Continue" }).click();

    await page
      .getByRole("checkbox", {
        name: /I verified these student names against the official class list/,
      })
      .click();
    await page
      .getByRole("checkbox", {
        name: /I shared the privacy notice and obtained affirmative informed consent/,
      })
      .click();
    await page.getByRole("button", { name: "Create class" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }

  await page.goto("/classes");
  const main = page.getByRole("main");
  await expect(main.getByText("Join a class")).toBeVisible();
  await main.getByRole("link", { name: "Create class" }).click();

  await expect(page).toHaveURL(/\/classes\/new$/);
  await expect(
    page.getByRole("heading", { name: "Before you create a class" }),
  ).toBeVisible();
  const continueBtn = page.getByRole("button", {
    name: "Continue to class setup",
  });
  await expect(continueBtn).toBeDisabled();
  await page.getByRole("checkbox").click();
  await expect(continueBtn).toBeEnabled();
  await continueBtn.click();

  // Proceeds straight into wizard without another navigation
  await expect(page).toHaveURL(/\/classes\/new$/);
  await expect(page.getByText(/1 of 4 · Details/)).toBeVisible();

  await completeWizard("Automata 1", "CSMC313", "A");

  // Back to My Classes: shows 1 of 2 class slots used
  await page.goto("/classes");
  await expect(page.getByRole("main").getByText("1 of 2 class slots used")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Create class" }).click();

  // Already acknowledged: goes straight into wizard
  await expect(page.getByText(/1 of 4 · Details/)).toBeVisible();
  await completeWizard("Software Engineering", "CSMC321", "B");

  // At limit on My Classes and /classes/new
  await page.goto("/classes");
  await expect(
    page.getByRole("main").getByText("2 of 2 class slots used", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText(/Archiving a finished class frees a slot/i),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Create class" })).toHaveCount(0);

  await page.goto("/classes/new");
  await expect(
    page.getByRole("heading", { name: "Class slot limit reached" }),
  ).toBeVisible();
  await expect(page.getByLabel("Class title", { exact: true })).toHaveCount(0);

  expect(commands.map((c) => c.action)).toEqual([
    "activate_manager_access",
    "create_class",
    "create_class",
  ]);
});

test("at-limit manager requests more class slots, sees pending status, then sees a simulated decision", async ({
  page,
}) => {
  const { commands, applyCapacityDecision } = await setup(page, {
    manager: true,
    activationOpen: true,
    classCreationOpen: true,
    capacityRequestsOpen: true,
    classAllowance: 2,
    managedClassCount: 2,
  });

  await page.goto("/classes");
  const main = page.getByRole("main");
  await expect(main.getByText("2 of 2 class slots used")).toBeVisible();

  await main.getByRole("button", { name: "Request more class slots" }).click();
  await expect(
    main.getByText(
      "Do not include classmates' names, attendance or excuse details.",
    ),
  ).toBeVisible();

  await main.getByRole("combobox", { name: /How many more class slots/i }).click();
  await page.getByRole("option", { name: /2 more class slots/i }).click();
  await main
    .getByLabel("Reason")
    .fill("Managing two additional laboratory sections this semester.");
  await main.getByRole("button", { name: "Send request" }).click();

  await expect(
    main.getByText(
      /Request for 2 more class slots sent on Dec 31, 2026\. John reviews these personally\./,
    ),
  ).toBeVisible();
  await expect(main.getByLabel("Reason")).toHaveCount(0);
  expect(commands[0]?.action).toBe("request_class_capacity");
  expect(commands[0]?.input).toMatchObject({
    requested_slots: 2,
    reason: "Managing two additional laboratory sections this semester.",
    notice_version: PRIVACY_NOTICE_VERSION,
  });

  // Simulate an operator partly approving 1 of 2 slots with a note
  applyCapacityDecision({
    status: "partially_approved",
    grantedSlots: 1,
    note: "Added 1 slot for your next section.",
    reviewedAt: "2026-12-31T10:00:00Z",
  });

  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: "Class slots" }),
  ).toBeVisible();
  await expect(page.getByText("2 of 3 class slots used")).toBeVisible();
  await expect(page.getByText("Partly approved")).toBeVisible();
  await expect(
    page.getByText("Approved 1 of 2 requested class slots."),
  ).toBeVisible();
  await expect(
    page.getByText("Added 1 slot for your next section."),
  ).toBeVisible();

  await page.setViewportSize({ width: 320, height: 640 });
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});
