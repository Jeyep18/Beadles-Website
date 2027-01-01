// @vitest-environment node
// Executes ordered application migrations and actual PostgreSQL roles/RLS.
// Minimal synthetic Auth schema is not GoTrue/PostgREST or physical acceptance.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { beforeAll, afterAll, it, expect } from "vitest";
import type { Meeting, Draft } from "../../src/features/attendance/model";
interface RpcResult {
  id: string;
  ids: string[];
  session: Meeting;
  draft: Draft;
}
const db = new PGlite();
const lifecycleMigration = "20261122100000_v2_class_lifecycle.sql";
const capacityMigration = "20261124111229_expand_pilot_class_capacity.sql";
const uid = (n: number) =>
  `33000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const op = () => crypto.randomUUID();
let cid: string, other: string, roster: string[], sid: string;
async function asUser(
  user: number | null,
  sql: string,
  params: unknown[] = [],
  role = "authenticated",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user ? uid(user) : "",
    ]);
    return (await tx.query<Record<string, unknown>>(sql, params)).rows;
  });
}
async function command(
  user: number,
  action: string,
  input: Record<string, unknown>,
  m = "m3",
) {
  return (
    await asUser(user, `select public.${m}_command($1,$2::jsonb) result`, [
      action,
      JSON.stringify({ operation_id: op(), class_id: cid, ...input }),
    ])
  )[0]!.result as RpcResult;
}
async function read(user: number, table: string) {
  return asUser(user, `select * from public.${table}`);
}
async function draft() {
  return (await read(1, "attendance_drafts")).find(
    (d) => d.session_id === sid,
  )!;
}
async function session() {
  return (await read(1, "class_sessions")).find((d) => d.id === sid)!;
}
async function draftInput() {
  const d = await draft(),
    s = await session();
  return {
    session_id: sid,
    revision: s.revision,
    draft_revision: d.revision,
    roster_revision: d.roster_revision,
    marks: d.marks,
  };
}
beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create role supabase_auth_admin;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb,is_anonymous boolean default false,banned_until timestamptz);
    create table auth.identities(id uuid primary key default gen_random_uuid(),provider_id text,user_id uuid references auth.users,provider text,identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  for (const file of (await readdir("../backend/supabase/migrations"))
    .filter((f) => f.endsWith(".sql") && f !== lifecycleMigration && f !== capacityMigration && !f.endsWith("_beta_review_and_progress.sql") && !f.endsWith("_feedback_star_rating.sql") && !f.endsWith("_beadle_application_intake.sql") && !f.endsWith("_public_demo_feedback.sql") && !f.endsWith("_demo_feedback_email.sql") && !f.endsWith("_public_launch_hardening.sql") && !f.endsWith("_runtime_launch_controls.sql") && !f.endsWith("_operator_dashboard.sql") && !f.endsWith("_email_fixes.sql") && !f.endsWith("_operator_digest.sql") && !f.endsWith("_launch_copy_notice.sql") && !f.endsWith("_self_service_access.sql") && !f.endsWith("_class_capacity_requests.sql") && !f.endsWith("_self_service_notice.sql") && !f.endsWith("_self_service_corrections.sql") && !f.endsWith("_error_reports.sql") && !f.endsWith("_backups_and_error_reports_notice.sql"))
    .sort())
    await db.exec(await readFile(`../backend/supabase/migrations/${file}`, "utf8"));
  for (let n = 1; n <= 6; n++) {
    const email = `synthetic-m3-${n}@${n === 6 ? "other.invalid" : "adnu.edu.ph"}`;
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,$2,now(),'{"provider":"google"}','{}')`,
      [uid(n), email],
    );
    await db.query(
      `insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)`,
      [uid(n), JSON.stringify({ email, email_verified: true })],
    );
  }
  await db.query("insert into public.pilot_beadles(user_id) values($1),($2)", [
    uid(1),
    uid(2),
  ]);
  const classInput = {
    title: "Synthetic A",
    code: "SYN-A",
    section: "A",
    term: "Synthetic",
  };
  // M2 rejects additional fields; omit class_id for its create_class.
  async function create(user: number) {
    return (
      await asUser(user, "select public.m2_command($1,$2::jsonb) result", [
        "create_class",
        JSON.stringify({ ...classInput, operation_id: op() }),
      ])
    )[0]!.result as { id: string };
  }
  cid = (await create(1)).id;
  other = (await create(2)).id;
  const fixture = JSON.parse(
    await readFile("../docs/planning/fixtures/synthetic-pilot-a.json", "utf8"),
  );
  const names = fixture.roster.map(
    (r: { surname: string; given_name: string }) =>
      `${r.surname}, ${r.given_name}`,
  );
  roster = (await command(1, "add_roster", { names }, "m2")).ids;
  await command(
    2,
    "add_roster",
    { class_id: other, names: ["Other, Synthetic"] },
    "m2",
  );
  // Synthetic approved mapping; M2's mapping workflow has its own actual SQL tests.
  await db.query(
    `insert into public.class_memberships(class_id,user_id,role,approved_by) values($1,$2,'student',$3)`,
    [cid, uid(3), uid(1)],
  );
  await db.query(
    "update public.enrollments set linked_user_id=$1 where id=$2",
    [uid(3), roster[0]],
  );
  // Apply V2 over the existing V1 memberships and roster, as staging will.
  await db.exec(await readFile("../backend/supabase/migrations/" + lifecycleMigration, "utf8"));
  await db.exec(await readFile("../backend/supabase/migrations/" + capacityMigration, "utf8"));
}, 90000);
afterAll(async () => {
  await db.close();
});

