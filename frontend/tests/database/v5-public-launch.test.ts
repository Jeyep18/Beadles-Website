// @vitest-environment node
// Real embedded PostgreSQL/RLS verification for V5 public launch controls:
// pre-entry consent attestations across current & legacy write paths, active notice enforcement,
// semester retention (Dec->Mar, leap years, cross-Dec), owner month correction, bounded expiry purge,
// legacy synthetic_beta preservation, withdrawal unlinking, single-student erasure,
// post-restore blocking & tombstone reapplication, and preserved M3 publication/retry/correction invariants.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AttendanceData, Draft, Meeting } from "../../src/features/attendance/model";
import type { ClassSummary } from "../../src/features/classes/gateway";

interface M3RpcResult {
  id: string;
  action: string;
  session?: Meeting;
  draft?: Draft;
}

const V5_NOTICE = "2026-12-02";
const uid = (n: number) =>
  `99000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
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

async function seedUsers(target: PGlite, count: number) {
  for (let n = 1; n <= count; n++) {
    const email = `synthetic-v5-${n}@adnu.edu.ph`;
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

describe("V5 public launch controls (real embedded PostgreSQL/RLS)", () => {
  const db = new PGlite();
  let legacyBetaClassId: string;
  let realClassId: string;
  let independentClassId: string;
  let student3EnrollmentId: string;
  let student4EnrollmentId: string;
  let student5EnrollmentId: string;

  beforeAll(async () => {
    await initAuthSchema(db);
    const files = await migrationFiles();
    const v5Index = files.findIndex((f) => f.endsWith("_v5_public_launch_controls.sql"));
    expect(v5Index).toBeGreaterThan(0);

    // Apply all migrations up through V4 first, then seed a pre-V5 synthetic beta class
    // to verify explicit synthetic_beta migration without guessing dates.
    for (const file of files.slice(0, v5Index)) {
      await db.exec(await readFile(`../backend/supabase/migrations/${file}`, "utf8"));
    }

    await seedUsers(db, 6);
    await db.query("insert into public.pilot_beadles(user_id) values($1),($2)", [uid(1), uid(2)]);
    await db.query("select private.set_manager_access_open(true)");

    const legacyRes = await m2(db, 1, "create_class", {
      title: "Pre-launch Beta Sandbox",
      code: "BETA101",
      section: "S1",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
      names: ["Fictional, Beta Student"],
      verified: true,
    });
    legacyBetaClassId = legacyRes.id as string;

    // Now apply V5 migration (and verify idempotency by running it twice)
    const v5Sql = await readFile(`../backend/supabase/migrations/${files[v5Index]}`, "utf8");
    await db.exec(v5Sql);
    await db.exec(v5Sql);
  }, 40000);

  afterAll(async () => {
    await db.close();
  });

  it("preserves legacy beta classes on synthetic_beta path without guessing dates", async () => {
    const [row] = await asUser<{
      record_kind: string;
      term_start_month: string | null;
      term_end_month: string | null;
      delete_after: string | null;
      total_course_minutes: number | null;
    }>(
      db,
      1,
      `select record_kind, term_start_month::text, term_end_month::text, delete_after::text, total_course_minutes
       from public.classes where id = $1`,
      [legacyBetaClassId],
    );
    expect(row).toEqual({
      record_kind: "synthetic_beta",
      term_start_month: null,
      term_end_month: null,
      delete_after: null,
      total_course_minutes: null,
    });

    // Active privacy notice version is readable by authenticated users and hidden from anon
    expect(
      await asUser<{ v: string }>(db, 1, "select public.active_privacy_notice_version() as v"),
    ).toEqual([{ v: V5_NOTICE }]);
    await expect(
      asUser(db, null, "select public.active_privacy_notice_version()", [], "anon"),
    ).rejects.toThrow();
  });

  it("enforces informed-consent attestation and active notice version across current and legacy create_class and add_roster paths", async () => {
    // Legacy non-V3 create_class rejected without consent attestation (writes zero rows)
    await expect(
      m2(db, 1, "create_class", {
        title: "Legacy Write Path Bypass",
        code: "BYP101",
        section: "A",
        term: "First semester 2026-2027",
        term_start_month: "2026-08",
        term_end_month: "2026-12",
        notice_version: V5_NOTICE,
      }),
    ).rejects.toThrow("Confirm that you obtained informed consent");

    // Current V3/V4 create_class rejected without consent attestation
    await expect(
      m2(db, 1, "create_class", {
        title: "Unattested Real Class",
        code: "CSMC313",
        section: "ZC32",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
        names: ["Cruz, Amihan"],
        verified: true,
        term_start_month: "2026-08",
        term_end_month: "2026-12",
        consent_attested: false,
        notice_version: V5_NOTICE,
      }),
    ).rejects.toThrow("Confirm that you obtained informed consent");

    // Stale notice version rejected
    await expect(
      m2(db, 1, "create_class", {
        title: "Stale Notice Class",
        code: "CSMC313",
        section: "ZC32",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
        names: ["Cruz, Amihan"],
        verified: true,
        term_start_month: "2026-08",
        term_end_month: "2026-12",
        consent_attested: true,
        notice_version: "2026-11-28",
      }),
    ).rejects.toThrow("Please review the latest privacy notice before continuing.");

    // Inverted months & >12 month span rejected
    await expect(
      m2(db, 1, "create_class", {
        title: "Inverted Months",
        code: "BAD1",
        section: "A",
        term: "Bad",
        term_start_month: "2027-01",
        term_end_month: "2026-12",
        consent_attested: true,
        notice_version: V5_NOTICE,
      }),
    ).rejects.toThrow("Enter valid semester start and end months");
    await expect(
      m2(db, 1, "create_class", {
        title: "Too Long Span",
        code: "BAD2",
        section: "A",
        term: "Bad",
        term_start_month: "2026-01",
        term_end_month: "2027-02",
        consent_attested: true,
        notice_version: V5_NOTICE,
      }),
    ).rejects.toThrow("Enter valid semester start and end months");

    // Out-of-range course hours rejected
    await expect(
      m2(db, 1, "create_class", {
        title: "Bad Hours",
        code: "BAD3",
        section: "A",
        term: "Bad",
        term_start_month: "2026-08",
        term_end_month: "2026-12",
        total_course_minutes: 30,
        consent_attested: true,
        notice_version: V5_NOTICE,
      }),
    ).rejects.toThrow("Total course hours must be between 1 and 500 hours.");

    // Verify ZERO partial classes written by any rejected attempt above
    expect(await asUser(db, 1, "select id from public.classes")).toHaveLength(1);

    // Valid real class creation with exact operation_id retry idempotency
    const createOp = op();
    const createPayload = {
      operation_id: createOp,
      title: "Automata 1",
      code: "CSMC313",
      section: "ZC32Am",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
      names: ["Cruz, Amihan", "Reyes, Marco", "Santos, Laya"],
      verified: true,
      term_start_month: "2026-08",
      term_end_month: "2026-12",
      total_course_minutes: 3240,
      consent_attested: true,
      notice_version: V5_NOTICE,
    };
    const created = await m2(db, 1, "create_class", createPayload);
    expect(created.delete_after).toBe("2027-03-31");
    expect(await m2(db, 1, "create_class", createPayload)).toEqual(created);
    realClassId = created.id as string;

    // Attestation persisted with server timestamp, notice version, and beadle identity; isolated by RLS
    const attestations = await asUser<{
      class_id: string;
      beadle_id: string;
      operation: string;
      notice_version: string;
      roster_count: number;
      operation_id: string;
      confirmed_at: string;
    }>(
      db,
      1,
      "select class_id, beadle_id, operation, notice_version, roster_count, operation_id, confirmed_at::text from public.class_consent_attestations where class_id=$1",
      [realClassId],
    );
    expect(attestations).toHaveLength(1);
    expect(attestations[0]).toMatchObject({
      class_id: realClassId,
      beadle_id: uid(1),
      operation: "create_class",
      notice_version: V5_NOTICE,
      roster_count: 3,
      operation_id: createOp,
    });
    expect(attestations[0]!.confirmed_at).toBeTruthy();
    // Other beadle cannot see attestations
    expect(
      await asUser(db, 2, "select id from public.class_consent_attestations where class_id=$1", [realClassId]),
    ).toEqual([]);

    // add_roster rejects missing attestation and stale notice version without writing enrollments
    await expect(
      m2(db, 1, "add_roster", {
        class_id: realClassId,
        names: ["Peña, Tomas"],
      }),
    ).rejects.toThrow("Confirm that you obtained informed consent");
    await expect(
      m2(db, 1, "add_roster", {
        class_id: realClassId,
        names: ["Peña, Tomas"],
        consent_attested: true,
        notice_version: "2026-11-28",
      }),
    ).rejects.toThrow("Please review the latest privacy notice before continuing.");
    expect(
      await asUser(db, 1, "select id from public.enrollments where class_id=$1", [realClassId]),
    ).toHaveLength(3);

    // Valid add_roster writes enrollment and second attestation row
    const addOp = op();
    const added = await m2(db, 1, "add_roster", {
      operation_id: addOp,
      class_id: realClassId,
      names: ["Peña, Tomas"],
      consent_attested: true,
      notice_version: V5_NOTICE,
    });
    expect((added.ids as string[])).toHaveLength(1);
    expect(
      await asUser(db, 1, "select operation, roster_count from public.class_consent_attestations where class_id=$1 order by confirmed_at", [realClassId]),
    ).toEqual([
      { operation: "create_class", roster_count: 3 },
      { operation: "add_roster", roster_count: 1 },
    ]);

    const roster = await asUser<{ id: string; roster_name: string }>(
      db,
      1,
      "select id, roster_name from public.enrollments where class_id=$1 order by roster_name",
      [realClassId],
    );
    student3EnrollmentId = roster.find((r) => r.roster_name === "Cruz, Amihan")!.id;
    student4EnrollmentId = roster.find((r) => r.roster_name === "Reyes, Marco")!.id;
    student5EnrollmentId = roster.find((r) => r.roster_name === "Santos, Laya")!.id;

    // Independent class managed by beadle 2 (cross-December semester + leap-year check)
    const leapClass = await m2(db, 2, "create_class", {
      title: "Leap Year Term",
      code: "LEAP2027",
      section: "A",
      term: "First semester 2027-2028",
      term_start_month: "2027-07",
      term_end_month: "2027-11",
      consent_attested: true,
      notice_version: V5_NOTICE,
    });
    expect(leapClass.delete_after).toBe("2028-02-29");
    independentClassId = leapClass.id as string;

    // Non-leap Nov 2026 -> Feb 28, 2027 and cross-Dec 2026-08..2027-01 -> Apr 30, 2027
    expect(
      (await db.query<{ d: string }>("select private.compute_class_delete_after('2026-11-01'::date)::text as d")).rows[0]!.d,
    ).toBe("2027-02-28");
    expect(
      (await db.query<{ d: string }>("select private.compute_class_delete_after('2027-01-01'::date)::text as d")).rows[0]!.d,
    ).toBe("2027-04-30");
  });

  it("enforces current notice on accept_privacy, request_join, beadle applications, and feedback; preserves beadle join approval", async () => {
    await expect(
      m2(db, 3, "accept_privacy", { notice_version: "2026-11-28" }),
    ).rejects.toThrow("Please review the latest privacy notice before continuing.");
    await expect(
      m2(db, 6, "submit_beadle_application", {
        applicant_name: "Stale Applicant",
        notice_version: "2026-11-28",
      }),
    ).rejects.toThrow("Please review the latest privacy notice before continuing.");
    await expect(
      asUser(db, 3, "select public.submit_beta_feedback($1::jsonb)", [
        JSON.stringify({
          operation_id: op(),
          category: "general",
          message: "Feedback with outdated notice version must fail.",
          notice_version: "2026-11-28",
        }),
      ]),
    ).rejects.toThrow("Please review the latest privacy notice before continuing.");

    const token = "c".repeat(64);
    await m2(db, 1, "create_invite", { class_id: realClassId, token, expires_hours: 48 });

    // Student 3 cannot request_join before acknowledging the current privacy notice
    await expect(
      m2(db, 3, "request_join", { token, roster_name: "Cruz, Amihan" }),
    ).rejects.toThrow("Review the current privacy notice before joining a class.");

    // After accepting 2026-12-02, students 3 and 4 can request_join, and beadle approves linking
    await m2(db, 3, "accept_privacy", { notice_version: V5_NOTICE });
    await m2(db, 4, "accept_privacy", { notice_version: V5_NOTICE });
    const req3 = await m2(db, 3, "request_join", { token, roster_name: "Cruz, Amihan" });
    const req4 = await m2(db, 4, "request_join", { token, roster_name: "Reyes, Marco" });
    expect(req3.state).toBe("pending");
    expect(req4.state).toBe("pending");

    await m2(db, 1, "review_join", {
      request_id: req3.id,
      enrollment_id: student3EnrollmentId,
      decision: "approved",
      revision: 1,
    });
    await m2(db, 1, "review_join", {
      request_id: req4.id,
      enrollment_id: student4EnrollmentId,
      decision: "approved",
      revision: 1,
    });

    // Student 3 cannot read class_consent_attestations or beadle 2's independent class
    expect(
      await asUser(db, 3, "select id from public.class_consent_attestations"),
    ).toEqual([]);
    expect(
      await asUser(db, 3, "select id from public.classes where id=$1", [independentClassId]),
    ).toEqual([]);
  });

  it("preserves publication, exact retry, revision conflicts, audited corrections, withdrawal unlinking, and owner student erasure", async () => {
    const createdSess = await m3(db, 1, "create_session", {
      class_id: realClassId,
      local_date: "2026-11-23",
      modality: "f2f",
    });
    const draft = createdSess.draft!;
    const marks: Record<string, "P" | "A" | "L"> = {};
    for (const r of draft.roster) {
      marks[r.id] = r.id === student4EnrollmentId ? "A" : "P";
    }
    const pubOp = op();
    const pubPayload = {
      operation_id: pubOp,
      class_id: realClassId,
      session_id: createdSess.id,
      revision: createdSess.session!.revision,
      draft_revision: draft.revision,
      roster_revision: draft.roster_revision,
      marks,
      roster_checked: true,
    };
    const published = await m3(db, 1, "publish", pubPayload);
    expect(published.session!.state).toBe("published");
    // Exact retry returns identical result
    expect(await m3(db, 1, "publish", pubPayload)).toEqual(published);

    // Stale revision rejected on correction; valid correction audited
    await expect(
      m3(db, 1, "correct", {
        class_id: realClassId,
        session_id: createdSess.id,
        revision: 1,
        enrollment_id: student3EnrollmentId,
        mark: "A",
        reason: "Stale revision check",
      }),
    ).rejects.toThrow("Conflict");

    const corrected = await m3(db, 1, "correct", {
      class_id: realClassId,
      session_id: createdSess.id,
      revision: published.session!.revision,
      enrollment_id: student3EnrollmentId,
      mark: "A",
      reason: "Corrected after roll verification",
    });
    expect(corrected.session!.revision).toBe(published.session!.revision + 1);

    // Beadle removes student 3 (who has published history) -> stops future eligibility AND unlinks account + membership
    const rrRows = await asUser<{ roster_revision: number }>(
      db,
      1,
      "select roster_revision from public.classes where id=$1",
      [realClassId],
    );
    const rr = rrRows[0]!.roster_revision;
    const removed = await m2(db, 1, "remove_enrollment", {
      class_id: realClassId,
      enrollment_id: student3EnrollmentId,
      roster_revision: rr,
    });
    expect(removed.state).toBe("removed");
    // Student 3 is unlinked and no longer has class access
    expect(
      await asUser(db, 3, "select id from public.classes where id=$1", [realClassId]),
    ).toEqual([]);
    const rawS3 = await db.query<{ linked_user_id: string | null; removed_at: string | null }>(
      "select linked_user_id, removed_at::text from public.enrollments where id=$1",
      [student3EnrollmentId],
    );
    expect(rawS3.rows[0]!.linked_user_id).toBeNull();
    expect(rawS3.rows[0]!.removed_at).toBeTruthy();

    // Owner erases student 4's identifiable records without harming student 5 or the rest of the class
    const erased = await db.query<{ result: { class_id: string; counts: Record<string, number> } }>(
      "select private.erase_student_enrollment($1, $2, 'Verified RA 10173 withdrawal request') as result",
      [realClassId, student4EnrollmentId],
    );
    expect(erased.rows[0]!.result.counts.enrollments).toBe(1);
    expect(erased.rows[0]!.result.counts.attendance_records).toBe(1);
    expect(erased.rows[0]!.result.counts.session_roster).toBe(1);
    // Student 4 has zero access; student 5's record in same session remains intact
    expect(
      await asUser(db, 4, "select id from public.classes where id=$1", [realClassId]),
    ).toEqual([]);
    const remainingForS5 = await db.query(
      "select mark from public.attendance_records where class_id=$1 and enrollment_id=$2",
      [realClassId, student5EnrollmentId],
    );
    expect(remainingForS5.rows).toHaveLength(1);
    // Retention log recorded erasure with ZERO student names or emails
    const erasureLogs = await db.query<{ details: Record<string, unknown> }>(
      "select details from private.class_retention_log where class_id=$1 and action='owner_student_erasure'",
      [realClassId],
    );
    expect(erasureLogs.rows).toHaveLength(1);
    expect(JSON.stringify(erasureLogs.rows[0]!.details)).not.toMatch(/Reyes|Marco|synthetic-v5-4/i);
  });

  it("locks term months for beadles in edit_class, allows owner month correction with audit, purges expired classes cleanly, and keeps deleted records out of service after restore", async () => {
    const revRows = await asUser<{ revision: number }>(
      db,
      1,
      "select revision from public.classes where id=$1",
      [realClassId],
    );
    const rev0 = revRows[0]!.revision;

    // Beadle CANNOT edit term_start_month or term_end_month via edit_class
    await expect(
      m2(db, 1, "edit_class", {
        class_id: realClassId,
        revision: rev0,
        title: "Automata 1",
        code: "CSMC313",
        section: "ZC32Am",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
        term_end_month: "2027-06",
      }),
    ).rejects.toThrow("Unexpected command fields.");

    // Beadle CAN update and clear total_course_minutes via edit_class
    const editRes = await m2(db, 1, "edit_class", {
      class_id: realClassId,
      revision: rev0,
      title: "Automata 1",
      code: "CSMC313",
      section: "ZC32Am",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
      total_course_minutes: 3600,
    });
    expect(editRes.revision).toBe(rev0 + 1);
    expect(
      (await asUser<{ total_course_minutes: number | null }>(
        db,
        1,
        "select total_course_minutes from public.classes where id=$1",
        [realClassId],
      ))[0]!.total_course_minutes,
    ).toBe(3600);

    // Owner corrects mistaken end month (Dec 2026 -> Jan 2027 => delete_after becomes 2027-04-30)
    const ownerFix = await db.query<{ result: { delete_after: string; revision: number } }>(
      "select private.correct_class_term_months($1, '2026-08-01'::date, '2027-01-01'::date, 'Beadle selected Dec instead of Jan final exam month') as result",
      [realClassId],
    );
    expect(ownerFix.rows[0]!.result.delete_after).toBe("2027-04-30");

    // Purge run on 2027-03-31 rechecks updated deadline and does NOT delete the corrected class!
    const earlyRun = await db.query<{ result: { purged_count: number; remaining_expired: number } }>(
      "select private.purge_expired_classes(25, '2027-03-31'::date) as result",
    );
    expect(earlyRun.rows[0]!.result).toMatchObject({ purged_count: 0, remaining_expired: 0 });
    expect(
      await asUser(db, 1, "select id from public.classes where id=$1", [realClassId]),
    ).toHaveLength(1);

    // Snapshot minimal rows to simulate restoring a pre-deletion backup later
    const backupClass = (await db.query("select * from public.classes where id=$1", [realClassId])).rows[0] as Record<string, unknown>;
    const backupMemberships = (await db.query("select * from public.class_memberships where class_id=$1", [realClassId])).rows as Record<string, unknown>[];

    // On 2027-04-30 (exact deletion date), bounded purge removes the expired class + dependent rows + receipts + audits
    const purgeRun = await db.query<{ result: { purged_count: number; failed_count: number; remaining_expired: number } }>(
      "select private.purge_expired_classes(25, '2027-04-30'::date) as result",
    );
    expect(purgeRun.rows[0]!.result).toMatchObject({
      purged_count: 1,
      failed_count: 0,
      remaining_expired: 0,
    });
    // Retry of purge is safe and idempotent
    const purgeRetry = await db.query<{ result: { purged_count: number } }>(
      "select private.purge_expired_classes(25, '2027-04-30'::date) as result",
    );
    expect(purgeRetry.rows[0]!.result.purged_count).toBe(0);

    // Every identifiable class table, class audit_events, and class mutation_receipts are gone for realClassId
    for (const table of [
      "classes",
      "class_memberships",
      "enrollments",
      "class_invites",
      "join_requests",
      "class_sessions",
      "attendance_drafts",
      "session_roster",
      "attendance_records",
      "attendance_corrections",
      "class_schedule_patterns",
      "class_consent_attestations",
      "audit_events",
      "mutation_receipts",
    ]) {
      const col = table === "classes" ? "id" : "class_id";
      const count = await db.query<{ c: string }>(
        `select count(*)::text as c from public.${table} where ${col} = $1`,
        [realClassId],
      );
      expect(Number(count.rows[0]!.c), `expected 0 rows in ${table}`).toBe(0);
    }

    // Shared accounts, legacy synthetic_beta class, and independent leap-year class remain untouched!
    expect(
      (await db.query("select id from auth.users where id in ($1, $2)", [uid(1), uid(3)])).rows,
    ).toHaveLength(2);
    expect(
      await asUser(db, 1, "select id from public.classes where id=$1", [legacyBetaClassId]),
    ).toHaveLength(1);
    expect(
      await asUser(db, 2, "select id from public.classes where id=$1", [independentClassId]),
    ).toHaveLength(1);

    // Retention log has non-identifiable metadata only (zero student names/emails)
    const retentionLogs = await db.query<{ action: string; details: Record<string, unknown> }>(
      "select action, details from private.class_retention_log where class_id=$1 order by created_at",
      [realClassId],
    );
    expect(retentionLogs.rows.map((r) => r.action)).toContain("owner_term_correction");
    expect(retentionLogs.rows.map((r) => r.action)).toContain("purge_expired");
    expect(JSON.stringify(retentionLogs.rows)).not.toMatch(/Amihan|Marco|Laya|Tomas|synthetic-v5/i);

    // SIMULATED RESTORE REHEARSAL:
    // Re-insert the pre-deletion class & membership rows (as if an older backup were restored)
    await db.transaction(async (tx) => {
      await tx.exec("set constraints all deferred");
      await tx.query(
        `insert into public.classes(
           id, main_beadle_id, title, code, section, term, semester, school_year, units,
           record_kind, term_start_month, term_end_month, delete_after, total_course_minutes
         ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          backupClass.id,
          backupClass.main_beadle_id,
          backupClass.title,
          backupClass.code,
          backupClass.section,
          backupClass.term,
          backupClass.semester,
          backupClass.school_year,
          backupClass.units,
          backupClass.record_kind,
          backupClass.term_start_month,
          backupClass.term_end_month,
          backupClass.delete_after,
          backupClass.total_course_minutes,
        ],
      );
      for (const m of backupMemberships) {
        await tx.query(
          "insert into public.class_memberships(class_id, user_id, role, approved_by) values($1,$2,$3,$4)",
          [m.class_id, m.user_id, m.role, m.approved_by],
        );
      }
    });

    // Even BEFORE reapplying tombstones, RLS and class_summaries MUST refuse to serve the tombstoned class!
    expect(
      await asUser(db, 1, "select id from public.classes where id=$1", [realClassId]),
    ).toEqual([]);
    const summariesAfterRestore = (
      await asUser<{ result: ClassSummary[] }>(db, 1, "select public.class_summaries() as result")
    )[0]!.result;
    expect(summariesAfterRestore.some((s) => s.class_id === realClassId)).toBe(false);
    // And m3_workspace returns empty for the tombstoned class
    const wsAfterRestore = (
      await asUser<{ result: AttendanceData }>(db, 1, "select public.m3_workspace($1) as result", [realClassId])
    )[0]!.result;
    expect(wsAfterRestore.enrollments).toEqual([]);

    // Reapplying tombstones permanently purges the restored class back out of service
    const reapplied = await db.query<{ result: { tombstones_reapplied: number } }>(
      "select private.reapply_deletion_tombstones(array[$1::uuid], '2027-04-30'::date) as result",
      [realClassId],
    );
    expect(reapplied.rows[0]!.result.tombstones_reapplied).toBe(1);
    expect(
      (await db.query("select id from public.classes where id=$1", [realClassId])).rows,
    ).toHaveLength(0);
  });
});
