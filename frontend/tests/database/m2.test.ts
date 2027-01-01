// @vitest-environment node
// Actual embedded PostgreSQL/RLS, not a mocked SQL interpreter or hosted Auth test.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { beforeAll, afterAll, describe, it, expect } from "vitest";

const db = new PGlite();
const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const token = "a".repeat(64);
let classA: string,
  classB: string,
  inviteA: string,
  enrollmentA: string,
  requestA: string;
const op = () => crypto.randomUUID();

async function asUser<T>(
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
async function command(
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
async function count(user: number, table: string) {
  return Number(
    (
      await asUser<{ n: number }>(
        user,
        `select count(*) as n from public.${table}`,
      )
    )[0]!.n,
  );
}
beforeAll(async () => {
  await db.exec(`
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
  for (const file of (await readdir("../backend/supabase/migrations"))
    // Exercise the capacity migration on the V1 path recorded in staging, without the V5 launch dependency chain.
    .filter((f) => f.endsWith(".sql") && !f.endsWith("_v2_class_lifecycle.sql") && !f.endsWith("_beta_review_and_progress.sql") && !f.endsWith("_feedback_star_rating.sql") && !f.endsWith("_beadle_application_intake.sql") && !f.endsWith("_public_demo_feedback.sql") && !f.endsWith("_demo_feedback_email.sql") && !f.endsWith("_public_launch_hardening.sql") && !f.endsWith("_runtime_launch_controls.sql") && !f.endsWith("_operator_dashboard.sql") && !f.endsWith("_email_fixes.sql") && !f.endsWith("_operator_digest.sql") && !f.endsWith("_launch_copy_notice.sql") && !f.endsWith("_self_service_access.sql") && !f.endsWith("_class_capacity_requests.sql") && !f.endsWith("_self_service_notice.sql") && !f.endsWith("_self_service_corrections.sql") && !f.endsWith("_error_reports.sql") && !f.endsWith("_backups_and_error_reports_notice.sql"))
    .sort()) {
    await db.exec(await readFile(`../backend/supabase/migrations/${file}`, "utf8"));
  }
  for (let n = 1; n <= 9; n++) {
    const email = `synthetic-${n}@${n === 8 ? "other.invalid" : "adnu.edu.ph"}`;
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values($1,$2,now(),'{"provider":"google"}','{}')`,
      [uid(n), email],
    );
    await db.query(
      `insert into auth.identities(user_id,provider,identity_data) values($1,$2,$3)`,
      [
        uid(n),
        n === 9 ? "email" : "google",
        JSON.stringify({ email, email_verified: true }),
      ],
    );
  }
  await db.exec(
    `insert into public.pilot_beadles(user_id) values('${uid(1)}'),('${uid(2)}'),('${uid(3)}'),('${uid(4)}')`,
  );
}, 90000);
afterAll(async () => {
  await db.close();
});

describe("M2 real local PostgreSQL authorization", () => {
  it("rejects anonymous, wrong-domain, non-Google and forged management", async () => {
    const input = {
      title: "Synthetic A",
      code: "SYN-A",
      section: "A",
      term: "Synthetic term",
    };
    for (const user of [5, 8, 9])
      await expect(command(user, "create_class", input)).rejects.toThrow();
    await expect(
      asUser(null, "select public.m2_command('create_class','{}')", [], "anon"),
    ).rejects.toThrow();
    await expect(
      command(1, "create_class", {
        ...input,
        role: "main_beadle",
        main_beadle_id: uid(5),
      }),
    ).rejects.toThrow();
    expect(await count(5, "classes")).toBe(0);
  });
  it("creates one manager atomically, receipts retry without a second class", async () => {
    const input = {
      operation_id: op(),
      title: "Synthetic A",
      code: "SYN-A",
      section: "A",
      term: "Synthetic term",
    };
    const result = await command(1, "create_class", input);
    classA = result.id as string;
    expect(await command(1, "create_class", input)).toEqual(result);
    await expect(
      command(1, "create_class", { ...input, title: "Changed" }),
    ).rejects.toThrow();
    await expect(
      command(1, "create_class", { ...input, operation_id: op() }),
    ).rejects.toThrow();
    expect(await count(1, "class_memberships")).toBe(1);
    expect(await count(1, "enrollments")).toBe(0); // management does not assume enrollment
    classB = (
      await command(2, "create_class", {
        title: "Synthetic B",
        code: "SYN-B",
        section: "B",
        term: "Synthetic term",
      })
    ).id as string;
    await command(3, "create_class", {
      title: "Synthetic C",
      code: "SYN-C",
      section: "C",
      term: "Synthetic term",
    });
    await command(4, "create_class", {
      title: "Fourth",
      code: "SYN-D",
      section: "D",
      term: "Synthetic term",
    });
    expect(await count(1, "classes")).toBe(1);
    expect(await count(2, "classes")).toBe(1);
  });
  it("uses independent stable enrollments, including duplicates and unregistered names", async () => {
    const fixture = JSON.parse(
      await readFile("../docs/planning/fixtures/synthetic-pilot-a.json", "utf8"),
    ) as {
      roster: { surname: string; given_name: string }[];
    };
    const names = fixture.roster.map((p) => `${p.surname}, ${p.given_name}`);
    const input = { operation_id: op(), class_id: classA, names };
    const result = await command(1, "add_roster", input);
    expect(await command(1, "add_roster", input)).toEqual(result);
    enrollmentA = (await asUser<{id:string}>(1,"select id from public.enrollments where roster_name=$1",[names[16]]))[0]!.id;
    expect(await count(1, "enrollments")).toBe(24);
    expect(await count(5, "enrollments")).toBe(0);
    await command(2, "add_roster", {
      class_id: classB,
      names: ["Cruz, Duplicate", "Cruz, Duplicate"],
    });
    expect(await count(2, "enrollments")).toBe(2);
    await expect(
      command(1, "add_roster", { class_id: classB, names: ["Forged"] }),
    ).rejects.toThrow();
  });
  it("stores only invitation hash; safe columns and RLS hide other-class invites", async () => {
    const result = await command(1, "create_invite", {
      class_id: classA,
      token,
      expires_hours: 24,
    });
    inviteA = result.id as string;
    expect(JSON.stringify(result)).not.toContain(token);
    await expect(
      asUser(1, "select token_hash from public.class_invites"),
    ).rejects.toThrow();
    expect(await asUser(2, "select id from public.class_invites")).toHaveLength(
      0,
    );
    expect(await asUser(5, "select id from public.class_invites")).toHaveLength(
      0,
    );
    const stored = await db.query<{ token_hash: string }>(
      "select token_hash from public.class_invites where id=$1",
      [inviteA],
    );
    expect(stored.rows[0]!.token_hash).not.toBe(token);
  });
  it("requests idempotently without exposing roster, classmates or class data", async () => {
    const input = { token, roster_name: "Ñolasco, Synthetic" };
    const result = await command(5, "request_join", input);
    requestA = result.id as string;
    expect(await command(5, "request_join", input)).toEqual(result);
    expect(result.state).toBe("pending");
    expect(await count(5, "join_requests")).toBe(1);
    for (const table of [
      "classes",
      "enrollments",
      "class_memberships",
      "audit_events",
    ])
      expect(await count(5, table)).toBe(0);
    expect(await count(6, "join_requests")).toBe(0);
    await expect(
      command(5, "request_join", {
        token: "b".repeat(64),
        roster_name: "Other",
      }),
    ).rejects.toThrow();
    await expect(command(8, "request_join", input)).rejects.toThrow();
  });
  it("rejects student reviews, forged class enrollment and stale approvals", async () => {
    const review = {
      request_id: requestA,
      enrollment_id: enrollmentA,
      decision: "approved",
      revision: 1,
    };
    await expect(command(5, "review_join", review)).rejects.toThrow();
    await expect(command(2, "review_join", review)).rejects.toThrow();
    const other = (
      await asUser<{ id: string }>(2, "select id from public.enrollments")
    )[0]!.id;
    await expect(
      command(1, "review_join", { ...review, enrollment_id: other }),
    ).rejects.toThrow();
    await expect(
      command(1, "review_join", { ...review, revision: 9 }),
    ).rejects.toThrow();
    expect(await count(5, "enrollments")).toBe(0);
  });
  it("links once without changing enrollment ID; repeat approval cannot remap", async () => {
    const review = {
      request_id: requestA,
      enrollment_id: enrollmentA,
      decision: "approved",
      revision: 1,
    };
    const result = await command(1, "review_join", review);
    expect(result.state).toBe("approved");
    expect(await command(1, "review_join", review)).toEqual(result);
    const own = await asUser<{ id: string; linked_user_id: string }>(
      5,
      "select id,linked_user_id from public.enrollments",
    );
    expect(own).toEqual([{ id: enrollmentA, linked_user_id: uid(5) }]);
    expect(await count(5, "classes")).toBe(1);
    expect(await count(5, "class_memberships")).toBe(1);
    const other = (
      await asUser<{ id: string }>(
        1,
        "select id from public.enrollments where id<>$1",
        [enrollmentA],
      )
    )[0]!.id;
    await expect(
      command(1, "review_join", { ...review, enrollment_id: other }),
    ).rejects.toThrow();
    expect(await count(1, "enrollments")).toBe(24);
  });
  it("denies repeat requests without multiplying them; a manager can enroll elsewhere", async () => {
    const denied = await command(6, "request_join", {
      token,
      roster_name: "Synthetic denied",
    });
    await command(1, "review_join", {
      request_id: denied.id,
      enrollment_id: null,
      decision: "denied",
      revision: 1,
    });
    expect(
      (
        await command(6, "request_join", {
          token,
          roster_name: "Different label",
        })
      ).state,
    ).toBe("denied");
    expect(await count(6, "classes")).toBe(0);
    const managerRequest = await command(2, "request_join", {
      token,
      roster_name: "Cruz, Tomas",
    });
    const row = (
      await asUser<{ id: string }>(
        1,
        "select id from public.enrollments where linked_user_id is null limit 1",
      )
    )[0]!;
    await command(1, "review_join", {
      request_id: managerRequest.id,
      enrollment_id: row.id,
      decision: "approved",
      revision: 1,
    });
    expect(await count(2, "classes")).toBe(2);
    expect(await count(2, "enrollments")).toBe(3); // own roster + own student link only
    await expect(
      command(2, "add_roster", {
        class_id: classA,
        names: ["Not a manager here"],
      }),
    ).rejects.toThrow();
  });
  it("links a main beadle's own enrollment without replacing management role", async () => {
    const request = await command(1, "request_join", {
      token,
      roster_name: "Synthetic main beadle",
    });
    const row = (
      await asUser<{ id: string }>(
        1,
        "select id from public.enrollments where linked_user_id is null limit 1",
      )
    )[0]!;
    await command(1, "review_join", {
      request_id: request.id,
      enrollment_id: row.id,
      decision: "approved",
      revision: 1,
    });
    const membership = await asUser<{ role: string }>(
      1,
      "select role from public.class_memberships where user_id=$1",
      [uid(1)],
    );
    expect(membership).toEqual([{ role: "main_beadle" }]);
    expect(
      (
        await db.query<{ id: string }>(
          "select id from public.enrollments where linked_user_id=$1",
          [uid(1)],
        )
      ).rows,
    ).toEqual([{ id: row.id }]);
  });
  it("cannot link a second account to an occupied enrollment or forge request identity", async () => {
    await expect(
      command(7, "request_join", {
        token,
        roster_name: "Synthetic",
        user_id: uid(5),
      }),
    ).rejects.toThrow();
    const request = await command(7, "request_join", {
      token,
      roster_name: "Synthetic competing claim",
    });
    await expect(
      command(1, "review_join", {
        request_id: request.id,
        enrollment_id: enrollmentA,
        decision: "approved",
        revision: 1,
      }),
    ).rejects.toThrow();
    expect(await count(7, "classes")).toBe(0);
    expect(await count(7, "enrollments")).toBe(0);
  });
  it("rejects revoked and expired invitations and preserves denial isolation", async () => {
    await command(1, "revoke_invite", { invite_id: inviteA });
    await expect(
      command(7, "request_join", { token, roster_name: "Synthetic" }),
    ).rejects.toThrow();
    const expiring = "c".repeat(64);
    const invite = await command(1, "create_invite", {
      class_id: classA,
      token: expiring,
      expires_hours: 1,
    });
    await db.query(
      "update public.class_invites set created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' where id=$1",
      [invite.id],
    );
    await expect(
      command(7, "request_join", { token: expiring, roster_name: "Synthetic" }),
    ).rejects.toThrow();
    expect(await count(6, "enrollments")).toBe(0);
  });
  it("denies every direct write and client receipt/audit tampering", async () => {
    for (const table of [
      "pilot_beadles",
      "classes",
      "class_memberships",
      "enrollments",
      "class_invites",
      "join_requests",
      "audit_events",
      "mutation_receipts",
    ]) {
      const privileges = await db.query<{ allowed: boolean }>(
        "select has_table_privilege('authenticated',$1,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') as allowed",
        [`public.${table}`],
      );
      expect(privileges.rows[0]!.allowed).toBe(false);
      await expect(asUser(1, `delete from public.${table}`)).rejects.toThrow();
      await expect(asUser(5, `delete from public.${table}`)).rejects.toThrow();
    }
    await expect(
      asUser(5, "insert into public.pilot_beadles(user_id) values($1)", [
        uid(5),
      ]),
    ).rejects.toThrow();
    await expect(
      asUser(
        5,
        "update public.class_memberships set role='main_beadle' where user_id=$1",
        [uid(5)],
      ),
    ).rejects.toThrow();
    await expect(
      asUser(1, "select * from public.mutation_receipts"),
    ).rejects.toThrow();
    const audits = await db.query("select * from public.audit_events");
    const receipts = await db.query("select * from public.mutation_receipts");
    expect(JSON.stringify(audits.rows)).not.toContain(token);
    expect(JSON.stringify(receipts.rows)).not.toContain(token);
  });
  it("database constraints forbid ownerless classes and a second main beadle", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          "delete from public.class_memberships where class_id=$1 and role='main_beadle'",
          [classA],
        );
        await tx.exec("set constraints all immediate");
      }),
    ).rejects.toThrow();
    await expect(
      db.query(
        "insert into public.class_memberships(class_id,user_id,role,approved_by) values($1,$2,'main_beadle',$2)",
        [classA, uid(7)],
      ),
    ).rejects.toThrow();
  });
  it("rechecks current eligibility and disabled beadle permissions", async () => {
    await db.query(
      "update public.pilot_beadles set enabled=false where user_id=$1",
      [uid(1)],
    );
    expect(await count(1, "enrollments")).toBe(1); // own link remains; classmates are hidden
    await expect(
      command(1, "add_roster", { class_id: classA, names: ["Denied"] }),
    ).rejects.toThrow();
    await db.query(
      "update auth.users set email='synthetic@other.invalid' where id=$1",
      [uid(5)],
    );
    expect(await count(5, "classes")).toBe(0);
    expect(await count(5, "enrollments")).toBe(0);
    await expect(
      command(5, "request_join", { token, roster_name: "Denied" }),
    ).rejects.toThrow();
  });
});