it("creates a private default-P draft with an explicit local date/time and stable unregistered roster", async () => {
  const input = {
    local_date: "2026-11-05",
    scheduled_time: "00:05",
    duration_minutes: 90,
    operation_id: op(),
  };
  const result = await command(1, "create_session", input);
  expect(await command(1, "create_session", input)).toEqual(result);
  sid = result.id;
  expect(result.session.scheduled_start).toContain("2026-11-04T16:05");
  expect(Object.keys(result.draft.marks)).toHaveLength(24);
  expect(await read(3, "class_sessions")).toHaveLength(0);
  expect(await read(3, "attendance_drafts")).toHaveLength(0);
  expect(await read(1, "attendance_records")).toHaveLength(0);
  await expect(
    command(1, "create_session", {
      local_date: "2026-11-05",
      scheduled_time: "00:05",
      duration_minutes: 90,
    }),
  ).rejects.toThrow();
  await expect(
    command(1, "create_session", {
      local_date: "infinity",
      scheduled_time: "00:05",
      duration_minutes: 90,
    }),
  ).rejects.toThrow();
  await expect(
    command(1, "create_session", {
      local_date: "2026-11-05",
      scheduled_time: "24:00",
      duration_minutes: 90,
    }),
  ).rejects.toThrow();
});
it("enforces actual manager/student/anonymous/cross-class authorization and forbids direct table writes", async () => {
  for (const user of [2, 3, 4, 6])
    await expect(
      command(user, "save_draft", await draftInput()),
    ).rejects.toThrow();
  await expect(
    asUser(null, "select public.m3_command('publish','{}')", [], "anon"),
  ).rejects.toThrow();
  for (const table of [
    "class_sessions",
    "attendance_drafts",
    "session_roster",
    "attendance_records",
    "attendance_corrections",
    "class_attendance_contacts",
  ]) {
    expect(await read(4, table)).toHaveLength(0);
    await expect(asUser(1, `delete from public.${table}`)).rejects.toThrow();
  }
});
it("saves and recovers server drafts; lost save response retries exactly once and stale tabs conflict", async () => {
  const input = { ...(await draftInput()), operation_id: op() };
  const marks = {
    ...(input.marks as object),
    [roster[1]!]: "A",
    [roster[17]!]: "A",
  };
  const first = await command(1, "save_draft", { ...input, marks });
  expect(await command(1, "save_draft", { ...input, marks })).toEqual(first);
  expect((await draft()).revision).toBe(2);
  expect((await draft()).marks).toEqual(marks);
  await expect(
    command(1, "save_draft", { ...input, operation_id: op(), marks }),
  ).rejects.toThrow("Conflict");
  await expect(
    command(1, "save_draft", {
      ...input,
      marks: { ...marks, [roster[0]!]: "L" },
    }),
  ).rejects.toThrow("Operation ID");
});
it("rejects changed rosters, reconciles explicitly, and keeps eligible enrollment independent of signup", async () => {
  const stale = await draftInput();
  await command(1, "add_roster", { names: ["Added, Synthetic"] }, "m2");
  await expect(
    command(1, "publish", { ...stale, roster_checked: true }),
  ).rejects.toThrow("Roster changed");
  const result = await command(1, "reconcile_draft", {
    session_id: sid,
    revision: 1,
    draft_revision: (await draft()).revision,
  });
  expect(result.draft.roster).toHaveLength(25);
  expect(result.draft.marks[roster[1]!]).toBe("A");
  const rr = (await read(1, "classes")).find(
    (c) => c.id === cid,
  )!.roster_revision;
  await command(1, "set_eligibility", {
    enrollment_id: roster[23],
    roster_revision: rr,
    eligible_from: "2026-11-06",
    eligible_until: null,
    reason: "Synthetic enrollment starts after meeting",
  });
  await expect(
    command(1, "publish", { ...(await draftInput()), roster_checked: true }),
  ).rejects.toThrow("Roster changed");
  const reconciled = await command(1, "reconcile_draft", {
    session_id: sid,
    revision: 1,
    draft_revision: (await draft()).revision,
  });
  expect(reconciled.draft.roster).toHaveLength(24);
  expect(reconciled.draft.marks).not.toHaveProperty(roster[23]!);
});
it("requires every explicit eligible mark and checked review; rolls back all writes on a mid-publication failure", async () => {
  const input = await draftInput();
  const marks = { ...(input.marks as Record<string, string>) };
  delete marks[roster[0]!];
  await expect(
    command(1, "publish", { ...input, marks, roster_checked: true }),
  ).rejects.toThrow("Complete eligible");
  await expect(
    command(1, "publish", { ...input, roster_checked: false }),
  ).rejects.toThrow("Check the roster");
  await db.exec(`create function public.synthetic_fail_publish() returns trigger language plpgsql as $$begin raise exception 'injected failure'; end$$;
    create trigger synthetic_fail before insert on public.attendance_records for each row execute function public.synthetic_fail_publish();`);
  await expect(
    command(1, "publish", { ...input, roster_checked: true }),
  ).rejects.toThrow("Invalid attendance");
  expect(await read(1, "session_roster")).toHaveLength(0);
  expect(await read(1, "attendance_records")).toHaveLength(0);
  expect((await session()).state).toBe("draft");
  expect((await draft()).retired_at).toBeNull();
  await db.exec(
    "drop trigger synthetic_fail on public.attendance_records; drop function public.synthetic_fail_publish()",
  );
});
it("publishes the full eligible set atomically and retrying a lost response creates no duplicate", async () => {
  const input = {
    ...(await draftInput()),
    roster_checked: true,
    operation_id: op(),
  };
  const first = await command(1, "publish", input);
  expect(await command(1, "publish", input)).toEqual(first);
  expect(first.session.state).toBe("published");
  expect(first.draft.retired_at).not.toBeNull();
  expect(await read(1, "session_roster")).toHaveLength(24);
  expect(await read(1, "attendance_records")).toHaveLength(24);
  expect(await read(3, "attendance_records")).toHaveLength(1);
  expect(await read(2, "attendance_records")).toHaveLength(0);
  expect(await read(3, "session_roster")).toHaveLength(1);
  const student = (
    await asUser(3, "select public.m3_workspace($1) result", [cid])
  )[0]!.result as {
    drafts: unknown[];
    records: unknown[];
    snapshots: unknown[];
  };
  expect(student.drafts).toHaveLength(0);
  expect(student.records).toHaveLength(1);
  expect(student.snapshots).toHaveLength(1);
  const stranger = (
    await asUser(2, "select public.m3_workspace($1) result", [cid])
  )[0]!.result as { sessions: unknown[]; records: unknown[] };
  expect(stranger.sessions).toHaveLength(0);
  expect(stranger.records).toHaveLength(0);
  await expect(
    asUser(null, "select public.m3_workspace($1)", [cid], "anon"),
  ).rejects.toThrow();
  const { roster_checked: _checked, ...staleDraft } = input;
  expect(_checked).toBe(true);
  await expect(
    command(1, "save_draft", { ...staleDraft, operation_id: op() }),
  ).rejects.toThrow("Conflict");
  await expect(
    command(1, "reconcile_draft", {
      session_id: sid,
      revision: 2,
      draft_revision: 1,
    }),
  ).rejects.toThrow("retired");
});
it("audits corrections with before/after actor time reason, protects stale revisions and late linking", async () => {
  const input = {
    session_id: sid,
    revision: 2,
    enrollment_id: roster[17],
    mark: "L",
    reason: "Observed synthetic arrival at minute 18",
    operation_id: op(),
  };
  const first = await command(1, "correct", input);
  expect(await command(1, "correct", input)).toEqual(first);
  const row = (await read(1, "attendance_corrections"))[0]!;
  expect(row).toMatchObject({
    before_mark: "A",
    after_mark: "L",
    actor_id: uid(1),
    reason: input.reason,
    revision: 3,
  });
  expect(row.changed_at).toBeTruthy();
  await expect(
    command(1, "correct", { ...input, operation_id: op(), mark: "P" }),
  ).rejects.toThrow("Conflict");
  expect(await read(3, "attendance_corrections")).toHaveLength(0);
  await db.query(
    `insert into public.class_memberships(class_id,user_id,role,approved_by) values($1,$2,'student',$3)`,
    [cid, uid(4), uid(1)],
  );
  await db.query(
    "update public.enrollments set linked_user_id=$1 where id=$2",
    [uid(4), roster[17]],
  );
  expect((await read(4, "attendance_records"))[0]!.mark).toBe("L");
  expect(await read(4, "attendance_corrections")).toHaveLength(1);
  expect(await read(4, "attendance_drafts")).toHaveLength(0);
});
it("missing rows stay missing rather than becoming absences and cancellation excludes records", async () => {
  await db.query(
    "delete from public.attendance_records where session_id=$1 and enrollment_id=$2",
    [sid, roster[0]],
  );
  expect(await read(3, "attendance_records")).toHaveLength(0);
  expect(await read(3, "session_roster")).toHaveLength(1);
  await command(1, "cancel", {
    session_id: sid,
    revision: 3,
    reason: "Synthetic cancellation",
  });
  expect(await read(4, "attendance_records")).toHaveLength(0);
  expect((await read(4, "class_sessions"))[0]!.state).toBe("cancelled");
  expect(
    (await read(1, "audit_events")).some(
      (row) => row.operation === "m3_cancel",
    ),
  ).toBe(true);
});
it("blocks future publication, allows same-day distinct scheduled times and restricts approved contacts", async () => {
  const future = await command(1, "create_session", {
    local_date: "2099-01-01",
    scheduled_time: "09:00",
    duration_minutes: 90,
  });
  await expect(
    command(1, "publish", {
      session_id: future.id,
      revision: 1,
      draft_revision: 1,
      roster_revision: future.draft.roster_revision,
      marks: future.draft.marks,
      roster_checked: true,
    }),
  ).rejects.toThrow("Future");
  await command(1, "create_session", {
    local_date: "2099-01-01",
    scheduled_time: "10:00",
    duration_minutes: 90,
  });
  await expect(
    command(1, "set_contact", {
      contact: "Synthetic channel",
      revision: 0,
      approved: false,
    }),
  ).rejects.toThrow("Approve");
  await command(1, "set_contact", {
    contact: "Synthetic existing class channel",
    revision: 0,
    approved: true,
  });
  expect(await read(3, "class_attendance_contacts")).toHaveLength(1);
  expect(await read(2, "class_attendance_contacts")).toHaveLength(0);
  await expect(
    command(1, "set_contact", {
      contact: "Changed",
      revision: 0,
      approved: true,
    }),
  ).rejects.toThrow("Conflict");
});

