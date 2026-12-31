// @vitest-environment node
// Real embedded PostgreSQL/RLS verification for V4 Beadles++ release:
// global manager-access closure, single-approval beadle applications,
// fractional units, beadle self-enrollment, reasonless excused absences,
// invoker class_summaries, wrapped auth.uid() policy, and dual upgrade paths.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { AttendanceData, Draft, Meeting } from "../../src/features/attendance/model";
import { PRIVACY_NOTICE_VERSION as NOTICE } from "../../src/features/classes/model";
import type { ClassSummary } from "../../src/features/classes/gateway";

interface M3RpcResult {
  id: string;
  action: string;
  session?: Meeting;
  draft?: Draft;
}

const uid = (n: number) =>
  `88000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const op = () => crypto.randomUUID();

async function initAuthSchema(target: PGlite) {
  await target.exec(`
    create role anon; create role authenticated; create role supabase_auth_admin; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
      raw_app_meta_data jsonb,raw_user_meta_data jsonb,is_anonymous boolean default false,banned_until timestamptz);
    create table auth.identities(id uuid primary key default gen_random_uuid(),provider_id text,
      user_id uuid references auth.users,provider text,identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon;
    grant execute on function auth.uid() to authenticated,anon;
  `);
}

async function seedUsers(target: PGlite, count: number, start = 1) {
  for (let n = start; n <= count; n++) {
    const email = `synthetic-v4-${n}@${n === count ? "other.invalid" : "adnu.edu.ph"}`;
    await target.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
       values($1,$2,now(),'{"provider":"google"}','{}')`,
      [uid(n), email],
    );
    await target.query(
      `insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)`,
      [uid(n), JSON.stringify({ email, email_verified: true })],
    );
  }
}

async function asUser<T = Record<string, unknown>>(
  target: PGlite,
  user: number | null,
  sql: string,
  params: unknown[] = [],
  role = "authenticated",
) {
  return target.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user === null ? "" : uid(user),
    ]);
    return (await tx.query<T>(sql, params)).rows;
  });
}

