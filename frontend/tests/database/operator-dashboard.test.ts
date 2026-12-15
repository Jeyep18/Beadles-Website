// @vitest-environment node
// Real embedded PostgreSQL checks for 20261217120000_operator_dashboard.sql:
// only the verified beta operator can read the overview, and it reflects pending
// applications, decisions, feedback, email issues and launch state.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const uid = (n: number) => `99000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const email = (n: number) => `synthetic-op-${n}@adnu.edu.ph`;

type Overview = {
  launch: { applications_open: boolean; app_hold: boolean };
  pending_count: number;
  pending_applications: { id: string; applicant_name: string; applicant_email: string }[];
  recent_decisions: { id: string; status: string }[];
  beta_feedback: { message: string; rating: number | null }[];
  demo_feedback: { comment: string | null; rating: number | null }[];
  email_counts: { pending: number; failed: number; needs_review: number };
  email_issues: { state: string; kind: string; recipient_context: string | null }[];
};

describe("operator overview (real embedded PostgreSQL)", () => {
  const db = new PGlite();

  async function asUser<T>(user: number | null, sql: string, params: unknown[] = [], role = "authenticated") {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user === null ? "" : uid(user)]);
      return (await tx.query<T>(sql, params)).rows;
    });
  }
  const overview = async (user: number) =>
    (await asUser<{ o: Overview }>(user, "select public.operator_overview() as o"))[0]!.o;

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
      await db.exec(await readFile(`${dir}/${file}`, "utf8"));
    }
    for (let n = 1; n <= 4; n++) {
      await db.query(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,$2,now(),'{"provider":"google"}','{}')`,
        [uid(n), email(n)],
      );
      await db.query(`insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)`, [
        uid(n),
        JSON.stringify({ email: email(n), email_verified: true }),
      ]);
    }
    await db.query("update private.beta_settings set operator_user_id=$1, operator_email=$2", [uid(1), email(1)]);
    for (const [n, name, minutes] of [[2, "Earlier Applicant", 20], [3, "Later Applicant", 10], [4, "Decided Applicant", 30]] as const) {
      await db.query(
        `insert into public.beadle_applications(user_id,applicant_email,applicant_name,notice_version,submitted_at)
         values($1,$2,$3,'synthetic-v1',now() - make_interval(mins => $4))`,
        [uid(n), email(n), name, minutes],
      );
    }
    await db.query(
      `insert into private.beta_feedback(user_id,sender_email,category,rating,message,notice_version)
       values($1,$2,'bug',4,'Synthetic signed-in feedback message','synthetic-v1')`,
      [uid(3), email(3)],
    );
    await db.exec(`
      insert into private.demo_feedback(submission_id,input_hash,rating,comment,notice_version)
      values (gen_random_uuid(),'synthetic',5,'Synthetic demo comment','synthetic-v1');
      update private.beta_email_queue set state='failed', attempts=3, last_outcome='synthetic provider error'
        where application_id=(select id from public.beadle_applications where applicant_name='Earlier Applicant');
    `);
  }, 90000);
  afterAll(async () => {
    await db.close();
  });

  it("denies anonymous callers and signed-in non-operators", async () => {
    await expect(asUser(null, "select public.operator_overview()", [], "anon")).rejects.toThrow(/permission denied/i);
    await expect(asUser(2, "select public.operator_overview()")).rejects.toThrow("Operator access required.");
    await expect(asUser(1, "select private.launch_state()")).rejects.toThrow(/permission denied/i);
  });

  it("lists pending applications oldest first with email issues, feedback and launch state", async () => {
    const o = await overview(1);
    expect(o.pending_count).toBe(3);
    expect(o.pending_applications.map((a) => a.applicant_name)).toEqual([
      "Decided Applicant",
      "Earlier Applicant",
      "Later Applicant",
    ]);
    expect(o.launch).toMatchObject({ applications_open: false, app_hold: true });
    expect(o.beta_feedback).toEqual([expect.objectContaining({ message: "Synthetic signed-in feedback message", rating: 4 })]);
    expect(o.demo_feedback).toEqual([expect.objectContaining({ comment: "Synthetic demo comment", rating: 5 })]);
    expect(o.email_counts).toEqual({ pending: 3, failed: 1, needs_review: 0 });
    expect(o.email_issues).toEqual([
      expect.objectContaining({ state: "failed", kind: "operator", recipient_context: email(2) }),
    ]);
    expect(o.recent_decisions).toEqual([]);
  });

  it("moves an application from pending to recent decisions after the existing decide RPC", async () => {
    const target = (await overview(1)).pending_applications.find((a) => a.applicant_name === "Decided Applicant")!;
    await asUser(1, "select public.decide_beta_application($1,'denied')", [target.id]);
    const o = await overview(1);
    expect(o.pending_count).toBe(2);
    expect(o.pending_applications.some((a) => a.id === target.id)).toBe(false);
    expect(o.recent_decisions).toEqual([expect.objectContaining({ id: target.id, status: "denied" })]);
  });
});