it("keeps historical attendance through roster changes and class archival", async () => {
  const invite = "ef".repeat(32);
  const inviteInput = { class_id: other, token: invite, expires_hours: 1, operation_id: op() };
  const originalInvite = await command(2, "create_invite", inviteInput, "m2");
  const member = await command(3, "request_join", { class_id: undefined, token: invite, roster_name: "Other, Synthetic" }, "m2");
  const pending = await command(5, "request_join", { class_id: undefined, token: invite, roster_name: "Pending, Synthetic" }, "m2");
  const [enrollment] = await read(2, "enrollments");
  expect(enrollment).toMatchObject({ class_id: other, roster_name: "Other, Synthetic" });
  await command(2, "review_join", {
    class_id: undefined, request_id: member.id, enrollment_id: enrollment!.id, decision: "approved", revision: 1,
  }, "m2");
  await command(2, "add_roster", { class_id: other, names: ["Still enrolled"] }, "m2");

  const first = await command(2, "create_session", {
    class_id: other, local_date: "2026-11-05", scheduled_time: "09:00", duration_minutes: 90,
  });
  const publish = {
    class_id: other, session_id: first.id, revision: 1, draft_revision: 1,
    roster_revision: first.draft.roster_revision, marks: first.draft.marks,
    roster_checked: true, operation_id: op(),
  };
  const committed = await command(2, "publish", publish);
  const next = await command(2, "create_session", {
    class_id: other, local_date: "2026-11-06", scheduled_time: "09:00", duration_minutes: 90,
  });
  const row = {
    class_id: other, enrollment_id: enrollment!.id, roster_revision: next.draft.roster_revision,
  };
  await expect(command(3, "rename_enrollment", { ...row, roster_name: "Forged" }, "m2")).rejects.toThrow("Class management permission required");
  await expect(command(2, "rename_enrollment", { ...row, class_id: cid, roster_name: "Forged" }, "m2")).rejects.toThrow("Class management permission required");
  const renamed = await command(2, "rename_enrollment", {
    ...row, roster_name: "Other, Corrected", operation_id: op(),
  }, "m2");
  expect(renamed.id).toBe(enrollment!.id);
  await expect(command(2, "end_enrollment", {
    ...row, eligible_until: "2026-11-05", reason: "Synthetic withdrawal",
  }, "m2")).rejects.toThrow("Roster changed");
  await command(2, "end_enrollment", {
    ...row, roster_revision: next.draft.roster_revision + 1,
    eligible_until: "2026-11-05", reason: "Synthetic withdrawal",
  }, "m2");
  expect((await read(2, "enrollments")).find(r => r.id === enrollment!.id)).toMatchObject({
    roster_name: "Other, Corrected", linked_user_id: uid(3), eligible_until: new Date("2026-11-05T00:00:00Z"),
  });
  expect((await read(3, "session_roster")).find(r => r.session_id === first.id)).toMatchObject({
    enrollment_id: enrollment!.id, roster_name: "Other, Synthetic",
  });
  const sameDay = await command(2, "create_session", {
    class_id: other, local_date: "2026-11-05", scheduled_time: "10:00", duration_minutes: 90,
  });
  expect(sameDay.draft.roster.map(r => r.id)).toContain(enrollment!.id);
  const nextDraft = {
    class_id: other, session_id: next.id, revision: 1,
    draft_revision: 1, roster_revision: next.draft.roster_revision, marks: next.draft.marks,
  };
  await expect(command(2, "publish", { ...nextDraft, roster_checked: true })).rejects.toThrow("Roster changed");
  const reconciled = await command(2, "reconcile_draft", {
    class_id: other, session_id: next.id, revision: 1, draft_revision: 1,
  });
  expect(reconciled.draft.roster.map(r => r.id)).not.toContain(enrollment!.id);
  const edit = {
    class_id: other, revision: 1, title: "Archived practice class", code: "PRACTICE",
    section: "B", term: "Synthetic", operation_id: op(),
  };
  expect(await command(2, "edit_class", edit, "m2")).toEqual(await command(2, "edit_class", edit, "m2"));
  await expect(command(2, "edit_class", { ...edit, operation_id: op() }, "m2")).rejects.toThrow("Class details changed");

  const archive = { class_id: other, revision: 2, operation_id: op() };
  await expect(command(2, "archive_class", archive, "m2")).rejects.toThrow("Publish or cancel draft");
  for (const meeting of [sameDay, next]) {
    await command(2, "cancel", { class_id: other, session_id: meeting.id, revision: 1, reason: "Synthetic archive" });
  }
  const archived = await command(2, "archive_class", archive, "m2");
  expect(await command(2, "archive_class", archive, "m2")).toEqual(archived);
  expect(await command(2, "publish", publish)).toEqual(committed);
  expect(await command(2, "create_invite", inviteInput, "m2")).toEqual(originalInvite);

  expect((await read(2, "classes")).find(r => r.id === other)).toMatchObject({ title: edit.title, pilot_slot: null, revision: 3 });
  expect((await read(3, "classes")).some(r => r.id === other)).toBe(true);
  expect((await read(3, "attendance_records")).filter(r => r.session_id === first.id)).toHaveLength(1);
  expect((await read(2, "attendance_records")).filter(r => r.session_id === first.id)).toHaveLength(2);
  expect((await read(1, "classes")).some(r => r.id === other)).toBe(false);
  expect((await read(5, "join_requests")).find(r => r.id === pending.id)).toMatchObject({ state: "denied" });
  expect((await read(2, "audit_events")).filter(r => r.operation === "archive_class")).toHaveLength(1);
  await expect(command(4, "request_join", { class_id: undefined, token: invite, roster_name: "Rejected" }, "m2")).rejects.toThrow("Invitation unavailable");
  await expect(command(2, "review_join", {
    class_id: undefined, request_id: pending.id, enrollment_id: null, decision: "denied", revision: 2,
  }, "m2")).rejects.toThrow("archived");
  await expect(command(2, "add_roster", { class_id: other, names: ["Rejected"] }, "m2")).rejects.toThrow("archived");
  await expect(command(2, "correct", {
    class_id: other, session_id: first.id, revision: 2,
    enrollment_id: enrollment!.id, mark: "L", reason: "Rejected",
  })).rejects.toThrow("archived");
  const replacement = { class_id: undefined, title: "Replacement", code: "SYN-B", section: "B", term: "Synthetic" };
  expect((await command(2, "create_class", replacement, "m2")).id).not.toBe(other);
  await expect(command(2, "create_class", replacement, "m2")).rejects.toThrow("One pilot class per main beadle");
});