async function m2(
  target: PGlite,
  user: number,
  action: string,
  input: Record<string, unknown>,
) {
  const rows = await asUser<{ result: Record<string, unknown> }>(
    target,
    user,
    "select public.m2_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

async function m3(
  target: PGlite,
  user: number,
  action: string,
  input: Record<string, unknown>,
) {
  const rows = await asUser<{ result: M3RpcResult }>(
    target,
    user,
    "select public.m3_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

async function migrationFiles() {
  return (await readdir("../backend/supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

describe("V4 Beadles++ release database contracts", () => {
  const db = new PGlite();
  let classManagedBy1: string;
  let classManagedBy2: string;
  let enrollment1InClass2: string;
  let enrollment3InClass1: string;
  let sessionInClass1: string;

  beforeAll(async () => {
    await initAuthSchema(db);
    const files = await migrationFiles();
    for (const file of files) {
      const migration = await readFile(`../backend/supabase/migrations/${file}`, "utf8");
      await db.exec(migration);
      if (file.endsWith("_v4_beadles_release.sql")) await db.exec(migration);
    }

    await seedUsers(db, 7);
    // Pre-approve users 1 and 2 as legacy test beadles
    await db.query(
      "insert into public.pilot_beadles(user_id) values($1),($2)",
      [uid(1), uid(2)],
    );
    await db.query(
      `insert into private.pilot_beadle_permissions(email, claimed_by, claimed_at)
       values ('synthetic-v4-1@adnu.edu.ph', $1, now()), ('synthetic-v4-2@adnu.edu.ph', $2, now())`,
      [uid(1), uid(2)],
    );
  }, 90000);

  afterAll(async () => {
    await db.close();
  });

  it("defaults approvals_open to false and enforces metadata/RLS hardening", async () => {
    // approvals_open starts false
    expect(
      (await asUser<{ open: boolean }>(db, 1, "select public.manager_access_open() as open"))[0]!.open,
    ).toBe(false);
    expect(
      (await asUser<{ ok: boolean }>(db, 1, "select public.activate_pilot_permission() as ok"))[0]!.ok,
    ).toBe(false);

    // Anon cannot call public.manager_access_open() or public.class_summaries()
    await expect(
      asUser(db, null, "select public.manager_access_open()", [], "anon"),
    ).rejects.toThrow();
    await expect(
      asUser(db, null, "select public.class_summaries()", [], "anon"),
    ).rejects.toThrow();

    // Operator helpers are not callable by authenticated or anon
    await expect(
      asUser(db, 1, "select private.set_manager_access_open(true)"),
    ).rejects.toThrow();
    await expect(
      asUser(db, 1, "select private.review_beadle_application($1,'approved')", [op()]),
    ).rejects.toThrow();

    // public.class_summaries() and public.manager_access_open() are security invoker (prosecdef = false)
    const rpcMeta = await db.query<{
      proname: string;
      prosecdef: boolean;
      anon_exec: boolean;
      auth_exec: boolean;
      proconfig: string[];
    }>(`
      select p.proname, p.prosecdef,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
        p.proconfig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('class_summaries', 'manager_access_open')
      order by p.proname
    `);
    expect(rpcMeta.rows).toEqual([
      {
        proname: "class_summaries",
        prosecdef: false,
        anon_exec: false,
        auth_exec: true,
        proconfig: ['search_path=""'],
      },
      {
        proname: "manager_access_open",
        prosecdef: false,
        anon_exec: false,
        auth_exec: true,
        proconfig: ['search_path=""'],
      },
    ]);

    // Verify full check-m4-local.mjs metadata parity on public tables, RPCs, and private functions
    const allTables = await db.query<{ relname: string; rls: boolean; anon_sel: boolean; auth_mut: boolean }>(`
      select c.relname, c.relrowsecurity as rls,
        has_table_privilege('anon', c.oid, 'SELECT') as anon_sel,
        (has_table_privilege('authenticated', c.oid, 'INSERT')
          or has_table_privilege('authenticated', c.oid, 'UPDATE')
          or has_table_privilege('authenticated', c.oid, 'DELETE')
          or has_table_privilege('authenticated', c.oid, 'TRUNCATE')) as auth_mut
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname
    `);
    expect(allTables.rows.map((r) => r.relname)).toEqual([
      "attendance_corrections",
      "attendance_drafts",
      "attendance_records",
      "audit_events",
      "beadle_applications",
      "beadle_contacts",
      "beta_progress_snapshot",
      "class_attendance_contacts",
      "class_capacity_requests",
      "class_consent_attestations",
      "class_invites",
      "class_memberships",
      "class_schedule_patterns",
      "class_sessions",
      "classes",
      "enrollments",
      "join_requests",
      "mutation_receipts",
      "pilot_beadles",
      "privacy_consents",
      "profiles",
      "session_roster",
    ]);
    for (const t of allTables.rows) {
      expect(t.rls).toBe(true);
      expect(t.anon_sel).toBe(false);
      expect(t.auth_mut).toBe(false);
    }

    const allPrivateFns = await db.query<{
      proname: string;
      auth_exec: boolean;
      anon_exec: boolean;
      proconfig: string[];
    }>(`
      select p.proname,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
        p.proconfig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private'
      order by p.proname
    `);
    const expectedCallable = new Set([
      "active_privacy_notice_version",
      "class_is_accessible",
      "decide_beta_application",
      "get_beta_application",
      "operator_overview",
      "review_class_capacity",
      "adjust_class_capacity",
      "submit_beta_feedback",
      "activate_pilot_permission",
      "class_summaries",
      "current_user_is_eligible",
      "m2_command",
      "m2_is_manager",
      "m2_is_member",
      "m3_command",
      "m3_own_enrollment",
      "m3_visible_session",
      "manager_access_open",
      "manager_access_for_caller",
      "v3_class_manager_contacts",
    ]);
    for (const fn of allPrivateFns.rows) {
      expect(fn.anon_exec).toBe(false);
      expect(fn.auth_exec).toBe(expectedCallable.has(fn.proname));
      expect(fn.proconfig).toContain('search_path=""');
    }

    // manager_drafts RLS policy uses wrapped (SELECT auth.uid())
    const draftPolicy = await db.query<{ qual: string }>(`
      select qual from pg_policies
      where schemaname = 'public' and tablename = 'attendance_drafts' and policyname = 'manager_drafts'
    `);
    expect(draftPolicy.rows[0]!.qual).toMatch(/\(\s*SELECT\s+auth\.uid\(\)/i);
  });

  it("allows only the configured verified owner to preview through the closed gate", async () => {
    await db.query("update private.manager_access_config set owner_preview_user_id=$1", [uid(1)]);
    try {
      const gate = "select public.manager_access_open() as open, private.manager_access_open() as public_gate";
      expect(await asUser(db, 1, gate)).toEqual([{ open: true, public_gate: false }]);
      expect(await asUser(db, 2, gate)).toEqual([{ open: false, public_gate: false }]);
      await db.query("update public.pilot_beadles set enabled=false where user_id=$1", [uid(1)]);
      expect(await asUser(db, 1, "select public.activate_pilot_permission() as active"))
        .toEqual([{ active: false }]);
    } finally {
      await db.query("update public.pilot_beadles set enabled=true where user_id=$1", [uid(1)]);
      await db.exec("update private.manager_access_config set owner_preview_user_id=null");
    }
  });

  it("blocks closed managers from managed classes while preserving their student access in other classes", async () => {
    // Temporarily open approvals to create classes, a draft, a published session, and cross-enrollment
    await db.query("select private.set_manager_access_open(true)");
    await db.query("select private.set_class_capacity_controls(p_creation_open => true)");

    const v5Meta = {
      term_start_month: "2026-08",
      term_end_month: "2026-12",
      consent_attested: true,
      notice_version: NOTICE,
    };

    const c1 = await m2(db, 1, "create_class", {
      ...v5Meta,
      title: "Discrete Math",
      code: "CSMC101",
      section: "A",
      semester: "first",
      school_year: "2026-2027",
      units: 1.5,
      patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
      names: ["Reyes, Mara", "Santos, Lino"],
      beadle_name: "Cruz, Beadle One",
      verified: true,
    });
    classManagedBy1 = c1.id as string;

    const c2 = await m2(db, 2, "create_class", {
      ...v5Meta,
      title: "Operating Systems",
      code: "CSMC302",
      section: "B",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      patterns: [{ weekdays: [2, 4], start_time: "13:00", end_time: "14:30" }],
      names: ["Cruz, Beadle One", "Diaz, Tomas"],
      verified: true,
    });
    classManagedBy2 = c2.id as string;

    // Enroll User 1 as a STUDENT in Class 2 (managed by User 2)
    await m2(db, 1, "accept_privacy", { notice_version: NOTICE });
    const inv2 = await m2(db, 2, "create_invite", {
      class_id: classManagedBy2,
      token: "a".repeat(64),
      expires_hours: 24,
    });
    expect(inv2.id).toBeTruthy();
    const req1 = await m2(db, 1, "request_join", {
      token: "a".repeat(64),
      roster_name: "Cruz, Beadle One",
    });
    const c2Enrollments = await asUser<{ id: string; roster_name: string }>(
      db,
      2,
      "select id, roster_name from public.enrollments where class_id = $1 order by roster_name",
      [classManagedBy2],
    );
    enrollment1InClass2 = c2Enrollments.find((e) => e.roster_name === "Cruz, Beadle One")!.id;
    await m2(db, 2, "review_join", {
      request_id: req1.id,
      enrollment_id: enrollment1InClass2,
      decision: "approved",
      revision: 1,
    });

    // Publish one session in Class 2 so User 1 has student attendance data
    const s2 = await m3(db, 2, "create_session", {
      class_id: classManagedBy2,
      local_date: "2026-11-24",
      modality: "f2f",
    });
    await m3(db, 2, "publish", {
      class_id: classManagedBy2,
      session_id: s2.id,
      revision: s2.session!.revision,
      draft_revision: s2.draft!.revision,
      roster_revision: s2.draft!.roster_revision,
      marks: s2.draft!.marks,
      roster_checked: true,
    });

    // Enroll User 3 as a student in Class 1 and create a draft session in Class 1
    const c1Enrollments = await asUser<{ id: string; roster_name: string }>(
      db,
      1,
      "select id, roster_name from public.enrollments where class_id = $1 order by roster_name",
      [classManagedBy1],
    );
    enrollment3InClass1 = c1Enrollments.find((e) => e.roster_name === "Reyes, Mara")!.id;
    await m2(db, 1, "create_invite", {
      class_id: classManagedBy1,
      token: "b".repeat(64),
      expires_hours: 24,
    });
    await m2(db, 3, "accept_privacy", { notice_version: NOTICE });
    const req3 = await m2(db, 3, "request_join", {
      token: "b".repeat(64),
      roster_name: "Reyes, Mara",
    });
    await m2(db, 1, "review_join", {
      request_id: req3.id,
      enrollment_id: enrollment3InClass1,
      decision: "approved",
      revision: 1,
    });
    const draftInClass1 = await m3(db, 1, "create_session", {
      class_id: classManagedBy1,
      local_date: "2026-11-23",
      modality: "f2f",
    });
    sessionInClass1 = draftInClass1.id;

    // Now CLOSE manager access globally
    await db.query("select private.set_manager_access_open(false)");

    // User 1 (approved beadle) gets activate_pilot_permission() = false
    expect(
      (await asUser<{ ok: boolean }>(db, 1, "select public.activate_pilot_permission() as ok"))[0]!.ok,
    ).toBe(false);

    // User 1's class_summaries() OMITS Class 1 (managed) but KEEPS Class 2 (student)!
    const summaries1 = (
      await asUser<{ result: ClassSummary[] }>(db, 1, "select public.class_summaries() as result")
    )[0]!.result;
    expect(summaries1).toEqual([
      {
        class_id: classManagedBy2,
        role: "student",
        student_count: null,
        pending_requests: null,
        present: 1,
        absent: 0,
        late: 0,
      },
    ]);

    // Direct reads on Class 1 (managed) are blocked for User 1
    expect(
      await asUser(db, 1, "select id from public.classes where id = $1", [classManagedBy1]),
    ).toEqual([]);
    expect(
      await asUser(db, 1, "select id from public.enrollments where class_id = $1", [classManagedBy1]),
    ).toEqual([]);
    expect(
      await asUser(db, 1, "select session_id from public.attendance_drafts where class_id = $1", [classManagedBy1]),
    ).toEqual([]);
    const ws1Closed = (
      await asUser<{ result: AttendanceData }>(db, 1, "select public.m3_workspace($1) as result", [classManagedBy1])
    )[0]!.result;
    expect(ws1Closed.sessions).toEqual([]);
    expect(ws1Closed.drafts).toEqual([]);
    expect(ws1Closed.enrollments).toEqual([]);

    // Direct reads on Class 2 (student) STILL work completely for User 1
    expect(
      await asUser(db, 1, "select id from public.classes where id = $1", [classManagedBy2]),
    ).toHaveLength(1);
    expect(
      await asUser(db, 1, "select id from public.enrollments where class_id = $1", [classManagedBy2]),
    ).toHaveLength(1);
    const ws2Student = (
      await asUser<{ result: AttendanceData }>(db, 1, "select public.m3_workspace($1) as result", [classManagedBy2])
    )[0]!.result;
    expect(ws2Student.records).toHaveLength(1);

    // Manager writes on m2_command and m3_command are denied while closed
    await expect(
      m2(db, 1, "create_class", {
        title: "Blocked Class",
        code: "BLK101",
        section: "A",
        term: "First semester 2026-2027",
      }),
    ).rejects.toThrow("Beadle approvals are currently closed during review.");
    await expect(
      m2(db, 1, "set_contacts", {
        contacts: [{ kind: "email", value: "b1@adnu.edu.ph", visible: true }],
      }),
    ).rejects.toThrow("Beadle approvals are currently closed during review.");
    await expect(
      m2(db, 1, "add_roster", {
        class_id: classManagedBy1,
        names: ["New, Student"],
      }),
    ).rejects.toThrow("Class management permission required.");
    await expect(
      m3(db, 1, "create_session", {
        class_id: classManagedBy1,
        local_date: "2026-11-25",
        modality: "f2f",
      }),
    ).rejects.toThrow("Main-beadle permission required.");
  });

  it("handles submit_beadle_application validation, idempotency, privacy consent, audit, and RLS", async () => {
    // Reject unknown keys (e.g. roster, excuse, status)
    await expect(
      m2(db, 4, "submit_beadle_application", {
        applicant_name: "Applicant Four",
        notice_version: "2026-11-28",
        roster: ["Should not be allowed"],
      }),
    ).rejects.toThrow("Unexpected command fields.");

    // Reject empty/overlong name and overlong referral_source
    await expect(
      m2(db, 4, "submit_beadle_application", {
        applicant_name: "   ",
        notice_version: NOTICE,
      }),
    ).rejects.toThrow("Enter your full name.");
    await expect(
      m2(db, 4, "submit_beadle_application", {
        applicant_name: "Applicant Four",
        referral_source: "x".repeat(201),
        notice_version: NOTICE,
      }),
    ).rejects.toThrow("Referral note must be 200 characters or fewer.");

    // Submit with exact operation_id retry idempotency
    const appOp = op();
    const payload = {
      operation_id: appOp,
      applicant_name: "  Applicant Four  ",
      referral_source: "  Referred by department chair  ",
      notice_version: NOTICE,
    };
    const intakeStatus = "select public.beadle_applications_open() as open";
    expect(await asUser(db, null, intakeStatus, [], "anon")).toEqual([{ open: false }]);
    await expect(
      asUser(db, 4, "update private.beadle_application_intake set is_open = true"),
    ).rejects.toThrow("permission denied");
    await expect(m2(db, 4, "submit_beadle_application", payload)).rejects.toThrow(
      "Early access applications are currently closed.",
    );
    expect(await asUser(db, 4, "select id from public.beadle_applications")).toEqual([]);

    await db.exec("update private.beadle_application_intake set is_open = true");
    expect(await asUser(db, null, intakeStatus, [], "anon")).toEqual([{ open: true }]);
    const submitted = await m2(db, 4, "submit_beadle_application", payload);
    expect(submitted.state).toBe("pending");
    expect(submitted.id).toBeTruthy();
    await db.exec("update private.beadle_application_intake set is_open = false");
    expect(await m2(db, 4, "submit_beadle_application", payload)).toEqual(submitted);
    await db.exec("update private.beadle_application_intake set is_open = true");

    // Duplicate submission with new operation_id rejected cleanly
    await expect(
      m2(db, 4, "submit_beadle_application", {
        applicant_name: "Applicant Four Again",
        notice_version: NOTICE,
      }),
    ).rejects.toThrow("Application already submitted.");

    // Prefilled applicant_email from auth.users + owner-only RLS
    const ownRows = await asUser<{
      id: string;
      applicant_email: string;
      applicant_name: string;
      referral_source: string | null;
      status: string;
      notice_version: string;
    }>(
      db,
      4,
      "select id, applicant_email, applicant_name, referral_source, status, notice_version from public.beadle_applications",
    );
    expect(ownRows).toEqual([
      {
        id: submitted.id,
        applicant_email: "synthetic-v4-4@adnu.edu.ph",
        applicant_name: "Applicant Four",
        referral_source: "Referred by department chair",
        status: "pending",
        notice_version: NOTICE,
      },
    ]);

    // Other authenticated users see 0 rows; anon cannot read; direct writes forbidden
    expect(await asUser(db, 5, "select id from public.beadle_applications")).toEqual([]);
    await expect(
      asUser(db, null, "select id from public.beadle_applications", [], "anon"),
    ).rejects.toThrow();
    await expect(
      asUser(db, 4, "delete from public.beadle_applications"),
    ).rejects.toThrow();

    // Privacy consent upserted & audit event recorded with class_id = null and operation = 'm2_submit_beadle_application'
    expect(
      await asUser<{ notice_version: string }>(
        db,
        4,
        "select notice_version from public.privacy_consents",
      ),
    ).toEqual([{ notice_version: NOTICE }]);
    const audit = await db.query<{ class_id: string | null; operation: string; entity_id: string }>(
      "select class_id, operation, entity_id from public.audit_events where operation = 'm2_submit_beadle_application' and actor_id = $1",
      [uid(4)],
    );
    expect(audit.rows).toEqual([
      {
        class_id: null,
        operation: "m2_submit_beadle_application",
        entity_id: submitted.id,
      },
    ]);
  });

  it("disables old test approvals on open and grants one-approval beadle access immediately", async () => {
    // Also submit an application for User 5 to test denial
    const app5 = await m2(db, 5, "submit_beadle_application", {
      applicant_name: "Applicant Five",
      referral_source: null,
      notice_version: NOTICE,
    });

    // Open approvals while disabling existing old test approvals (users 1 and 2)
    const opened = await db.query<{ result: { approvals_open: boolean; disabled_existing_approvals: number } }>(
      "select private.set_manager_access_open(true, true) as result",
    );
    expect(opened.rows[0]!.result).toEqual({
      approvals_open: true,
      disabled_existing_approvals: 2,
    });

    // Old test user 1 stays disabled even after calling activate_pilot_permission()
    expect(
      (await asUser<{ ok: boolean }>(db, 1, "select public.activate_pilot_permission() as ok"))[0]!.ok,
    ).toBe(false);
    await expect(
      m2(db, 1, "create_class", {
        title: "Old Test User Blocked",
        code: "OLD101",
        section: "A",
        term: "First semester 2026-2027",
        term_start_month: "2026-08",
        term_end_month: "2026-12",
        consent_attested: true,
        notice_version: NOTICE,
      }),
    ).rejects.toThrow("Main-beadle permission required.");

    // Approve User 4's application in ONE step
    const [app4Row] = (
      await db.query<{ id: string }>(
        "select id from public.beadle_applications where user_id = $1",
        [uid(4)],
      )
    ).rows;
    const review4 = await db.query<{ result: Record<string, unknown> }>(
      "select private.review_beadle_application($1, 'approved', 'Verified beadle') as result",
      [app4Row!.id],
    );
    expect(review4.rows[0]!.result).toMatchObject({
      id: app4Row!.id,
      user_id: uid(4),
      status: "approved",
      approvals_open: true,
    });

    // User 4 immediately has manager access with NO second approval step
    expect(
      (await asUser<{ ok: boolean }>(db, 4, "select public.activate_pilot_permission() as ok"))[0]!.ok,
    ).toBe(true);
    const createdBy4 = await m2(db, 4, "create_class", {
      title: "Calculus Lab",
      code: "MATH101L",
      section: "Z1",
      semester: "first",
      school_year: "2026-2027",
      units: 1.5,
      patterns: [{ weekdays: [1, 3], start_time: "08:00", end_time: "09:30" }],
      names: ["Alpha, One", "Beta, Two"],
      beadle_name: "Four, Applicant",
      verified: true,
      term_start_month: "2026-08",
      term_end_month: "2026-12",
      consent_attested: true,
      notice_version: NOTICE,
    });
    expect(createdBy4.id).toBeTruthy();

    // Deny User 5's application -> stays non-beadle
    await db.query(
      "select private.review_beadle_application($1, 'denied', 'Not assigned as class beadle')",
      [app5.id],
    );
    expect(
      (await asUser<{ ok: boolean }>(db, 5, "select public.activate_pilot_permission() as ok"))[0]!.ok,
    ).toBe(false);
  });

  it("enforces reasonless excuse_absence, clears on correction away from A, and omits excuse_reason in m3_workspace", async () => {
    // Re-enable User 1 so we can finish testing Class 1's session
    await db.query("update public.pilot_beadles set enabled = true where user_id = $1", [uid(1)]);

    // Publish sessionInClass1 with enrollment3InClass1 = A and others = P
    const wsDraft = (
      await asUser<{ result: AttendanceData }>(db, 1, "select public.m3_workspace($1) as result", [classManagedBy1])
    )[0]!.result;
    const s = wsDraft.sessions.find((x) => x.id === sessionInClass1)!;
    const d = wsDraft.drafts.find((x) => x.session_id === sessionInClass1)!;
    const otherEnrollment = d.roster.find((r) => r.id !== enrollment3InClass1)!.id;
    const published = await m3(db, 1, "publish", {
      class_id: classManagedBy1,
      session_id: sessionInClass1,
      revision: s.revision,
      draft_revision: d.revision,
      roster_revision: d.roster_revision,
      marks: { ...d.marks, [enrollment3InClass1]: "A", [otherEnrollment]: "P" },
      roster_checked: true,
    });

    // Rejects reason key
    await expect(
      m3(db, 1, "excuse_absence", {
        class_id: classManagedBy1,
        session_id: sessionInClass1,
        revision: published.session!.revision,
        enrollment_id: enrollment3InClass1,
        excused: true,
        reason: "Medical certificate",
      }),
    ).rejects.toThrow("Invalid attendance input");

    // Rejects excused=true on Present record
    await expect(
      m3(db, 1, "excuse_absence", {
        class_id: classManagedBy1,
        session_id: sessionInClass1,
        revision: published.session!.revision,
        enrollment_id: otherEnrollment,
        excused: true,
      }),
    ).rejects.toThrow("Only an Absent record");

    // Reasonless excuse_absence succeeds
    const excusedRes = await m3(db, 1, "excuse_absence", {
      class_id: classManagedBy1,
      session_id: sessionInClass1,
      revision: published.session!.revision,
      enrollment_id: enrollment3InClass1,
      excused: true,
    });

    // Both manager and student m3_workspace omit excuse_reason
    for (const user of [1, 3]) {
      const ws = (
        await asUser<{ result: AttendanceData }>(db, user, "select public.m3_workspace($1) as result", [classManagedBy1])
      )[0]!.result;
      const rec = ws.records.find(
        (r) => r.session_id === sessionInClass1 && r.enrollment_id === enrollment3InClass1,
      )!;
      expect(rec).toMatchObject({ mark: "A", excused: true });
      expect("excuse_reason" in rec).toBe(false);
    }

    // Correct away from A -> P clears excused = false and audits excused change without reason
    const corrected = await m3(db, 1, "correct", {
      class_id: classManagedBy1,
      session_id: sessionInClass1,
      revision: excusedRes.session!.revision,
      enrollment_id: enrollment3InClass1,
      mark: "P",
      reason: "Student arrived during roll call check",
    });
    const wsAfter = (
      await asUser<{ result: AttendanceData }>(db, 1, "select public.m3_workspace($1) as result", [classManagedBy1])
    )[0]!.result;
    const recAfter = wsAfter.records.find(
      (r) => r.session_id === sessionInClass1 && r.enrollment_id === enrollment3InClass1,
    )!;
    expect(recAfter).toMatchObject({ mark: "P", excused: false });

    const correctAudit = await db.query<{ details: unknown }>(
      "select details from public.audit_events where operation = 'm3_correct' and entity_id = $1 order by created_at desc limit 1",
      [sessionInClass1],
    );
    expect(correctAudit.rows[0]!.details).toEqual({
      enrollment_id: enrollment3InClass1,
      revision: corrected.session!.revision,
      before: { excused: true },
      after: { excused: false },
    });
  });

  it("limits beta review to the verified operator and preserves gate, queue and permission consistency", async () => {
    await seedUsers(db, 14, 8);
    await db.query(
      "update private.beta_settings set operator_user_id=$1, operator_email='synthetic-v4-8@adnu.edu.ph'",
      [uid(8)],
    );
    await db.exec("update private.privacy_policy_config set active_notice_version='synthetic-email-v1' where id");
    await db.exec("select private.set_manager_access_open(false)");

    // Operator-only mode (default applicant_emails_enabled = false): only operator alert queues, no applicant replies.
    const operatorOnlyApp = (await asUser<{ result: { id: string } }>(db, 12,
      "select public.m2_command('submit_beadle_application',$1::jsonb) as result",
      [JSON.stringify({ operation_id: op(), applicant_name: "Manual Reply Tester", referral_source: "Class GC", notice_version: "synthetic-email-v1" })],
    ))[0]!.result;
    const queue = (id: string) => db.query<{ kind: string }>(
      "select kind from private.beta_email_queue where application_id=$1 order by kind", [id],
    ).then(({ rows }) => rows.map((row) => row.kind));
    expect(await queue(operatorOnlyApp.id)).toEqual(["operator"]);
    await asUser(db, 8, "select public.decide_beta_application($1,'denied')", [operatorOnlyApp.id]);
    expect(await queue(operatorOnlyApp.id)).toEqual(["operator"]);

    // In-app feedback works for all eligible users (students and beadles), enforces validation, idempotency, and daily cap.
    await expect(asUser(db, null, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
      operation_id: op(), category: "general", message: "Anonymous feedback should fail", notice_version: "synthetic-email-v1",
    })], "anon")).rejects.toThrow();
    await expect(asUser(db, 14, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
      operation_id: op(), category: "general", message: "Non-adnu account should fail", notice_version: "synthetic-email-v1",
    })])).rejects.toThrow("University Google access required.");
    await expect(asUser(db, 13, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
      operation_id: op(), category: "bug", message: "Too short", notice_version: "synthetic-email-v1",
    })])).rejects.toThrow("Enter between 10 and 2,000 characters of feedback.");
    for (const badRating of [0, 6, 3.5, "5"]) {
      await expect(asUser(db, 13, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
        operation_id: op(), category: "general", rating: badRating, message: "Valid message length with invalid star rating.", notice_version: "synthetic-email-v1",
      })])).rejects.toThrow("Choose a rating from 1 to 5 stars.");
    }

    const feedbackOp = op();
    const feedbackPayload = {
      operation_id: feedbackOp,
      category: "bug",
      rating: 5,
      context_note: "Mobile Chrome, Classes page",
      message: "The feedback button should reach John's inbox cleanly.",
      notice_version: "synthetic-email-v1",
    };
    const fbFirst = (await asUser<{ result: { id: string; state: string } }>(
      db, 13, "select public.submit_beta_feedback($1::jsonb) as result", [JSON.stringify(feedbackPayload)],
    ))[0]!.result;
    expect(fbFirst.state).toBe("queued");
    // Replaying exact operation_id returns same receipt without duplicating row or email job.
    const fbReplay = (await asUser<{ result: { id: string; state: string } }>(
      db, 13, "select public.submit_beta_feedback($1::jsonb) as result", [JSON.stringify(feedbackPayload)],
    ))[0]!.result;
    expect(fbReplay).toEqual(fbFirst);
    await expect(asUser(db, 13, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
      ...feedbackPayload, message: "Different message with same operation ID",
    })])).rejects.toThrow("Operation ID already used for different input.");
    await expect(asUser(db, 13, "select * from private.beta_feedback")).rejects.toThrow();

    // Daily rate limit caps each user at 5 feedback messages per 24 hours.
    for (let i = 2; i <= 5; i++) {
      await asUser(db, 13, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
        operation_id: op(), category: "suggestion", rating: i === 2 ? 4 : null, message: `Feedback message number ${i} for rate limit test.`, notice_version: "synthetic-email-v1",
      })]);
    }
    await expect(asUser(db, 13, "select public.submit_beta_feedback($1::jsonb)", [JSON.stringify({
      operation_id: op(), category: "general", message: "Sixth message within 24 hours should be blocked.", notice_version: "synthetic-email-v1",
    })])).rejects.toThrow("Daily feedback limit reached");

    // Claim feedback job once notice version is configured, while operator-only mode is still active.
    await db.exec(`
      update private.beta_settings set email_notice_version='synthetic-email-v1';
      update private.beta_email_queue set next_attempt_at=now()+interval '1 day';
    `);
    await db.query("update private.beta_email_queue set next_attempt_at=now() where feedback_id=$1", [fbFirst.id]);
    const claimedFeedback = (await asUser<{ job: Record<string, unknown> }>(
      db, null, "select public.claim_beta_email() as job", [], "service_role",
    ))[0]!.job;
    expect(claimedFeedback).toMatchObject({
      kind: "feedback",
      feedbackId: fbFirst.id,
      recipient: "synthetic-v4-8@adnu.edu.ph",
      senderEmail: "synthetic-v4-13@adnu.edu.ph",
      category: "bug",
      rating: 5,
      contextNote: "Mobile Chrome, Classes page",
      message: "The feedback button should reach John's inbox cleanly.",
    });
    await db.exec("update private.beta_settings set email_notice_version=null, applicant_emails_enabled=true;");

    const input = {
      operation_id: op(),
      applicant_name: "Fictional Tester",
      notice_version: "synthetic-email-v1",
    };
    const submit = async (user: number) => (await asUser<{ result: { id: string } }>(db, user,
      "select public.m2_command('submit_beadle_application',$1::jsonb) as result", [JSON.stringify(input)]))[0]!.result;
    const [paused, decline, ready] = await Promise.all([submit(9), submit(10), submit(11)]);
    expect(await submit(9)).toMatchObject({ id: paused.id });
    expect(await queue(paused.id)).toEqual(["operator", "receipt"]);
    expect(await asUser(db, null, "select public.claim_beta_email()", [], "service_role"))
      .toEqual([{ claim_beta_email: null }]);
    const review = (user: number | null, sql: string, id = paused.id) =>
      asUser(db, user, sql, [id], user === null ? "anon" : "authenticated");
    const read = "select public.get_beta_application($1) as app";
    const approve = "select public.decide_beta_application($1,'approved')";
    for (const actor of [null, 1, 9]) {
      await expect(review(actor, read)).rejects.toThrow();
      await expect(review(actor, approve)).rejects.toThrow();
    }
    await db.query("update auth.identities set identity_data=identity_data || '{\"email_verified\":false}' where user_id=$1", [uid(8)]);
    await expect(review(8, read)).rejects.toThrow("Operator access required");
    await db.query("update auth.identities set identity_data=identity_data || '{\"email_verified\":true}' where user_id=$1", [uid(8)]);
    expect(await review(8, read)).toEqual([{ app: {
      applicant_email: "synthetic-v4-9@adnu.edu.ph", applicant_name: "Fictional Tester",
      referral_source: null, submitted_at: expect.any(String), status: "pending",
    } }]);
    expect(await queue(paused.id)).toEqual(["operator", "receipt"]);

    await review(8, approve);
    await expect(review(8, "select public.decide_beta_application($1,'denied')")).rejects.toThrow("no longer pending");
    await review(8, "select public.decide_beta_application($1,'denied')", decline.id);
    expect(await queue(paused.id)).toEqual(["operator", "paused", "receipt"]);
    expect(await queue(decline.id)).toEqual(["declined", "operator", "receipt"]);
    expect(await asUser(db, 9, "select status from public.beadle_applications")).toEqual([{ status: "approved" }]);
    expect(await asUser(db, 9, "select enabled from public.pilot_beadles")).toEqual([{ enabled: true }]);
    expect(await asUser(db, 9, "select public.activate_pilot_permission() as active")).toEqual([{ active: false }]);
    expect(await asUser(db, 10, "select status from public.beadle_applications")).toEqual([{ status: "denied" }]);
    expect(await asUser(db, 10, "select enabled from public.pilot_beadles")).toEqual([]);
    await db.exec("select private.set_manager_access_open(true)");
    await review(8, approve, ready.id);
    expect(await queue(ready.id)).toEqual(["operator", "ready", "receipt"]);
    expect(await asUser(db, 11, "select public.activate_pilot_permission() as active")).toEqual([{ active: true }]);

    // A crashed claim can be retried with the same key, but stale workers cannot finish it.
    await db.exec(`
      update private.beta_settings set email_notice_version='synthetic-email-v1';
      update private.beta_email_queue set next_attempt_at=now()+interval '1 day';
    `);
    const eligible = (id: string, kind: string) => db.query(
      "update private.beta_email_queue set next_attempt_at=now() where application_id=$1 and kind=$2", [id, kind]);
    const claim = async () => (await asUser<{ job: { id: string; attempt: number } }>(db, null,
      "select public.claim_beta_email() as job", [], "service_role"))[0]!.job;
    await eligible(ready.id, "ready");
    const first = await claim();
    expect(first).toMatchObject({ attempt: 1, kind: "ready", recipient: "synthetic-v4-11@adnu.edu.ph" });
    expect(await claim()).toBeNull();
    await eligible(ready.id, "ready");
    expect(await claim()).toMatchObject({ id: first.id, attempt: 2 });
    const finish = (attempt: number, outcome: string) => asUser(db, null,
      "select public.finish_beta_email($1,$2,$3,null) as ok", [first.id, attempt, outcome], "service_role");
    expect(await finish(1, "rejected")).toEqual([{ ok: false }]);
    expect(await finish(2, "uncertain")).toEqual([{ ok: true }]);
    await db.query(
      "update private.beta_email_queue set next_attempt_at=now(),first_attempt_at=now()-interval '24 hours' where id=$1",
      [first.id],
    );
    expect(await claim()).toEqual({ skipped: true });
    expect((await db.query("select state,last_outcome from private.beta_email_queue where id=$1", [first.id])).rows)
      .toEqual([{ state: "needs_review", last_outcome: "retry_window_closed" }]);
    expect(await asUser(db, 11, "select status from public.beadle_applications")).toEqual([{ status: "approved" }]);
    expect(await asUser(db, 11, "select public.activate_pilot_permission() as active")).toEqual([{ active: true }]);

    await eligible(paused.id, "operator");
    expect(await claim()).toMatchObject({ kind: "operator", recipient: "synthetic-v4-8@adnu.edu.ph", firstName: null });
    await eligible(paused.id, "paused");
    expect(await claim()).toMatchObject({ kind: "paused", firstName: "Fictional" });
    await db.query(`
      update private.beta_email_queue set attempts=4, first_attempt_at=now() - interval '15 minutes'
      where application_id=$1 and kind='declined'
    `, [decline.id]);
    await eligible(decline.id, "declined");
    const lastAttempt = await claim();
    expect(lastAttempt).toMatchObject({ kind: "declined", attempt: 5 });
    expect(await asUser(db, null, "select public.finish_beta_email($1,5,'rate_limited',null) as ok",
      [lastAttempt.id], "service_role")).toEqual([{ ok: true }]);
    await eligible(decline.id, "declined");
    expect(await claim()).toBeNull();
    expect((await db.query("select state from private.beta_email_queue where id=$1", [lastAttempt.id])).rows)
      .toEqual([{ state: "failed" }]);
    expect(await asUser(db, 10, "select status from public.beadle_applications")).toEqual([{ status: "denied" }]);
    expect(await asUser(db, 10, "select enabled from public.pilot_beadles")).toEqual([]);
    await expect(asUser(db, 8, "select public.claim_beta_email()")).rejects.toThrow();
    await expect(asUser(db, 8, "select * from private.beta_email_queue")).rejects.toThrow();

    // Approval totals include application-backed enabled approvals and omit legacy, excluded, and revoked accounts.
    const snapshot = "select approved_testers,practice_sessions_published,improvements_shipped,feedback_rating_avg,feedback_rating_count,updated_at from public.beta_progress_snapshot";
    // The public progress panel was retired, so visitors can no longer read the snapshot.
    const readSnapshot = async () => (await db.query(snapshot)).rows;
    await expect(asUser(db, null, snapshot, [], "anon")).rejects.toThrow(/permission denied/);
    expect(await readSnapshot()).toEqual([]);
    await db.query(`
      update private.beta_settings set progress_started=true, practice_sessions_published=6,
        improvements_shipped=2, excluded_application_ids=array[$1::uuid]
    `, [paused.id]);
    await db.exec("select private.refresh_beta_progress()");
    expect(await readSnapshot()).toEqual([{
      approved_testers: 2, practice_sessions_published: 6, improvements_shipped: 2,
      feedback_rating_avg: "4.5", feedback_rating_count: 2, updated_at: expect.any(Date),
    }]); // Previously approved user 4 and ready user 11; 5 + 4 ratings average 4.5.
    await db.query("update public.pilot_beadles set enabled=false where user_id=$1", [uid(11)]);
    await db.exec("update private.beta_settings set improvements_shipped=3; select private.refresh_beta_progress()");
    const last = await readSnapshot();
    expect(last[0]).toMatchObject({ approved_testers: 1, improvements_shipped: 3 });
    await expect(db.transaction(async (tx) => {
      await tx.exec(`
        create function pg_temp.fail_refresh() returns trigger language plpgsql as
          $$ begin raise exception 'Synthetic refresh failure'; end; $$;
        create trigger fail_refresh before update on public.beta_progress_snapshot
          for each row execute function pg_temp.fail_refresh();
        update private.beta_settings set improvements_shipped=4;
      `);
      await tx.exec("select private.refresh_beta_progress()");
    })).rejects.toThrow("Synthetic refresh failure");
    expect(await readSnapshot()).toEqual(last);
    for (const sql of [
      "select id from public.beta_progress_snapshot",
      "update public.beta_progress_snapshot set improvements_shipped=99",
      "select * from private.beta_settings",
      "select * from public.beadle_applications",
    ]) await expect(asUser(db, null, sql, [], "anon")).rejects.toThrow();
  });

  it("upgrades cleanly from dirty V3 staging schema while preserving historical excuse_reason in DB and hiding it in m3_workspace", async () => {
    const dirtyDb = new PGlite();
    try {
      await initAuthSchema(dirtyDb);
      const files = await migrationFiles();
      const v4File = files.find((f) => f.endsWith("_v4_beadles_release.sql"))!;
      for (const file of files.filter((f) => f < v4File)) {
        await dirtyDb.exec(
          await readFile(`../backend/supabase/migrations/${file}`, "utf8"),
        );
      }

      // Simulate Path B (dirty staging tree) before V4 runs:
      // units already numeric(3,1), attendance_records already has excused + excuse_reason + reason-requiring constraint
      await dirtyDb.exec(`
        alter table public.classes
          drop constraint if exists classes_units_check,
          alter column units type numeric(3,1) using units::numeric(3,1),
          add constraint classes_units_check check (units >= 0.5 and units <= 12);
        alter table public.attendance_records
          add column excused boolean not null default false,
          add column excuse_reason text check (excuse_reason is null or length(btrim(excuse_reason)) between 1 and 500),
          add constraint attendance_excuse_requires_absent check (not excused or (mark = 'A' and excuse_reason is not null));
      `);

      await seedUsers(dirtyDb, 3);
      await dirtyDb.query("insert into public.pilot_beadles(user_id) values($1)", [uid(1)]);

      // Create a class + published session with a historical excused absence & excuse_reason
      const created = await m2(dirtyDb, 1, "create_class", {
        title: "Staging Class",
        code: "STG101",
        section: "A",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [{ weekdays: [1], start_time: "09:00", end_time: "10:00" }],
        names: ["Historical, Student"],
        verified: true,
      });
      const cid = created.id as string;
      const sess = await m3(dirtyDb, 1, "create_session", {
        class_id: cid,
        local_date: "2026-11-23",
        modality: "f2f",
      });
      const eid = sess.draft!.roster[0]!.id;
      await m3(dirtyDb, 1, "publish", {
        class_id: cid,
        session_id: sess.id,
        revision: sess.session!.revision,
        draft_revision: sess.draft!.revision,
        roster_revision: sess.draft!.roster_revision,
        marks: { [eid]: "A" },
        roster_checked: true,
      });
      await dirtyDb.query(
        "update public.attendance_records set excused = true, excuse_reason = 'Historical staging note' where session_id = $1 and enrollment_id = $2",
        [sess.id, eid],
      );

      // Apply V4 migration on top of dirty staging schema
      await dirtyDb.exec(
        await readFile(`../backend/supabase/migrations/${v4File}`, "utf8"),
      );

      // Historical excuse_reason is preserved intact in the table column
      const raw = await dirtyDb.query<{ excused: boolean; excuse_reason: string | null }>(
        "select excused, excuse_reason from public.attendance_records where session_id = $1 and enrollment_id = $2",
        [sess.id, eid],
      );
      expect(raw.rows[0]).toEqual({
        excused: true,
        excuse_reason: "Historical staging note",
      });

      // Open approvals and verify m3_workspace hides excuse_reason while returning excused: true
      await dirtyDb.query("select private.set_manager_access_open(true)");
      const ws = (
        await asUser<{ result: AttendanceData }>(dirtyDb, 1, "select public.m3_workspace($1) as result", [cid])
      )[0]!.result;
      expect(ws.records[0]).toMatchObject({ mark: "A", excused: true });
      expect("excuse_reason" in ws.records[0]!).toBe(false);

      // Reasonless excuse_absence works on the upgraded dirty schema too
      const [curSess] = await asUser<{ revision: number }>(
        dirtyDb,
        1,
        "select revision from public.class_sessions where id = $1",
        [sess.id],
      );
      await m3(dirtyDb, 1, "excuse_absence", {
        class_id: cid,
        session_id: sess.id,
        revision: curSess!.revision,
        enrollment_id: eid,
        excused: false,
      });
      const cleared = await dirtyDb.query<{ excused: boolean; excuse_reason: string | null }>(
        "select excused, excuse_reason from public.attendance_records where session_id = $1 and enrollment_id = $2",
        [sess.id, eid],
      );
      expect(cleared.rows[0]).toEqual({ excused: false, excuse_reason: null });
    } finally {
      await dirtyDb.close();
    }
  }, 90000);
});
