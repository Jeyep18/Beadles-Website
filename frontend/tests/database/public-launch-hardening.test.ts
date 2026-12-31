// @vitest-environment node
// Real embedded PostgreSQL checks for 20261212120000_public_launch_hardening.sql:
// erasure after roster removal (with and without published history), same-name audit
// safety, restore replay of individual erasures, receipt pruning and the notice bump.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Draft, Meeting } from "../../src/features/attendance/model";
import { WRITE_BUDGET_MESSAGE } from "../../src/features/attendance/gateway";
import { PRIVACY_NOTICE_VERSION as NOTICE } from "../../src/features/classes/model";

const uid = (n: number) => `98000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const op = () => crypto.randomUUID();

async function asUser<T = Record<string, unknown>>(
  db: PGlite,
  user: number,
  sql: string,
  params: unknown[] = [],
) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [uid(user)]);
    return (await tx.query<T>(sql, params)).rows;
  });
}

async function m2(db: PGlite, user: number, action: string, input: Record<string, unknown>) {
  const rows = await asUser<{ result: Record<string, unknown> }>(
    db,
    user,
    "select public.m2_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

async function m3(db: PGlite, user: number, action: string, input: Record<string, unknown>) {
  const rows = await asUser<{ result: { session?: Meeting; draft?: Draft } }>(
    db,
    user,
    "select public.m3_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

describe("public launch hardening (real embedded PostgreSQL)", () => {
  const db = new PGlite();
  let classId: string;
  const enrollment: Record<string, string> = {};

  async function rosterRevision() {
    const rows = await db.query<{ roster_revision: number }>(
      "select roster_revision from public.classes where id=$1",
      [classId],
    );
    return rows.rows[0]!.roster_revision;
  }

  async function count(sql: string, params: unknown[]) {
    return Number((await db.query<{ n: number }>(sql, params)).rows[0]!.n);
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
    const dir = "../backend/supabase/migrations";
    for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      if (file.endsWith("_launch_copy_notice.sql")) {
        await db.exec("update private.beta_settings set email_notice_version = '2026-12-12' where id");
      }
      await db.exec(await readFile(`${dir}/${file}`, "utf8"));
    }
    for (let n = 1; n <= 6; n++) {
      const email = `synthetic-hardening-${n}@adnu.edu.ph`;
      await db.query(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,$2,now(),'{"provider":"google"}','{}')`,
        [uid(n), email],
      );
      await db.query(
        "insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)",
        [uid(n), JSON.stringify({ email, email_verified: true })],
      );
    }
    await db.query("insert into public.pilot_beadles(user_id) values($1)", [uid(1)]);
    await db.query("select private.set_manager_access_open(true)");
    await db.query("select private.set_class_capacity_controls(p_creation_open => true)");

    const created = await m2(db, 1, "create_class", {
      title: "Synthetic Hardening",
      code: "SYN101",
      section: "A",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }],
      // Two classmates deliberately share a roster name.
      names: ["Cruz, Amihan", "Reyes, Marco", "Santos, Laya", "Santos, Laya"],
      verified: true,
      term_start_month: "2026-08",
      term_end_month: "2026-12",
      total_course_minutes: 3240,
      consent_attested: true,
      notice_version: NOTICE,
    });
    classId = created.id as string;
    const rows = await db.query<{ id: string; roster_name: string }>(
      "select id, roster_name from public.enrollments where class_id=$1 order by created_at, id",
      [classId],
    );
    const santos = rows.rows.filter((r) => r.roster_name === "Santos, Laya");
    enrollment.cruz = rows.rows.find((r) => r.roster_name === "Cruz, Amihan")!.id;
    enrollment.reyes = rows.rows.find((r) => r.roster_name === "Reyes, Marco")!.id;
    enrollment.santosA = santos[0]!.id;
    enrollment.santosB = santos[1]!.id;

    // Students 3 (Cruz) and 4 (Reyes) link their accounts.
    const token = "d".repeat(64);
    await m2(db, 1, "create_invite", { class_id: classId, token, expires_hours: 48 });
    for (const [user, name, key] of [
      [3, "Cruz, Amihan", "cruz"],
      [4, "Reyes, Marco", "reyes"],
    ] as const) {
      await m2(db, user, "accept_privacy", { notice_version: NOTICE });
      const req = await m2(db, user, "request_join", { token, roster_name: name });
      await m2(db, 1, "review_join", {
        request_id: req.id,
        enrollment_id: enrollment[key],
        decision: "approved",
        revision: 1,
      });
    }

    // Publish one meeting so Cruz has published history.
    const session = await m3(db, 1, "create_session", {
      class_id: classId,
      local_date: "2026-11-23",
      modality: "f2f",
    });
    const marks = Object.fromEntries(session.draft!.roster.map((r) => [r.id, "P"]));
    await m3(db, 1, "publish", {
      class_id: classId,
      session_id: session.session!.id,
      revision: session.session!.revision,
      draft_revision: session.draft!.revision,
      roster_revision: session.draft!.roster_revision,
      marks,
      roster_checked: true,
    });
  }, 90000);

  afterAll(async () => {
    await db.close();
  });

  it("aligns the active notice and enabled email queue with the frontend", async () => {
    const rows = await db.query<{ v: string }>("select private.active_privacy_notice_version() as v");
    expect(rows.rows[0]!.v).toBe(NOTICE);
    const email = await db.query("select email_notice_version, applicant_emails_enabled from private.beta_settings where id");
    expect(email.rows).toEqual([{ email_notice_version: NOTICE, applicant_emails_enabled: false }]);
  });

  it("erases a student completely after a removal that kept published history", async () => {
    const removed = await m2(db, 1, "remove_enrollment", {
      class_id: classId,
      enrollment_id: enrollment.cruz,
      roster_revision: await rosterRevision(),
    });
    expect(removed.state).toBe("removed");
    // The denied join request still carries the account; erasure must find it.
    expect(
      await count("select count(*) n from public.join_requests where class_id=$1 and user_id=$2", [classId, uid(3)]),
    ).toBe(1);

    const erased = await db.query<{ r: { counts: Record<string, number>; user_ids: string[] } }>(
      "select private.erase_student_enrollment($1,$2,'Synthetic erasure request') r",
      [classId, enrollment.cruz],
    );
    expect(erased.rows[0]!.r.user_ids).toEqual([uid(3)]);
    expect(erased.rows[0]!.r.counts.join_requests).toBe(1);
    expect(erased.rows[0]!.r.counts.attendance_records).toBe(1);
    expect(
      await count("select count(*) n from public.join_requests where user_id=$1", [uid(3)]),
    ).toBe(0);
    expect(
      await count(
        "select count(*) n from public.audit_events where class_id=$1 and details::text like '%Cruz, Amihan%'",
        [classId],
      ),
    ).toBe(0);
    expect(
      await count("select count(*) n from private.enrollment_unlinks where enrollment_id=$1", [enrollment.cruz]),
    ).toBe(0);
    // Classmates keep their marks.
    expect(
      await count("select count(*) n from public.attendance_records where class_id=$1", [classId]),
    ).toBe(3);
  });

  it("finishes erasure after a removal that deleted an enrollment with no history", async () => {
    // An enrollment added after the only published meeting has no history, so removal
    // deletes the row.
    await m2(db, 1, "add_roster", {
      class_id: classId,
      names: ["Dela Cruz, Bea"],
      consent_attested: true,
      notice_version: NOTICE,
    });
    const bea = (
      await db.query<{ id: string }>(
        "select id from public.enrollments where class_id=$1 and roster_name='Dela Cruz, Bea'",
        [classId],
      )
    ).rows[0]!.id;
    const token = "e".repeat(64);
    await m2(db, 1, "create_invite", { class_id: classId, token, expires_hours: 48 });
    await m2(db, 5, "accept_privacy", { notice_version: NOTICE });
    const req = await m2(db, 5, "request_join", { token, roster_name: "Dela Cruz, Bea" });
    await m2(db, 1, "review_join", { request_id: req.id, enrollment_id: bea, decision: "approved", revision: 1 });

    const removed = await m2(db, 1, "remove_enrollment", {
      class_id: classId,
      enrollment_id: bea,
      roster_revision: await rosterRevision(),
    });
    expect(removed.state).toBe("deleted");

    const erased = await db.query<{ r: { counts: Record<string, number> } }>(
      "select private.erase_student_enrollment($1,$2,'Synthetic erasure after deletion') r",
      [classId, bea],
    );
    expect(erased.rows[0]!.r.counts.enrollments).toBe(0);
    expect(erased.rows[0]!.r.counts.join_requests).toBe(1);
    expect(
      await count(
        "select count(*) n from public.audit_events where class_id=$1 and details::text like '%Dela Cruz, Bea%'",
        [classId],
      ),
    ).toBe(0);
    await expect(
      db.query("select private.erase_student_enrollment($1,$2,'Unknown')", [classId, op()]),
    ).rejects.toThrow("Enrollment not found.");
  });

  it("never deletes a same-named classmate's audit history", async () => {
    const before = await count(
      "select count(*) n from public.audit_events where class_id=$1 and (entity_id=$2 or details->>'enrollment_id'=$2::text)",
      [classId, enrollment.santosB],
    );
    await db.query("select private.erase_student_enrollment($1,$2,'Synthetic same-name erasure')", [
      classId,
      enrollment.santosA,
    ]);
    expect(
      await count(
        "select count(*) n from public.audit_events where class_id=$1 and (entity_id=$2 or details->>'enrollment_id'=$2::text)",
        [classId, enrollment.santosB],
      ),
    ).toBe(before);
    expect(
      await count("select count(*) n from public.enrollments where id=$1", [enrollment.santosB]),
    ).toBe(1);
  });

  it("replays a recorded erasure after a restore without touching classmates", async () => {
    // Simulate a restored snapshot that still contains Reyes (student 4).
    const ledger = [{ class_id: classId, enrollment_id: enrollment.reyes, user_ids: [uid(4)] }];
    const replay = await db.query<{ r: { reapplied: number; skipped: number } }>(
      "select private.reapply_student_erasures($1::jsonb) r",
      [JSON.stringify(ledger)],
    );
    expect(replay.rows[0]!.r).toEqual({ reapplied: 1, skipped: 0 });
    expect(await count("select count(*) n from public.enrollments where id=$1", [enrollment.reyes])).toBe(0);
    expect(await count("select count(*) n from public.join_requests where user_id=$1", [uid(4)])).toBe(0);
    expect(await count("select count(*) n from public.enrollments where id=$1", [enrollment.santosB])).toBe(1);

    // Replaying the same ledger again is harmless.
    const again = await db.query<{ r: { reapplied: number; skipped: number } }>(
      "select private.reapply_student_erasures($1::jsonb) r",
      [JSON.stringify(ledger)],
    );
    expect(again.rows[0]!.r.skipped + again.rows[0]!.r.reapplied).toBe(1);
  });

  it("keeps an erased roster addition's operation ID consumed so a late retry cannot re-add it", async () => {
    const addOp = op();
    const payload = {
      operation_id: addOp,
      class_id: classId,
      names: ["Retry, Alpha", "Retry, Beta"],
      consent_attested: true,
      notice_version: NOTICE,
    };
    await asUser(db, 1, "select public.m2_command('add_roster',$1::jsonb)", [JSON.stringify(payload)]);
    const alpha = (
      await db.query<{ id: string }>(
        "select id from public.enrollments where class_id=$1 and roster_name='Retry, Alpha'",
        [classId],
      )
    ).rows[0]!.id;
    const attestations = await count(
      "select count(*) n from public.class_consent_attestations where class_id=$1",
      [classId],
    );
    await db.query("select private.erase_student_enrollment($1,$2,'Synthetic batch erasure')", [classId, alpha]);

    // The identical delayed retry must not execute again.
    await asUser(db, 1, "select public.m2_command('add_roster',$1::jsonb)", [JSON.stringify(payload)]);
    expect(
      await count("select count(*) n from public.enrollments where class_id=$1 and roster_name='Retry, Alpha'", [classId]),
    ).toBe(0);
    expect(
      await count("select count(*) n from public.enrollments where class_id=$1 and roster_name='Retry, Beta'", [classId]),
    ).toBe(1);
    expect(
      await count("select count(*) n from public.class_consent_attestations where class_id=$1", [classId]),
    ).toBe(attestations);
    expect(
      await count("select count(*) n from public.mutation_receipts where result::text like '%' || $1 || '%'", [alpha]),
    ).toBe(0);
  });

  it("rejects a malformed erasure ledger instead of counting it as skipped", async () => {
    await expect(
      db.query("select private.reapply_student_erasures($1::jsonb)", [
        JSON.stringify([{ class_id: classId }]),
      ]),
    ).rejects.toThrow(/malformed/);
    await expect(
      db.query("select private.reapply_student_erasures($1::jsonb)", [
        JSON.stringify([{ class_id: classId, enrollment_id: op(), user_ids: ["not-a-uuid"] }]),
      ]),
    ).rejects.toThrow(/malformed/);
    // A valid entry for a class that no longer exists is reported as skipped.
    const purged = await db.query<{ r: { reapplied: number; skipped: number } }>(
      "select private.reapply_student_erasures($1::jsonb) r",
      [JSON.stringify([{ class_id: op(), enrollment_id: op(), user_ids: [] }])],
    );
    expect(purged.rows[0]!.r).toEqual({ reapplied: 0, skipped: 1 });
  });

  it("limits writes per account with the exact message the app maps, without pausing others", async () => {
    // 120 receipts in the last minute for beadle 1.
    await db.query(
      `insert into public.mutation_receipts(actor_id, operation_id, operation, input_hash, result)
       select $1, gen_random_uuid(), 'synthetic', 'x', '{}'::jsonb from generate_series(1, 120)`,
      [uid(1)],
    );
    await expect(m2(db, 1, "create_invite", { class_id: classId, token: "f".repeat(64), expires_hours: 48 }))
      .rejects.toThrow(WRITE_BUDGET_MESSAGE);
    // Another account still writes.
    await m2(db, 3, "accept_privacy", { notice_version: NOTICE });
    // Spread the same receipts across the day: 5,000 in 24 hours also stops this account only.
    await db.query(
      `update public.mutation_receipts set created_at = now() - interval '2 hours'
       where actor_id = $1 and operation = 'synthetic'`,
      [uid(1)],
    );
    await db.query(
      `insert into public.mutation_receipts(actor_id, operation_id, operation, input_hash, result, created_at)
       select $1, gen_random_uuid(), 'synthetic', 'x', '{}'::jsonb, now() - interval '3 hours'
       from generate_series(1, 4880)`,
      [uid(1)],
    );
    await expect(m2(db, 1, "create_invite", { class_id: classId, token: "f".repeat(64), expires_hours: 48 }))
      .rejects.toThrow(WRITE_BUDGET_MESSAGE);
    await m2(db, 4, "accept_privacy", { notice_version: NOTICE }).catch((error: Error) => {
      // Student 4 may have been erased earlier; only a budget stop would be a failure.
      expect(error.message).not.toContain(WRITE_BUDGET_MESSAGE);
    });
    await db.query("delete from public.mutation_receipts where operation = 'synthetic'");
  });

  it("prunes old retry receipts and keeps recent ones", async () => {
    await db.query(
      "update public.mutation_receipts set created_at = now() - interval '30 days' where operation = 'create_class'",
    );
    const recent = await count(
      "select count(*) n from public.mutation_receipts where created_at > now() - interval '1 day'",
      [],
    );
    // Erasure markers survive pruning so an erased operation ID can never run again.
    await db.query(
      "update public.mutation_receipts set created_at = now() - interval '30 days' where result = '{\"erased\": true}'::jsonb",
    );
    const markers = await count(
      "select count(*) n from public.mutation_receipts where result = '{\"erased\": true}'::jsonb",
      [],
    );
    expect(markers).toBeGreaterThan(0);
    const pruned = await db.query<{ n: number }>("select private.prune_mutation_receipts() n");
    expect(Number(pruned.rows[0]!.n)).toBeGreaterThan(0);
    expect(await count("select count(*) n from public.mutation_receipts", [])).toBe(recent); // recent already counted the markers before they were aged
    await expect(
      db.query("select private.prune_mutation_receipts(interval '1 hour')"),
    ).rejects.toThrow("Keep receipts for at least one day.");
  });

  it("ignores x-forwarded-for when limiting demo feedback", async () => {
    const ip = await db.transaction(async (tx) => {
      await tx.query("select set_config('request.headers',$1,true)", [
        JSON.stringify({ "x-forwarded-for": "203.0.113.9" }),
      ]);
      return (await tx.query<{ ip: string | null }>("select private.demo_feedback_visitor_ip() ip")).rows[0]!.ip;
    });
    expect(ip).toBeNull();
    const v6 = await db.transaction(async (tx) => {
      await tx.query("select set_config('request.headers',$1,true)", [
        JSON.stringify({ "cf-connecting-ip": "2001:db8:aa:bb:1:2:3:4" }),
      ]);
      return (await tx.query<{ ip: string | null }>("select private.demo_feedback_visitor_ip() ip")).rows[0]!.ip;
    });
    expect(v6).toBe("2001:db8:aa:bb::");
    const src = await db.query<{ def: string }>(
      "select pg_get_functiondef('public.submit_demo_feedback(jsonb)'::regprocedure) def",
    );
    expect(src.rows[0]!.def).not.toContain("x-forwarded-for");
  });

  it("deletes access requests and in-app feedback after 12 months, keeping active beadles' requests", async () => {
    await db.query(
      `insert into public.beadle_applications(user_id, applicant_email, applicant_name, notice_version, submitted_at, status)
       values ($1, 'synthetic-hardening-1@adnu.edu.ph', 'Active Beadle', $3, now() - interval '13 months', 'approved'),
              ($2, 'synthetic-hardening-6@adnu.edu.ph', 'Old Applicant', $3, now() - interval '13 months', 'denied')
       on conflict (user_id) do update set submitted_at = excluded.submitted_at`,
      [uid(1), uid(6), NOTICE],
    );
    await db.query(
      `insert into private.beta_feedback(user_id, sender_email, category, message, notice_version, created_at)
       values ($1, 'synthetic-hardening-3@adnu.edu.ph', 'general', 'Synthetic old feedback message.', $2, now() - interval '13 months'),
              ($1, 'synthetic-hardening-3@adnu.edu.ph', 'general', 'Synthetic recent feedback message.', $2, now())`,
      [uid(3), NOTICE],
    );
    const oldApp = (
      await db.query<{ id: string }>("select id from public.beadle_applications where user_id=$1", [uid(6)])
    ).rows[0]!.id;
    await db.query(
      "insert into public.audit_events(class_id, actor_id, operation, entity_id, details) values (null, $1, 'synthetic_application', $2, '{}')",
      [uid(6), oldApp],
    );
    const purged = await db.query<{ r: { applications: number; feedback: number } }>(
      "select private.purge_expired_applications_and_feedback() r",
    );
    expect(purged.rows[0]!.r).toEqual({ applications: 1, feedback: 1, capacity_requests: 0 });
    expect(await count("select count(*) n from public.audit_events where entity_id=$1", [oldApp])).toBe(0);
    expect(await count("select count(*) n from public.beadle_applications where user_id=$1", [uid(1)])).toBe(1);
    expect(await count("select count(*) n from public.beadle_applications where user_id=$1", [uid(6)])).toBe(0);
    expect(await count("select count(*) n from private.beta_feedback where user_id=$1", [uid(3)])).toBe(1);
  });

  it("no longer lets visitors read the retired beta progress snapshot", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query("select * from public.beta_progress_snapshot");
      }),
    ).rejects.toThrow(/permission denied/);
  });
});