it("supports 20 additional managers, enforces capacity and reuses an archived slot", async () => {
  const managerNumbers = Array.from({ length: 22 }, (_, index) => index + 20);
  for (const user of managerNumbers) {
    const email = `synthetic-capacity-${user}@adnu.edu.ph`;
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
       values($1,$2,now(),'{"provider":"google"}','{}')`,
      [uid(user), email],
    );
    await db.query(
      "insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)",
      [uid(user), JSON.stringify({ email, email_verified: true })],
    );
    await db.query("insert into private.pilot_beadle_permissions(email) values($1)", [email]);
    expect(await asUser(user, "select public.activate_pilot_permission() as enabled"))
      .toEqual([{ enabled: true }]);
  }

  const classInput = {
    class_id: undefined,
    title: "Capacity fixture",
    code: "SYN-CAP",
    section: "A",
    term: "Synthetic",
  };
  await expect(command(3, "create_class", classInput, "m2"))
    .rejects.toThrow("Main-beadle permission required");
  const created = new Map<number, string>();
  for (const user of managerNumbers.slice(0, -1)) {
    const { id } = await command(user, "create_class", classInput, "m2");
    created.set(user, id);
  }
  expect((await db.query(
    "select pilot_slot from public.classes where archived_at is null order by pilot_slot",
  )).rows).toEqual(Array.from({ length: 23 }, (_, index) => ({ pilot_slot: index + 1 })));
  await expect(command(20, "create_class", classInput, "m2"))
    .rejects.toThrow("One pilot class per main beadle");
  await expect(command(41, "create_class", classInput, "m2"))
    .rejects.toThrow("All 23 active class slots are in use");

  const names = Array.from({ length: 25 }, (_, index) => `Synthetic, Student ${index + 1}`);
  for (const [user, classId] of created) {
    await command(user, "add_roster", { class_id: classId, names }, "m2");
    const { session, draft } = await command(user, "create_session", {
      class_id: classId,
      local_date: "2026-11-23",
      scheduled_time: "08:00",
      duration_minutes: 60,
    });
    await command(user, "publish", {
      class_id: classId,
      session_id: session.id,
      revision: session.revision,
      draft_revision: draft.revision,
      roster_revision: draft.roster_revision,
      marks: draft.marks,
      roster_checked: true,
    });
    expect(await read(user, "attendance_records")).toHaveLength(25);
  }
  expect(await read(41, "attendance_records")).toHaveLength(0);

  const archivedId = created.get(20)!;
  const [before] = await asUser(20, "select pilot_slot from public.classes where id=$1", [archivedId]);
  await command(20, "archive_class", { class_id: archivedId, revision: 1 }, "m2");
  const { id: replacementId } = await command(41, "create_class", classInput, "m2");
  expect(await asUser(41, "select pilot_slot from public.classes where id=$1", [replacementId]))
    .toEqual([before]);
}, 90000);
