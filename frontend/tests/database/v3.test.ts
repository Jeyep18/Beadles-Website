// @vitest-environment node
// Real embedded PostgreSQL/RLS verification for V3 class-first flow, schedules,
// contacts, privacy consent, summaries and attendance modality.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { AttendanceData, Draft, Meeting } from "../../src/features/attendance/model";
import { PRIVACY_NOTICE_VERSION as V5_NOTICE } from "../../src/features/classes/model";
import type { ClassSummary } from "../../src/features/classes/gateway";

interface M3RpcResult {
  id: string;
  action: string;
  session?: Meeting;
  draft?: Draft;
}

const db = new PGlite();
const uid = (n: number) =>
  `77000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const op = () => crypto.randomUUID();

async function asUser<T = Record<string, unknown>>(
  user: number | null,
  sql: string,
  params: unknown[] = [],
  role = "authenticated",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user === null ? "" : uid(user),
    ]);
    return (await tx.query<T>(sql, params)).rows;
  });
}

async function m2(
  user: number,
  action: string,
  input: Record<string, unknown>,
) {
  const rows = await asUser<{ result: Record<string, unknown> }>(
    user,
    "select public.m2_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

async function m3(
  user: number,
  action: string,
  input: Record<string, unknown>,
) {
  const rows = await asUser<{ result: M3RpcResult }>(
    user,
    "select public.m3_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

beforeAll(async () => {
  await db.exec(`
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

  const files = (await readdir("../backend/supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(
      await readFile(`../backend/supabase/migrations/${file}`, "utf8"),
    );
  }

  for (let n = 1; n <= 8; n++) {
    const email = `synthetic-v3-${n}@${n === 8 ? "other.invalid" : "adnu.edu.ph"}`;
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
       values($1,$2,now(),'{"provider":"google"}','{}')`,
      [uid(n), email],
    );
    await db.query(
      `insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)`,
      [uid(n), JSON.stringify({ email, email_verified: true })],
    );
  }
  await db.query(
    "insert into public.pilot_beadles(user_id) values($1),($2)",
    [uid(1), uid(2)],
  );
  await db.query("select private.set_manager_access_open(true)");
  await db.query("select private.set_class_capacity_controls(p_creation_open => true)");
}, 30000);

afterAll(async () => {
  await db.close();
});

const V5_CLASS_META = {
  term_start_month: "2026-08",
  term_end_month: "2026-12",
  consent_attested: true,
  notice_version: V5_NOTICE,
};

describe("V3 class-first flow, schedules, contacts, privacy and modality", () => {
  let mainClassId: string;
  let secondClassId: string;
  let patternIdMW: string;
  let enrollmentIds: string[];

  it("creates a class atomically with patterns, names, derived term and verification", async () => {
    // Reject unverified class creation
    await expect(
      m2(1, "create_class", {
        ...V5_CLASS_META,
        title: "Automata 1",
        code: "CSMC313",
        section: "ZC32Am",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
        names: ["Cruz, Amihan", "Santos, Lino"],
        verified: false,
      }),
    ).rejects.toThrow("Verify the class list");

    // Reject overlapping weekdays across patterns and roll back atomically
    await expect(
      m2(1, "create_class", {
        ...V5_CLASS_META,
        title: "Overlap Class",
        code: "OVR101",
        section: "A",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [
          { weekdays: [1, 3], start_time: "09:00", end_time: "10:30" },
          { weekdays: [3, 5], start_time: "13:00", end_time: "14:30" },
        ],
        names: ["Cruz, Amihan"],
        verified: true,
      }),
    ).rejects.toThrow("Schedule days cannot overlap");
    expect(await asUser(1, "select id from public.classes")).toHaveLength(0);

    // Reject duplicate weekday inside a single pattern
    await expect(
      m2(1, "create_class", {
        ...V5_CLASS_META,
        title: "Dup Day Class",
        code: "DUP101",
        section: "A",
        semester: "first",
        school_year: "2026-2027",
        units: 3,
        patterns: [{ weekdays: [2, 2], start_time: "09:00", end_time: "10:00" }],
        names: ["Cruz, Amihan"],
        verified: true,
      }),
    ).rejects.toThrow("Schedule days cannot overlap");

    // Atomic create with receipt replay
    const createOp = op();
    const payload = {
      operation_id: createOp,
      ...V5_CLASS_META,
      title: "Automata 1",
      code: "CSMC313",
      section: "ZC32Am",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      patterns: [
        { weekdays: [1, 3], start_time: "09:00", end_time: "10:30" },
        { weekdays: [5], start_time: "14:00", end_time: "15:00" },
      ],
      names: ["Cruz, Amihan", "Santos, Lino", "Reyes, Mara", "Diaz, Tomas"],
      verified: true,
    };
    const created = await m2(1, "create_class", payload);
    expect(await m2(1, "create_class", payload)).toEqual(created);
    mainClassId = created.id as string;

    const [cls] = await asUser<{
      term: string;
      semester: string;
      school_year: string;
      units: string | number;
      roster_verified_at: string | null;
      pilot_slot: number | null;
    }>(
      1,
      "select term,semester,school_year,units,roster_verified_at,pilot_slot from public.classes where id=$1",
      [mainClassId],
    );
    expect(cls).toMatchObject({
      term: "First semester 2026-2027",
      semester: "first",
      school_year: "2026-2027",
      pilot_slot: null,
    });
    expect(Number(cls!.units)).toBe(3);
    expect(cls!.roster_verified_at).toBeTruthy();

    const patterns = await asUser<{
      id: string;
      weekdays: number[];
      start_time: string;
      end_time: string;
      position: number;
    }>(
      1,
      "select id,weekdays,start_time,end_time,position from public.class_schedule_patterns where class_id=$1 order by position",
      [mainClassId],
    );
    expect(patterns).toHaveLength(2);
    expect(patterns[0]).toMatchObject({
      weekdays: [1, 3],
      start_time: "09:00:00",
      end_time: "10:30:00",
      position: 0,
    });
    patternIdMW = patterns[0]!.id;

    // Non-member cannot read patterns
    expect(
      await asUser(
        3,
        "select id from public.class_schedule_patterns where class_id=$1",
        [mainClassId],
      ),
    ).toHaveLength(0);

    const roster = await asUser<{ id: string; roster_name: string }>(
      1,
      "select id,roster_name from public.enrollments where class_id=$1 order by roster_name",
      [mainClassId],
    );
    expect(roster).toHaveLength(4);
    enrollmentIds = roster.map((r) => r.id);
  });

  it("allows multi-class per beadle and enforces an assigned allowance of 10 active classes", async () => {
    const second = await m2(1, "create_class", {
      ...V5_CLASS_META,
      title: "Data Structures",
      code: "CSMC201",
      section: "B",
      semester: "second",
      school_year: "2026-2027",
      units: 3,
      patterns: [{ weekdays: [2, 4], start_time: "10:30", end_time: "12:00" }],
      names: ["Alba, Nico"],
      verified: true,
    });
    secondClassId = second.id as string;

    await db.query("update public.pilot_beadles set class_allowance=10 where user_id=$1", [uid(2)]);
    const b2Classes: string[] = [];
    for (let i = 1; i <= 10; i++) {
      const res = await m2(2, "create_class", {
        ...V5_CLASS_META,
        title: `Synthetic Class ${i}`,
        code: `SYN-${i}`,
        section: "A",
        term: "First semester 2026-2027",
      });
      b2Classes.push(res.id as string);
    }
    await expect(
      m2(2, "create_class", {
        ...V5_CLASS_META,
        title: "Eleventh Class",
        code: "SYN-11",
        section: "A",
        term: "First semester 2026-2027",
      }),
    ).rejects.toThrow("Class limit reached.");

    // Archiving one class frees a slot below the 10-class cap
    await m2(2, "archive_class", { class_id: b2Classes[0], revision: 1 });
    const eleventh = await m2(2, "create_class", {
      ...V5_CLASS_META,
      title: "Replacement Class",
      code: "SYN-11R",
      section: "A",
      term: "First semester 2026-2027",
    });
    expect(eleventh.id).toBeTruthy();
  });

  it("supports invite code creation, join by code, and hides code_hash from clients", async () => {
    const token = "1".repeat(64);
    const inv = await m2(1, "create_invite", {
      class_id: mainClassId,
      token,
      expires_hours: 24,
      code: "abc-234",
    });
    expect(inv.id).toBeTruthy();

    // Duplicate code rejected
    await expect(
      m2(1, "create_invite", {
        class_id: mainClassId,
        token: "2".repeat(64),
        expires_hours: 24,
        code: "ABC234",
      }),
    ).rejects.toThrow("Class code already in use");

    // Clients cannot select code_hash
    await expect(
      asUser(1, "select code_hash from public.class_invites"),
    ).rejects.toThrow();

    // Students 3 and 4 acknowledge the current privacy notice before joining
    await m2(3, "accept_privacy", { notice_version: V5_NOTICE });
    await m2(4, "accept_privacy", { notice_version: V5_NOTICE });

    // Student 3 joins using formatted lowercase code
    const req3 = await m2(3, "request_join", {
      code: "abc-234",
      roster_name: "Cruz, Amihan",
    });
    expect(req3.state).toBe("pending");

    // Student 4 joins using unformatted uppercase code
    const req4 = await m2(4, "request_join", {
      code: "ABC234",
      roster_name: "Diaz, Tomas",
    });
    expect(req4.state).toBe("pending");

    // Approve student 3 -> Cruz, Amihan (enrollmentIds[0]); leave student 4 pending for summary test
    await m2(1, "review_join", {
      request_id: req3.id,
      enrollment_id: enrollmentIds[0],
      decision: "approved",
      revision: 1,
    });

    // Approved student can now read class_schedule_patterns
    const studentPatterns = await asUser(
      3,
      "select id from public.class_schedule_patterns where class_id=$1",
      [mainClassId],
    );
    expect(studentPatterns).toHaveLength(2);
  });

  it("creates sessions from pattern_id, matching weekday, or make-up times, rejects future dates, and enforces async no-L rule", async () => {
    // Reject future date in V3 mode
    await expect(
      m3(1, "create_session", {
        class_id: mainClassId,
        local_date: "2099-01-04",
        modality: "f2f",
      }),
    ).rejects.toThrow("Future dates are not allowed");

    // 2026-11-23 is Monday (ISO weekday 1) -> matches patternIdMW (09:00-10:30, 90 min)
    const byPatternId = await m3(1, "create_session", {
      class_id: mainClassId,
      local_date: "2026-11-23",
      modality: "f2f",
      pattern_id: patternIdMW,
    });
    expect(byPatternId.session).toMatchObject({
      scheduled_time: "09:00:00",
      duration_minutes: 90,
      modality: "f2f",
      pattern_id: patternIdMW,
    });

    // Publish session 1 with student 3 = P, Diaz = A, Reyes = L, Santos = P
    const marks1: Record<string, string> = {
      [enrollmentIds[0]!]: "P",
      [enrollmentIds[1]!]: "A",
      [enrollmentIds[2]!]: "L",
      [enrollmentIds[3]!]: "P",
    };
    await m3(1, "publish", {
      class_id: mainClassId,
      session_id: byPatternId.id,
      revision: byPatternId.session!.revision,
      draft_revision: byPatternId.draft!.revision,
      roster_revision: byPatternId.draft!.roster_revision,
      marks: marks1,
      roster_checked: true,
    });

    // 2026-11-25 is Wednesday (ISO weekday 3) -> auto-resolves patternIdMW without explicit pattern_id
    const byWeekday = await m3(1, "create_session", {
      class_id: mainClassId,
      local_date: "2026-11-25",
      modality: "async",
    });
    expect(byWeekday.session).toMatchObject({
      scheduled_time: "09:00:00",
      duration_minutes: 90,
      modality: "async",
      pattern_id: patternIdMW,
    });

    // Async session rejects 'L' on save_draft and publish
    await expect(
      m3(1, "save_draft", {
        class_id: mainClassId,
        session_id: byWeekday.id,
        revision: byWeekday.session!.revision,
        draft_revision: byWeekday.draft!.revision,
        roster_revision: byWeekday.draft!.roster_revision,
        marks: { ...byWeekday.draft!.marks, [enrollmentIds[0]!]: "L" },
      }),
    ).rejects.toThrow("Late marks are not allowed for async meetings");

    await expect(
      m3(1, "publish", {
        class_id: mainClassId,
        session_id: byWeekday.id,
        revision: byWeekday.session!.revision,
        draft_revision: byWeekday.draft!.revision,
        roster_revision: byWeekday.draft!.roster_revision,
        marks: { ...byWeekday.draft!.marks, [enrollmentIds[0]!]: "L" },
        roster_checked: true,
      }),
    ).rejects.toThrow("Late marks are not allowed for async meetings");

    // Publish async session with P/A only (student 3 = A)
    const asyncPublished = await m3(1, "publish", {
      class_id: mainClassId,
      session_id: byWeekday.id,
      revision: byWeekday.session!.revision,
      draft_revision: byWeekday.draft!.revision,
      roster_revision: byWeekday.draft!.roster_revision,
      marks: { ...byWeekday.draft!.marks, [enrollmentIds[0]!]: "A" },
      roster_checked: true,
    });

    // Async session also rejects 'L' on correct
    await expect(
      m3(1, "correct", {
        class_id: mainClassId,
        session_id: byWeekday.id,
        revision: asyncPublished.session!.revision,
        enrollment_id: enrollmentIds[0],
        mark: "L",
        reason: "Should fail for async",
      }),
    ).rejects.toThrow("Late marks are not allowed for async meetings");

    // 2026-11-24 is Tuesday (ISO weekday 2, not in schedule) -> requires start_time + end_time
    await expect(
      m3(1, "create_session", {
        class_id: mainClassId,
        local_date: "2026-11-24",
        modality: "online_sync",
      }),
    ).rejects.toThrow("Start and end times are required");

    const makeup = await m3(1, "create_session", {
      class_id: mainClassId,
      local_date: "2026-11-24",
      modality: "online_sync",
      start_time: "15:00",
      end_time: "16:15",
    });
    expect(makeup.session).toMatchObject({
      scheduled_time: "15:00:00",
      duration_minutes: 75,
      modality: "online_sync",
      pattern_id: null,
    });
    await m3(1, "cancel", {
      class_id: mainClassId,
      session_id: makeup.id,
      revision: makeup.session!.revision,
      reason: "Cleanup draft before edit test",
    });
  });

  it("audits reasonless excuse changes, preserves the absence, and hides excuse_reason", async () => {
    const [meeting] = await asUser<{ id: string; revision: number }>(
      1,
      "select id, revision from public.class_sessions where class_id = $1 and modality = 'async' and state = 'published'",
      [mainClassId],
    );
    const input = {
      class_id: mainClassId,
      session_id: meeting!.id,
      revision: meeting!.revision,
      enrollment_id: enrollmentIds[0],
      excused: true,
    };
    await expect(m3(3, "excuse_absence", input)).rejects.toThrow(
      "Main-beadle permission required",
    );
    await expect(
      m3(1, "excuse_absence", { ...input, reason: "Not accepted in V4" }),
    ).rejects.toThrow("Invalid attendance input");
    await expect(
      m3(1, "excuse_absence", { ...input, enrollment_id: enrollmentIds[1] }),
    ).rejects.toThrow("Only an Absent record");

    const operation = { ...input, operation_id: op() };
    const saved = await m3(1, "excuse_absence", operation);
    expect(saved.session?.revision).toBe(input.revision + 1);
    expect(await m3(1, "excuse_absence", operation)).toEqual(saved);
    await expect(m3(1, "excuse_absence", input)).rejects.toThrow(/Conflict/);

    const loadRecords = async (user: number) => {
      const [row] = await asUser<{ result: AttendanceData }>(
        user,
        "select public.m3_workspace($1) as result",
        [mainClassId],
      );
      return row!.result.records.filter((record) => record.session_id === input.session_id);
    };
    const studentRecords = await loadRecords(3);
    expect(studentRecords).toEqual([
      expect.objectContaining({ mark: "A", excused: true }),
    ]);
    expect("excuse_reason" in studentRecords[0]!).toBe(false);
    expect(await loadRecords(5)).toEqual([]);

    const removed = await m3(1, "excuse_absence", {
      ...input,
      revision: saved.session!.revision,
      excused: false,
    });
    expect(await loadRecords(3)).toEqual([
      expect.objectContaining({ mark: "A", excused: false }),
    ]);
    const audit = await asUser<{ details: unknown }>(
      1,
      "select details from public.audit_events where operation = 'm3_excuse_absence' and entity_id = $1 order by (details->>'revision')::int",
      [input.session_id],
    );
    const before = { excused: false };
    const after = { excused: true };
    expect(audit).toEqual([
      { details: { enrollment_id: input.enrollment_id, revision: saved.session!.revision, before, after } },
      { details: { enrollment_id: input.enrollment_id, revision: removed.session!.revision, before: after, after: before } },
    ]);
    expect(await asUser(3, "select id from public.audit_events where entity_id = $1", [input.session_id])).toEqual([]);
  });

  it("replaces schedule patterns on edit_class without losing existing session times", async () => {
    const edited = await m2(1, "edit_class", {
      class_id: mainClassId,
      revision: 1,
      title: "Automata 1 Updated",
      code: "CSMC313",
      section: "ZC32Am",
      semester: "second",
      school_year: "2026-2027",
      units: 4,
      patterns: [{ weekdays: [2, 4], start_time: "13:00", end_time: "14:30" }],
    });
    expect(edited.revision).toBe(2);

    const patterns = await asUser<{
      weekdays: number[];
      start_time: string;
      end_time: string;
    }>(
      1,
      "select weekdays,start_time,end_time from public.class_schedule_patterns where class_id=$1",
      [mainClassId],
    );
    expect(patterns).toEqual([
      { weekdays: [2, 4], start_time: "13:00:00", end_time: "14:30:00" },
    ]);

    // Existing published sessions keep their stored scheduled_time and duration_minutes
    const sessions = await asUser<{
      local_date: string;
      scheduled_time: string;
      duration_minutes: number;
      pattern_id: string | null;
    }>(
      1,
      "select local_date::text,scheduled_time,duration_minutes,pattern_id from public.class_sessions where class_id=$1 and state='published' order by local_date",
      [mainClassId],
    );
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      local_date: "2026-11-23",
      scheduled_time: "09:00:00",
      duration_minutes: 90,
      pattern_id: null,
    });
  });

  it("handles remove_enrollment: hard deletes without history and soft-removes with published history", async () => {
    // Add a fresh student with no published history
    const added = await m2(1, "add_roster", {
      class_id: mainClassId,
      names: ["Zeta, Brand New"],
      consent_attested: true,
      notice_version: V5_NOTICE,
    });
    const freshId = (added.ids as string[])[0]!;
    const rr1 = (
      await asUser<{ roster_revision: number }>(
        1,
        "select roster_revision from public.classes where id=$1",
        [mainClassId],
      )
    )[0]!.roster_revision;

    const hardRemoved = await m2(1, "remove_enrollment", {
      class_id: mainClassId,
      enrollment_id: freshId,
      roster_revision: rr1,
    });
    expect(hardRemoved.state).toBe("deleted");
    expect(hardRemoved.revision).toBe(rr1 + 1);
    expect(
      await asUser(1, "select id from public.enrollments where id=$1", [freshId]),
    ).toHaveLength(0);

    // Soft-remove Santos, Lino (enrollmentIds[3]), who appears in published session_roster
    const softTarget = enrollmentIds[3]!;
    const softRemoved = await m2(1, "remove_enrollment", {
      class_id: mainClassId,
      enrollment_id: softTarget,
      roster_revision: rr1 + 1,
    });
    expect(softRemoved.state).toBe("removed");
    expect(softRemoved.revision).toBe(rr1 + 2);

    const [softRow] = await asUser<{
      removed_at: string | null;
      eligible_until: Date | null;
    }>(
      1,
      "select removed_at,eligible_until from public.enrollments where id=$1",
      [softTarget],
    );
    expect(softRow!.removed_at).toBeTruthy();
    expect(softRow!.eligible_until).toBeTruthy();

    // Published history survives intact
    const history = await asUser(
      1,
      "select mark from public.attendance_records where enrollment_id=$1",
      [softTarget],
    );
    expect(history).toHaveLength(2);

    // Future/today session excludes the soft-removed student
    const today = (
      await db.query<{ today: string }>(
        "select (clock_timestamp() at time zone 'Asia/Manila')::date::text as today",
      )
    ).rows[0]!.today;
    const todaySession = await m3(1, "create_session", {
      class_id: mainClassId,
      local_date: today,
      modality: "f2f",
      start_time: "07:00",
      end_time: "08:00",
    });
    expect(todaySession.draft!.roster.map((r) => r.id)).not.toContain(softTarget);
    expect(todaySession.draft!.roster).toHaveLength(3);
  });

  it("manages beadle_contacts with cap 5, owner RLS, and student visibility via m3_workspace", async () => {
    // Non-beadle rejected
    await expect(
      m2(3, "set_contacts", {
        contacts: [{ kind: "email", value: "s@adnu.edu.ph", visible: true }],
      }),
    ).rejects.toThrow("Main-beadle permission required");

    // >5 contacts rejected
    await expect(
      m2(1, "set_contacts", {
        contacts: Array.from({ length: 6 }, (_, i) => ({
          kind: "other",
          value: `Contact ${i}`,
          visible: true,
        })),
      }),
    ).rejects.toThrow("at most 5 contacts");

    await m2(1, "set_contacts", {
      contacts: [
        { kind: "messenger", value: "m.me/beadle1", visible: true },
        { kind: "mobile", value: "09170000000", visible: false },
        { kind: "email", value: "beadle1@adnu.edu.ph", visible: true },
      ],
    });

    // Owner sees all 3 rows directly; student sees 0 rows directly via RLS
    expect(await asUser(1, "select id from public.beadle_contacts")).toHaveLength(3);
    expect(await asUser(3, "select id from public.beadle_contacts")).toHaveLength(0);

    // Student sees ONLY visible=true contacts via m3_workspace, plus patterns
    const ws = (
      await asUser<{ result: AttendanceData }>(
        3,
        "select public.m3_workspace($1) as result",
        [mainClassId],
      )
    )[0]!.result;
    expect(ws.contacts).toEqual([
      { kind: "messenger", value: "m.me/beadle1" },
      { kind: "email", value: "beadle1@adnu.edu.ph" },
    ]);
    expect(ws.patterns).toHaveLength(1);

    // Non-member sees empty contacts and patterns in m3_workspace
    const strangerWs = (
      await asUser<{ result: AttendanceData }>(
        5,
        "select public.m3_workspace($1) as result",
        [mainClassId],
      )
    )[0]!.result;
    expect(strangerWs.contacts).toEqual([]);
    expect(strangerWs.patterns).toEqual([]);
  });

  it("records privacy_consents idempotently with owner-only RLS", async () => {
    const first = await m2(3, "accept_privacy", { notice_version: V5_NOTICE });
    expect(first.state).toBe(V5_NOTICE);
    // Repeat with new operation_id is idempotent
    const second = await m2(3, "accept_privacy", { notice_version: V5_NOTICE });
    expect(second.state).toBe(V5_NOTICE);

    expect(
      await asUser<{ notice_version: string }>(
        3,
        "select notice_version from public.privacy_consents",
      ),
    ).toEqual([{ notice_version: V5_NOTICE }]);
    expect(
      await asUser(1, "select notice_version from public.privacy_consents"),
    ).toHaveLength(0);
  });

  it("returns strictly role-isolated class_summaries()", async () => {
    // Manager 1 sees mainClassId (3 active students after soft-remove, 1 pending request) & secondClassId (1 student, 0 pending)
    const mgrSummaries = (
      await asUser<{ result: ClassSummary[] }>(
        1,
        "select public.class_summaries() as result",
      )
    )[0]!.result;
    const mainMgr = mgrSummaries.find((s) => s.class_id === mainClassId);
    const secondMgr = mgrSummaries.find((s) => s.class_id === secondClassId);
    expect(mainMgr).toEqual({
      class_id: mainClassId,
      role: "manager",
      student_count: 3,
      pending_requests: 1,
      present: null,
      absent: null,
      late: null,
    });
    expect(secondMgr).toEqual({
      class_id: secondClassId,
      role: "manager",
      student_count: 1,
      pending_requests: 0,
      present: null,
      absent: null,
      late: null,
    });

    // Student 3 sees ONLY mainClassId with ONLY their own published marks (1 P, 1 A, 0 L — never classmates' L or manager counts)
    const studentSummaries = (
      await asUser<{ result: ClassSummary[] }>(
        3,
        "select public.class_summaries() as result",
      )
    )[0]!.result;
    expect(studentSummaries).toEqual([
      {
        class_id: mainClassId,
        role: "student",
        student_count: null,
        pending_requests: null,
        present: 1,
        absent: 1,
        late: 0,
      },
    ]);

    // Unenrolled user 5 and ineligible user 8 get empty summaries
    expect(
      (
        await asUser<{ result: ClassSummary[] }>(
          5,
          "select public.class_summaries() as result",
        )
      )[0]!.result,
    ).toEqual([]);
    expect(
      (
        await asUser<{ result: ClassSummary[] }>(
          8,
          "select public.class_summaries() as result",
        )
      )[0]!.result,
    ).toEqual([]);
  });

  it("forbids direct client writes to all new V3 tables", async () => {
    for (const table of [
      "class_schedule_patterns",
      "beadle_contacts",
      "privacy_consents",
    ]) {
      const priv = await db.query<{ allowed: boolean }>(
        "select has_table_privilege('authenticated',$1,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') as allowed",
        [`public.${table}`],
      );
      expect(priv.rows[0]!.allowed).toBe(false);
      await expect(asUser(1, `delete from public.${table}`)).rejects.toThrow();
    }
  });

  it("migrates legacy class_attendance_contacts rows into beadle_contacts on upgrade", async () => {
    const upgradeDb = new PGlite();
    try {
      await upgradeDb.exec(`
        create role anon; create role authenticated; create role supabase_auth_admin;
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
      const files = (await readdir("../backend/supabase/migrations"))
        .filter((f) => f.endsWith(".sql"))
        .sort();
      const v3File = files.find((f) => f.endsWith("_v3_class_flow.sql"))!;
      for (const file of files.filter((f) => f < v3File)) {
        await upgradeDb.exec(
          await readFile(`../backend/supabase/migrations/${file}`, "utf8"),
        );
      }
      await upgradeDb.query(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,'legacy-beadle@adnu.edu.ph',now(),'{"provider":"google"}','{}')`,
        [uid(1)],
      );
      await upgradeDb.query(
        `insert into auth.identities(user_id,provider,identity_data)
         values($1,'google','{"email":"legacy-beadle@adnu.edu.ph","email_verified":true}')`,
        [uid(1)],
      );
      await upgradeDb.query(
        "insert into public.pilot_beadles(user_id) values($1)",
        [uid(1)],
      );
      const classId = await upgradeDb.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          uid(1),
        ]);
        const created = await tx.query<{ result: { id: string } }>(
          "select public.m2_command('create_class',$1::jsonb) as result",
          [
            JSON.stringify({
              operation_id: op(),
              title: "Legacy Class",
              code: "LEG101",
              section: "A",
              term: "First semester 2026-2027",
            }),
          ],
        );
        const cid = created.rows[0]!.result.id;
        await tx.query(
          "select public.m3_command('set_contact',$1::jsonb)",
          [
            JSON.stringify({
              operation_id: op(),
              class_id: cid,
              revision: 0,
              contact: "Legacy class GC link",
              approved: true,
            }),
          ],
        );
        return cid;
      });
      expect(classId).toBeTruthy();

      await upgradeDb.exec(
        await readFile(`../backend/supabase/migrations/${v3File}`, "utf8"),
      );
      const migrated = await upgradeDb.query<{
        user_id: string;
        kind: string;
        value: string;
        visible: boolean;
        position: number;
      }>("select user_id,kind,value,visible,position from public.beadle_contacts");
      expect(migrated.rows).toEqual([
        {
          user_id: uid(1),
          kind: "other",
          value: "Legacy class GC link",
          visible: true,
          position: 0,
        },
      ]);
    } finally {
      await upgradeDb.close();
    }
  }, 90000);
});
