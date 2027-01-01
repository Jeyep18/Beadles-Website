import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";

type Person = "operator" | "beadle" | "otherBeadle" | "student" | "outsider";
type Session = { token: string; user: { id: string; email: string } };

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Run npm run rehearse:local --workspace @beadle/backend.`);
  return value;
}
const sessions = JSON.parse(required("REHEARSAL_SESSIONS")) as Record<Person, Session>;
const database = required("REHEARSAL_DATABASE");
const api = required("VITE_SUPABASE_URL");

function sql(query: string) {
  return execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_Beadle_WebApp", "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database],
    { input: query, encoding: "utf8" },
  ).trim();
}

async function openAs(browser: Browser, person: Person, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(({ token, user }) => {
    if (sessionStorage.getItem("rehearsal-signed-in")) return;
    sessionStorage.setItem("rehearsal-signed-in", "1");
    localStorage.setItem("beadle.onboarding-seen", JSON.stringify([user.id]));
    localStorage.setItem("beadle.auth", JSON.stringify({
      access_token: token, refresh_token: "LOCAL_REHEARSAL", token_type: "bearer",
      expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    }));
  }, sessions[person]);
  await page.goto(path);
  return page;
}

async function acceptNotice(page: Page) {
  await page.getByRole("button", { name: "I understand and agree" }).click();
}

async function call(person: Person, path: string, body?: unknown) {
  const response = await fetch(`${api}/rest/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${sessions[person].token}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}
const command = (person: Person, name: "m2_command" | "m3_command", action: string, input: object) =>
  call(person, `rpc/${name}`, { p_action: action, p_input: { ...input, operation_id: randomUUID() } });

const createClass = (person: Person) => command(person, "m2_command", "create_class", {
  title: "Refused class", code: "SYN", section: "A", term: "First semester",
  term_start_month: "2027-01", term_end_month: "2027-05",
  consent_attested: true, notice_version: sql("select public.active_privacy_notice_version();"),
});
const correctMark = (person: Person, classId: string) => {
  const [session, revision, enrollment] = sql(`select s.id, s.revision, e.id from public.class_sessions s
    join public.enrollments e using (class_id) where e.roster_name like 'Cruz%';`).split("|");
  return command(person, "m3_command", "correct", {
    class_id: classId, session_id: session, revision: Number(revision), enrollment_id: enrollment,
    mark: "A", reason: "Must be refused",
  });
};
const marks = () => sql("select mark from public.attendance_records order by mark;").split("\n");

const attendance = (page: Page, name: string, mark: string) =>
  page.getByRole("group", { name: `Attendance for ${name}` }).getByRole("button", { name: mark });

