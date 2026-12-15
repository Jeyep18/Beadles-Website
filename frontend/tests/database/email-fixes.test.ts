// @vitest-environment node
// Real embedded PostgreSQL checks for 20261218120000_email_fixes.sql: stale queue
// expiry, the one-time "access is now open" email, and the /operator flag for
// applicants whose beadle access was disabled before.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const uid = (n: number) => `97000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const email = (n: number) => `synthetic-mail-${n}@adnu.edu.ph`;
const NOTICE = "synthetic-email-v1";

describe("P1-8 email fixes (real embedded PostgreSQL)", () => {
  const db = new PGlite();
  const q = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
  const jobs = (n: number) =>
    q<{ kind: string; state: string; last_outcome: string | null }>(
      `select q.kind, q.state, q.last_outcome from private.beta_email_queue q
       join public.beadle_applications a on a.id = q.application_id
       where a.user_id = $1 order by q.kind`,
      [uid(n)],
    );
  async function apply(n: number) {
    return (
      await q<{ id: string }>(
        `insert into public.beadle_applications(user_id,applicant_email,applicant_name,notice_version)
         values($1,$2,$3,$4) returning id`,
        [uid(n), email(n), `Synthetic Applicant ${n}`, NOTICE],
      )
    )[0]!.id;
  }
  const claimAll = async () => {
    for (let i = 0; i < 20; i++) {
      const [row] = await q<{ job: unknown }>("select private.claim_beta_email() as job");
      if (row!.job === null) return;
    }
  };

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
    for (let n = 1; n <= 6; n++) {
      await q(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,$2,now(),'{"provider":"google"}','{}')`,
        [uid(n), email(n)],
      );
      await q(`insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)`, [
        uid(n),
        JSON.stringify({ email: email(n), email_verified: true }),
      ]);
    }
    await q(
      `update private.beta_settings set operator_user_id=$1, operator_email=$2,
         email_notice_version=$3, applicant_emails_enabled=true`,
      [uid(1), email(1), NOTICE],
    );
  }, 90000);
  afterAll(async () => {
    await db.close();
  });

  it("expires jobs that never became sendable after 7 days", async () => {
    await apply(2);
    expect(await jobs(2)).toEqual([
      expect.objectContaining({ kind: "operator", state: "pending" }),
      expect.objectContaining({ kind: "receipt", state: "pending" }),
    ]);
    await db.exec("update private.beta_settings set applicant_emails_enabled=false");
    await q(
      `update private.beta_email_queue set next_attempt_at = now() - interval '8 days'
       where kind = 'receipt' and application_id = (select id from public.beadle_applications where user_id=$1)`,
      [uid(2)],
    );
    await claimAll();
    const receipt = (await jobs(2)).find((j) => j.kind === "receipt");
    expect(receipt).toEqual({ kind: "receipt", state: "failed", last_outcome: "expired_unsent" });
    await db.exec("update private.beta_settings set applicant_emails_enabled=true");
  });

  it("queues one access_open email per paused approval when beadle access opens", async () => {
    const paused = await apply(3);
    await q("select private.review_beadle_application($1,'approved')", [paused]);
    await apply(4); // still pending: never gets access_open
    await db.exec("select private.set_launch_state(null, true, null, 'synthetic open')");
    expect((await jobs(3)).map((j) => j.kind)).toEqual(["access_open", "operator", "paused", "receipt"]);
    expect((await jobs(4)).map((j) => j.kind)).toEqual(["operator", "receipt"]);

    // Closing and reopening does not queue a second one.
    await db.exec("select private.set_launch_state(null, false, null, null)");
    await db.exec("select private.set_launch_state(null, true, null, null)");
    expect((await jobs(3)).filter((j) => j.kind === "access_open")).toHaveLength(1);
  });

  it("does not send access_open to someone already told access is ready", async () => {
    const ready = await apply(5);
    await q("select private.review_beadle_application($1,'approved')", [ready]); // access is open now
    await db.exec("select private.set_launch_state(null, false, null, null)");
    await db.exec("select private.set_launch_state(null, true, null, null)");
    expect((await jobs(5)).map((j) => j.kind)).toEqual(["operator", "ready", "receipt"]);
  });

  it("claims access_open only while access is open, and holds it for review otherwise", async () => {
    await db.exec("select private.set_launch_state(null, false, null, null)");
    await claimAll();
    expect((await jobs(3)).find((j) => j.kind === "access_open")).toMatchObject({
      state: "needs_review",
      last_outcome: "access_changed",
    });
  });

  it("flags a pending applicant whose beadle access was disabled before", async () => {
    await q("insert into public.pilot_beadles(user_id, enabled) values($1, false)", [uid(6)]);
    await apply(6);
    const overview = await db.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [uid(1)]);
      return (await tx.query<{ o: { pending_applications: { applicant_email: string; previously_disabled: boolean }[] } }>(
        "select public.operator_overview() as o",
      )).rows[0]!.o;
    });
    const flags = Object.fromEntries(overview.pending_applications.map((a) => [a.applicant_email, a.previously_disabled]));
    expect(flags).toEqual({ [email(2)]: false, [email(4)]: false, [email(6)]: true });
  });
});