test("manual-approval launch, from application to emergency pause", async ({ browser }) => {
  let applicationId = "";
  let classId = "";
  let inviteCode = "";
  let beadle!: Page;

  await test.step("an application waits while every other switch stays closed", async () => {
    sql("select private.set_launch_state(p_applications_open => true, p_note => 'rehearsal');");
    beadle = await openAs(browser, "beadle", "/apply");
    await beadle.getByLabel("Applicant full name").fill("Rehearsal Beadle");
    await beadle.getByRole("checkbox").first().check();
    await beadle.getByRole("button", { name: /Submit/ }).click();
    await expect(beadle.getByText("Pending review")).toBeVisible();
    applicationId = sql("select id from public.beadle_applications where status = 'pending';");
  });

  await test.step("only the operator can approve, and only once", async () => {
    const decision = { p_application_id: applicationId, p_decision: "approved" };
    expect((await call("outsider", "rpc/operator_overview")).status).toBe(403);
    expect((await call("beadle", "rpc/decide_beta_application", decision)).status).toBe(403);
    expect((await createClass("beadle")).status).toBe(403);
    const operator = await openAs(browser, "operator", "/operator");
    await acceptNotice(operator);
    await operator.getByRole("button", { name: "Approve", exact: true }).click();
    await operator.getByRole("button", { name: "Yes, approve" }).click();
    await expect(operator.getByText("Approved Rehearsal Beadle.")).toBeVisible();
    expect((await call("operator", "rpc/decide_beta_application", decision)).status).toBe(409);
  });

  await test.step("the approved beadle creates a real class", async () => {
    sql(`select private.set_launch_state(p_manager_access_open => true, p_app_hold => false, p_note => 'rehearsal');
      select private.set_class_capacity_controls(p_activation_open => false, p_creation_open => true, p_requests_open => false, p_note => 'rehearsal');`);
    await beadle.goto("/classes/new");
    await beadle.getByRole("checkbox", { name: /beadle responsibilities/ }).click();
    await beadle.getByRole("button", { name: "Continue to class setup" }).click();
    await beadle.getByLabel("Class title", { exact: true }).fill("Rehearsal class");
    await beadle.getByLabel("Subject code", { exact: true }).fill("SYN101");
    await beadle.getByLabel("Section", { exact: true }).fill("A");
    await beadle.getByRole("button", { name: "Continue" }).click();
    for (const day of ["Mon (M)", "Tue (T)", "Wed (W)", "Thu (Th)", "Fri (F)", "Sat (S)", "Sun (Su)"])
      await beadle.getByRole("checkbox", { name: day }).locator("..").click();
    const startsBeforeAnyTestRun = "00:00";
    await beadle.getByLabel("Start time", { exact: true }).fill(startsBeforeAnyTestRun);
    await beadle.getByRole("button", { name: "Continue" }).click();
    await beadle.getByLabel("Surname", { exact: true }).fill("Cruz");
    await beadle.getByLabel("Given name", { exact: true }).fill("Amihan");
    await beadle.getByRole("button", { name: "Add student" }).click();
    await beadle.getByLabel("Surname", { exact: true }).nth(1).fill("Peña");
    await beadle.getByLabel("Given name", { exact: true }).nth(1).fill("Synthetic");
    await beadle.getByRole("button", { name: "Continue" }).click();
    await beadle.getByRole("checkbox", { name: /I checked these names with classmates/ }).click();
    await beadle.getByRole("checkbox", { name: /obtained affirmative informed consent/ }).click();
    await beadle.getByRole("button", { name: "Create class" }).click();
    await expect(beadle.getByRole("heading", { name: "Rehearsal class" })).toBeVisible();
    classId = beadle.url().split("/").pop() ?? "";
    expect(sql(`select record_kind, delete_after > current_date from public.classes where id = '${classId}';`)).toBe("real|t");
  });

  await test.step("a student joins by code and is matched by the beadle", async () => {
    await beadle.getByRole("button", { name: "Share class" }).click();
    const generate = beadle.getByRole("button", { name: "Generate invite link" });
    const shown = beadle.getByText(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
    await expect(generate.or(shown)).toBeVisible();
    if (await generate.isVisible()) await generate.click();
    inviteCode = (await shown.textContent()) ?? "";
    const student = await openAs(browser, "student", "/join");
    await acceptNotice(student);
    await student.getByLabel(/code/i).fill(inviteCode);
    await student.getByLabel("Surname").fill("Cruz");
    await student.getByLabel("Given name").fill("Amihan");
    await student.getByRole("button", { name: "Request to join" }).click();
    await expect(student.getByText(/Join request sent/i)).toBeVisible();
    await beadle.reload();
    await beadle.getByRole("button", { name: /Approve join request for Cruz, Amihan/ }).click();
    await expect(beadle.getByText("No pending join requests.")).toBeVisible();
  });

  await test.step("a draft survives a reload, then is published, corrected and exported", async () => {
    await beadle.getByRole("button", { name: "Take attendance" }).first().click();
    await beadle.getByRole("button", { name: "Start meeting" }).click();
    await attendance(beadle, "Cruz, Amihan", "Absent").click();
    await expect(beadle.getByText(/Draft saved at/)).toBeVisible();
    await beadle.reload();
    await expect(attendance(beadle, "Cruz, Amihan", "Absent")).toHaveAttribute("aria-pressed", "true");
    await beadle.getByRole("button", { name: "Review publication" }).click();
    await beadle.getByRole("checkbox", { name: /I checked every eligible roster member/ }).check();
    await beadle.getByRole("button", { name: "Publish attendance" }).click();
    const published = beadle.getByRole("region", { name: "Published attendance" });
    await expect(published).toBeVisible();
    await beadle.getByRole("button", { name: "Correct attendance for Cruz, Amihan" }).click();
    const correction = beadle.getByRole("dialog", { name: "Correct attendance" });
    await correction.getByRole("radio", { name: "Late" }).click();
    await correction.getByLabel("Reason").fill("Rehearsal correction");
    await correction.getByRole("checkbox", { name: "I reviewed this published correction." }).check();
    await correction.getByRole("button", { name: "Save correction" }).click();
    await expect(beadle.getByRole("region", { name: "Correction history" })).toContainText("Rehearsal correction");
    expect(marks()).toEqual(["L", "P"]);
    await beadle.getByRole("button", { name: "Create report" }).click();
    await beadle.getByRole("button", { name: "Download PDF" }).click();
    const download = beadle.waitForEvent("download");
    await beadle.getByRole("button", { name: "Confirm and download PDF" }).click();
    const report = readFileSync(await (await download).path());
    expect(report.subarray(0, 5).toString()).toBe("%PDF-");
  });

  await test.step("a linked student sees only their own attendance", async () => {
    const student = await openAs(browser, "student", `/classes/${classId}`);
    await expect(student.getByLabel("Your attendance summary")).toBeVisible();
    await expect(student.getByText("Peña")).toHaveCount(0);
    const records = await call("student", "attendance_records?select=enrollment_id");
    expect(records.body).toHaveLength(1);
    const roster = await call("student", "enrollments?select=roster_name");
    expect(roster.body).toEqual([{ roster_name: "Cruz, Amihan" }]);
  });

  await test.step("another beadle and an outsider cannot read or change the class", async () => {
    for (const person of ["otherBeadle", "outsider"] as const) {
      for (const table of ["classes", "enrollments", "attendance_records", "class_sessions", "audit_events"])
        expect((await call(person, `${table}?select=*`)).body, `${person} reads ${table}`).toEqual([]);
      expect((await call(person, "rpc/m3_workspace", { p_class: classId })).body).toEqual({
        serverTime: expect.any(String) as unknown, rosterRevision: 0, contact: null, contacts: [], corrections: [],
        drafts: [], enrollments: [], patterns: [], records: [], sessions: [], snapshots: [],
      });
      const archive = await command(person, "m2_command", "archive_class", { class_id: classId, revision: 1 });
      expect(archive.status).toBe(403);
      expect((await correctMark(person, classId)).status).toBe(403);
    }
    expect(marks()).toEqual(["L", "P"]);
    expect(sql(`select archived_at is null from public.classes where id = '${classId}';`)).toBe("t");
  });

  await test.step("self-service stays closed", async () => {
    const activation = await command("outsider", "m2_command", "activate_manager_access", {
      responsibility_version: sql("select private.active_responsibility_version();"),
      notice_version: sql("select public.active_privacy_notice_version();"),
    });
    expect(activation.body).toMatchObject({ message: "Manager activation is closed." });
    expect(sql(`select count(*) from public.pilot_beadles where user_id = '${sessions.outsider.user.id}';`)).toBe("0");
  });

  await test.step("the emergency pause stops writes and signing out hides the class", async () => {
    sql("select private.set_launch_state(p_manager_access_open => false, p_note => 'rehearsal pause');");
    expect((await correctMark("beadle", classId)).status).toBe(403);
    expect(marks()).toEqual(["L", "P"]);
    sql("select private.set_launch_state(p_manager_access_open => true, p_note => 'rehearsal resume');");
    expect((await correctMark("beadle", classId)).status).toBe(200);
    await beadle.goto(`/classes/${classId}`);
    await expect(beadle.getByText("Peña, Synthetic")).toBeVisible();
    await beadle.getByRole("button", { name: "Open account menu" }).click();
    await beadle.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(beadle.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
    await beadle.goBack();
    await expect(beadle.getByRole("button", { name: "Open account menu" })).toHaveCount(0);
    await expect(beadle.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
    await expect(beadle.getByText("Peña, Synthetic")).toHaveCount(0);
  });
});
